## Context

当前 `trading-engine/core/` 已有 `PaperBroker` 作为 `BrokerGateway` trait 的参考实现。OKX 是首个真实交易所 Adapter，面临以下新挑战：

- **HTTP 通信** — PaperBroker 是内存撮合，OkxBroker 需要 HTTP REST 客户端
- **API 认证** — OKX 使用 HMAC-SHA256 签名（`timestamp + method + path + body`），需要 `reqwest` + `hmac`/`sha2`/`base64`
- **状态映射** — OKX 订单状态（`live`/`filled`/`canceled`/`failed`）→ 标准 `OrderStatus`
- **错误处理** — OKX 返回 `{"code":"...","msg":"..."}` 格式错误，需映射到统一 `Error`
- **配置** — API Key/Secret/Passphrase/base URL 来自配置，不可硬编码

## Goals / Non-Goals

**Goals:**
- 实现 `OkxBroker: BrokerGateway`（create_order/cancel_order/get_order/get_orders/get_positions/get_account + connect + capabilities）
- HMAC-SHA256 签名认证（`OkxAuth` 模块）
- OKX 响应 → 域类型双向转换
- 工厂注册到 `BrokerRegistry`（配置驱动）
- mock HTTP server 覆盖 7 个 BrokerGateway 方法测试

**Non-Goals:**
- WebSocket 订单推送（Phase 3+）
- 多账户/子账户支持
- 网格/策略交易等 OKX 高阶功能
- 实盘冒烟测试（需真实 API Key）

## Decisions

### 1. HTTP 客户端：`reqwest` 而非自定义

| 选项 | 评估 |
|------|------|
| **reqwest** | ✅ Rust 标准 HTTP 客户端，tokio 原生、TLS 内置、JSON 序列化 |
| hyper 裸用 | ❌ 需要手动管理连接池、TLS、重试 |
| ureq | ❌ 同步阻塞，与 tokio 不兼容 |

`reqwest` 使用 `rustls` 而非 `openssl` 以保持零系统依赖。

### 2. HMAC 签名：`hmac` + `sha2` + `base64` crate

OKX 签名算法：`Base64(HMAC-SHA256(timestamp + method + path + body, secret))`。
使用 `hmac` crate 的 `Hmac<Sha256>` + `base64` crate 的 `Engine::encode`。

### 3. 测试策略：wiremock（HTTP mock server）

| 层次 | 方法 | 覆盖 |
|------|------|------|
| 单元 | `OkxAuth::sign()` 签名验证 | 3 个测试用例（不同 method/path/body） |
| 集成 | wiremock stub → OkxBroker → 断言响应 | 7 个 BrokerGateway 方法 × 正常/异常路径 |
| 冒烟 | 可选，需真实 API Key | 手动触发 |

ponytail: 不使用 `testcontainers` 或真实 testnet，wiremock 足以覆盖 95% 的 HTTP 交互逻辑。

### 4. 订单类型映射

| 标准 OrderType | OKX ordType |
|---------------|-------------|
| Market | `market` |
| Limit | `limit` |
| StopMarket | `conditional` |
| StopLimit | — 映射为 Limit + trigger 参数 |

ponytail: StopLimit 暂简单映射为 OKX 的 `conditional` 类型，后续按需细化。

### 5. 配置格式

```jsonc
{
  "brokers": {
    "okx": {
      "enabled": true,
      "market_type": "crypto",
      "api_key": "${OKX_API_KEY}",
      "secret_key": "${OKX_SECRET_KEY}",
      "passphrase": "${OKX_PASSPHRASE}",
      "base_url": "https://openapi.okx.com",
      "symbols": ["BTC-USDT-SWAP", "ETH-USDT-SWAP"],
      "risk": { "maxOrderAmount": "10000", "maxLeverage": 10 }
    }
  }
}
```

所有敏感字段支持 `${ENV_VAR}` 模板替换，从环境变量读取而非明文。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| OKX API 速率限制（每秒最多请求数） | ponytail: 当前不做客户端限流，由 RiskChain 层控制下单频率 |
| 订单状态同步延迟（OKX 异步结算） | 调用 `get_order` 轮询，与 OrderManager 恢复逻辑一致 |
| API Key 泄露 | 所有凭据从环境变量加载，不写入代码或配置文件 |
| OKX API 变更不兼容 | 版本化 API 路径（`/api/v5/`），CI 冒烟测试检测适配性 |
