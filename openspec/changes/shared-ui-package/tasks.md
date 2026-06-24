## 1. 搭建共享包基础结构

- [x] 1.1 创建 `src/shared/ui/` 目录结构（`src/`, `components/`, `hooks/`, `utils/`, `test/`）
- [x] 1.2 创建 `package.json`（`@hon/edgeloop/shared-ui`，声明 `peerDependencies: { react, react-dom }`）
- [x] 1.3 创建 `tsconfig.json`（继承根配置，与现有 shared 包一致）
- [x] 1.4 创建 `vitest.config.ts`（测试配置）

## 2. 提取 P0 工具 — withRetry

- [x] 2.1 读取 dashboard 的 `useApiCall.ts` 和 `withRetry` 实现，提取 `withRetry` 到 `src/shared/ui/src/utils/withRetry.ts`
- [x] 2.2 为 `withRetry` 编写测试：成功免重试、失败重试后成功、超过最大重试次数

## 3. 提取 P0 工具 — useApiCall

- [x] 3.1 对齐三个 app 的 `useApiCall` 实现差异，以 dashboard 版本为基准，提取到 `src/shared/ui/src/hooks/useApiCall.ts`
- [x] 3.2 为 `useApiCall` 编写测试：loading 状态、成功响应、失败+manualRetry、autoRetry

## 4. 提取 P1 组件 — MarketSelector

- [x] 4.1 对比 dashboard 和 crypto 的 `MarketSelector`，提取公共实现到 `src/shared/ui/src/components/MarketSelector.tsx`，通过 props 适配差异（如 `options` 标签文案）
- [x] 4.2 编写测试：渲染选项、选择交互、禁用状态

## 5. 提取 P1 组件 — RulePicker

- [x] 5.1 对比 dashboard 和 crypto 的 `RulePicker`，提取到 `src/shared/ui/src/components/RulePicker.tsx`
- [x] 5.2 编写测试：加载状态、选择规则、空列表

## 6. 提取 P1 组件 — ScanButton

- [x] 6.1 对比 dashboard 和 crypto 的 `ScanButton`，提取到 `src/shared/ui/src/components/ScanButton.tsx`
- [x] 6.2 编写测试：就绪状态、扫描中禁用、禁用状态

## 7. 提取 P1 组件 — ScanResult

- [x] 7.1 对比 dashboard 和 crypto 的 `ScanResult`，提取到 `src/shared/ui/src/components/ScanResult.tsx`，合并两种行为（dashboard 简约 + crypto 增强）
- [x] 7.2 编写测试：有匹配结果展示、空结果提示、错误状态+重试

## 8. 创建统一导出入口

- [x] 8.1 创建 `src/shared/ui/src/index.ts`，导出所有组件/hooks/utils

## 9. 更新 dashboard 引用

- [x] 9.1 dashboard 的 `package.json` 添加 `@hon/edgeloop/shared-ui: workspace:*`
- [x] 9.2 删除 dashboard 的 `hooks/useApiCall.ts`（含测试），改为 `import { useApiCall } from '@hon/edgeloop/shared-ui'`
- [x] 9.3 删除 dashboard 的 `components/*.tsx` 中已提取的文件（MarketSelector、RulePicker、ScanButton、ScanResult 及对应测试），改为共享包导入
- [x] 9.4 更新 dashboard 的 `App.tsx` import 路径
- [x] 9.5 运行 dashboard 测试确认全部通过（33 tests ✅）

## 10. 更新 crypto 引用

- [x] 10.1 crypto 的 `package.json` 添加 `@hon/edgeloop/shared-ui: workspace:*`
- [x] 10.2 删除 crypto 的 `hooks/useApiCall.ts`（含测试），改为共享包导入
- [x] 10.3 删除 crypto 的 `components/*.tsx` 中已提取的文件（MarketSelector、RulePicker、ScanButton、ScanResult 及对应测试），改为共享包导入
- [x] 10.4 更新 crypto 的 `ScannerPage.tsx` import 路径
- [x] 10.5 运行 crypto 测试确认全部通过（43 tests ✅）

## 11. 更新 admin 引用

- [x] 11.1 admin 的 `package.json` 添加 `@hon/edgeloop/shared-ui: workspace:*`
- [x] 11.2 删除 admin 的 `hooks/useApiCall.ts`，改为共享包导入
- [x] 11.3 恢复 admin 测试通过（16 tests ✅）

## 12. 最终验证

- [x] 12.1 运行 `pnpm install` 确认依赖解析正确
- [ ] 12.2 运行 `pnpm -r build` 确认所有包构建通过（仅前端 packages 有 build 脚本）
- [x] 12.3 运行 `pnpm -r test` 确认所有测试通过（129 tests ✅）
