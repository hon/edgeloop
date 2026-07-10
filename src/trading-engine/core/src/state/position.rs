use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

/// 持仓信息。
///
/// `quantity` 为正数表示多头，负数表示空头。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Position {
    /// 标的 ID
    pub symbol: String,
    /// 持仓数量（正=多头，负=空头）
    pub quantity: Decimal,
    /// 平均入场价格
    pub avg_entry_price: Decimal,
    /// 当前市价
    pub current_price: Decimal,
    /// 未实现盈亏
    pub unrealized_pnl: Decimal,
    /// 占用保证金
    pub margin: Decimal,
}
