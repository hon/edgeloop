## Context

当前 `PYTDX` 源通过 `pytdx` Python 库直连通达信行情服务器，已稳定运行。但 `pytdx` 暴露了三个需要 patch 才能工作的缺陷：① GBK 编码解码异常（需 monkey-patch `GetSecurityList.parseResponse`）；② 部分默认服务器 IP 失效（需硬编码 `TDX_HOSTS` 列表手动维护）；③ SOCKS5 代理需要篡改 `TrafficStatSocket` 类引用。mootdx 是 pytdx 的现代化继任者（2k+ stars，持续维护），内置多服务器自动发现、正确处理编码、API 更简洁。

系统架构天然支持多数据源并存：`SyncSource` 接口 + `SyncManager.registerSource()` 注册 + Canonical 层 `kline_a` 表 `data_source` 列。新增 MOOTDX 源不影响 PYTDX，两者可在 `kline_a` 中共存、交叉验证。

## Goals / Non-Goals

**Goals:**
- 新增 `MOOTDX` 数据源，与 `PYTDX` 并行运行
- 实现 `SyncSource` 接口：`fetchSymbols()` + `fetchKlines()`，支持 1D/1h/1W 周期
- 数据写入 `kline_a` 表，`dataSource='MOOTDX'`，与 PYTDX/TICKFLOW 共存
- 通过 `sync.config.json` 的 `MOOTDX` 配置块独立控制启停、周期、限流

**Non-Goals:**
- 不删除或修改 PYTDX 源（后续稳定后可在 config 中 disable）
- 不修改 Canonical 层 schema（`data_source` 列天然支持）
- 不实现文件读取（mootdx `Reader`）或财务数据（`Affair`）——本次只覆盖行情 K 线
- 不实现 `fetchKlinesBatch()` 批量查询（Phase 1 只走逐标的 `fetchKlines`）

## Decisions

### 决策 1：复用 types.ts 和 mappers.ts

PytdxAdapter 的 `types.ts`（错误层级）和 `mappers.ts`（NDJSON 解析 + 映射）与底层 Python 库无关——子进程通信协议（CLI 参数 → NDJSON stdout）完全一致。直接复用，不创建 `mootdx/types.ts`。

### 决策 2：新建独立 adapter + fetcher，不复用 PytdxAdapter

虽然子进程管理模式相同，但 `exchange` 标识、`FETCHER_PATH`、Python 库依赖都不同。创建独立 `MootdxAdapter` 而不是加参数让 PytdxAdapter 切换 fetcher 路径——**一个 adapter 一个源，语义清晰**。

### 决策 3：mootdx-fetcher.py 保持相同 CLI 接口

`argparse` 子命令（`kline` / `securities`）、参数名（`--code`、`--period`、`--exchange`）、NDJSON 输出字段名保持与 `fetcher.py` 一致。这样 MootdxAdapter 的 TypeScript 侧只需改 `FETCHER_PATH` 和 `exchange` 值。

### 决策 4：Python 侧不引入复杂架构

fetcher.py 继续用 `argparse` + `print(json.dumps(...))` 的极简模式，不引入 `click`、`typer`、`asyncio`。收益：无额外依赖、与现有 `fetcher.py` 风格一致、mootdx 的同步 API 已足够。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| mootdx 的 frequency 码与 pytdx 的 category 码不一致，周期映射需确认 | 在 fetcher.py 中内置 `period_map`，实现时逐周期验证 |
| mootdx 可能不支持 SOCKS5 代理（当前 fetcher.py 有 SOCKS5 支持但非必须） | 如 MOOTDX 当前网络环境可直连则跳过；如需代理，通过 PySocks 全局 monkey-patch socket |
| 两个源（PYTDX + MOOTDX）连接同一类 TDX 服务器，可能触发频率限制 | `sync.config.json` 的 `backfill.maxConcurrent: 3` 已有限流；两级并发（adapter 级 + SyncManager 级）足够 |
| mootdx 返回字段名与 pytdx 不同（如 `volume` vs `vol`） | 在 fetcher.py 中做字段名标准化，确保 NDJSON 输出一致 |
