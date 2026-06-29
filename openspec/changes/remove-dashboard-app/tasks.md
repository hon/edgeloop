## 1. 删除目录 + 更新引用

- [ ] 1.1 删除 `src/apps/dashboard/` 目录（`git rm -rf src/apps/dashboard/`）
- [ ] 1.2 更新 `pnpm-workspace.yaml` — 移除 `- src/apps/dashboard/web`
- [ ] 1.3 更新 `AGENTS.md` — 移除第 62 行的 `src/apps/dashboard/web/` 示例和第 70 行的 `apps--dashboard--{name}` 前缀规约
- [ ] 1.4 更新 `openspec/config.yaml` — 移除第 10 行的 `apps--dashboard--scanner-ui` 映射
- [ ] 1.5 更新 `knowledge/INDEX.md` — 移除第 275 行的 Dashboard 应用条目
- [ ] 1.6 重新安装依赖并验证：`pnpm install && pnpm --filter @hon/edgeloop/scanner-ui... test 2>&1 | grep "No projects"`（预期 dashboard 不再存在）

## 2. 验证无残留引用

- [ ] 2.1 确认 `grep -rn "apps/dashboard" src/ --include="*.ts" --include="*.tsx"` 无输出
- [ ] 2.2 确认 `pnpm install` 不报错
