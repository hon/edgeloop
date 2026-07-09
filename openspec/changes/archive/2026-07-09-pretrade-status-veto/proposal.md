## Why

盘前检查表单的 status 计算缺少否决权（veto）支持。当情绪稳定度等关键项触及负面值时，应当直接覆盖阈值评分结果，标记为 error 状态。同时 status 保存过于简化（仅存 `passed/failed/pending` 字符串），丢失了 rank 和 text 等展示信息。

## What Changes

- **状态计算增加 veto 检查**：遍历 items 中带 `veto.trigger_values` 的项，若回答分值匹配触发值，直接返回 `{ type: 'error', text: '{item.title}未通过', rank: 'C' }`
- **保存完整 status 对象**：保存时同时写入 `status`（类型字符串）和 `status_meta`（JSONB 含 type/rank/text）
- **去掉 pending 逻辑**：后端 VALID_STATUS 去掉 pending，前端不发送 pending
- **DB schema 变更**：`pretrade_checks.status` CHECK constraint 移除，新增 `status_meta` JSONB 列

## Capabilities

### Modified Capabilities
- `apps--crypto--pretrade-check-form`: status 计算添加 veto 检查；保存逻辑改为发送完整 status 对象
- `services--trading`: status_meta 列 + CRUD 支持；CHECK constraint 移除

## Impact

- **后端**: `src/services/trading/server/pretrade.ts` — migration、CheckRow 接口、CRUD 读写
- **前端**: `PretradeCheckFormPage.tsx` — calcScore veto 逻辑、handleSave payload
- **前端**: `pretrade-api.ts` — PretradeCheck、createCheck/updateCheck 类型定义
- **前端**: `PretradeCheckListPage.tsx` — status 显示从 `row.status` 改为 `row.status_meta?.type ?? row.status`
