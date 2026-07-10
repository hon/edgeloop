## 1. 依赖与基础设施

- [ ] 1.1 在 workspace Cargo.toml 新增 `prometheus = { version = "0.13", features = ["process"] }` 依赖
- [ ] 1.2 在 trading-engine-core/Cargo.toml 新增 `prometheus` workspace 依赖

## 2. telemetry 模块实现

- [ ] 2.1 重写 `telemetry/mod.rs`：`MetricsRegistry` 初始化 + `init_tracing()` 集中初始化函数
- [ ] 2.2 创建 `telemetry/metrics.rs`：全局指标注册（请求计数 counter、延迟直方图、活跃请求 gauge）
- [ ] 2.3 创建 `telemetry/interceptor.rs`：tonic Tower layer，注入 tracing span + 指标记录
- [ ] 2.4 创建 `telemetry/http.rs`：tokio TCP `/metrics` HTTP 端点，返回 Prometheus 文本格式

## 3. 关键路径埋点

- [ ] 3.1 `OrderManager::execute_order()` 添加 `#[instrument]` span（symbol, side, order_type 字段）
- [ ] 3.2 `RiskChain::pre_check()` 添加 `#[instrument]` span（rule count）
- [ ] 3.3 gRPC handler 中 `execute_order` / `get_order` 等添加 info 日志（已实现，确认完整）

## 4. server 入口集成

- [ ] 4.1 修改 `bin/server.rs`：启动时初始化 tracing + metrics + 启动 metrics HTTP server（tokio::spawn）
- [ ] 4.2 修改 `bin/server.rs`：tonic Server::builder 添加 Tower layer（metrics + tracing 拦截器）
- [ ] 4.3 添加 `--metrics-port` CLI arg（默认 50052）

## 5. 测试与验证

- [ ] 5.1 单元测试：metrics 注册 + 计数器/直方图操作正确
- [ ] 5.2 单元测试：interceptor 的 span 注入
- [ ] 5.3 `cargo build` + `cargo test` 全部通过
