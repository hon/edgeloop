## Context

项目 "trading-agents" 更名为 "edgeloop"，涉及 6 个层面的字符串替换，共约 121 个文件。当前为单人开发初期阶段，无团队协作，Git 远程和数据库均可直接操作。

## Goals / Non-Goals

**Goals:**
- 将所有 `trading-agents` 字符串（各形态）全局替换为 `edgeloop`
- 保持所有功能、接口、行为完全不变
- 替换后 typecheck + 全量测试通过

**Non-Goals:**
- 不改项目架构、接口契约、运行时行为
- 不改 AGENTS.md 中的目录命名规范（如 `market-data-{source}-plugin` 命名模式不变）
- 不改 `.env` 中的 API Key / Secret（无 `trading-agents` 引用）

## Decisions

### D1. 分阶段替换策略

按依赖链从底层到上层依次替换，而非一次性全局替换：

1. **底层包名**（`shared/core-types`, `shared/errors`, `shared/telemetry`）→ 先改
2. **中间层包名**（`market-interface/data`, `data-storage/sync-engine`）→ 次之
3. **上层包名**（`strategy-signal/scanner`, `ai-orchestrator/server`）→ 再次
4. **应用层**（`apps/dashboard/web`, `apps/admin/web`）→ 最后
5. **项目根**（根 package.json, docker-compose, AGENTS.md, openspec 文档）→ 收尾

### D2. 替换工具选择

使用 `sed` 批处理进行自动化替换，对特定场景人工确认：
- **包名引用**（`@hon/trading-agents/`）→ sed 批量替换，验证通过后提交
- **数据库名**（`trading_agents`）→ sed 批量替换 + 手动确认 docker-compose 连接串
- **文档引用**（`@hon/trading-agents` 等）→ sed 批量替换，保留 openspec 归档目录结构

**不替换**的匹配：
- `.git/` 目录中的内容（git object hash 不涉及字符串）
- `node_modules/`（通过 pnpm install 重建）
- `pnpm-lock.yaml`（通过 pnpm install 重建）

### D3. 数据库处理

- `docker-compose.yml` 中 `POSTGRES_DB: trading_agents` → `POSTGRES_DB: edgeloop`
- `container_name: ta-postgres` → `container_name: edgeloop-postgres`
- 源码中硬编码的连接字符串 `postgres://ta:ta_dev@localhost:5432/trading_agents` → `.../edgeloop`
- 由于是开发环境数据库，通过 `docker compose down -v && docker compose up -d` 重建

### D4. Git 远程仓库名

GitHub 仓库 `hon/trading-agents` → `hon/edgeloop`
- 使用 `gh repo rename edgeloop` 或 GitHub UI 操作
- 在本地替换 remote URL：`git remote set-url origin git@github.com:hon/edgeloop.git`
- 仓库改名后历史 commits 保持完整

### D5. 根目录名

项目根目录 `trading-agents/` → `edgeloop/`
- 使用 `mv` 重命名
- 重命名后需更新 IDE/编辑器中打开的项目路径
- 确保 `.worktrees/` 中的 worktree 路径不依赖绝对路径

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| sed 全局替换遗漏某处引用 | typecheck + 全量测试双重验证；对 pnpm-lock.yaml 重建而非替换 |
| pnpm workspace 解析失败 | 手动验证 `pnpm-workspace.yaml` 中的 glob 模式（不包含包名，无影响） |
| `dist/` 产物中遗留旧包名引用 | 清理所有 `dist/` 目录后重新构建 |
| Database 连接串替换后连错库 | 统一替换为 `edgeloop`，docker compose down -v 重建 |
| `pnpm-lock.yaml` 重建后 diff 过大 | 接受，这是正常的包管理器行为 |
| `.understand-anything/` 缓存包含旧名 | 可忽略（缓存可重建），或手动清理缓存文件 |
| pnpm workspace `--filter` 参数含旧包名 | package.json 的 `name` 字段修改后，scripts 中的 `--filter` 同步更新 |
