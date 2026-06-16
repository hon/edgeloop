---
tags: [orchestrator, architecture, http, grpc, phase-planning, security, review]
related: [src/ai-orchestrator/server/, src/shared/errors/, openspec/specs/global/ai-orchestrator-foundation.md]
date: 2026-06-14
importance: high
domain: [编排与AI]
---

# Phase 2.2 编排层基础设施建设经验

## 上下文

实施 Phase 2.2（编排层骨架 + 共享基础设施）前，架构文档描述编排层"通过 gRPC 调用下游工具"。实施时发现：
- Scanner 已是稳定的 HTTP 服务，强上 gRPC 需改造已稳定模块
- Phase 2.2 与 Phase 2.1（Agent Engine）无依赖关系，可交换执行顺序

## 决策

### 1. 交换 Phase 2.1 和 2.2 执行顺序

Phase 2.2（编排层骨架）不依赖 Phase 2.1（Agent Engine），其前置条件是"下游工具接口定义完成"而非"Agent Engine 完成"。交换后编排层骨架先行，可尽早建立接口契约。

**教训**：不要默认假设架构文档中的阶段顺序是严格依赖关系。执行前分析各阶段的实际依赖，可以并行或交换顺序的应主动调整。

### 2. 选择 HTTP Client 而非 gRPC

选择方式 B（HTTP Client）而非方案 A（gRPC 改造）或方案 C（抽取公共包）：

| 方案 | 成本 | 风险 |
|------|------|------|
| A: gRPC 改造 Scanner | 需修改已稳定模块 | 回归风险 |
| B: HTTP Client（采用） | 零侵入，新模块 | 低 |
| C: 抽取公共包 | 重构 Scanner | 中 |

**教训**：接口契约（proto 文件）先行而传输层后上的策略切实可行。proto 文件定义了合同，HTTP/memory 在 Phase 2 实施，Phase 3 再升级到 gRPC。

### 3. 安全扫描覆盖的 CRITICAL 项处理

安全扫描标注 engine 路由缺少认证为 CRITICAL（交易路由）。虽然 Phase 2 是 stub（mock 数据），但仍需添加认证：

- 添加 `requireAuth` preHandler 中间件
- API Key 通过 `X-API-Key` header 传入
- 开发模式（`ORCHESTRATOR_API_KEY` 未设置）跳过认证
- 生产环境必须设置环境变量

**教训**：即使 stub 实现不需要认证，交易相关的 API 端点也必须有认证逻辑。安全扫描的 CRITICAL 标注是合理的。

### 4. 代码审查发现的关键错误

代码审查发现了实际运行中会出现的路径错误：

- **ecosystem.config.js**：`cwd: './apps/orchestrator'` — 项目使用 `src/ai-orchestrator/server/` 目录结构而非 `apps/`
- **README 构造函数签名**：示例代码 `new AppError({ code: 40003 })` 与实际签名 `AppError(code: number, message?, details?)` 不匹配

**教训**：代码审查不可跳过。即使"看起来简单"的修改（PM2 配置、README 示例），实际错误会导致服务无法启动或开发者困惑。

## 根因分析

架构文档与实现之间的偏差来自：
1. 架构文档在 Phase 1（基础设施）阶段编写，当时 Scanner 已有 HTTP 接口，但未预期到编排层与 Scanner 的关系
2. 安全规范在 Phase 2 阶段才引入，早先的架构文档未覆盖 auth 要求

## 结论/方案

- **proto 做契约，传输层按 Phase 适配**：Phase 2 用 HTTP/memory，Phase 3 升级 gRPC
- **delta specs 归档前必须同步到主 specs**：归档步骤强制检查并提示同步，确保主 specs 目录永远反映最新设计
- **安全扫描在归档前强制运行**：发现 CRITICAL 必须修复才能继续

## 相关参考

- [编排层基础设施设计文档](../../openspec/changes/archive/2026-06-14-ai-orchestrator-foundation/design.md)
- [编排层服务器规范](../../openspec/specs/ai-orchestrator--server/spec.md)
- [统一错误码规范](../../openspec/specs/shared--errors/spec.md)
- [安全扫描器 skill](../../.opencode/skills/security-scanner/SKILL.md)
- [代码审查 skill](../../.opencode/skills/code-reviewer/SKILL.md)
