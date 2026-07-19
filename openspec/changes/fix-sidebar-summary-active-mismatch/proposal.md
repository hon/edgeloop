## Why

进入 `/summary/templates`（模版列表）时，侧边栏「总结列表」反而高亮。根因：`Sidebar.isActive(path)` 用 `location.pathname.startsWith(path)` 做匹配，`/summary/templates` 以 `/summary` 开头，导致 path=`/summary`（总结列表）与 path=`/summary/templates`（模版列表）同时判定为 active。两个子项都拿到 `active` class，视觉上「总结列表」错误高亮。

## What Changes

- `Sidebar.isActive` 改为**段边界匹配**：`pathname === path || pathname.startsWith(path + '/')`。`/summary` 匹配 `/summary`、`/summary/create`、`/summary/:id/edit`，但不匹配 `/summary/templates`。
- 新增回归测试：验证 `/summary/templates` 时仅「模版列表」active、「总结列表」非 active；`/summary` 时仅「总结列表」active。

## Capabilities

### Modified Capabilities
- _(无 spec 文本变更；此为导航高亮行为修复)_

## Impact

- 代码：`src/apps/crypto/web/src/components/Sidebar.tsx`（isActive 函数）
- 测试：`src/apps/crypto/web/src/components/Sidebar.test.tsx` 新增用例
- 风险：低。仅影响导航高亮判定，纯前端展示逻辑。
