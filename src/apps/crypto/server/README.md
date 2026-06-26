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
| `src/rules/` | 自定义扫描规则的薄 re-export（规则本体在 strategy-runner `custom/crypto/`） |
| `src/strategies/` | 自定义交易策略（实现 `Strategy` 接口） |
| `src/index.ts` | 启动入口（注册内置规则 + 精选规则菜单 `CRYPTO_RULE_IDS`） |

> **规则架构：** 加密币域规则的本体定义在 `strategy-signal/strategy-runner/src/rules/custom/crypto/`，Runner 启动时通过 `registerCryptoRules()` 注册。本目录的规则文件是薄 re-export，仅用于 crypto-server 进程内的注册和 `CRYPTO_RULE_IDS` 精选菜单。

## API 概览

| 函数 | 说明 |
|------|------|
| `main()` | 注册内置指标和规则，初始化 crypto server |

## 关联文档

- [Strategy Runner 设计规范](../../../../docs/superpowers/specs/2026-06-21-strategy-runner-design.md)
- [Strategy Runner 规范](../../../../openspec/specs/strategy-signal--strategy-runner/spec.md)
