## 1. 文件重组

- [ ] 1.1 创建 `src/apps/crypto/web/src/pages/` 目录
- [ ] 1.2 将 `HomePage.tsx` 移动到 `pages/HomePage.tsx`
- [ ] 1.3 将 `ScannerPage.tsx` 移动到 `pages/ScannerPage.tsx`

## 2. 更新导入路径

- [ ] 2.1 更新 `RoutesConfig.tsx` 中的导入：`'./ScannerPage'` → `'./pages/ScannerPage'`，`'./HomePage'` → `'./pages/HomePage'`
- [ ] 2.2 更新 `ScannerPage.test.tsx` 中的导入：`'./ScannerPage'` → `'./pages/ScannerPage'`

## 3. 验证

- [ ] 3.1 删除原地文件 `HomePage.tsx` 和 `ScannerPage.tsx`
- [ ] 3.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui build` 确认编译通过
- [ ] 3.3 运行 `pnpm --filter @hon/edgeloop/crypto-ui test` 确认测试通过
