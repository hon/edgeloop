//! OKX 交易所实盘 Adapter。
//!
//! 实现 `BrokerGateway` trait，通过 OKX REST API v5 通信。
//! 使用 HMAC-SHA256 签名认证（`OK-ACCESS-SIGN` 头）。
//!
//! # 设计
//!
//! - `OkxAuth` — HMAC-SHA256 签名生成器（独立可测）
//! - `OkxBroker` — BrokerGateway 实现（HTTP REST → 域类型转换）
//!
//! # 安全
//!
//! API 凭据通过 `OkxBrokerConfig` 加载，支持 `${ENV_VAR}` 环境变量替换。
//! 永远不会将凭据硬编码在代码或配置文件中。
//!
//! @see {@link ../../../../openspec/specs/global/broker-gateway-architecture.md}

use rust_decimal::Decimal;

use crate::market_type::MarketType;
use crate::state::fills::{FillInfo, OrderHistoryInfo};
use crate::state::order::{CreateOrderParams, OrderStatus};
use crate::state::{AccountInfo, Position};
use crate::broker::{BrokerCapabilities, BrokerGateway, ConnectConfig};
use async_trait::async_trait;
use base64::Engine;
use hmac::{Hmac, Mac};
use reqwest::{Client, header::HeaderMap, header::HeaderValue};
use sha2::Sha256;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

// ---------------------------------------------------------------------------
// OkxAuth — HMAC-SHA256 Signing
// ---------------------------------------------------------------------------

/// OKX API 认证签名生成器。
///
/// 生成 `OK-ACCESS-SIGN` 头：`Base64(HMAC-SHA256(timestamp + method + path + body, secret_key))`
pub struct OkxAuth {
    api_key: String,
    secret_key: String,
    passphrase: String,
}

impl OkxAuth {
    /// 创建认证器。
    pub fn new(api_key: String, secret_key: String, passphrase: String) -> Self {
        Self { api_key, secret_key, passphrase }
    }

    /// 生成 HMAC-SHA256 签名。
    ///
    /// 算法：`Base64(HMAC-SHA256(timestamp + method + path + body, secret_key))`
    pub fn sign(&self, timestamp: &str, method: &str, path: &str, body: &str) -> String {
        let pre_hash = format!("{}{}{}{}", timestamp, method.to_uppercase(), path, body);
        let mut mac = Hmac::<Sha256>::new_from_slice(self.secret_key.as_bytes())
            .expect("HMAC key length is valid");
        mac.update(pre_hash.as_bytes());
        let result = mac.finalize();
        let code_bytes = result.into_bytes();
        base64::engine::general_purpose::STANDARD.encode(&code_bytes)
    }

    /// 生成 OKX API 请求头（4 个必需头）。
    pub fn headers(&self, method: &str, path: &str, body: &str) -> HeaderMap {
        let timestamp = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S.000Z").to_string();
        let sign = self.sign(&timestamp, method, path, body);
        let mut headers = HeaderMap::new();
        headers.insert("OK-ACCESS-KEY", HeaderValue::from_str(&self.api_key).unwrap());
        headers.insert("OK-ACCESS-SIGN", HeaderValue::from_str(&sign).unwrap());
        headers.insert("OK-ACCESS-TIMESTAMP", HeaderValue::from_str(&timestamp).unwrap());
        headers.insert("OK-ACCESS-PASSPHRASE", HeaderValue::from_str(&self.passphrase).unwrap());
        headers.insert("Content-Type", HeaderValue::from_static("application/json"));
        headers
    }
}

// ---------------------------------------------------------------------------
// OkxBroker
// ---------------------------------------------------------------------------

/// OKX 交易所 Broker Adapter。
pub struct OkxBroker {
    config: OkxBrokerConfig,
    client: Client,
    auth: Arc<OkxAuth>,
}

/// OKX Broker 配置。
#[derive(Clone, Serialize, Deserialize)]
pub struct OkxBrokerConfig {
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub secret_key: String,
    #[serde(default)]
    pub passphrase: String,
    #[serde(default = "default_base_url")]
    pub base_url: String,
    #[serde(default)]
    pub symbols: Vec<String>,
}

