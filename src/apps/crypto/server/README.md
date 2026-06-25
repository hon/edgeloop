# @hon/edgeloop/crypto-server

加密货币应用专属后端服务。提供 crypto 市场专用的自定义扫描规则和交易策略实现位置。

## 快速开始

```bash
# 构建
pnpm --filter @hon/edgeloop/crypto-server build

# 类型检查
pnpm --filter @hon/edgeloop/crypto-server typecheck
```

## 目录结构

| 路径 | 用途 |
|------|------|
| `src/rules/` | 自定义扫描规则（实现 `Rule` 接口） |
| `src/strategies/` | 自定义交易策略（实现 `Strategy` 接口） |
| `src/index.ts` | 启动入口（注册自定义规则/策略） |

## API 概览

| 函数 | 说明 |
|------|------|
| `main()` | 注册内置指标和规则，初始化 crypto server |

## 关联文档

- [Strategy Runner 设计规范](../../../../docs/superpowers/specs/2026-06-21-strategy-runner-design.md)
- [Strategy Runner 规范](../../../../openspec/specs/strategy-signal--strategy-runner/spec.md)
