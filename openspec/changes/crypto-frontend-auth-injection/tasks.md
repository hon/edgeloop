## 1. 新增 token 工具

- [ ] 1.1 新增 `src/apps/crypto/web/src/auth/token.ts`，复制 admin 应用的 token 管理模式（`localStorage` 存 JWT + `getToken` / `setToken` / `clearToken` / `authHeaders` / `isAuthenticated` / `getUserRole`）。
  - 验证：`grep -n "authHeaders" src/apps/crypto/web/src/auth/token.ts` 存在且返回 `{ Authorization: \`Bearer ${token}\` }`。

## 2. strategies-api.ts 注入鉴权头

- [ ] 2.1 修改 `src/apps/crypto/web/src/pages/strategies/strategies-api.ts`：导入 `authHeaders`，在 `fetchStrategies` / `createStrategy` / `fetchStrategy` / `updateStrategy` 四个 `fetch` 的 `headers` 中展开 `...authHeaders()`（POST/PUT 已有 `Content-Type`，合并即可）。
  - 验证：`grep -n "authHeaders" src/apps/crypto/web/src/pages/strategies/strategies-api.ts` 出现 4 次；`pnpm --filter @hon/edgeloop/crypto-ui typecheck` 通过。

## 3. pretrade-api.ts 注入鉴权头

- [ ] 3.1 修改 `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts`：导入 `authHeaders`，在 `fetchInstruments` / `fetchStrategies`（本文件内的策略下拉查询）/ `fetchTemplates` / `fetchTemplate` / `createTemplate` / `updateTemplate` / `deleteTemplate` / `fetchChecks` / `fetchCheck` / `createCheck` / `deleteCheck` / `updateCheck` 全部 `fetch` 调用中展开 `...authHeaders()`。
  - 验证：`grep -c "authHeaders" src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts` ≥ 12；`pnpm --filter @hon/edgeloop/crypto-ui typecheck` 通过。

## 4. 测试与收尾

- [ ] 4.1 运行 crypto-ui 全量测试，确认无回归：`pnpm --filter @hon/edgeloop/crypto-ui test`。
  - 验证：测试全绿（现有测试套件通过，无因 headers 改动引入的失败）。
- [ ] 4.2 占位符扫描：`grep -rnE "TODO|FIXME|XXX" src/apps/crypto/web/src/auth/`，确认无遗留 TODO。
- [ ] 4.3 文档同步：`src/apps/crypto/web/README.md` 的 API 层说明若提及 strategies/pretrade 调用，补一句"已携带 Bearer JWT（来自 `auth/token.ts`）"；无则跳过。
