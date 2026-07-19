## Why

用户要求将侧边导航栏中的「扫描器」移动到「首页」下方。当前顺序为：首页 → 策略管理 → 盘前检查 → 扫描器 → 交易记录 → 总结复盘。目标顺序：首页 → 扫描器 → 策略管理 → 盘前检查 → 交易记录 → 总结复盘。

## What Changes

- `Sidebar.navItems` 数组：将「扫描器」项从当前位置移至「首页」之后（数组第二项）。

## Capabilities

### Modified Capabilities
- _(无 spec 文本变更；纯导航项顺序调整)_

## Impact

- 代码：`src/apps/crypto/web/src/components/Sidebar.tsx`（navItems 数组顺序）
- 测试：`src/apps/crypto/web/src/components/Sidebar.test.tsx` 中涉及顺序的断言（如有）需同步
- 风险：极低。仅调整数组顺序，不改变任何路由/行为。
