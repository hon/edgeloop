## 1. 文件重组

- [ ] 1.1 创建 `src/apps/a-shares/web/src/pages/` 目录
- [ ] 1.2 将 `HomePage.tsx` 移动到 `pages/HomePage.tsx`
- [ ] 1.3 将 `ScannerPage.tsx` 移动到 `pages/ScannerPage.tsx`

## 2. 更新导入路径

- [ ] 2.1 更新 `RoutesConfig.tsx` 中的导入
- [ ] 2.2 更新 `ScannerPage.test.tsx` 中的导入

## 3. 验证

- [ ] 3.1 删除原地文件
- [ ] 3.2 运行 `pnpm --filter @hon/edgeloop/a-shares-ui build`
- [ ] 3.3 运行 `pnpm --filter @hon/edgeloop/a-shares-ui test`
