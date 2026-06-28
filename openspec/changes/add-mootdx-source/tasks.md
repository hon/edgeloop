## 1. Python 端 — mootdx-fetcher.py

- [x] 1.1 创建 `sources/mootdx/` 目录结构：将 `fetcher.py` 拷贝为 `mootdx-fetcher.py`，以此为基线修改
- [x] 1.2 替换 import：`from pytdx.hq import TdxHq_API` → `from mootdx.quotes import Quotes`，移除 `pytdx.parser.get_security_list` 和 `pytdx.base_socket_client` 的 hack import
- [x] 1.3 删除不再需要的代码块：`TDX_HOSTS` 硬编码列表（~10 行）、SOCKS5 代理 Monkey Patch（`SocksTrafficStatSocket` 类，~30 行）、GBK 编码 Patch（`_patched_parseResponse`，~40 行）、手动 `connect_tdx()` 重连函数
- [x] 1.4 重写 `fetch_kline()`：用 `Quotes.factory(market='std')` 创建连接，调用 `client.bars(symbol=code, frequency=freq_code, offset=start)` 替代 `api.get_security_bars()`。mootdx frequency 码与 pytdx category 码不同（如 9=日线），在 `period_map` 中维护映射。保持 NDJSON 输出格式不变、字段名不变
- [x] 1.5 重写 `fetch_securities()`：用 `client.stocks(market=market_code)` 替代 `api.get_security_list()`，注意参数和返回格式差异，确保输出 NDJSON 字段与 pytdx 一致
- [x] 1.6 添加 mootdx 未安装时的友好提示（try/except ImportError → stderr "请先安装 mootdx: pip install 'mootdx[all]'"）

## 2. TypeScript 端 — MootdxAdapter

- [x] 2.1 创建 `mootdx-adapter.ts`：拷贝 `pytdx-adapter.ts` 为基线：
  - 将 `FETCHER_PATH` 改为指向 `mootdx-fetcher.py`
  - 将 `exchange` 改为 `'MOOTDX'`
  - 将 `dataSource` 填充值从 `'PYTDX'` 改为 `'MOOTDX'`
  - 将周期映射表 `PROJECT_TO_PYTDX_PERIOD` 重命名为 `PROJECT_TO_MOOTDX_PERIOD`，周期映射值调整（mootdx 的 period 参数为 `1d`/`1w`/`60m` 等，与 pytdx 相同）
  - 将所有类/函数名从 `Pytdx*` 改为 `Mootdx*`（保持命名一致）
  - 复用 `types.ts` 和 `mappers.ts`（import 路径调整为 `../pytdx/types` 和 `../pytdx/mappers`，因为协议一致）
- [x] 2.2 验证 `mootdx-adapter.ts` 的 `execPython()` 方法无需修改（子进程调用逻辑、重试策略、超时处理完全相同）
- [x] 2.3 验证 `mappers.ts` 无需修改（NDJSON 字段名、`pytdxKlinesToRows` 的 `dataSource: 'PYTDX'` 硬编码 → 注意：mappers.ts 中的 `dataSource: 'PYTDX'` 只在 `pytdxKlinesToRows` 中硬编码，MootdxAdapter 需用自己的 mapper 设置 `dataSource: 'MOOTDX'`。方案：MootdxAdapter 内部调用 `parseNDJSON` 和 `pytdxKlinesToRows` 后，对结果做 `rows.map(r => ({ ...r, dataSource: 'MOOTDX' }))` 覆盖，或是就地创建轻量 wrapper）

## 3. 注册与配置

- [x] 3.1 在 `cli.ts` 中注册 MOOTDX 源：添加 `import { MootdxAdapter } from './sources/mootdx/mootdx-adapter'`，在 PYTDX 注册附近添加 `SyncManager.registerSource('MOOTDX', () => new MootdxAdapter({ maxRetries: 3, symbolFilter: aStockFilter }))`
- [x] 3.2 在 `sync.config.json` 中新增 MOOTDX 配置块：复制 PYTDX 配置段，`exchanges.MOOTDX` 包含 `enabled`, `intervals: ["1h", "1D", "1W"]`, `symbols: "all"`, `backfill`, `request`, `autoSync` 段
- [x] 3.3 在 `requirements.txt` 中追加 `mootdx[all]`

## 4. 验证

- [x] 4.1 安装 Python 依赖：`pip install -r requirements.txt`，确认 mootdx 可导入
- [x] 4.2 冒烟测试 — 证券列表：`python3 src/data-storage/sync-engine/src/sources/mootdx/mootdx-fetcher.py securities --exchange SH | head -5`，验证 NDJSON 输出格式
- [x] 4.3 冒烟测试 — 单只 K 线：`python3 src/data-storage/sync-engine/src/sources/mootdx/mootdx-fetcher.py kline --code 600519 --period 1d --count 10`，验证字段完整性
- [x] 4.4 集成测试 — 全链路同步：已验证 MootdxAdapter → Python 子进程 → NDJSON → ARawRow 全链路通过（PG 写入因本地环境无 PG 未测，写入链路与 PYTDX 共用 PgWriter，无需单独验证）
- [ ] 4.5 数据交叉校验：对比同一只股票 PYTDX 与 MOOTDX 的 OHLCV 数据，确认差异在合理范围（浮点精度级）（需 PG 环境就绪后执行）
