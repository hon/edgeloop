# @hon/edgeloop/crypto-server

加密货币应用专属后端服务。提供加密币市场的精选规则菜单。

## 快速开始

```bash
pnpm --filter @hon/edgeloop/crypto-server build   # 构建
pnpm --filter @hon/edgeloop/crypto-server start   # 启动（端口 3002）
```

## 目录结构

| 路径 | 用途 |
|------|------|
| `src/index.ts` | 唯一入口：注册内置规则 + 加密币域规则 + 精选菜单 `CRYPTO_RULE_IDS` |

## 规则架构

加密币域规则（`oversold-bounce`、`rising-structure`、`falling-structure`）的本体在 `strategy-signal/strategy-runner/src/rules/custom/crypto/` 中定义。Runner 启动时调用 `registerCryptoRules()` 注册，crypto-server 通过一行 `registerCryptoRules()` 完成本地注册，然后用 `CRYPTO_RULE_IDS` 精选出面向 crypto 用户的规则子集。

```
                         registerCryptoRules()
                        ┌──────────────────────┐
                        │  一次性注册全部 3 条   │
strategy-runner/custom/ ──────────────────────→ Runner (3001)  扫描用
crypto/                                        Crypto (3002)  菜单用

CRYPTO_RULE_IDS: [oversold-bounce, rising-structure, falling-structure, ...]
                   ↑ 精选子集（不含 market-structure、bos 等通用规则）
```

## API 概览

| 端点 | 说明 |
|------|------|
| `GET /health` | 健康检查 |
| `GET /api/rules` | 返回 `CRYPTO_RULE_IDS` 中声明的规则（精选菜单） |

## 关联文档

- [Strategy Runner 规范](../../../../openspec/specs/strategy-signal--strategy-runner/spec.md)
- [Custom Crypto 规则](../../../../strategy-signal/strategy-runner/src/rules/custom/crypto/README.md)
