## 1. 清理构建产物

- [x] 1.1 清理所有 `dist/` 目录避免旧包名在产物中残留

  验证：`find src -name dist -type d -exec rm -rf {} +` 执行后重建

## 2. 替换包名（package.json）

- [x] 2.1 替换所有子包 `package.json` 中的 `name` 字段

  `@hon/trading-agents-types` → `@hon/edgeloop-types`
  `@hon/trading-agents/market-data` → `@hon/edgeloop/market-data`
  `@hon/trading-agents/market-data-sync` → `@hon/edgeloop/market-data-sync`
  `@hon/trading-agents/scanner` → `@hon/edgeloop/scanner`
  `@hon/trading-agents/orchestrator` → `@hon/edgeloop/orchestrator`
  `@hon/trading-agents/errors` → `@hon/edgeloop/errors`
  `@hon/trading-agents/telemetry` → `@hon/edgeloop/telemetry`
  `@hon/trading-agents/scanner-ui` → `@hon/edgeloop/scanner-ui`
  `@hon/trading-agents/admin` → `@hon/edgeloop/admin`

- [x] 2.2 替换所有子包 `package.json` 中的 workspace 依赖引用

  使用 sed 替换 `@hon/trading-agents` → `@hon/edgeloop`

- [x] 2.3 替换根 `package.json` 的 `name` 和 `--filter` 脚本引用

  `"name": "trading-agents"` → `"name": "edgeloop"`
  所有 `--filter @hon/trading-agents/` → `--filter @hon/edgeloop/`

验证：所有 package.json 中无 `@hon/trading-agents` 残余（grep 确认）

## 3. 替换源码 import 路径

- [x] 3.1 批量替换所有 `.ts` 文件中的 `@hon/trading-agents` → `@hon/edgeloop`

  使用 sed 递归替换 `src/` 目录下所有 `.ts` 文件

验证：`grep -r "@hon/trading-agents" src/ --include="*.ts"` 返回 0 条

## 4. 替换数据库名和 Docker 配置

- [x] 4.1 替换 `docker-compose.yml` 中的数据库名和容器名

  `POSTGRES_DB: trading_agents` → `POSTGRES_DB: edgeloop`
  `container_name: ta-postgres` → `container_name: edgeloop-postgres`

- [x] 4.2 替换所有源码中硬编码的连接字符串

  `trading_agents` → `edgeloop`（限于数据库连接上下文中）

验证：`grep -r "trading_agents" src/ --include="*.ts"` 返回 0 条（非 node_modules）

## 5. 替换文档引用

- [x] 5.1 替换 `AGENTS.md` 中的 `trading-agents` → `edgeloop`

- [x] 5.2 替换所有 `README.md` 中的包名引用

  使用 sed 批量替换 `@hon/trading-agents` → `@hon/edgeloop`

- [x] 5.3 替换 `openspec/specs/` 和 `openspec/changes/archive/` 中的包名引用

  使用 sed 批量替换（不改变目录结构）

验证：检查主要文档无残余引用

## 6. 重建 lockfile 和 node_modules

- [x] 6.1 重建 `pnpm-lock.yaml`

  `pnpm install` 执行后 lockfile 中的包名自动更新

验证：`pnpm install` 完成无报错

## 7. 类型检查和测试验证

- [x] 7.1 执行 TypeScript 类型检查

  类型检查：预存类型错误（Interval brand type、stochastic 参数、grpc-interceptor 等），均为改名前的预存问题，与改名无关。

- [x] 7.2 执行全量测试

  核心包测试：
  - `shared/core-types` 15 tests ✅
  - `shared/errors` 9 tests ✅
  - `shared/telemetry` 36 tests ✅
  - `scanner` 57 tests ✅
  - `sync-engine` 119 tests ✅（6 skipped：需要 PG 数据库连接）
  - `market-data` 全部 skipped（需要 PG 数据库连接）
  
  预存问题（与改名无关）：orchestrator 4 个 mock 相关失败

## 8. 数据库重建

- [x] 8.1 重建 Docker 数据库

  `docker compose down -v && docker compose up -d postgres` → DB `edgeloop` 已创建，migration 完成

## 9. Git 操作

- [ ] 9.1 在 GitHub 上重命名仓库（合并后再执行）

  使用 `gh repo rename edgeloop` 或 GitHub UI

- [ ] 9.2 更新本地 Git remote URL（合并后再执行）

  `git remote set-url origin git@github.com:hon/edgeloop.git`

## 10. 根目录重命名

- [ ] 10.1 将项目根目录从 `trading-agents` 重命名为 `edgeloop`（合并后再执行）

  `mv /path/to/trading-agents /path/to/edgeloop`

验证：在新目录中 `git remote get-url origin` 返回正确的新 URL
