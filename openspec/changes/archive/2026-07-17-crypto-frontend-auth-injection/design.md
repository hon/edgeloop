## Context

`trading-authz-extension` 让 `services/trading` 的 `strategies` / `pretrade` 路由强制 `requireAuth`。crypto 前端此前无鉴权概念：所有 `fetch` 裸调，不带 `Authorization` 头。admin 应用已建立成熟的 token 管理模式（`src/apps/admin/web/src/auth/token.ts`：localStorage 存 JWT、`authHeaders()` 注入头、无 token 返回空对象），且 `api/sync.ts` 通过 `request()` 封装统一展开 `authHeaders()`。

crypto 前端当前无登录页、无 token 来源；dev 模式下后端 `requireAuth` 会自动注入 `DEFAULT_USER_ID` 放行，因此本变更在 dev 下零行为变化。

## Goals / Non-Goals

**Goals:**
- crypto 前端对 `strategies` / `pretrade` 的所有请求携带 `Authorization: Bearer <token>`。
- 复用 admin 已验证的 token 工具模式，保持跨应用一致性。
- dev 兼容模式（无 token）行为不变。

**Non-Goals:**
- 不实现 crypto 登录页 / 登录流程（token 来源属独立议题）。
- 不重构 admin 的 token 工具到 shared 层（跨应用抽取属更大重构，超出本次范围）。
- 不改动后端（后端契约已由 `trading-authz-extension` 落地）。

## Decisions

**D1：在 crypto web 内新增本地 `auth/token.ts`，而非抽取到 shared-auth。**
- 理由：admin 的 token 工具是纯前端模块，shared-auth 当前仅含后端代码（middleware/jwt），无前端导出。抽到 shared 需新增前端构建产物 + 改 admin 引用，范围膨胀。ponytail 原则下，复制一个 67 行的工具（与 admin 完全同构）是最小正确解。
- 备选：抽取 `shared/web-auth` 供两 app 复用 —— 更 DRY 但需动 admin，本期不做。

**D2：`authHeaders()` 直接展开进每个 `fetch` 的 `headers`，与 admin 的 `request()` 封装同构。**
- 理由：`strategies-api.ts` / `pretrade-api.ts` 已有多个独立 `fetch` 调用（非统一封装），逐处展开 `...authHeaders()` 改动最小、可读性直接，不必新增大包裹函数。

**D3：无 token 时 `authHeaders()` 返回 `{}`，不抛错、不强跳登录。**
- 理由：dev 兼容模式 + 尚未做登录页，静默放行；401 由后端在生产下返回，届时由登录页议题处理跳转。

## Risks / Trade-offs

- [Risk] 生产环境 crypto 前端无登录页，用户无 token → 请求 401。 → 缓解：本变更只修"携带 token"，登录页已在 `trading-authz-extension` 备注 6.1 登记为后续独立议题；dev 不受影响。
- [Risk] 与 admin 的 token 工具两份副本，未来改逻辑需同步两处。 → 缓解：逻辑极简（localStorage + Bearer 头），漂移风险低；若后续做登录页可一并抽取 shared。

## Migration Plan

- 仅前端代码改动，无数据库 / 后端迁移。
- 部署：随 crypto-ui 构建发布即可。
- 回滚：revert 前端 PR，后端无变化。

## Open Questions

- crypto 前端的登录入口与 token 获取方式（独立议题，不在本变更）。
