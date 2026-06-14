# Admin 后台 — 数据同步管理

管理员 Web 后台界面，用于管理数据同步操作、监控状态、配置修改和日志排查。

## 快速开始

```bash
# 启动开发服务器（端口 5174，API 代理到 orchestrator :4000）
pnpm --filter @hon/trading-agents/admin dev

# 构建生产版本
pnpm --filter @hon/trading-agents/admin build

# 运行测试
pnpm --filter @hon/trading-agents/admin test
```

## API 概览

### 页面

| 页面 | 路径 | 组件 | 说明 |
|------|------|------|------|
| 同步总览 | `/admin` | `SyncOverview` | 各交易所状态卡片 + 快速同步操作 |
| 同步详情 | `/admin/sync` | `ExchangeDetail` | 单交易所周期状态表格 + 同步操作面板 |
| 同步配置 | `/admin/config` | `SyncConfig` | 配置 JSON 编辑器 + 保存/重置 |
| 同步日志 | `/admin/logs` | `SyncLogs` | 日志文件列表 + 内容查看 |

### API 客户端

- `api/sync.ts` — 封装所有 `/api/v1/admin/sync/*` 端点的 fetch 调用
- `hooks/useApiCall.ts` — 通用 API 调用状态管理 hook

## 关联文档

- [设计规范](../../../../openspec/specs/apps--admin--sync-management/spec.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
- [编排层基础设施规范](../../../../openspec/specs/ai-orchestrator--server/spec.md)
