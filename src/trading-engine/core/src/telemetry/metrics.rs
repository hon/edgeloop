use prometheus::{
    CounterVec, Gauge, HistogramVec, Opts, Registry, register_counter_vec_with_registry,
    register_gauge_with_registry, register_histogram_vec_with_registry,
};

/// Prometheus 指标注册。
///
/// ponytail: 当前只有 4 个核心指标，后续按需扩展。
pub struct MetricsRegistry {
    pub registry: Registry,
    /// gRPC 请求计数（method, status 标签）
    pub requests_total: CounterVec,
    /// gRPC 请求延迟（ms，method 标签）
    pub request_duration_ms: HistogramVec,
    /// 当前活跃请求数
    pub active_requests: Gauge,
    /// 订单状态计数（status 标签）
    pub orders_total: CounterVec,
}

impl MetricsRegistry {
    pub fn new() -> Self {
        let registry = Registry::new();

        let r = &registry;
        let requests_total = register_counter_vec_with_registry!(
            "trading_engine_requests_total",
            "Total gRPC requests",
            &["method", "status"],
            r
        )
        .expect("register requests_total");

        let request_duration_ms = register_histogram_vec_with_registry!(
            "trading_engine_request_duration_ms",
            "gRPC request latency in milliseconds",
            &["method"],
            r
        )
        .expect("register request_duration_ms");

        let active_requests = register_gauge_with_registry!(
            "trading_engine_active_requests",
            "Currently active gRPC requests",
            r
        )
        .expect("register active_requests");

        let orders_total = register_counter_vec_with_registry!(
            "trading_engine_orders_total",
            "Total orders by status",
            &["status"],
            r
        )
        .expect("register orders_total");

        Self {
            registry,
            requests_total,
            request_duration_ms,
            active_requests,
            orders_total,
        }
    }
}

// ---------------------------------------------------------------------------
// 单元测试
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    // 每个测试创建独立的 registry，避免 AlreadyReg 冲突
    fn test_registry() -> MetricsRegistry {
        MetricsRegistry::new()
    }

    #[test]
    fn counter_increment() {
        let reg = test_registry();
        reg.requests_total.with_label_values(&["TestMethod", "ok"]).inc();
        let gathered = reg.registry.gather();
        for m in &gathered {
            if m.get_name() == "trading_engine_requests_total" {
                for sample in m.get_metric() {
                    let labels: Vec<_> = sample.get_label().iter()
                        .map(|l| (l.get_name(), l.get_value()))
                        .collect();
                    if labels.contains(&("method", "TestMethod")) {
                        assert!(sample.get_counter().get_value() > 0.0);
                        return;
                    }
                }
            }
        }
        panic!("counter sample not found");
    }

    #[test]
    fn histogram_observe() {
        let reg = test_registry();
        reg.request_duration_ms.with_label_values(&["TestMethod"]).observe(42.0);
        // No panic = observation succeeded
    }

    #[test]
    fn gauge_increment_decrement() {
        let reg = test_registry();
        reg.active_requests.inc();
        reg.active_requests.inc();
        reg.active_requests.dec();
        let gathered = reg.registry.gather();
        for m in &gathered {
            if m.get_name() == "trading_engine_active_requests" {
                let val = m.get_metric()[0].get_gauge().get_value();
                assert_eq!(val, 1.0, "expected 1 after 2 inc + 1 dec");
                return;
            }
        }
        panic!("gauge sample not found");
    }

    #[test]
    fn orders_total_label() {
        let reg = test_registry();
        reg.orders_total.with_label_values(&["filled"]).inc_by(3.0);
        let gathered = reg.registry.gather();
        for m in &gathered {
            if m.get_name() == "trading_engine_orders_total" {
                let val = m.get_metric()[0].get_counter().get_value();
                assert_eq!(val, 3.0);
                return;
            }
        }
        panic!("orders_total sample not found");
    }
}
