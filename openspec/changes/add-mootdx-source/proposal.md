## Why

当前系统有三条 A 股数据链路（TickFlow / PYTDX），其中 PYTDX 依赖 `pytdx` 库。pytdx 已多年未更新，用户依赖打 patch（GBK 编码兼容、SOCKS5 折腾 Monkey Patch、手动维护 TDX 服务器 IP 列表）才能稳定工作。mootdx（[github.com/mootdx/mootdx](https://github.com/mootdx/mootdx)，2k+ stars）是 pytdx 的现代化继任者，内置多服务器自动发现、正确处理 GBK 编码、API 更简洁——是更可靠的 A 股数据源。以新增 MOOTDX 数据源的方式接入，PYTDX 继续在线，零风险渐进迁移。

## What Changes

- 新增 `MootdxAdapter` 数据源适配器（TypeScript），通过 Python 子进程（NDJSON stdout）调用 mootdx
- 新增 `mootdx-fetcher.py` Python CLI 脚本，将 mootdx API 封装为命令行工具
- 在 `cli.ts` 中注册 `MOOTDX` 源
- `requirements.txt` 追加 `mootdx[all]` 依赖
- `sync.config.json` 新增 MOOTDX 配置块

## Capabilities

### New Capabilities

- `data-storage--sync-engine--mootdx-source`: MOOTDX A 股数据源，实现 `SyncSource` 接口，通过 `mootdx.quotes.Quotes` 直连通达信行情服务器，支持 K 线（1D/1h/1W 等周期）和证券列表获取，数据经 mapper 映射为 Canonical 层 `ARawRow`（`dataSource='MOOTDX'`）

### Modified Capabilities

<!-- 纯增量变更，无已有 spec 的 requirement 变更 -->

## Impact

- `src/data-storage/sync-engine/src/sources/mootdx/` — 新建目录（adapter + fetcher + types）
- `src/data-storage/sync-engine/src/cli.ts` — 新增一行 `SyncManager.registerSource('MOOTDX', ...)`
- `data/market-data-sync/sync.config.json` — 新增 `MOOTDX` 配置块
- `requirements.txt` — 追加 `mootdx[all]`
- 消费者无感：数据写入现有 `kline_a` 表（`data_source='MOOTDX'`），上游通过 `WHERE data_source = 'MOOTDX'` 按需切换
