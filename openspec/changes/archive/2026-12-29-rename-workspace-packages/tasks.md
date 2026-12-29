# Tasks

## 1. 包名与包清单

- [x] 1.1 将 17 个 workspace 子包 `package.json` 的 `name` 从 `@hon/edgeloop/<name>` 改为 `@hon/edgeloop-<name>`（`@hon/edgeloop-types` 保持不变），验证：扫描 `src/**/package.json`（排除 `node_modules`、`dist`）时每个 `name` 匹配 `^@[a-z0-9-]+/[a-z0-9-]+$` 且无 `@hon/edgeloop/`
- [x] 1.2 更新所有子包 `package.json` 的 `dependencies`/`devDependencies` 内部引用键为新包名，验证：`grep -rn '"@hon/edgeloop/' src --include='package.json' --exclude-dir=node_modules` 返回 0 条
- [x] 1.3 更新根 `package.json` 的 `--filter` 脚本为新包名（并将 `scanner:build` 修正为 `@hon/edgeloop-service-scanner`），验证：每个 `--filter` 目标都能在子包 `name` 中找到

## 2. 源码与工具配置

- [x] 2.1 替换 `src/`、`scripts/`、`ecosystem.config.js` 中的旧包名引用（import、`vi.mock`、注释说明），验证：`grep -rn '@hon/edgeloop/' src scripts ecosystem.config.js --exclude-dir=node_modules --exclude-dir=dist` 返回 0 条
- [x] 2.2 更新 Vite/Vitest 配置中的 alias key 为新包名（crypto/a-shares/admin web、crypto server、orchestrator、trading），并在 orchestrator vitest 新增 `@hon/edgeloop-errors` 源码 alias，验证：`grep -rn '@hon/edgeloop/' src --include='vite.config.ts' --include='vitest.config.ts' --exclude-dir=node_modules` 返回 0 条且现有前端测试配置可加载
- [x] 2.3 执行 `pnpm install` 重新生成 `pnpm-lock.yaml` 与 `node_modules` 链接布局，验证：`pnpm install --frozen-lockfile` 退出码为 0，且 `src/ai-orchestrator/server/node_modules/@hon/` 下不存在 `edgeloop/` 嵌套目录

## 3. 活跃文档与 spec 同步

- [x] 3.1 更新活跃文档中的旧包名引用（`AGENTS.md`、`DESIGN.md`、各包 README、`knowledge/INDEX.md` 等），验证：对这些文件执行 `grep -n '@hon/edgeloop/'` 无旧引用（历史 `docs/superpowers/` 与归档 change 不改写）
- [x] 3.2 更新 `openspec/specs/` 非归档文件中的旧包名引用，验证：`grep -rn '@hon/edgeloop/' openspec/specs --include='*.md' | grep -v '/.archived/'` 返回 0 条

## 4. 解析与回归验证

- [x] 4.1 验证 Node ESM 解析：在 `src/ai-orchestrator/server` 执行 `node --input-type=module -e "import('@hon/edgeloop-errors').then(()=>console.log('ok'))"`，输出 `ok` 且无 `ERR_UNSUPPORTED_DIR_IMPORT`
- [x] 4.2 验证 orchestrator 测试加载不再报 `Cannot find package '@hon/edgeloop/errors'`：在 `src/ai-orchestrator/server` 运行 `pnpm exec vitest run src/routes/admin.e2e.test.ts`，测试文件成功加载并运行（既有断言结果如实记录；`admin.test.ts` 的既有健康检查断言失败与 `market-data-sync` DTS 缺失属范围外）
- [x] 4.3 运行受影响包构建与测试：`pnpm --filter @hon/edgeloop-service-trading test`、`pnpm --filter @hon/edgeloop-shared-auth test`、各前端包 `vitest run`（或 `pnpm -r --no-bail test` 并记录仅剩范围外既有失败），验证无新增包解析失败
- [x] 4.4 运行 `openspec validate rename-workspace-packages --strict` 与 `openspec validate --specs`，验证通过

## Workflow follow-up

- 通过审查链（arch-guardian → security-scanner → code-reviewer → knowledge-curator）后归档 change。