fn default_base_url() -> String {
    "https://openapi.okx.com".to_string()
}

impl std::fmt::Debug for OkxBrokerConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("OkxBrokerConfig")
            .field("api_key", &"***")
            .field("secret_key", &"***")
            .field("passphrase", &"***")
            .field("base_url", &self.base_url)
            .field("symbols", &self.symbols)
            .finish()
    }
}

impl OkxBroker {
    /// 创建 OkxBroker 实例。
    pub fn new(config: OkxBrokerConfig) -> Self {
        // ponytail: reqwest 默认不读环境变量代理。OKX 直连在本机被墙，必须显式注入 HTTPS_PROXY。
        let mut builder = Client::builder()
            .timeout(std::time::Duration::from_secs(15));
        if let Some(proxy_url) = std::env::var("HTTPS_PROXY")
            .ok()
            .or_else(|| std::env::var("https_proxy").ok())
            .filter(|v| !v.is_empty())
        {
            tracing::warn!(proxy_url = %proxy_url, "okx broker: configuring proxy");
            if let Ok(proxy) = reqwest::Proxy::all(&proxy_url) {
                builder = builder.proxy(proxy);
            }
        } else {
            tracing::warn!("okx broker: NO proxy env found, direct connect");
        }
        let client = builder
            .build()
            .expect("reqwest Client::builder() is infallible with rustls-tls");
        let auth = Arc::new(OkxAuth::new(
            config.api_key.clone(),
            config.secret_key.clone(),
            config.passphrase.clone(),
        ));
        Self { config, client, auth }
    }

    /// 发送签名的 GET 请求并解析 JSON 响应。
    async fn get(&self, path: &str) -> Result<serde_json::Value, crate::Error> {
        let headers = self.auth.headers("GET", path, "");
        let resp = self.client
            .get(format!("{}{}", self.config.base_url, path))
            .headers(headers)
            .send()
            .await
            .map_err(|e| {
                tracing::warn!(error = ?e, url = %format!("{}{}", self.config.base_url, path), "okx GET failed");
                crate::Error::Broker(format!("HTTP request failed: {}", e))
            })?;

        let body: serde_json::Value = resp.json().await
            .map_err(|e| crate::Error::Broker(format!("JSON parse failed: {}", e)))?;
        Ok(body)
    }

    /// 发送签名的 POST 请求并解析 JSON 响应。
    async fn post(&self, path: &str, body: &str) -> Result<serde_json::Value, crate::Error> {
        let headers = self.auth.headers("POST", path, body);
        let resp = self.client
            .post(format!("{}{}", self.config.base_url, path))
            .headers(headers)
            .body(body.to_string())
            .send()
            .await
            .map_err(|e| crate::Error::Broker(format!("HTTP request failed: {}", e)))?;

        let body: serde_json::Value = resp.json().await
            .map_err(|e| crate::Error::Broker(format!("JSON parse failed: {}", e)))?;
        Ok(body)
    }

    /// 检查 OKX API 响应是否成功。
    fn check_response(&self, resp: &serde_json::Value) -> Result<(), crate::Error> {
        if let Some(code) = resp.get("code").and_then(|c| c.as_str()) {
            if code != "0" {
                let msg = resp.get("msg").and_then(|m| m.as_str()).unwrap_or("unknown error");
                return Err(crate::Error::Broker(format!("OKX error [{}]: {}", code, msg)));
            }
        }
        Ok(())
    }

