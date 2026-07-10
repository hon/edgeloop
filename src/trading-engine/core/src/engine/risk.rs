/// 风控检查链。
///
/// TODO: Phase 2.3d 实现 RiskChain + 内置风控规则。
///
/// ponytail: 当前仅 trait 占位，完整实现在 Phase 2.3d。
use async_trait::async_trait;

/// 风控规则 trait。
#[async_trait]
pub trait RiskRule: Send + Sync {
    fn name(&self) -> &str;
    async fn check(&self, _order: &()) -> Result<(), crate::Error>;
}

/// 风控检查链（骨架）。
pub struct RiskChain;

impl RiskChain {
    pub fn new() -> Self {
        Self
    }
}

impl Default for RiskChain {
    fn default() -> Self {
        Self::new()
    }
}
