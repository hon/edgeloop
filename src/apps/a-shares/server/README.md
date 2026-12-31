# @hon/edgeloop-a-shares-server

A 股市场专属后端服务。提供 A 股精选规则菜单。

## 快速开始

```bash
pnpm --filter @hon/edgeloop-a-shares-server build   # 构建
pnpm --filter @hon/edgeloop-a-shares-server start   # 启动（端口 3003）
```

## API 概览

| 端点 | 说明 |
|------|------|
| `GET /health` | 健康检查 |
| `GET /api/rules` | 返回 A 股精选规则列表（`A_SHARES_RULE_IDS`） |

## 关联文档

- [Strategy Runner 规范](../../../../openspec/specs/strategy-signal--strategy-runner/spec.md)
- [A 股 Scanner UI 设计规范](../../../../openspec/changes/archive/2026-06-27-add-a-shares-scanner-app/specs/apps--a-shares--scanner-ui/spec.md)
