## 1. 项目脚手架：创建目录与配置文件

- [x] 1.1 创建 `src/apps/a-shares/web/` 目录结构
- [x] 1.2 创建 `package.json`（`@hon/edgeloop/a-shares-ui`），依赖与 crypto-ui 一致
- [x] 1.3 创建 `tsconfig.json`（与 crypto 一致）
- [x] 1.4 创建 `vite.config.ts`（端口 5175，代理到 localhost:3000，shared/ui alias）
- [x] 1.5 创建 `vitest.config.ts`（与 crypto 一致）
- [x] 1.6 创建 `index.html`（标题 "A股 Scanner"）
- [x] 1.7 执行 `pnpm install` 安装依赖

## 2. 入口与路由

- [x] 2.1 创建 `src/main.tsx`（与 crypto 一致）
- [x] 2.2 创建 `src/vite-env.d.ts`（与 crypto 一致）
- [x] 2.3 创建 `src/App.tsx`（BrowserRouter + RoutesConfig，与 crypto 一致）
- [x] 2.4 创建 `src/App.css`（复制 crypto 的 App.css）
- [x] 2.5 创建 `src/RoutesConfig.tsx`（`/` → HomePage, `/scanner` → ScannerPage，与 crypto 一致）

## 3. 市场专有页面内容

- [x] 3.1 创建 `src/HomePage.tsx`：标题 "A股"，副标题 "A股市场概览"
- [x] 3.2 创建 `src/types.ts`（与 crypto 一致）
- [x] 3.3 创建 `src/api/scan.ts`（完整复制 crypto，API 协议完全一致）
- [x] 3.4 创建 `src/components/IntervalPicker.tsx`：A 股周期 `['5m', '15m', '30m', '1h', '1D']`
- [x] 3.5 创建 `src/ScannerPage.tsx`：
  - `source = 'tickflow'`（默认数据源）
  - 标题 "A股 Scanner"，副标题 "A股市场扫描器 · TickFlow / 通达信"
  - `getScanDays` 按 A 股交易时段调整：1D→365, 1h→60, 30m→30, 15m→15, 5m→5
  - 其余逻辑与 crypto 完全一致

## 4. 测试

- [x] 4.1 创建 `src/test/setup.ts`（与 crypto 一致）
- [x] 4.2 创建 `src/App.test.tsx`（与 crypto 一致）
- [x] 4.3 创建 `src/ScannerPage.test.tsx`（source 改为 'tickflow'，标题断言改为 "A股 Scanner"）

## 5. 验证

- [x] 5.1 运行 `pnpm --filter @hon/edgeloop/a-shares-ui typecheck` — 零 TS 错误
- [x] 5.2 运行 `pnpm --filter @hon/edgeloop/a-shares-ui test` — 全部通过
- [x] 5.3 运行 `pnpm --filter @hon/edgeloop/a-shares-ui build` — 构建成功
- [x] 5.4 确认 `pnpm --filter @hon/edgeloop/crypto-ui test` 仍然全部通过（无回归）
