use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

/// OKX 成交明细。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FillInfo {
    pub inst_id: String,
    pub trade_id: String,
    pub order_id: String,
    pub side: String,
    pub fill_px: Decimal,
    pub fill_qty: Decimal,
    pub fill_time: i64,
    pub fee: Decimal,
    pub fee_ccy: String,
    pub pnl: Decimal,
    pub pos_side: String,
}

/// OKX 历史订单。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderHistoryInfo {
    pub inst_id: String,
    pub order_id: String,
    pub side: String,
    pub pos_side: String,
    pub order_type: String,
    pub sz: Decimal,
    pub fill_sz: Decimal,
    pub avg_px: Decimal,
    pub state: String,
    pub c_time: i64,
    pub u_time: i64,
    pub pnl: Decimal,
    pub fill_fee: Decimal,
    pub fill_fee_ccy: String,
    /// 委托价（限价单专有），OKX `px` 字段。
    pub px: Decimal,
    /// 订单类别，OKX `category` 字段，如 `normal` / `twap` / `adl` / `mmp`。
    pub category: String,
    /// 杠杆倍数，OKX `lever` 字段（字符串）。
    pub lever: String,
    /// 交易所，固定为 `OKX`。
    pub exchange: String,
}