    /// 将 OKX 订单状态映射为标准 OrderStatus。
    ///
    /// 每个交易所 Adapter 负责此类映射。原始状态值（如 "mmp_canceled"）
    /// 由 get_fills / get_orders_history 保存在 FillInfo / OrderHistoryInfo 的 state 字段中，
    /// 查询 API 时可通过原始值追溯。
    ///
    /// OKX 状态参考: https://www.okx.com/docs-v5/en/#rest-api-trade-get-order-details
    fn map_order_state(okx_state: &str, exchange_order_id: &str) -> OrderStatus {
        match okx_state {
            // 非终态
            "live" => OrderStatus::Submitted {
                exchange_order_id: exchange_order_id.to_string(),
            },
            "partially_filled" => OrderStatus::PartialFill {
                filled_qty: rust_decimal::Decimal::ZERO,
                remaining_qty: rust_decimal::Decimal::ZERO,
            },
            // 终态
            "filled" => OrderStatus::Filled {
                filled_qty: rust_decimal::Decimal::ZERO,
                avg_price: rust_decimal::Decimal::ZERO,
            },
            "canceled" | "mmp_canceled" => OrderStatus::Cancelled,
            // ponytail: OKX 没有独立的 REJECTED 状态——下单被拒由 create_order 接口直接返回错误码，
            //           不会生成订单记录。此分支仅为防御性兜底。
            _ => {
                tracing::warn!(raw_state = %okx_state, "unknown OKX order state, mapping to Pending");
                OrderStatus::Pending
            }
        }
    }

