## 1. 修复 passFilter 代码前缀过滤

- [ ] 1.1 将 `inst.code.startsWith(p)` 改为 `inst.symbol.split('.')[0].startsWith(p)`

## 2. 验证

- [ ] 2.1 编译通过
- [ ] 2.2 tickflow-adapter 测试通过
