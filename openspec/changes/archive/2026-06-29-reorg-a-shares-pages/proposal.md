## Why

A 股应用与 crypto 应用结构一致，当前 `HomePage.tsx` 和 `ScannerPage.tsx` 散落在 `src/` 根目录。按 React 惯例将路由级页面组件归入 `pages/` 目录，保持两个 app 结构一致。

## What Changes

- 创建 `src/apps/a-shares/web/src/pages/` 目录
- 将 `HomePage.tsx` 移入 `pages/`
- 将 `ScannerPage.tsx` 移入 `pages/`
- 更新 `RoutesConfig.tsx` 和 `ScannerPage.test.tsx` 中的导入路径

## Capabilities

无新能力，无 Spec 变更。

## Impact

仅文件移动和导入路径更新。
