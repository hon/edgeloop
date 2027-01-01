# 经验沉淀

> 项目开发中积累的实战经验和避坑指南。每条经验一个独立 `.md` 文件，包含完整的上下文、问题、根因分析、解决方案。
>
> 最后更新: 2027-01-01（新增 lesson-053：前端 dev-only 默认凭据用 import.meta.env.DEV 守卫 + 双分支测试 + 产物 grep）

## 经验索引

| # | 标题 | topic | 一句话 | 领域 |
|---|------|-------|--------|------|
| 001 | [Node.js 原生 fetch 不支持 https_proxy](./lesson-001-node-fetch-proxy.md) | proxy-connection | Node 内置 fetch 不走系统代理，需手撸 CONNECT 隧道 | market-data |
| 002 | [HTTP CONNECT 代理隧道应复用连接](./lesson-002-proxy-connection-reuse.md) | proxy-connection | 每次新建连接导致扫描中断，应 keep-alive 复用 | market-data |
| 003 | [瞬态网络错误应重试而非直接失败](./lesson-003-network-retry-in-scanner.md) | network-retry | 单合约网络错误不应终止整个扫描流程 | strategy-signal |
| 004 | [外部 API 交互必须有真实冒烟测试](./lesson-004-external-api-smoke-test.md) | integration-testing | mock 测试通过 ≠ 真实环境能跑通 | data-pipeline |
| 005 | [React 19 中 act() 不 flush setTimeout](./lesson-005-react19-act-settimeout-test.md) | react-testing | React 19 收紧 act 实现，macrotask 状态需显式等待 | orchestration-ai |
| 006 | [useRef + useCallback 避免 stale closure](./lesson-006-useref-staleness-pattern.md) | react-stale-closure | 稳定回调引用 + 永远拿到最新值的标准模式 | orchestration-ai |
| 007 | [Callback → Promise 桥接丢失错误元数据](./lesson-007-callback-to-promise-status-loss.md) | error-bridge | 回调只传字符串导致 Promise 端 status 丢失 | orchestration-ai |
| 008 | [tsup DTS 构建需显式配置 types: ["node"]](./lesson-008-tsup-dts-types-node.md) | build-tooling | tsup DTS worker 不自动加载 @types/node | architecture |
| 009 | [worktree 合并后构建产物和未提交修改易丢失](./lesson-009-worktree-merge-lost-changes.md) | worktree-safety | git worktree remove --force 导致未提交代码永久丢失 | architecture |
| 010 | [基础设施层错误处理用装饰器模式](./lesson-010-decorator-retry-pattern.md) | error-handling-pattern | 不改接口、不侵入插件、消费者可选的最小侵入方案 | architecture |
| 011 | [编排层 Phase 2.2 实施决策经验](./lesson-011-orchestrator-foundation-http-not-grpc.md) | orchestrator-design | proto 做契约 / HTTP 过渡 / 安全扫描不可跳过 | orchestration-ai |
| 012 | [DuckDB pause/resume 竞态导致索引损坏](./lesson-012-duckdb-concurrent-pause-resume.md) | duckdb-concurrency | pause handler 返回 200 时旧 handler 未完成清理，两连接并发打开同一 .duckdb 文件 | data-pipeline |
| 013 | [tsup clean 会删除非 TS 文件](./lesson-013-tsup-clean-deletes-non-ts-files.md) | build-tooling | clean: true 无差别删除 dist/，静态资源需 onSuccess 钩子补回 | data-pipeline |
| 014 | [金融市场时间计算需考虑市场本地规则](./lesson-014-market-aware-time.md) | market-aware-time | 用 Date.now() 估算待同步 bar 对有收盘时间的市场（A 股）产生过多"待同步" | orchestration-ai |
| 015 | [面向用户的耗时必须 humanize 格式化](./lesson-015-duration-formatting.md) | duration-formatting | 原始毫秒值 toFixed(1) 显示秒数不直观，必须按"X小时Y分Z秒"格式化 | orchestration-ai |
| 016 | [TimescaleDB Hypertable 不支持事务回滚](./lesson-016-timescaledb-hypertable-test-isolation.md) | timescaledb-testing | Hypertable 写入绕过 PG 事务语义，测试需独立数据库 + DROP DATABASE | data-pipeline |
| 017 | [PostgreSQL 迁移实施的常见陷阱](./lesson-017-pg-migration-implementation-gotchas.md) | pg-migration-gotchas | docker-compose 端口冲突、ESM __dirname 不可用、chunk_time_interval 溢出、postgres.js 类型兼容 | data-pipeline |
| 018 | [项目重命名后 Desktop 状态修复](./lesson-018-project-rename-desktop-state.md) | project-rename-desktop | 目录改名后需同步更新 opencode.db 的 project/session 表和 global.dat，4 层状态缺一不可 | architecture |
| 019 | [数据流静默中断：Guard Clause 与配置传播缺口](./lesson-019-silent-data-flow-block.md) | silent-data-flow-block | Guard clause 静默返回空 + 配置未沿调用链传递，导致数据操作无报错无结果 | data-pipeline |
| 020 | [架构分层边界违规的检测与修复模式](./lesson-020-arch-boundary-violation-fix.md) | arch-boundary-violation | arch-guardian 自动检测分层违规，修复模式：orchestrator 暴露 HTTP API + app 层 HTTP client | architecture |
| 021 | [增量同步的进度真相源应从持久化层派生](./lesson-021-single-source-of-truth-for-sync-state.md) | single-source-of-truth-sync-state | JSON state 与 DB 平行作为决策输入会自然漂移，决策点必须从 DB 派生 | data-pipeline |
| 022 | [postgres.js BIGINT 默认返回 string 隐式拼接陷阱](./lesson-022-postgres-js-bigint-string-context.md) | postgres-js-bigint-string | BIGINT 算术上下文触发字符串拼接而非加法，必须显式 `Number()` | data-pipeline |
| 023 | [PG 字符串比较区分大小写，DB 边界必须统一规范化](./lesson-023-db-string-case-sensitivity.md) | db-string-case-sensitivity | PG = 区分大小写，前端传 'okx' 但 PG 存 'OKX'，DB 边界统一转大写 | data-pipeline |
| 024 | [Vite 需 resolve.alias 才能解析 workspace 包的 TS 源码](./lesson-024-vite-workspace-ts-source-alias.md) | vite-workspace-resolution | Vite 不认 workspace 包 exports 指向 .ts 文件，每消费端需手动加 alias | architecture |
| 025 | [Zigzag 与项目 Wilder ATR 算法的语义不兼容](./lesson-025-zigzag-wilder-atr-semantic-mismatch.md) | indicator-semantic-mismatch | Zigzag 需快速响应的指标，项目 Wilder 平滑滞后膨胀导致零摆动点 | strategy-signal |
| 026 | [postgres.js 多行 INSERT 超过 PG 参数上限](./lesson-026-postgres-js-max-parameters-exceeded.md) | postgres-js-batch-parameter-limit | postgres.js 将每行每列转为 SQL 参数，大批量数据 × 列数 > 65534 触发 PG 硬限制 | data-pipeline |
| 027 | [基础设施依赖不可用时的错误传播与故障排查](./lesson-027-postgres-js-empty-message-on-connection-failure.md) | docker-infrastructure-down | Docker 升级/重启后容器停止运行，错误信息逐层丢失形成静默故障；启动项目前应检查容器状态 | orchestration-ai |
| 028 | [修复合并后必须重建 workspace 包的 dist/](./lesson-028-dist-rebuild-required-after-fix.md) | build-deployment-sync | tsx 源码运行 vs package main 加载编译产物形成两套加载机制，单测通过 ≠ 实际环境修复生效 | architecture |
| 029 | [单资源路由 owner 过滤不可与存在性检查合并返回 404](./lesson-029-ownership-403-not-404.md) | api-authz-ownership | WHERE id AND owner_id 统一返回 404 掩盖越权，必须拆为 404(不存在)+403(非owner) | trading-auth |
| 029 | [mootdx API 与线上文档存在差距必须实测验证](./lesson-029-mootdx-api-vs-docs-gap.md) | python-library-integration | frequency 不支持字符串、返回 DataFrame、参数名差异；子进程集成模式隔离了 API 差异 | data-pipeline |
| 043 | [交易所订单层 fillSz 不可信，净持仓必须以成交流水为准](./lesson-043-exchange-order-fill-qty-authoritative.md) | exchange-fill-qty-authoritative | OKX /trade/orders-history 的 fillSz 在拆单时汇总不全，算净持仓/归零必须用 /trade/fills 的 fill_qty 按 order_id 求和 | trading |
| 044 | [RoundTrip 方向按 pos_side 判定 + fills 缺失须回落 fill_sz](./lesson-044-roundtrip-direction-by-posside-and-fills-fallback.md) | roundtrip-direction-and-fills-fallback | settleOneRoundTrip 不得写死 side==='buy' 开仓（short 是 sell 开/buy 平）；fills LEFT JOIN 无匹配须回落 trade_orders.fill_sz 本身，回落 0 令窗口外旧单整组丢失 | trading |
| 030 | [新增数据源需跨 6 文件注册 + NULL 字节防御](./lesson-030-data-source-registration-checklist.md) | data-source-integration-checklist | 写 adapter+fetcher 只是第一步，还必须 barrel export / orchestrator 注册 / .env 开关 / tsup 复制 / 配置块 / Python NULL 字节清理，缺一不可 | data-pipeline |
| 031 | [闭包引用共享导致跨测试数据污染 + useEffect 内联函数引用截断异步流程](./lesson-031-test-isolation-closure-mutation.md) | test-isolation | 引擎闭包 rows = data 引用共享导致跨测试 splice 污染；useEffect 依赖内联函数引用触发 cleanup 截断异步 load() | shared-infra |
| 032 | [Lexical 编辑器功能扩展应使用插件组件模式](./lesson-032-lexical-plugin-extension-pattern.md) | lexical-plugin-pattern | 独立插件组件 + useLexicalComposerContext + React Context，Props 下传是反模式 | architecture |
| 033 | [服务粒度判定：聚合优先，拆分按需](./lesson-033-service-granularity-judgment.md) | service-granularity | 三问皆否时归入聚合服务，禁止 nanoservice 反模式 | architecture |
| 034 | [追溯代码审查的价值：已合并代码中的 Mutex 污染风险](./lesson-034-retro-review-catches-mutex-panic.md) | review-chain-value | 合并后补跑审查仍发现 `Mutex::lock().unwrap()` panic 风险，验证审查链不可跳过 | trading-engine |
| 035 | [归档/记录类表应外键引用已存在的真相源表](./lesson-035-archive-fk-canonical-instruments.md) | canonical-truth-source-fk | 写新表前先 grep migrations 确认实体是否已有规范表，有则 FK 引用而非存原生字符串 | data-pipeline |
| 036 | [迁移执行机制应扫描目录而非硬编码单文件](./lesson-036-migration-mechanism-scans-directory.md) | migration-mechanism-scans-directory | 迁移/批量执行机制不要硬编码单文件或文件清单，改为扫描目录 + NNN- 零填充前缀排序，新增文件自动纳入 | data-pipeline |
| 037 | [vitest mock postgres.js 双形态调用 + thenable 挂起](./lesson-037-postgres-js-mock-vitest.md) | postgres-js-mock-in-vitest | mock 必须区分 `sql(rows,...cols)` 函数式调用与模板标签；结果对象绝不能挂 `.then`（会被 await 永久挂起） | data-pipeline |
| 038 | [归档路由响应结构须与实时路由对齐，降级状态须在使用处复位](./lesson-038-archive-fallback-response-alignment.md) | archive-fallback-pattern | 归档路由响应 shape 须与实时路由一致否则两套映射函数维护成本高；降级到实时 API 后 syncing 状态必须显式复位否则指示器永久滞留 | data-pipeline / trading-engine |
| 039 | [workspace 包漏声明内部依赖导致 TS2307/TS7006 连锁失败](./lesson-039-workspace-package-missing-self-dependency.md) | workspace-self-dependency | pnpm 严格布局下漏声明 `workspace:*` 依赖 → 无 symlink → 模块解析失败 → 下游消费点全部塌成隐式 any，表面 20 错实际 1 个根因 | architecture |
| 040 | [crypto/web 交易日志页多数已真实化，mock 替换范围需实测确认](./lesson-040-crypto-web-mock-data-already-real.md) | frontend-data-source-clarification | 设计文档说"替换 TradeRecord mock"但 ledger/history 已接真实 /api/archive/*，仅 journal 看板用 mock | architecture |
| 041 | [dev 下 UUID 列写入失败：DEFAULT_USER_ID 须匹配列类型 + seed 须产出 UUID dev 用户](./lesson-041-trading-authz-uuid-seed-mismatch.md) | dev-seed-uuid-column-mismatch | UUID 列写入非 UUID 字符串静默失败；seed 须 RETURNING id 回显 UUID；评审须先深潜真实 DDL 而非信文档 | trading-engine |
| 042 | [外部 API 时间字段必须防御性解析，不能直接 new Date()](./lesson-042-external-api-timestamp-defensive-parsing.md) | external-api-timestamp-defensive-parsing | DB 边界（所有进入 pg INSERT 的 Date 字段）必须经 Number() + isNaN 兜底，非法值置 NULL；new Date(unknown) 在 postgres.js 序列化阶段抛 RangeError 导致整批 INSERT 崩溃 | data-pipeline |
| 043 | [OKX 拆单：订单层 fillSz 汇总不全，成交量须以 trade_fills 为准](./lesson-043-exchange-order-fill-qty-authoritative.md) | exchange-fill-qty-authoritative | OKX `/trade/orders-history` 的订单层 fillSz 在拆单时汇总不全；净持仓/成交量判定须以 `trade_fills.fillQty` 按 order_id 汇总为准，orders 层仅作 fallback | data-pipeline |
| 044 | [RoundTrip 方向须按 pos_side 推导；fills 无匹配须回落 fill_sz 本身](./lesson-044-roundtrip-direction-by-posside-and-fills-fallback.md) | roundtrip-direction-posside | short 组 (sell 开空/buy 平空) 与 long 相反；开平仓方向 SHALL 由 pos_side 推导不得写死；fills LEFT JOIN 无匹配须回落订单层 fill_sz 本身（回落 0 会丢窗口外旧单） | trading |
| 045 | [持仓匹配 LIFO/FIFO 选择须用设计例子手推，以 OKX 逐行展示为真相源](./lesson-045-lifo-vs-fifo-position-matching.md) | position-matching-semantics | spec/design 写的 FIFO 可能经实例推演是自相矛盾的；对账类需求以交易所历史页逐行口径为准选 LIFO/FIFO，并反向修正 spec 保持一致 | trading |
| 046 | [GridEngine 列类型跨页单例冲突](./lesson-046-grid-engine-column-type-singleton-conflict.md) | grid-engine-column-type | 同名列类型 = 同 renderer 且跨页共享，复用会被加载顺序劫持，须注册独立类型名 | crypto-ui |
| 047 | [前端标的名应优先用 getSymbolName(symbol)](./lesson-047-frontend-target-name-derivation.md) | frontend-target-name-derivation | 列表标的名若取自后端 LEFT JOIN instruments 的 instrument_name，instrument_id 无匹配时为 NULL 显示「—」；改用 getSymbolName(symbol) 与 ledger 页一致，零外部表依赖 | crypto-ui |
| 048 | [前端渲染 OKX 时间戳须对齐 OKX 客户端时区 UTC+8，非真实 UTC](./lesson-048-frontend-exchange-time-utc.md) | frontend-exchange-time-utc | OKX cTime/fillTime 是 UTC 毫秒，但 OKX 客户端（中文默认）以 UTC+8 展示；按真实 UTC 渲染会差 8 小时。formatExchangeTime 的 'utc' 模式须按 OKX 展示时区 UTC+8 计算、后缀 'UTC+8'（2026-07-20 修正初版错误） | crypto-ui |
| 049 | [所有迁移 DDL 必须落在被扫描的唯一目录](./lesson-049-migration-ddl-single-scanned-directory.md) | migration-mechanism-scans-directory | 迁移执行端扫描目录后，DDL 放置位置即契约：users DDL 留在 orchestrator 目录导致 001 的 strategies.user_id FK 在全新库报 `relation "users" does not exist`；应移到 sync-engine `000-users.sql` 并删重复拷贝 | data-pipeline |
| 050 | [workspace 包名必须两段式 scoped 命名](./lesson-050-workspace-package-naming.md) | workspace-package-naming | `@hon/edgeloop/<name>` 不是合法 npm 包名，pnpm 链接成嵌套目录后 Node ESM/Vite 按「包 + 子路径」解析失败；统一改 `@hon/edgeloop-<name>`，alias 只是症状 workaround | architecture |
| 051 | [DTS 构建失败多为未声明依赖的 ambient 模块增强](./lesson-051-dts-build-typecheck-gate.md) | dts-build-typecheck | 基础类型包 `declare module` 了未声明的第三方类型 → DTS 失败 → 下游 TS7016 连锁；根 `tsc --noEmit` 是伪门禁，根 typecheck 须 `pnpm build && pnpm -r --no-bail typecheck` | architecture |
| 052 | [运行时配置缺失不得回退到源码内硬编码默认值](./lesson-052-runtime-config-no-hardcoded-fallback.md) | env-config-fail-fast | `process.env.X \|\| '<明文凭据>'` 兜底把密码写进源码且漏配时静默连错库；缺失行为按服务分三种（fail-fast / 路由 500 + 释放锁 / 降级 warn）；500 只回通用文案；陈旧测试先分辨契约漂移再改断言 | orchestration-ai |
| 053 | [前端 dev-only 默认凭据/调试开关用 import.meta.env.DEV 守卫](./lesson-053-frontend-dev-only-gate.md) | frontend-dev-only-gate | `import.meta.env.DEV` 在 vite build 被静态折叠为 false，死分支凭据不进产物；测试需 `vi.stubEnv('DEV', false)` 补生产分支，build 后 grep dist 验证 | orchestration-ai |


## 添加规则

当在开发或 Bug 修复中产生可复用的经验：

1. 判断是否值得记录——根因是否非显而易见（API 与文档不符、环境差异、第三方库限制、模式发现）
2. 若是 → 在 `knowledge/lessons/` 下创建 `lesson-NNN-{topic}.md`，使用 `lesson-011-orchestrator-foundation-http-not-grpc.md` 作为格式参考
3. 在上方索引表中追加一行
4. 在 `knowledge/INDEX.md` 对应领域条目的「已知陷阱」小节追加链接
5. 如果该经验被第二次遇到 → 考虑升格为 skill
5. 标注本 lesson 的 domain（如 `strategy-signal`）和 related_skills——便于后续 knowledge-curator 的 Gotcha 反向推送和 topic 聚合扫描

