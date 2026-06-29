## Why

Crypto Web 应用当前仅有 Scanner 一个功能页面，但后期会增加其他功能和页面。当前 `HomePage.tsx` 和 `ScannerPage.tsx` 散落在 `src/` 根目录下，与其他基础设施文件（`App.tsx`、`main.tsx`、`types.ts` 等）混在一起，不利于后期扩展时的可发现性和目录结构清晰度。

按 React 项目惯例，将路由级页面组件归入 `pages/` 目录，使目录结构语义化——一眼能看出有哪些页面、入口文件在哪。

## What Changes

- 创建 `src/apps/crypto/web/src/pages/` 目录
- 将 `HomePage.tsx` 移入 `pages/`
- 将 `ScannerPage.tsx` 移入 `pages/`
- 更新 `RoutesConfig.tsx` 中的导入路径（`./ScannerPage` → `./pages/ScannerPage`，`./HomePage` → `./pages/HomePage`）
- 更新 `ScannerPage.test.tsx` 中的导入路径（`./ScannerPage` → `./pages/ScannerPage`）

## Capabilities

### New Capabilities

无新能力引入。纯代码结构重组。

### Modified Capabilities

无 Spec 级别行为变更。

## Impact

仅涉及文件移动和导入路径更新，无业务逻辑变更，不影响运行时行为。受影响的文件：

| 文件 | 变更类型 |
|------|---------|
| `src/apps/crypto/web/src/pages/HomePage.tsx` | 移动（新建） |
| `src/apps/crypto/web/src/pages/ScannerPage.tsx` | 移动（新建） |
| `src/apps/crypto/web/src/RoutesConfig.tsx` | 修改导入路径 |
| `src/apps/crypto/web/src/ScannerPage.test.tsx` | 修改导入路径 |
| `src/apps/crypto/web/src/HomePage.tsx` | 删除（原地） |
| `src/apps/crypto/web/src/ScannerPage.tsx` | 删除（原地） |
