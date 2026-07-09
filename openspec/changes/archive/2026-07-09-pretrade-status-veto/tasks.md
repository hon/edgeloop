## 1. 后端：DB migration + status_meta 支持

- [ ] 1.1 pretrade.ts: 添加 DROP CHECK constraint 的 migration SQL
- [ ] 1.2 pretrade.ts: 添加 ADD COLUMN status_meta JSONB 的 migration SQL
- [ ] 1.3 pretrade.ts: CheckRow 接口增加 `status_meta` 字段
- [ ] 1.4 pretrade.ts: CREATE check 接受 `status_meta` 并写入 DB
- [ ] 1.5 pretrade.ts: UPDATE check 接受 `status_meta` 并写入 DB
- [ ] 1.6 pretrade.ts: GET 查询返回 `status_meta`

## 2. 前端：类型定义更新

- [ ] 2.1 pretrade-api.ts: PretradeCheck 增加 `status_meta?: StatusMeta`
- [ ] 2.2 pretrade-api.ts: 新增 StatusMeta 接口 `{ type: string; rank: string; text: string }`
- [ ] 2.3 pretrade-api.ts: createCheck/updateCheck 参数增加 `status_meta`

## 3. 前端：PretradeCheckFormPage status 计算 + 保存

- [ ] 3.1 calcScore 增加 veto 检查逻辑（遍历 items 中带 veto 的项，匹配 trigger_values）
- [ ] 3.2 computedStatus 改为返回完整对象 `{ type, rank, text }`
- [ ] 3.3 handleSave 发送 status_meta 到后端
- [ ] 3.4 去掉 pending 相关逻辑

## 4. 前端：PretradeCheckListPage 适配

- [ ] 4.1 状态列显示优先取 `row.status_meta?.type ?? row.status`

## 5. 验证

- [ ] 5.1 编译通过（TypeScript）
- [ ] 5.2 服务重启正常
- [ ] 5.3 表单创建记录包含 status_meta