    /// 查询成交明细。
    pub async fn get_fills(
        &self,
        inst_type: &str,
        begin: i64,
        end: i64,
        limit: i32,
    ) -> Result<Vec<FillInfo>, crate::Error> {
        let path = format!(
            "/api/v5/trade/fills?instType={}&begin={}&end={}&limit={}",
            inst_type, begin, end, limit
        );
        let resp = self.get(&path).await?;
        self.check_response(&resp)?;

        let mut fills = Vec::new();
        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            for f in data {
                fills.push(FillInfo {
                    inst_id: f.get("instId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    trade_id: f.get("tradeId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    order_id: f.get("ordId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    side: f.get("side").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    fill_px: parse_decimal_opt(f.get("fillPx").and_then(|v| v.as_str())),
                    fill_qty: parse_decimal_opt(f.get("fillSz").and_then(|v| v.as_str())),
                    fill_time: f.get("fillTime").and_then(|v| v.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
                    fee: parse_decimal_opt(f.get("fee").and_then(|v| v.as_str())),
                    fee_ccy: f.get("feeCcy").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    pnl: parse_decimal_opt(f.get("pnl").and_then(|v| v.as_str())),
                    pos_side: f.get("posSide").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                });
            }
        }
        Ok(fills)
    }

    /// 查询历史订单。
    pub async fn get_orders_history(
        &self,
        inst_type: &str,
        state: &str,
        begin: i64,
        end: i64,
        limit: i32,
    ) -> Result<Vec<OrderHistoryInfo>, crate::Error> {
        let mut path = format!(
            "/api/v5/trade/orders-history?instType={}&limit={}",
            inst_type, limit,
        );
        if !state.is_empty() {
            path.push_str(&format!("&state={}", state));
        }
        if begin > 0 {
            path.push_str(&format!("&begin={}", begin));
        }
        if end > 0 {
            path.push_str(&format!("&end={}", end));
        }
        let resp = self.get(&path).await?;
        self.check_response(&resp)?;

        let mut orders = Vec::new();
        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            for o in data {
                orders.push(OrderHistoryInfo {
                    inst_id: o.get("instId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    order_id: o.get("ordId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    side: o.get("side").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    pos_side: o.get("posSide").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    order_type: o.get("ordType").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    sz: parse_decimal_opt(o.get("sz").and_then(|v| v.as_str())),
                    fill_sz: parse_decimal_opt(o.get("fillSz").and_then(|v| v.as_str())),
                    avg_px: parse_decimal_opt(o.get("avgPx").and_then(|v| v.as_str())),
                    state: o.get("state").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    c_time: o.get("cTime").and_then(|v| v.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
                    u_time: o.get("uTime").and_then(|v| v.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
                    pnl: parse_decimal_opt(o.get("pnl").and_then(|v| v.as_str())),
                    fill_fee: parse_decimal_opt(o.get("fee").and_then(|v| v.as_str())),
                    fill_fee_ccy: o.get("feeCcy").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    px: parse_decimal_opt(o.get("px").and_then(|v| v.as_str())),
                    category: o.get("category").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    lever: o.get("lever").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    exchange: "OKX".to_string(),
                });
            }
        }
        Ok(orders)
    }
}

/// 从可选的 JSON 字符串值解析 Decimal，失败时返回 0。
fn parse_decimal_opt(s: Option<&str>) -> Decimal {
    s.and_then(|v| Decimal::from_str_exact(v).ok()).unwrap_or(Decimal::ZERO)
}

#[async_trait]
impl BrokerGateway for OkxBroker {
    fn exchange(&self) -> &str {
        "OKX"
    }

    fn market_type(&self) -> MarketType {
        MarketType::Crypto
    }

    fn capabilities(&self) -> BrokerCapabilities {
        BrokerCapabilities {
            exchange: "OKX",
            market_type: MarketType::Crypto,
            supported_order_types: vec![
                crate::state::OrderType::Market,
                crate::state::OrderType::Limit,
                crate::state::OrderType::StopMarket,
            ],
            supports_cancel: true,
            supports_batch_query: true,
            supports_websocket_update: false,
            max_leverage: 10,
            min_order_quantity: rust_decimal::Decimal::new(1, 2), // 0.01
            requires_price_precision: 2,
            requires_quantity_precision: 4,
        }
    }

    async fn connect(&self, _config: &ConnectConfig) -> Result<(), crate::Error> {
        // 验证凭据：调用 get_account 检查 API Key 是否有效
        let resp = self.get("/api/v5/account/balance").await?;
        self.check_response(&resp)
    }

    async fn create_order(&self, params: &CreateOrderParams) -> Result<OrderStatus, crate::Error> {
        let ord_type = match params.order_type {
            crate::state::OrderType::Market => "market",
            crate::state::OrderType::Limit => "limit",
            crate::state::OrderType::StopMarket => "conditional",
            crate::state::OrderType::StopLimit => "conditional",
        };

        let mut body_map = serde_json::Map::new();
        body_map.insert("instId".to_string(), serde_json::Value::String(params.symbol.clone()));
        body_map.insert("tdMode".to_string(), serde_json::Value::String("cross".to_string()));
        body_map.insert("side".to_string(), serde_json::Value::String(
            match params.side {
                crate::state::OrderSide::Buy => "buy",
                crate::state::OrderSide::Sell => "sell",
            }.to_string(),
        ));
        body_map.insert("ordType".to_string(), serde_json::Value::String(ord_type.to_string()));
        body_map.insert("sz".to_string(), serde_json::Value::String(params.quantity.to_string()));
        body_map.insert("clOrdId".to_string(), serde_json::Value::String(params.client_order_id.clone()));

        if let Some(price) = &params.price {
            body_map.insert("px".to_string(), serde_json::Value::String(price.to_string()));
        }

        let body = serde_json::to_string(&body_map)
            .map_err(|e| crate::Error::Broker(format!("JSON serialization failed: {}", e)))?;

        let resp = self.post("/api/v5/trade/order", &body).await?;
        self.check_response(&resp)?;

        // 解析 OKX 响应
        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            if let Some(order) = data.first() {
                let state = order.get("state").and_then(|s| s.as_str()).unwrap_or("");
                let ord_id = order.get("ordId").and_then(|s| s.as_str()).unwrap_or("");
                return Ok(Self::map_order_state(state, ord_id));
            }
        }

        Err(crate::Error::Broker("OKX: unexpected response format".to_string()))
    }

    async fn cancel_order(&self, order_id: &str) -> Result<(), crate::Error> {
        let body = serde_json::json!({
            "instId": "", // ponytail: OKX 要求 instId，但 cancel 只需 ordId
            "ordId": order_id,
        });
        let resp = self.post("/api/v5/trade/cancel-order", &body.to_string()).await?;
        self.check_response(&resp)
    }

    async fn get_order(&self, order_id: &str) -> Result<OrderStatus, crate::Error> {
        let path = format!("/api/v5/trade/order?instId=&ordId={}", order_id);
        let resp = self.get(&path).await?;
        self.check_response(&resp)?;

        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            if let Some(order) = data.first() {
                let state = order.get("state").and_then(|s| s.as_str()).unwrap_or("");
                let ord_id = order.get("ordId").and_then(|s| s.as_str()).unwrap_or("");
                return Ok(Self::map_order_state(state, ord_id));
            }
        }

        Err(crate::Error::Broker("OKX: order not found".to_string()))
    }

    async fn get_orders(&self, order_ids: &[&str]) -> Result<Vec<OrderStatus>, crate::Error> {
        // ponytail: 逐个查询而非批量——OKX 的批量查询接口需要 instId，批量查 pending 订单复杂
        // 后续可优化为 GET /api/v5/trade/orders-pending 批量查询
        let mut results = Vec::with_capacity(order_ids.len());
        for id in order_ids {
            match self.get_order(id).await {
                Ok(status) => results.push(status),
                Err(e) => {
                    tracing::warn!(order_id = %id, error = %e, "failed to query order");
                    results.push(OrderStatus::Pending);
                }
            }
        }
        Ok(results)
    }

    async fn get_positions(&self, symbols: &[&str]) -> Result<Vec<Position>, crate::Error> {
        let path = "/api/v5/account/positions?instType=SWAP";
        let resp = self.get(path).await?;
        self.check_response(&resp)?;

        let mut positions = Vec::new();
        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            for pos in data {
                let symbol = pos.get("instId").and_then(|s| s.as_str()).unwrap_or("").to_string();
                // 如果指定了 symbols，过滤不匹配的
                if !symbols.is_empty() && !symbols.contains(&symbol.as_str()) {
                    continue;
                }
                let quantity = pos.get("pos").and_then(|s| s.as_str()).unwrap_or("0");
                let margin_str = pos.get("imr").and_then(|s| s.as_str()).unwrap_or("0");
                positions.push(Position {
                    symbol,
                    quantity: rust_decimal::Decimal::from_str_exact(quantity)
                        .unwrap_or(rust_decimal::Decimal::ZERO),
                    avg_entry_price: rust_decimal::Decimal::ZERO,
                    current_price: rust_decimal::Decimal::ZERO,
                    unrealized_pnl: rust_decimal::Decimal::ZERO,
                    margin: rust_decimal::Decimal::from_str_exact(margin_str)
                        .unwrap_or(rust_decimal::Decimal::ZERO),
                });
            }
        }
        Ok(positions)
    }

    fn as_any(&self) -> &dyn std::any::Any {
        self
    }

    async fn get_account(&self) -> Result<AccountInfo, crate::Error> {
        let resp = self.get("/api/v5/account/balance").await?;
        self.check_response(&resp)?;

        let mut total_equity = rust_decimal::Decimal::ZERO;
        let mut cash_balance = rust_decimal::Decimal::ZERO;

        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            if let Some(acct) = data.first() {
                if let Some(eq) = acct.get("totalEq").and_then(|s| s.as_str()) {
                    total_equity = rust_decimal::Decimal::from_str_exact(eq)
                        .unwrap_or(rust_decimal::Decimal::ZERO);
                }
                // ponytail: OKX 无独立 cash_balance 字段，用总权益近似
                cash_balance = total_equity;
            }
        }

        Ok(AccountInfo {
            total_equity,
            cash_balance,
            frozen: rust_decimal::Decimal::ZERO,
            margin_used: rust_decimal::Decimal::ZERO,
            margin_available: rust_decimal::Decimal::ZERO,
        })
    }
}

// ── 工厂函数 ──

/// 创建 `OkxBroker` 实例的工厂函数，兼容 `BrokerRegistry::register()` 签名。
pub fn create_okx_broker(config: &serde_json::Value) -> Box<dyn BrokerGateway> {
    let cfg: OkxBrokerConfig = serde_json::from_value(config.clone()).unwrap_or_else(|_| {
        OkxBrokerConfig {
            api_key: std::env::var("OKX_API_KEY").unwrap_or_default(),
            secret_key: std::env::var("OKX_SECRET_KEY").unwrap_or_default(),
            passphrase: std::env::var("OKX_PASSPHRASE").unwrap_or_default(),
            base_url: "https://openapi.okx.com".to_string(),
            symbols: vec![],
        }
    });
    Box::new(OkxBroker::new(cfg))
}
