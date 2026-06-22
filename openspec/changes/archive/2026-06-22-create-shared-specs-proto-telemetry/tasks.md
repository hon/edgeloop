## 1. 创建 shared--proto spec

- [x] 1.1 将 `specs/shared--proto/spec.md` 复制到 `openspec/specs/shared--proto/spec.md`
- [x] 1.2 确认 proto spec 包含：TradingEngine 服务、Scanner 服务、契约优先架构、消息类型清单、命名约定

## 2. 创建 shared--telemetry spec

- [x] 2.1 将 `specs/shared--telemetry/spec.md` 复制到 `openspec/specs/shared--telemetry/spec.md`
- [x] 2.2 确认 telemetry spec 包含：初始化、追踪上下文、Trace ID 工具、HTTP 指标、Fastify 插件、gRPC 拦截器、公共 API 面

## 3. 更新知识层引用

- [x] 3.1 更新 `knowledge/INDEX.md`：在 shared 领域条目的「核心 Specs」小节追加 `shared--proto` 和 `shared--telemetry` 引用

## 4. 验证

- [x] 4.1 确认两个新 spec 文件存在于 `openspec/specs/shared--proto/spec.md` 和 `openspec/specs/shared--telemetry/spec.md`
- [x] 4.2 运行 `openspec list --specs` 确认两个新 spec 已被识别
- [x] 4.3 确认无残留的旧引用问题
