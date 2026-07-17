## Why

`trading-authz-extension` 变更已将 `services/trading` 的 `strategies` / `pretrade` 路由接入 `requireAuth`（Bearer JWT 鉴权）。但 crypto 前端（`src/apps/crypto/web`）的 `strategies-api.ts` / `pretrade-api.ts` 仍直接 `fetch` 不带 `Authorization` 头——生产环境（JWT_SECRET 已设）下这些请求会返回 401，策略与盘前检查页面无法工作。dev 兼容模式（JWT_SECRET 未设）仍能自动放行，故当前仅生产受损。

## What Changes

- 新增 `src/apps/crypto/web/src/auth/token.ts`：复用 admin 应用已验证的 token 管理模式（`localStorage` 存 JWT + `authHeaders()` 返回 `Authorization: Bearer <token>`，无 token 时返回空对象，dev 兼容模式不受影响）。
- `strategies-api.ts` / `pretrade-api.ts` 的所有 `fetch` 调用统一携带 `authHeaders()`。
- 不新增登录页（token 获取来源属独立议题，见下方 Impact）；登录/鉴权 UI 后续单独处理。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

（无 —— 本变更仅改前端请求头注入，不改变任何 spec 级行为契约；后端鉴权契约已由 `trading-authz-extension` 定义）

## Impact

- 受影响代码：`src/apps/crypto/web/src/pages/strategies/strategies-api.ts`、`src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts`、新增 `src/apps/crypto/web/src/auth/token.ts`。
- API：`GET/POST/PUT/DELETE /api/strategies`、`/api/pretrade/*` 前端调用现在带 `Authorization` 头；dev 模式下无 token 时行为不变（后端自动注入 DEFAULT_USER_ID）。
- 依赖：无新增依赖，复用浏览器 `localStorage` + `fetch`（与 admin 应用完全一致）。
- 待办（范围外）：crypto 前端尚无登录页，生产环境 token 需由登录流程写入 `localStorage`。本变更只解决"请求携带 token"，不解决"token 从哪来"——该议题在 `trading-authz-extension` change 备注 6.1 已记录，需后续单独处理。
