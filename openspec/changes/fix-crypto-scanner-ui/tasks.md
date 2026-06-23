## 1. 依赖与路由配置

- [ ] 1.1 在 `package.json` 中添加 `react-router-dom` 依赖并安装
- [ ] 1.2 创建 `src/ScannerPage.tsx` — 从 App.tsx 提取扫描器页面组件（不含 MarketSelector）
- [ ] 1.3 创建 `src/HomePage.tsx` — 占位首页（显示标题 + 链接到 /scanner）
- [ ] 1.4 修改 `App.tsx` — 改为 BrowserRouter + Routes 容器，`/` → `/scanner` 重定向
- [ ] 1.5 验证类型检查通过

## 2. 测试适配

- [ ] 2.1 更新 `App.test.tsx` — 适配路由结构（MemoryRouter 包裹）
- [ ] 2.2 创建 `ScannerPage.test.tsx` — 从旧 App.test.tsx 移植集成测试（移除 MarketSelector 相关断言）
- [ ] 2.3 运行全部测试确认通过

## 3. 构建验证

- [ ] 3.1 运行 `pnpm --filter @hon/edgeloop/crypto-ui build` 确认构建成功
