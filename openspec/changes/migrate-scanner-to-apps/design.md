## Context

Strategy Runner 在 Phase 2.1 中实现了统一的策略运行时框架，包含 Indicator/Rule 分层计算和 one-shot 扫描模式。Scanner 当前在 `strategy-signal/scanner/` 层自己持有规则代码（`server/rules/` 下的 7 条规则）并直接执行。这违反了新的架构分层：Scanner 作为应用，应通过 Runner 的统一 API 消费规则能力。

## Goals / Non-Goals

**Goals:**
- Scanner 包从 `src/strategy-signal/scanner/` 迁移到 `apps/scanner/`
- Scanner 的扫描逻辑改为调用 Runner 的 `runOneShot()`
- `/api/rules` 端点改为返回 Runner 注册的规则元数据
- 删除 scanner 内的 `server/rules/` 目录
- 所有外部引用更新，HTTP API 保持向后兼容

**Non-Goals:**
- Scanner 前端（`apps/dashboard/web/`）不做功能性变更
- Scanner 的 SSE 流式推送保留（在 `runOneShot` 基础上包装流式逻辑）
- 不改变 Scanner 的 HTTP API 契约（`POST /scan`、`POST /api/scan-all`、`GET /api/rules`）
- 不做 Scanner 功能的增减——纯粹是架构迁移

## Decisions

### D1: Scanner 调用 Runner 的方式

**选择：HTTP 调用 `POST /api/one-shot`**

```
Scanner (apps/) ──HTTP──→ Strategy Runner (strategy-signal/)
   POST /scan                     POST /api/one-shot
```

**理由：**
- Scanner 和 Runner 是独立进程（不同端口），HTTP 是 Phase 2 的标准通信方式
- 与现有的 ai-orchestrator → scanner 通信模式一致
- 无需引入 gRPC（Phase 3 才升级）

**备选方案（未采用）：**
- 进程内 import：Scanner 和 Runner 不同进程，不可行
- gRPC：Phase 2 未就绪，过度设计

### D2: `/api/rules` 端点的实现

**选择：Scanner 新增一个 `/api/rules` 端点调用 Runner 获取规则列表**

Runner 需要暴露一个 `GET /api/rules` 端点返回注册的规则元数据（id, name, description）。Scanner 的 `/api/rules` 代理此端点。

**理由：**
- 规则注册的权威数据源是 Runner，Scanner 不应缓存一份
- API 契约变更时不需改 Scanner 代码

### D3: 规则文件删除范围

**选择：删除 `server/rules/` 整个目录**

包含：
- `server/rules/types.ts`（`ScanRule` 接口——Runner 中已有 `Rule` 接口）
- `server/rules/index.ts`（`ruleRegistry` → Runner 的 `ruleRegistry`）
- `server/rules/ta/`（7 个规则实现 → Runner 的 `indicators/ta/`）
- `server/rules/price-action/`（`breakout.ts` → 后续需迁移到 Runner）

**保留：**
- `server/scanner-metadata-routes.ts` 中的 `/api/rules` 端点逻辑改为代理 Runner

### D4: SSE 流式扫描的保持

Scanner 当前有 `performScanStreamed()` 函数实现 SSE 逐标的推送进度。迁移后：
- 内部先调 `runOneShot()` 获取全量结果
- 逐标的回放结果，模拟 SSE 进度推送
- 保持前端 API 契约不变

> 这是 Phase 2 的过渡方案。Phase 3 Runner 支持流式 one-shot 后，可直接透传。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| Runner 服务未启动时 Scanner 不可用 | Scanner 启动时检查 Runner 健康状态；Runner 不可用时 `/scan` 返回 503 |
| 一次 HTTP 调用替代本地函数调用，延迟增加 | Runner 和 Scanner 同机部署，HTTP 延迟 < 5ms；批量扫描场景延迟由 PgDataStore 查询主导 |
| `breakout` 规则（price-action）尚未迁移到 Runner | 暂保留 breakout 规则在 scanner 内作为临时 adapter，待后续任务迁移到 Runner |

## Migration Plan

1. 在 `apps/` 下创建 `scanner/` 目录
2. 移动源码文件（保留 git 历史：`git mv`）
3. 更新 `package.json` 依赖（添加 `@hon/edgeloop/strategy-runner` 依赖）
4. 重写 `scanner-service.ts`：`performScan()` 改为调 `runOneShot()`
5. 更新 `scanner-routes.ts` / `scanner-metadata-routes.ts`
6. 删除 `server/rules/` 目录
7. 更新 `server/index.ts` 启动逻辑
8. 更新 ai-orchestrator 等外部引用
9. 更新文档（architecture-overview、AGENTS、knowledge-layer、inventory）
10. 运行 Scanner 测试确认回归

**回滚策略：** 如果 Runner one-shot 有问题，Scanner 可以临时降级为保留一份规则代码的本地 fallback 模式。但这仅作为应急方案，应在 Runner 中修复问题后移除。
