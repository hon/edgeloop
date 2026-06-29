## Context

`src/apps/dashboard/` 是最初的统一多市场扫描前端 SPA，通过 SSE 调用 `/api/scan-all/stream` 执行全市场扫描。Phase 3 重构后将扫描界面拆分到各市场 app：
- `src/apps/a-shares/web/ScannerPage.tsx` — A 股扫描页面
- `src/apps/crypto/web/ScannerPage.tsx` — Crypto 扫描页面
- `src/services/scanner/` — 后端扫描服务保持通用

Dashboard 已无活跃使用者，其包名 `@hon/edgeloop/scanner-ui` 在 workspace 中仅被自身引用。

## Goals / Non-Goals

**Goals:**
- 删除 `src/apps/dashboard/` 全部源码、测试、构建产物
- 清理 pnpm-workspace、AGENTS.md、openspec/config.yaml、knowledge/INDEX.md 中对该目录的引用
- 确保无残留 import 或引用导致构建/运行时错误

**Non-Goals:**
- 不修改后端扫描服务（`src/services/scanner/`）
- 不修改各市场 app 的前端代码
- 不修改已归档的 change 文档（历史记录不变）

## Decisions

| # | 决策 | 选择 | 理由 |
|---|------|------|------|
| 1 | spec 文件处理 | 不删除 `openspec/specs/` 中已有的 `apps--dashboard--error-retry/spec.md` | 该 spec 定义的错误重试模式仍被其他 app 使用；路径映射 `config.yaml:10` 仅删除映射条目 |
| 2 | 删除方式 | `git rm -rf` | 一次性提交，保留完整删除历史；无需分步迁移 |
| 3 | 锁文件 | `pnpm-lock.yaml` 中的 dashboard 条目在 `pnpm install` 后自动清理 | 更新 workspace 后只需重新安装即可同步 |

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 有未发现的 import 链引用 dashboard | `grep -rn 'scanner-ui' src/ apps/` 确认无外部引用 |
| 删除后 `pnpm install` 报孤儿依赖 | `pnpm install` 后检查无报错即可 |
| knowledge/INDEX.md 同步遗漏 | 删除后 `grep 'apps/dashboard' knowledge/` 确认无残留 |
