## 1. 项目脚手架

- [ ] 1.1 创建 `src/apps/crypto/web/` 目录结构（src/components/, src/api/, src/hooks/, src/test/mocks/）
- [ ] 1.2 创建 `package.json`（包名 `@hon/edgeloop/crypto-ui`，复制 dashboard/web 的依赖配置）
- [ ] 1.3 创建 `tsconfig.json`（与 dashboard/web 的 tsconfig 一致）
- [ ] 1.4 创建 `index.html`（标题为"数字货币 Scanner"）
- [ ] 1.5 创建 `vite.config.ts`（端口 5174，proxy /api → localhost:3000）
- [ ] 1.6 创建 `vitest.config.ts`（与 dashboard/web 一致）
- [ ] 1.7 创建 `src/vite-env.d.ts`（三斜线指令引用 vite/client）

## 2. 核心组件移植

- [ ] 2.1 移植并适配 `src/types.ts` — 复制并调整类型（crypto 专属上下文不变，与 dashboard 相同）
- [ ] 2.2 移植并适配 `src/api/scan.ts` — 复制 API 层（fetchRules, scanAll, scanAllStream, withRetry, isRetryable, sleep, extractErrorMessage）
- [ ] 2.3 移植并适配 `src/hooks/useApiCall.ts` — 复制 hook（ApiCallState, useApiCall）
- [ ] 2.4 移植并适配 `src/components/MarketSelector.tsx` — 默认选中 OKX，仅保留加密货币数据源选项
- [ ] 2.5 移植并适配 `src/components/RulePicker.tsx` — 与 dashboard 一致
- [ ] 2.6 移植并适配 `src/components/ScanButton.tsx` — 与 dashboard 一致，文案调整为"开始扫描"
- [ ] 2.7 移植并适配 `src/components/ScanResult.tsx` — 与 dashboard 一致
- [ ] 2.8 创建 `src/App.tsx` — 组装组件，标题为"数字货币 Scanner"
- [ ] 2.9 创建 `src/App.css` — 复制 dashboard 样式
- [ ] 2.10 创建 `src/main.tsx` — React 入口

## 3. 测试移植

- [ ] 3.1 移植 `src/test/setup.ts` — MSW 测试配置
- [ ] 3.2 移植 `src/test/mocks/server.ts` — MSW 服务端设置
- [ ] 3.3 移植 `src/test/mocks/handlers.ts` — API mock handlers（适配 crypto 上下文）
- [ ] 3.4 移植 `src/api/scan.test.ts` — API 层测试
- [ ] 3.5 移植 `src/hooks/useApiCall.test.ts` — hook 测试
- [ ] 3.6 移植 `src/components/ScanButton.test.tsx` — ScanButton 组件测试
- [ ] 3.7 移植 `src/components/ScanResult.test.tsx` — ScanResult 组件测试
- [ ] 3.8 移植 `src/components/MarketSelector.test.tsx` — MarketSelector 组件测试（调整期望值适配 crypto）
- [ ] 3.9 移植 `src/components/RulePicker.test.tsx` — RulePicker 组件测试
- [ ] 3.10 移植 `src/App.test.tsx` — 集成测试（调整标题等文案适配 crypto）

## 4. 构建与集成配置

- [ ] 4.1 更新 `pnpm-workspace.yaml` — 添加 `src/apps/crypto/web` 包路径
- [ ] 4.2 运行 `pnpm install` 确认依赖安装成功
- [ ] 4.3 运行 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 确认类型检查通过
- [ ] 4.4 运行 `pnpm --filter @hon/edgeloop/crypto-ui test` 确认测试全部通过
- [ ] 4.5 运行 `pnpm --filter @hon/edgeloop/crypto-ui build` 确认构建成功

## 5. 文档更新

- [ ] 5.1 创建 `src/apps/crypto/web/README.md` — 快速开始、API 概览、关联文档
- [ ] 5.2 更新 `openspec/specs/global/architecture-overview.md` — crypto 标记从 📋 改为 ✅
