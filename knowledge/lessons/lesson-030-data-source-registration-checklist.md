---
title: "新增数据源需跨 5 个文件注册 + 防御 Python 数据中的 NULL 字节"
date: 2026-06-28
topic: data-source-integration-checklist
related_skills: ["cto-orchestrate", "arch-guardian"]
gotcha: "新增一个数据源不止是写 adapter + fetcher。必须跨 5 个文件连锁注册：① sync-engine barrel export、② orchestrator server 注册、③ .env 启用开关、④ tsup 配置复制 Python 脚本到 dist、⑤ Python 输出需清理 \\x00 字节。缺任何一步，admin 后台看不到该源或同步直接报错。"
---

## 上下文

为项目新增 MOOTDX A 股数据源（作为 PYTDX 的并行替代）。只完成了 adapter + Python fetcher 后，用户反映 admin 后台看不到该数据源、点击同步后报错。

## 问题

1. **Admin 后台不显示 MOOTDX** — `/api/v1/admin/sync/sources` 返回列表中没有 `"MOOTDX"`
2. **点击同步报错** — `can't open file '.../dist/mootdx-fetcher.py': No such file or directory`
3. **同步启动后立即中止** — PostgreSQL 报 `invalid byte sequence for encoding "UTF8": 0x00`

## 根因

三个独立根因，分别对应不同的遗漏：

### 根因 1：Orchestrator 未注册 + barrel export 未导出

**两条路径各自注册数据源，互不感知。** `cli.ts`（sync-engine CLI 入口）注册了 MOOTDX，但 admin 后台走的是 `orchestrator server`（`src/ai-orchestrator/server/src/index.ts`），它在自己的 `registerDataSources()` 函数里独立注册 OKX/TICKFLOW/PYTDX，没有 MOOTDX。

同时，`sync-engine/src/index.ts`（barrel export）没有 `export { MootdxAdapter }`，导致 orchestrator 的 `import { MootdxAdapter } from '@hon/edgeloop/market-data-sync'` 无法解析。

| 文件 | 作用 | 遗漏项 |
|------|------|--------|
| `sync-engine/src/index.ts` | 包的 barrel export | 未导出 `MootdxAdapter` |
| `ai-orchestrator/server/src/index.ts` | Orchestrator 启动入口 | 未注册 `MOOTDX` 源 |
| `.env` | 环境变量开关 | 未设置 `MOOTDX_ENABLED=true` |

### 根因 2：tsup 未复制 Python 脚本到 dist

`tsup.config.ts` 的 `onSuccess` 钩子只复制了 `pytdx/fetcher.py` 到 `dist/`。MootdxAdapter 运行时通过 `resolve(__dirname, 'mootdx-fetcher.py')` 定位脚本，而 `__dirname` 在编译后指向 `dist/`，其中没有该文件。

### 根因 3：mootdx 返回的证券名含 NULL 字节

通达信服务器部分证券（B 股、债券 ABS、地方债等）的名称包含 `\x00` 字节。例如：
- `特锐德\x00\x00`、`深物业B\x00`
- `满易44B\x00`、`湘22121\x00`（债券 ABS）

PostgreSQL 的 `VARCHAR`/`TEXT` 列不接受 `\x00` 字节。批量插入 `stock_info` 时（5001 条），postgres.js 直接报错并中止整个同步。

## 方案

### 修复 1：补齐三个注册点

```typescript
// sync-engine/src/index.ts — barrel export
+ export { MootdxAdapter } from './sources/mootdx/mootdx-adapter'

// ai-orchestrator/server/src/index.ts — orchestrator 注册
+ if (process.env.MOOTDX_ENABLED === 'true') {
+   SyncManager.registerSource('MOOTDX', (cfg) => new MootdxAdapter({ ... }) as SyncSource)
+ }

// .env
+ MOOTDX_ENABLED=true
```

### 修复 2：tsup 复制脚本

```typescript
// tsup.config.ts — onSuccess 钩子
+ const mootdxSrc = resolve(__dirname, 'src/sources/mootdx/mootdx-fetcher.py')
+ const mootdxDest = resolve(__dirname, 'dist/mootdx-fetcher.py')
+ cpSync(mootdxSrc, mootdxDest)
```

### 修复 3：Python 侧清理 NULL 字节

```python
# mootdx-fetcher.py — NDJSON 输出前清理
record = {
    "code": str(row.get("code", "")).strip().replace("\x00", ""),
    "name": str(row.get("name", "")).strip().replace("\x00", ""),
    "datetime": str(...).replace("\x00", ""),
}
```

## 教训

**新增数据源 = 6 个文件 + 1 个防御。** 不是写完 adapter + fetcher 就完事的。必须逐项确认：

| # | 文件 | 检查项 |
|---|------|--------|
| ① | `sync-engine/src/index.ts` | barrel export 是否导出新 Adapter |
| ② | `sync-engine/src/sources/<name>/` | adapter + fetcher 代码 |
| ③ | `ai-orchestrator/server/src/index.ts` | `registerDataSources()` 是否注册 |
| ④ | `.env` | `XXX_ENABLED=true` 是否设置 |
| ⑤ | `tsup.config.ts` | onSuccess 是否复制 Python 脚本到 dist |
| ⑥ | `sync.config.json` | 配置块是否添加 |
| 🛡️ | Python fetcher | 所有字符串字段是否清理 `\x00`（PG 不接受） |

**验证方法**：添加新源后，必须通过 admin 后台走完整链路——刷新页面 → 看到数据源卡片 → 点击同步 → 看到行数增长。
