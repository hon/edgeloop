//! 订单生命周期管理。
//!
//! TODO: Phase 2.3e 实现 OrderManager 核心编排逻辑。
//! TODO: Phase 2.3d 实现 RiskChain 风控检查链。

pub mod risk;

/// 订单管理器（骨架）。
///
/// ponytail: 当前仅结构体占位，方法签名遵循 broker-gateway-architecture.md 设计。
/// 完整实现在 Phase 2.3e 实施。
pub struct OrderManager;

impl OrderManager {
    pub fn new() -> Self {
        Self
    }
}

impl Default for OrderManager {
    fn default() -> Self {
        Self::new()
    }
}
