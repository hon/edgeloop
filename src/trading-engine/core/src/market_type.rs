use serde::{Deserialize, Serialize};
use std::fmt;

/// 市场类型。
///
/// 配置驱动路由的依据——`services/live-trading` 据此加载不同的业务规则模块。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MarketType {
    /// 数字货币（7×24 交易，永续/交割合约）
    Crypto,
    /// A 股（有休市有午休，T+1，融券受限）
    AStock,
    /// 外汇（24h 分时段，保证金交易，隔夜利息）
    Forex,
    /// 期货（国内/国际，交割日制度）
    Futures,
}

impl fmt::Display for MarketType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            MarketType::Crypto => write!(f, "Crypto"),
            MarketType::AStock => write!(f, "AStock"),
            MarketType::Forex => write!(f, "Forex"),
            MarketType::Futures => write!(f, "Futures"),
        }
    }
}
