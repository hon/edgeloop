use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

/// 账户信息。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AccountInfo {
    /// 总权益
    pub total_equity: Decimal,
    /// 现金余额
    pub cash_balance: Decimal,
    /// 冻结资金
    pub frozen: Decimal,
    /// 已用保证金
    pub margin_used: Decimal,
    /// 可用保证金
    pub margin_available: Decimal,
}
