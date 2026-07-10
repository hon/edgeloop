## 1. 依赖管理

- [ ] 1.1 在 `Cargo.toml`（workspace）新增 `reqwest`、`hmac`、`sha2`、`base64`、`wiremock` 依赖
- [ ] 1.2 在 `src/trading-engine/core/Cargo.toml` 引用 workspace 依赖

## 2. OkxAuth 签名模块

- [ ] 2.1 实现 `OkxAuth::new(api_key, secret_key, passphrase)` — 存储凭证
- [ ] 2.2 实现 `OkxAuth::sign(method, path, body, timestamp) -> String` — HMAC-SHA256 签名
- [ ] 2.3 实现 `OkxAuth::headers(method, path, body) -> HeaderMap` — 生成 4 个认证头
- [ ] 2.4 **RED**: 编写 `OkxAuth::sign()` 测试（已知向量验证）
- [ ] 2.5 **GREEN**: 实现签名，验证测试通过

## 3. OkxBroker 核心结构

- [ ] 3.1 实现 `OkxBrokerConfig` 结构体（api_key/secret_key/passphrase/base_url/symbols）
- [ ] 3.2 实现 `OkxBroker` 结构体（持有 config + reqwest::Client + auth）
- [ ] 3.3 实现 `connect()` — 验证凭据有效性（调用 get_account 检查）
- [ ] 3.4 实现 `exchange()` / `market_type()` / `capabilities()`

## 4. OkxBroker — 下单与撤单

- [ ] 4.1 实现 `create_order()` — OKX 参数映射 + POST /api/v5/trade/order + 响应解析
- [ ] 4.2 实现 `cancel_order()` — POST /api/v5/trade/cancel-order
- [ ] 4.3 实现订单类型映射（OrderType ↔ OKX ordType）
- [ ] 4.4 **RED**: 编写 `create_order` / `cancel_order` 测试（wiremock）
- [ ] 4.5 **GREEN**: 实现，测试通过

## 5. OkxBroker — 查询

- [ ] 5.1 实现 `get_order()` — GET /api/v5/trade/order
- [ ] 5.2 实现 `get_orders()` — 遍历调用 get_order（批量查询）
- [ ] 5.3 实现 `get_positions()` — GET /api/v5/account/positions
- [ ] 5.4 实现 `get_account()` — GET /api/v5/account/balance
- [ ] 5.5 **RED**: 编写查询方法测试（wiremock）
- [ ] 5.6 **GREEN**: 实现，测试通过

## 6. 工厂注册与集成

- [ ] 6.1 实现 `create_okx_broker(config)` 工厂函数
- [ ] 6.2 在 `broker/mod.rs` 导出 `pub mod okx;`
- [ ] 6.3 在 `server.rs` 启动流程中注册 okx 工厂到 BrokerRegistry
- [ ] 6.4 `cargo test -p trading-engine-core` 全量通过

## 7. 审查与归档

- [ ] 7.1 架构守护（arch-guardian）— 依赖边界 + 文档同步
- [ ] 7.2 安全扫描（security-scanner）— API Key 安全使用检查
- [ ] 7.3 代码审查（code-reviewer）— 7 维审查
- [ ] 7.4 知识维护（knowledge-curator）— README + 索引更新
- [ ] 7.5 合并 + 归档
