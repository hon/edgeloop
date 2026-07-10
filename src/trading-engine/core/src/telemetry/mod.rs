//! 可观测性与追踪。
//!
//! 提供 Prometheus 指标注册、gRPC 拦截器、tracing 初始化。
//! 与 TypeScript 侧 `shared/telemetry` 各自独立实现。

pub mod http;
pub mod interceptor;
pub mod metrics;

pub use interceptor::MetricsLayer;
pub use metrics::MetricsRegistry;

use std::sync::Arc;

/// 初始化 tracing-subscriber。
///
/// * `json` — `true` 输出 JSON 格式（生产），`false` 输出 compact 格式（开发）
pub fn init_tracing(json: bool) {
    if json {
        tracing_subscriber::fmt()
            .json()
            .with_target(true)
            .init();
    } else {
        tracing_subscriber::fmt()
            .compact()
            .with_target(true)
            .init();
    }
}

/// 创建指标注册表并返回 Arc 共享引用。
pub fn create_metrics() -> Arc<MetricsRegistry> {
    Arc::new(MetricsRegistry::new())
}
