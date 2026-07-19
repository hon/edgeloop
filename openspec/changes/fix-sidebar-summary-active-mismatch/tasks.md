## 1. 修复 isActive 段边界匹配

- [x] 1.1 `Sidebar.isActive` 由 `startsWith(path)` 改为 `pathname === path || pathname.startsWith(path + '/')`

## 2. 回归测试

- [x] 2.1 `/summary/templates` 时「模版列表」active、「总结列表」非 active
- [x] 2.2 `/summary` 时「总结列表」active、「模版列表」非 active

## 3. 验证

- [x] 3.1 跑 crypto-ui 全量测试 + tsc 无回归
