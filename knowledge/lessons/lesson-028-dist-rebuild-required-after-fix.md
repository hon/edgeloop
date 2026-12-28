---
topic: "build-deployment-sync"
gotcha: "代码修复合并到 main 后必须重建所有受影响包的 dist/；tsx 源码运行（orchestrator 入口）与 package main 加载编译产物（workspace 包入口）形成两套加载机制，单测通过 ≠ 实际环境修复生效——运行环境的 dist 是过期的源码快照。"
related_skills: ["cto-orchestrate"]
domain: "architecture"
lesson_number: 28
created: 2026-06-27
updated: 2026-06-27
---

# 修复合并到 main 后必须重建 workspace 包的 dist/，否则运行环境仍跑旧代码

## 上下文

2026-06-24，`fix-pytdx-batch-insert` 变更（新增 `chunkRows()` + 7 个 insert 方法分批写入）合并到 main，修复了 BUG-007（postgres.js 多行 INSERT 超过 PG 参数上限）。代码修复正确：

- `src/data-storage/sync-engine/src/sink/pg-writer.ts` 包含 `MAX_PG_PARAMS = 30000` + `chunkRows()` 工具
- 单测与集成测试全部通过（250 个测试）
- 根因 `MAX_PARAMETERS_EXCEEDED` 在生产环境未消失

2026-06-27 复盘发现生产环境仍在抛 `MAX_PARAMETERS_EXCEEDED`。`pnpm test` 通过、`pnpm typecheck` 通过，但实际同步仍报相同错误。

## 问题/现象

- 代码层修复正确（源码包含 `chunkRows`）
- 单测与集成测试全部通过
- 生产 orchestrator 启动时**仍抛出** `MAX_PARAMETERS_EXCEEDED`
- 错误堆栈指向 `pg-writer.ts` 中**没有** `chunkRows` 调用的旧版本代码

## 根因分析

### 双加载机制导致的"源码与运行环境不一致"

edgeloop 仓库中**消费 workspace 包的两种入口**使用了不同加载机制：

| 入口 | 加载方式 | 加载目标 |
|------|---------|---------|
| `src/ai-orchestrator/server/index.ts`（orchestrator 启动） | `tsx` 直接运行 `.ts` 源码 | 源码 |
| `src/data-storage/sync-engine` 作为 workspace 包被消费 | Node.js 按 `package.json` 的 `main` 字段加载 | `dist/index.cjs`（编译产物） |

具体路径：
- `src/data-storage/sync-engine/package.json` 的 `main: "./dist/index.js"`（`exports` 字段也指向 dist）
- `src/ai-orchestrator` 内部直接 `import { PgWriter } from '@hon/edgeloop/market-data-sync'`
- 消费的是**已发布的 dist**，而非 orchestrator 启动时的"tsx 看到的"源码

### 时间线

| 时刻 | 事件 |
|------|------|
| 2026-06-24 | `chunkRows` 代码合并到 main，单测全绿 |
| 2026-06-24 ~ 06-27 | orchestrator 用 `tsx` 启动，但 `import` workspace 包时**仍加载旧 dist**（旧 dist 不含 `chunkRows`） |
| 2026-06-27 | 增量同步运行到 1D 周期 → 5000 行 × 14 列 → PG 拒绝 → 报 `MAX_PARAMETERS_EXCEEDED` |
| 2026-06-27 | 复盘定位：源码正确，dist 过期 |
| 2026-06-27 | 执行 `pnpm --filter @hon/edgeloop/market-data-sync build` 重建 dist，重启 orchestrator → 修复生效 |

### 为什么单测通过但生产仍报错

`pnpm test` 在 sync-engine 包内执行时，Node.js 通过包内路径直接加载 `.ts` 源码（test runner 配置 + tsx loader 联动），绕过 `main` 字段。**测试加载的是源码，orchestrator 加载的是 dist**——这是两类完全不同的代码路径。

## 解决方案

### 立即修复

1. 重建受影响包：`pnpm --filter @hon/edgeloop/market-data-sync build`
2. 重启 orchestrator 进程，使其重新加载新 dist
3. 验证：触发一次 1D 增量同步，确认 `chunkRows` 路径生效

### 预防措施

1. **修复合并后强制重建 dist**：把"重建 dist"加入 `/openspec-archive-change` 流程或 `finishing-a-development-branch` skill 的合并后 checklist
2. **统一加载机制（架构演进方向）**：
   - 短期：消费 workspace 包时显式指向源码（如 `"main": "./src/index.ts"` + 全链路 tsx）；或使用 `"exports"` 区分 dev/prod
   - 长期：考虑所有包统一通过 tsx 运行（orchestrator-style），避免 dist 同步风险
3. **运行时校验**：在 orchestrator 启动时增加 sanity check——加载关键类后检查其源码 hash 与 dist build hash 是否一致，差异时报警
4. **CI 加固**：CI pipeline 在 PR 合并后自动 `pnpm -r build`，生成"已发布 dist"产物

## 经验教训

1. **"源码已修" ≠ "运行环境已修"**——任何经编译产物发布的代码路径，测试通过只证明"源码行为"，不证明"运行行为"
2. **双加载机制是高风险架构**——tsx 源码运行 vs package main 加载编译产物，违反了"加载路径单一"原则，迟早会出问题
3. **变更应"端到端"验证**——修复 BUG-007 时应包含"重建 dist + 重启进程 + 触发真实同步"三步验证，而非仅靠单测
4. **架构级问题不能仅靠流程约束**——最根本的解法是**消除双加载机制**，统一为"tsx 跑源码"或"统一构建产物"
5. **lesson-009 的同主题变种**——lesson-009 讲"worktree 合并后**前端**构建产物丢失"（dist-public/ 需重新 `vite build`）；本 lesson 讲"修复合并后**后端**构建产物未重建"（dist/ 需 `pnpm build`）。两者的根因都是"git 不追踪 dist，但运行环境依赖 dist"

## 验证

- 重建 dist 后，`pg-writer.ts` 的 dist 包含 `chunkRows` 调用
- 触发 PYTDX 1D 增量同步，无 `MAX_PARAMETERS_EXCEEDED` 错误
- 同步按预期分 3 批写入（5000 行 × 14 列 → 1667/1667/1666 × 14 ≈ 23338 参数/批）

## 关联

- [BUG-007](../bugs/pattern-index.md#bug-007postgres-js-多行-insert-超过-pg-参数上限) — 本次事件的原始 Bug；代码已修但 dist 过期
- [lesson-009](./lesson-009-worktree-merge-lost-changes.md) — 同主题变种：worktree 合并后**前端**构建产物丢失
- [lesson-013](./lesson-013-tsup-clean-deletes-non-ts-files.md) — tsup `clean: true` 误删非 TS 静态资源，是构建环节的相邻风险
- [lesson-026](./lesson-026-postgres-js-max-parameters-exceeded.md) — BUG-007 的代码层面根因
