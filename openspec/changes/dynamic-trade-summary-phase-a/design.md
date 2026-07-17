## Context

交易员需要对每笔完整交易写总结。设计文档已评审定稿并分 3 期。本期（Phase A）目标是**后端核心闭环可端到端自测**，不依赖任何横切改动。

现有上下文：
- `services/trading` 是 Fastify 聚合进程，已有 `strategies.ts` / `pretrade.ts` 路由模块，统一用 `postgres(DATABASE_URL)` 连接、`DEFAULT_USER_ID` 注入、`CREATE TABLE IF NOT EXISTS` 幂等建表（随服务启动）。`pretrade.ts` 已实现"模板(`items` JSONB) + 记录(`answers` JSONB) + 快照防漂移"完整范式，summary 是其孪生。
- 归档数据源 `trade_fills`（`order_id` TEXT, `instrument_id` UUID, `side`, `pos_side`, `fill_px`, `fill_qty`, `fill_time` TIMESTAMPTZ, `fee`, `pnl`）+ `trade_orders`（`order_id` TEXT, `instrument_id` UUID, `side`, `pos_side`, `sz`, `state`, `c_time`），唯一键分别为 `(instrument_id, trade_id)` / `(instrument_id, order_id)`。`instruments` 表为标的真相源（`id` UUID, `exchange`, `symbol`, `name`）。
- 当前所有 OKX 订单经 `sync-engine` 归档落库，平台不自行撮合（设计文档 §2 评审修订）。

## Goals / Non-Goals

**Goals:**
- 后端可对已归档 OKX 订单聚合出 RoundTrip（净持仓归零切一刀），并能写/读总结。
- 模板与总结 CRUD、字段类型校验全部后端闭环，可用 curl / 测试脚本验证。
- 写总结时服务端强制按模板字段类型校验 `answers`，非法值返回 400。
- 同一笔交易仅一份总结（upsert 语义）。

**Non-Goals:**
- 不实现鉴权（trader_id 取 DEFAULT_USER_ID，越权 403 测试留 Phase C）。
- 不实现归档链路事件发布点 / 事件订阅（settler 首版用定时轮询，见设计文档 §7:6）。
- 不实现前端页面（留 Phase B）。
- 不处理同一标的多次开平交叉的精细多回合拆分（ponytail 范围，见设计文档 §2 标注）。
- 不做复盘二次分析 / 字段类型用户自定义扩展（YAGNI，设计文档 §8）。

## Decisions

### D1. 三表在 `services/trading` 进程内幂等建表
沿用 `pretrade.ts` 惯例：`CREATE TABLE IF NOT EXISTS` 随路由模块注册执行，无独立迁移文件。三表属 trading 聚合进程私有，settler 写、summary 路由读，均经同一 `sql` 连接，无跨进程直读。
- 替代方案：写入 `sync-engine/migrations/`。否决：summary 表属 trading 聚合进程私有，sync-engine 是数据入口权威层，不应混入。

### D2. RoundTrip 聚合规则（首版）
- 数据源只读 `trade_fills`（净持仓 = Σ 开仓 fill_qty − Σ 平仓 fill_qty，按 `instrument_id + pos_side` 分组，`pos_side` ∈ {long, short} 即文档中的 `side`）。
- 触发：某 `instrument_id + pos_side` 的净持仓从 >0 变回 0（末笔平仓 fill 落地）→ 结算一条 `status='closed'` 的 RoundTrip。
- 首版用**定时轮询** `trade_fills`（与 `sync:fills` 同频，默认每小时），差量聚合幂等（重复跑安全），不引入跨服务事件耦合。
- `entry_order_ids` / `exit_order_ids` 存 `trade_orders.order_id TEXT`，反查时**必须带 `instrument_id` 限定**（order_id 单独不唯一，跨标的 OKX 可能复用同一 order_id 字符串；单 instrument 内唯一）。
- `net_pnl` 用 `trade_fills.pnl` 之和（OKX pnl 为平仓已实现盈亏），无 pnl 时回退 卖出成交额 − 买入成交额 − 手续费。
- `entry_time` / `exit_time` 取首尾 fill 的 `fill_time`。
- 替代方案：事件驱动（监听归档完成事件）。否决：引入跨进程事件耦合与"事件+定时双触发"重复聚合风险，首版 YAGNI。

### D3. 不写 `open` 态 RoundTrip
首版仅 `closed` 可总结（设计文档 §7:2 倾向）。平仓未完成（仍有敞口）时不落 `open` 行，等净持仓归零再结算 `closed`。简化首版，避免"提前总结 open 交易"的歧义。

### D4. FieldTypeRegistry（后端，开闭原则）
- 7 种内置类型：`text` / `number` / `select` / `score` / `tags` / `date` / `multi-select`。
- 每种类型绑定 `validate(value)`（返回 `{ok:true}` 或 `{ok:false, error}`）+ `defaultValue()`。
- 注册表用 `Map<FieldType, FieldTypeDef>`，新增第 8 种 = `registry.set('new-type', def)`，不动其他代码。
- 写总结时，服务端遍历模板 `fields`，对每个 `answers[field.id]` 调 `validate`；非法或必填缺失 → 400。不只信前端。

### D5. 模板快照防漂移
写总结时服务端存入创建时的模板 `fields` 快照（`template_snapshot` JSONB），历史总结按快照展示/校验，模板后续编辑不影响已写总结。与 `pretrade` 的 `template` 快照一致。

### D6. trader_id 注入
Phase A 无鉴权，`round_trips.trader_id` / `summary_templates.trader_id` / `summaries.trader_id` 均取 `DEFAULT_USER_ID`（平台单一操作主体）。Phase C 接入 JWT 后改为从 token 解析（设计文档 §7:4）。

## Risks / Trade-offs

- **[Risk] 同标的多次开平交叉**：首版"净持仓归零切一刀"会把交叉开平合并成一条 RoundTrip，丢失精细拆分。**→ Mitigation**：ponytail 范围外，文档明确标注为已知限制；后续加 position-aware 分组器。
- **[Risk] settler 轮询频率与归档频率不一致导致结算延迟**：**→ Mitigation**：默认每小时轮询，与 `sync:fills` 同频；差量聚合幂等，可安全提高频率。
- **[Risk] `trade_fills.pnl` 在开仓时为空**：OKX pnl 仅平仓有值。**→ Mitigation**：优先用 pnl 之和；若全空则回退成交额−手续费。
- **[Risk] 单 instrument 内 order_id 仍可能碰撞**（极端）：**→ Mitigation**：settler 仅用 order_id 做 entry/exit 归类展示，结算核心逻辑不依赖 order_id 唯一性，仅依赖 fill 聚合。
- **[Risk] 服务进程退出时正在轮询**：**→ Mitigation**：轮询任务为无状态差量，重启后从 DB 重新计算，无残留状态。

## Migration Plan

- 无独立迁移文件：三表随 `services/trading` 服务启动幂等建表。
- 部署：重启 `services/trading` 进程即自动建表并启动 settler 后台轮询。
- 回滚：删除路由模块注册 + settler 启动；三表如需清理手动 DROP（非强制，留空表无副作用）。

## Open Questions

- 无（Phase A 范围设计文档已定稿，横切问题已显式推迟到 Phase C / 后续优化）。
