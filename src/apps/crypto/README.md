# @hon/edgeloop-crypto

数字货币 Scanner 应用。包含后端服务（`server/`）和前端 SPA（`web/`），专注于加密货币市场的技术指标扫描。

## 快速开始

```bash
# 启动后端（端口 3002）
pnpm --filter @hon/edgeloop-crypto-server start

# 启动前端开发服务器（端口 5174）
pnpm --filter @hon/edgeloop-crypto-ui dev
```

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/health` | 健康检查 |
| `GET` | `/api/rules` | 获取可用扫描规则列表 |

## 目录结构

| 路径 | 用途 |
|------|------|
| `server/` | Fastify 后端服务：`GET /api/rules`、`GET /health` |
| `web/` | React 19 + Vite 前端 SPA：Scanner 交互界面 |
| `dist-public/` | 构建产物（部署用） |

## 关联文档

- [数字货币 Scanner UI 设计规范](../../../openspec/changes/archive/2026-06-23-create-crypto-scanner-app/specs/apps--crypto--scanner-ui/spec.md)
- [Scanner 后端服务规范](../../../openspec/specs/services--scanner/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
