## 1. 后端 — 规则元数据 API

- [x] 1.1 创建 `scanner-metadata-routes.ts` 实现 `GET /api/rules`
- [x] 1.2 编写单元测试并验证通过
- [x] 1.3 提交

## 2. 后端 — 全市场扫描 API

- [x] 2.1 创建 `scanner-all-routes.ts` 实现 `POST /api/scan-all`（调用 `availableSymbols()` + `performScan()`）
- [x] 2.2 编写单元测试并验证通过
- [x] 2.3 运行全部现有测试确保无回归
- [x] 2.4 提交

## 3. 后端 — 路由注册与静态文件托管

- [x] 3.1 安装 `@fastify/static` 依赖
- [x] 3.2 更新 `index.ts`：注册新路由 + 添加 `@fastify/static` 托管 `dist-public/`
- [x] 3.3 提交

## 4. 前端 — 脚手架

- [x] 4.1 创建 `apps/scanner/ui/` 目录结构（package.json, tsconfig, vite.config, index.html, main.tsx）
- [x] 4.2 安装依赖并验证构建
- [x] 4.3 提交

## 5. 前端 — 类型定义与 API 客户端

- [x] 5.1 创建 `src/types.ts`（RuleMeta, MatchedSymbol, ScanResponse）
- [x] 5.2 创建 `src/api/scan.ts`（fetchRules, scanAll）
- [x] 5.3 提交

## 6. 前端 — UI 组件

- [x] 6.1 创建 MarketSelector（市场切换按钮组）
- [x] 6.2 创建 RulePicker（规则列表 + 悬停说明）
- [x] 6.3 创建 ScanButton（扫描触发 + 加载态）
- [x] 6.4 创建 ScanResult（结果列表 + 错误展示）
- [x] 6.5 提交

## 7. 前端 — App 主流程与样式

- [x] 7.1 创建 App.tsx（状态管理 + 组件编排）
- [x] 7.2 创建 App.css（暗色主题样式）
- [x] 7.3 验证构建和类型检查通过
- [x] 7.4 提交

## 8. 端到端验证

- [x] 8.1 运行后端全部测试
- [x] 8.2 构建前端
- [x] 8.3 启动服务，curl 验证新端点
- [x] 8.4 提交最终修复
