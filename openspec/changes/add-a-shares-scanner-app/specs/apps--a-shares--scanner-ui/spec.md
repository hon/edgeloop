# apps--a-shares--scanner-ui Specification

## Purpose

A 股市场 Scanner 前端应用规范。基于 React 19 + Vite 构建的 SPA，复用 `services/scanner/` 后端和 `shared/ui/` 组件库，为 A 股市场提供技术指标扫描界面。

## ADDED Requirements

### Requirement: A 股 Scanner SPA 应用

系统 SHALL 在 `src/apps/a-shares/web/` 下提供 A 股市场 Scanner 前端应用，包名 `@hon/edgeloop/a-shares-ui`，默认数据源 `tickflow`，默认 K 线周期 `1D`。

应用 SHALL 通过 Vite 开发服务器在端口 5175 启动，API 代理到 `http://localhost:3000`（services/scanner/）。

#### Scenario: 应用启动成功
- **WHEN** 执行 `pnpm --filter @hon/edgeloop/a-shares-ui dev`
- **THEN** Vite 开发服务器在 `localhost:5175` 启动
- **AND** `/api/*` 请求代理到 `localhost:3000`

#### Scenario: 生产构建成功
- **WHEN** 执行 `pnpm --filter @hon/edgeloop/a-shares-ui build`
- **THEN** 构建产物输出到 `src/apps/a-shares/dist-public/`

#### Scenario: 类型检查通过
- **WHEN** 执行 `pnpm --filter @hon/edgeloop/a-shares-ui typecheck`
- **THEN** TypeScript 编译无错误

### Requirement: A 股 K 线周期选择

系统 SHALL 提供 5 档 A 股常用 K 线周期供用户选择：`5m`、`15m`、`30m`、`1h`、`1D`。

#### Scenario: 周期选择器显示 A 股周期
- **WHEN** Scanner 页面渲染完成
- **THEN** K 线周期选择器显示 5 个选项：5m、15m、30m、1h、1D
- **AND** 默认选中 `1D`

#### Scenario: 切换周期后重新扫描
- **WHEN** 用户选择 `5m` 周期并点击扫描
- **THEN** 扫描请求中 `interval` 参数为 `'5m'`

### Requirement: A 股扫描窗口计算

系统 SHALL 根据所选 K 线周期计算 A 股扫描窗口，确保获取足够 K 线数据用于技术指标计算。

| 周期 | 扫描窗口 |
|------|---------|
| 5m | 5 天 |
| 15m | 15 天 |
| 30m | 30 天 |
| 1h | 60 天 |
| 1D | 365 天 |

#### Scenario: 日线扫描窗口
- **WHEN** 用户选择 `1D` 周期
- **THEN** 扫描窗口为 365 天（`Date.now() - 365 * 86400000` 到当前时间）

#### Scenario: 1h 扫描窗口
- **WHEN** 用户选择 `1h` 周期
- **THEN** 扫描窗口为 60 天

### Requirement: A 股默认数据源

系统 SHALL 使用 `tickflow` 作为 A 股 Scanner 的默认数据源。

#### Scenario: 默认数据源
- **WHEN** 用户触发扫描而未显式选择数据源
- **THEN** 扫描请求中 `source` 参数为 `'tickflow'`

### Requirement: A 股中文界面

系统 SHALL 在页面标题和子标题中显示 A 股市场中文标识。

#### Scenario: Scanner 页面标题
- **WHEN** Scanner 页面加载完成
- **THEN** 页面标题显示 "A股 Scanner"
- **AND** 副标题显示 "A股市场扫描器 · TickFlow / 通达信"

#### Scenario: 首页市场标识
- **WHEN** 首页加载完成
- **THEN** 页面标题显示 "A股"
- **AND** 副标题显示 "A股市场概览"

### Requirement: 复用共享组件库

系统 SHALL 通过 `@hon/edgeloop/shared-ui` 导入并使用共享组件：`RulePicker`、`ScanButton`、`ScanResult`、`useApiCall`。

#### Scenario: 共享组件正确渲染
- **WHEN** Scanner 页面渲染完成
- **THEN** RulePicker 从 `@hon/edgeloop/shared-ui` 导入并显示规则列表
- **AND** ScanButton 从 `@hon/edgeloop/shared-ui` 导入并响应点击
- **AND** ScanResult 从 `@hon/edgeloop/shared-ui` 导入并展示扫描结果

### Requirement: SSE 流式扫描

系统 SHALL 支持通过 SSE 流式执行全市场扫描，实时推送扫描进度和匹配结果。

#### Scenario: SSE 流式扫描
- **WHEN** 用户触发扫描
- **THEN** 前端通过 `POST /api/scan-all/stream` 发起 SSE 请求
- **AND** `source` 参数为 `'tickflow'`
- **AND** 实时显示扫描进度（scanned/total）
- **AND** 实时追加匹配结果到列表

#### Scenario: 扫描错误处理
- **WHEN** SSE 流中断或后端返回错误
- **THEN** 前端自动重试最多 2 次（指数退避）
- **AND** 重试耗尽后显示错误信息并提供手动重试按钮
