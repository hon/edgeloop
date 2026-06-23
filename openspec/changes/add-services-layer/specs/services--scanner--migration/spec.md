# Scanner 迁移至 services/ 层规范

## ADDED Requirements

### Requirement：Scanner 位于 services/ 层
系统 SHALL 将 Scanner 后端服务从 `src/apps/scanner/` 迁移至 `src/services/scanner/`，包名变更为 `@hon/edgeloop/service-scanner`。

#### Scenario：目录结构正确
- **WHEN** 迁移完成后检查目录结构
- **THEN** `src/services/scanner/server/` 包含所有源文件（`index.ts`、`scanner-routes.ts`、`scanner-all-routes.ts`、`scanner-service.ts`、`orchestrator-client.ts`、`scanner-metadata-routes.ts`、`types.ts` 及所有 `*.test.ts`）
- **AND** `src/services/scanner/` 根目录包含 `package.json`、`tsconfig.json`、`tsup.config.ts`、`vitest.config.ts`
- **AND** `src/services/scanner/README.md` 存在

### Requirement：包名正确更新
`@hon/edgeloop/service-scanner` 包 SHALL 的 `package.json` 中 `name` 字段为 `@hon/edgeloop/service-scanner`。

#### Scenario：新包可安装
- **WHEN** 运行 `pnpm install`
- **THEN** pnpm workspace 发现 `src/services/scanner/` 下的包
- **AND** 包名 `@hon/edgeloop/service-scanner` 可被其他 workspace 包引用

### Requirement：旧包名保留过渡别名
`src/apps/scanner/` 目录 SHALL 保留，其中 `package.json` 的 `dependencies` 指向 `"@hon/edgeloop/service-scanner": "workspace:*"`，并在 `description` 或注释中标明 deprecated。

#### Scenario：通过旧包名仍可引用
- **WHEN** 下游包 `import { performScan } from '@hon/edgeloop/scanner'`
- **THEN** 解析到过渡别名包 → 转发到 `@hon/edgeloop/service-scanner`
- **AND** 功能与原 Scanner 完全一致

### Requirement：HTTP API 契约不变
Scanner 服务 SHALL 保持所有 HTTP 端点不变，包括 URL 路径、请求/响应格式、状态码。

#### Scenario：POST /scan 端点正常
- **WHEN** 向 Scanner 发送 `POST /scan` 请求，参数不变
- **THEN** 返回 `{ matched: MatchedSymbol[] }`，格式与原一致

#### Scenario：POST /api/scan-all/stream 端点正常
- **WHEN** 向 Scanner 发送 SSE 流式扫描请求
- **THEN** 返回 `event: progress`、`event: matched`、`event: complete` 流，格式与原一致

### Requirement：workspace 配置注册 services/ 目录
`pnpm-workspace.yaml` SHALL 包含 `- src/services/*` 条目。

#### Scenario：services 目录下包被 workspace 发现
- **WHEN** 在 `src/services/` 下存在包目录
- **THEN** `pnpm ls -r --depth=0` 列出该包
