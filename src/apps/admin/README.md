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

导航菜单使用树形结构（一级菜单 + 子菜单），菜单配置位于 `menu-config.ts`。

| 菜单层级 | 页面标识 | 组件 | 说明 |
|----------|---------|------|------|
| 数据同步（一级） → 总览 | `overview` | `SyncOverview` | 各交易所状态卡片 + 快速同步操作 |
| ├── 同步（子菜单） | `sync-detail` | `ExchangeDetail` | 单交易所周期状态表格 + 同步操作面板 |
| ├── 配置（子菜单） | `sync-config` | `SyncConfig` | 配置 JSON 编辑器 + 保存/重置 |
| └── 日志（子菜单） | `sync-logs` | `SyncLogs` | 日志文件列表 + 内容查看 |

### API 客户端

- `api/sync.ts` — 封装所有 `/api/v1/admin/sync/*` 端点的 fetch 调用
- `hooks/useApiCall.ts` — 通用 API 调用状态管理 hook

## 关联文档

- [数据同步管理设计规范](../../../../openspec/specs/apps--admin--sync-management/spec.md)
- [导航重构与布局优化设计规范](../../../../openspec/specs/apps--admin--navigation-restructure/spec.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
- [编排层基础设施规范](../../../../openspec/specs/ai-orchestrator--server/spec.md)
