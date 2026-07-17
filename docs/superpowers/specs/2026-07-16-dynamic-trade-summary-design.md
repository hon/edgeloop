# 动态交易总结功能 设计文档（已实现）

> **状态：IMPLEMENTED — Phase A / B / C 已全部落地（后端闭环 + 前端联调 + shared/auth 鉴权下沉）。**
> 本文档由 CTO agent 在 brainstorming 流程中基于已确认的决策起草，代码已实现并通过测试，文档状态已于 2026-07-17 同步更新。
> 生成日期：2026-07-16 · 实现完成：2026-07-17

## 0. 背景与目标

交易员需要对每笔完整交易写"总结/复盘"。核心诉求是**动态**：不同交易员、不同交易策略、不同订单类型、不同经验阶段，总结的重点内容都不同。系统不应提供固定字段，而应让用户**自建总结模板**（字段由用户自由组合），并对某次完整交易填写总结。

本期只做"总结"功能，"复盘"（基于总结的二次分析/统计）暂不做。

### 已确认的决策（贯穿全文，来自需求澄清）

| 决策点 | 结论 |
|--------|------|
| 动态形态 | **A：用户自建模板** + JSONB 存储 |
| 字段类型 | 7 种内置：`text` / `number` / `select` / `score` / `tags` / `date` / `multi-select`（多选项） |
| 扩展性约束 | 用注册表模式（开闭原则），新增类型只注册不改动已有代码；每种类型绑定前端组件 |
| 模板绑定 | 绑 `strategy_id`（复用 pretrade-check 机制） |
| 总结绑定对象 | 绑**一次完整交易**（开仓+加仓+平仓），命名为 **`RoundTrip`** |
| RoundTrip 聚合 | **D2：本期新建轻量聚合并落库**（非退化到单笔订单，非前端临时聚合） |
| 命名去歧义 | **E1：落库实体叫 `RoundTrip`**，不动现有 `trading-engine/core/src/state/position.rs` 的实时持仓 `Position` |
| 多用户 | 每个交易员各自的模板与总结，服务端按 `trader_id` 隔离 |

### 复用资产

- `apps/crypto/web/src/pages/pretrade-check/` 已实现"模板(`PretradeTemplate`)+记录(`PretradeCheck`) + 快照防漂移 + 字段渲染"完整范式，总结功能是其孪生，直接复用其模式。
- 后端 `/api/pretrade` 服务已存在，可作为 summary 服务的结构参考。
- `trading-engine/core` 已有 `OrderStateMachine`、`OrderStore`(orders 表, status_json jsonb)、`PgPool`，RoundTrip 结算器可接入。

---

## 1. 数据模型（PostgreSQL）

新增 3 张表：

> **FK 真相源对齐（评审修订）**：本设计经评审后做以下对齐——
> - 标的不用文本 `symbol`，改 `instrument_id UUID REFERENCES instruments(id)`（`instruments` 为项目唯一标的真相源，见 `002-instruments.sql`）。
> - `strategy_id` 用 `VARCHAR(128)`，与既有 `strategies.strategy_id` 主键类型一致（非 UUID）。
> - `trader_id` 用 `UUID`，与 `users.id` 一致。
> - 时间列统一用 `TIMESTAMPTZ + now()`，与 `orders` / `instruments` / `users` 等既有表保持一致（不再自创 BIGINT Unix ms）。

```sql
-- ① RoundTrip：一次完整交易（开仓+加仓+平仓）
CREATE TABLE round_trips (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trader_id       UUID NOT NULL REFERENCES users(id),           -- 本期取平台单一操作主体 ID（users.id 真相源）
  instrument_id   UUID NOT NULL REFERENCES instruments(id),     -- 标的真相源（不再用文本 symbol）
  side            TEXT NOT NULL CHECK (side IN ('long', 'short')),
  strategy_id     VARCHAR(128),                                 -- 关联策略（可空，软引用对齐 strategies.strategy_id，无 FK）
  entry_order_ids TEXT[] NOT NULL DEFAULT '{}',  -- 开仓+加仓订单 ID 集合（存 trade_orders.order_id TEXT；反查时限定在 instrument_id 范围内，因 trade_orders 唯一键为 (instrument_id, order_id)）
  exit_order_ids  TEXT[] NOT NULL DEFAULT '{}',  -- 平仓订单 ID 集合（存 trade_orders.order_id TEXT；同上限定 instrument_id）
  entry_time      TIMESTAMPTZ NOT NULL,          -- 首笔开仓时间
  exit_time       TIMESTAMPTZ NOT NULL,          -- 末笔平仓时间
  net_pnl         NUMERIC(30,8),                 -- 净盈亏（结算器计算，精度对齐 orders 表 quantity/price）
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_round_trips_trader ON round_trips(trader_id);
CREATE INDEX idx_round_trips_instrument ON round_trips(instrument_id);

-- ② SummaryTemplate：用户自建的总结模板
CREATE TABLE summary_templates (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trader_id     UUID NOT NULL REFERENCES users(id),  -- 每个交易员自己的模板
  name          TEXT NOT NULL,
  strategy_id   VARCHAR(128),                         -- 绑策略（可空，对齐 strategies.strategy_id）
  description   TEXT,
  fields        JSONB NOT NULL,                       -- [{id,type,label,required,options?,...}]
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_summary_templates_trader ON summary_templates(trader_id);
CREATE INDEX idx_summary_templates_strategy ON summary_templates(strategy_id);

-- ③ Summary：具体某次 RoundTrip 的总结
CREATE TABLE summaries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trader_id       UUID NOT NULL REFERENCES users(id),
  round_trip_id   UUID NOT NULL REFERENCES round_trips(id),
  template_id     UUID REFERENCES summary_templates(id),
  template_snapshot JSONB,                       -- 模板字段定义快照，防模板改后历史总结失真
  answers         JSONB NOT NULL,                -- {field_id: value, ...} 按字段类型存
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (round_trip_id)                          -- 一笔交易一份总结（round_trip 已绑定单一 trader_id，复合 UNIQUE 冗余）
  -- 写总结时服务端强制校验 summaries.trader_id == round_trips.trader_id，保证归属一致
);
CREATE INDEX idx_summaries_trader ON summaries(trader_id);
CREATE INDEX idx_summaries_round_trip ON summaries(round_trip_id);
```

**设计要点**
- `fields`（模板）与 `answers`（作答）均为 JSONB，对应"动态 + JSONB"诉求。
- `template_snapshot` 复用 pretrade 的快照防漂移：模板被编辑后，历史总结仍按写入时的字段结构展示/校验。
- `UNIQUE(round_trip_id)` 保证一笔交易只有一份总结（round_trip 已绑定单一 trader_id）；重复提交走 `ON CONFLICT (round_trip_id) DO UPDATE`（见 §7:5）。
- 标的展示名经 `instruments` 反查（含 `exchange`/`symbol`/`name`），`round_trips` 不再冗余存展示字段。

**建表方式（落库位置）**：沿用 `services/trading` 既有惯例——三张新表在 **summary 路由模块注册时 `CREATE TABLE IF NOT EXISTS`**（与 `pretrade.ts` 一致，幂等、随服务启动自动建表，无独立迁移文件）。三表建表语句归属 summary 模块，不混入 `sync-engine` 的 `migrations/`（那是数据入口权威层，summary 表属 trading 聚合进程私有）。

---

## 2. RoundTrip 结算器（R-A）

> **评审修订（分层与依赖 + 数据源）**：原稿把 `RoundTripSettler` 写进 Rust `trading-engine` 并让其直读引擎私有 `orders` 表——违反 §5「下层不可被跨进程共享私有表」，且引擎 `orders` 表仅含 `symbol VARCHAR(50)`、无 `instrument_id`，与 `round_trips.instrument_id UUID` 无 FK 桥梁。**修订为**：`round_trips` 的 owner 是 **`services/trading/` 聚合进程**（与 summary 同进程），结算器作为其内 TS 模块，复用 `sql` 连接写入；聚合数据源统一为**已归档的 `trade_fills` / `trade_orders` 表**（`instrument_id` 已是 UUID，与 `round_trips` 同源、同进程可查），不碰引擎私有表。
>
> **"发布点"机制定位修订（评审 Blocker ②）**：原稿把发布者写成 Rust 引擎 fill 落库钩子，但**本期所有订单来自第三方交易商（OKX），经 `sync-engine` 归档落库，平台不自行撮合**——Rust 引擎加 fill 发布点是**未来规划**（平台支持手动/自动交易时才有意义）。**本期发布者改为归档同步链路**：`sync-engine` 在 `sync:fills` / `sync:orders` 写入 `trade_fills` / `trade_orders` 完成后，发布一个归档完成事件（如 `archive.sync.done`），settler 订阅该事件触发聚合。即"事件驱动聚合"的设计保留，只是发布者从引擎换成归档链路。

在 `services/trading/` 新增轻量 **`RoundTripSettler`**（TS 模块，注册为聚合服务内的后台任务）：

- **触发（首版契约：定时轮询）**：settler **首版采用定时轮询 `trade_fills`**（与 `sync:fills` 同频，如每小时）做差量聚合，**不依赖事件发布点**。理由：差量聚合幂等，重复跑安全；定时轮询工作量最小、不引入跨服务事件耦合。归档完成事件（`archive.sync.done` / `fill.landed`）发布点为**后续优化**（见 §7.6），届时 settler 可切到事件订阅，但首版不实现双路径以避免事件+定时双触发导致重复聚合。
- **数据来源**：只读 `trade_fills` / `trade_orders`（均为 `instrument_id UUID REFERENCES instruments(id)`，`order_id TEXT` 为主键，**唯一键为 `(instrument_id, order_id)`**）。**不读** Rust 引擎私有 `orders` 表。
- **聚合规则（首版）**：当某 `trader_id + instrument_id + side` 的**净持仓从 >0 变回 0**（末笔平仓 fill 落地），触发结算：
  1. 收集该 `instrument_id + side` 下所有 `trade_orders` / `trade_fills`（开仓/加仓=买入侧，平仓=卖出侧），拆分 `entry_order_ids` / `exit_order_ids`（存 `trade_orders.order_id TEXT`）。**反查时务必带 `instrument_id` 限定**——因 `order_id` 单独不唯一，跨标的会出现 OKX 不同 instId 复用同一 order_id 字符串的碰撞；`round_trip` 已绑 `instrument_id`，单 instrument 内 `order_id` 唯一，故限定后无歧义。
  2. 计算 `net_pnl`（用 `trade_fills.pnl`，或 卖出成交额 − 买入成交额 − 手续费）。
  3. 写 `round_trips` 一行，`status='closed'`，`entry_time`/`exit_time` 取首尾 fill 时间（来自 `trade_fills.fill_time`）。
  4. 若平仓未完成（仍有敞口），暂不写 closed 行；可先写 `status='open'` 仅记录 entry 侧（可选，待评审）。
- **前置依赖**：复用 `services/trading` 聚合服务的 `sql`（postgres.js）连接，与 `pretrade.ts` 同池；`trader_id` 本期取平台单一操作主体 ID（见 §1 DDL 注释）。

**ponytail 标注**：首版聚合规则为"同 instrument_id+同 side+净持仓归零切一刀"。**不处理同一标的多次开平交叉**（如平一半再开、跨回合纠缠）——若需精细多回合拆分，后续加 position-aware 分组器。当前 YAGNI。

---

## 3. Summary 服务（S-A，归入 `services/trading/` 聚合进程）

> **评审修订（服务粒度 §2.2）**：原稿新建独立 `src/services/summary/` 进程，但对照 §2.2 反例（`strategies`/`trade-journal`/`premarket-scoring` 均因"过轻"归入 `services/trading/`），summary 同为轻量 CRUD 且与 RoundTrip（trading 域）强耦合。**修订为**：作为 `services/trading/` 内的 `/api/summary/*` 路由模块（仿 `pretrade.ts`），与 RoundTripSettler 同进程、同 `sql` 连接，不跨进程共享表。直到确有独立扩缩容/隔离需求再拆。

**REST 接口**

| Method | Path | 说明 |
|--------|------|------|
| POST | `/api/summary/templates` | 建模板 |
| GET | `/api/summary/templates?strategy_id=` | 列模板（按策略过滤） |
| GET | `/api/summary/templates/:id` | 模板详情 |
| PUT | `/api/summary/templates/:id` | 改模板 |
| DELETE | `/api/summary/templates/:id` | 删模板 |
| POST | `/api/summary` | 对某 round_trip 写总结（body: template_id + answers JSONB） |
| GET | `/api/summary?round_trip_id=` | 按 round_trip 查总结 |
| GET | `/api/summary/:id` | 总结详情 |
| PUT | `/api/summary/:id` | 改总结 |
| DELETE | `/api/summary/:id` | 删总结 |
| GET | `/api/summary/round-trips` | 查 round_trips 列表（同进程内读，供前端选择） |

**服务端约束**
- 所有接口从 JWT/会话解析 `trader_id`，**服务端强制按 `trader_id` 过滤/归属**，防越权读他人总结或写他人模板。
- 写总结时，服务端用 `FieldTypeRegistry` 按模板 `fields` 校验 `answers` 的类型合法性（不只信前端）；非法值返回 400。
- `round_trips` 与 `summaries` / `summary_templates` 同属 `services/trading` 进程私有表，settler 写、summary 路由读，均经同一 `sql` 连接，无跨进程直读。

---

## 4. 字段类型双端注册表（F-A）

满足用户明确要求：**可扩展（开闭原则）+ 每种类型绑定前端组件**。

### 后端 `FieldTypeRegistry`（在 summary 服务内，TS）

```ts
export type FieldType =
  | 'text' | 'number' | 'select' | 'score'
  | 'tags' | 'date' | 'multi-select';

export interface FieldTypeDef {
  type: FieldType;
  validate(value: unknown): { ok: true } | { ok: false; error: string };
  defaultValue(): unknown;
}

const fieldTypeRegistry = new Map<FieldType, FieldTypeDef>();
// 注册 7 种；新增第 8 种 = fieldTypeRegistry.set('new-type', def)，不动其他代码
```

### 前端 `fieldTypeRegistry.ts`（在 `crypto/web`）

```ts
export interface FieldComponentDef {
  type: FieldType;
  Component: React.FC<FieldProps>;  // 渲染该类型的输入控件
  defaultEmpty(): unknown;
}
// 7 种各绑一个 shadcn/ui 组件：
//   text→Textarea, number→Input[type=number], select→Select,
//   score→Slider/Rate, tags→TagInput, date→DatePicker, multi-select→MultiSelect
```

**契约**：JSONB 的 `answers` 只存 `{ field_id: value }`；前端按 `template.fields[].type` 查 registry 渲染对应组件、取默认值。模板 `fields` 结构示例：

```json
[
  { "id": "f1", "type": "text", "label": "本次交易最大的偏离点", "required": true },
  { "id": "f2", "type": "score", "label": "执行纪律评分", "options": [{"label":"差", "value":1}, ...] },
  { "id": "f3", "type": "multi-select", "label": "触发因素", "options": [{"label":"FOMO"},{"label":"踏空"},{"label":"消息面"}] }
]
```

**扩展性保证**：加类型只改两处 registry（后端校验 + 前端组件），不碰模板/总结 CRUD 主流程、不碰渲染主流程。

---

## 5. 前端页面结构（复用 pretrade-check 范式）

在 `crypto/web/src/pages/` 新增（仿 `pretrade-check/` 目录）：

- `summary-templates/` — 模板列表 + 模板编辑器（从 7 种类型选字段、配 label/required/options，实时预览）。
- `round-trip-summary/` — 写总结页（选 RoundTrip → 选模板 → 按 registry 渲染字段 → 提交）。
- `summary-detail/` — 查看某笔总结（按 `template_snapshot` 渲染历史作答）。
- 路由加到 `RoutesConfig.tsx`（**实际落地路径**，与初稿略有差异，以代码为真相源）：
  - `/summary/templates` — 模板列表
  - `/summary/templates/create` — 新建模板（编辑器复用 `SummaryTemplateEditorPage`）
  - `/summary/templates/:id/edit` — 编辑模板
  - `/summary/write` — 写总结（支持 `?roundTripId=` 预选 RoundTrip、`?summaryId=` 编辑已有总结）
  - `/summary` — 总结列表
  - `/summary/:id` — 总结详情（按 `template_snapshot` 渲染防漂移）
- **前端入口**：`components/Sidebar.tsx` 已新增「交易总结」分组菜单（模版列表 / 写总结 / 总结列表），从主界面可直接进入。
- 入口数据：RoundTrip 列表由 summary 服务 `GET /api/summary/round-trips` 代理提供，前端只依赖 summary 服务，不直接依赖 trading-engine。

**数据现状注意**：当前 `crypto/web` 的 `TradeRecord` 仍是前端 mock，且无 RoundTrip 聚合。总结功能上线需前端接入真实 `round_trips` 数据源（经 summary 服务），这是本期落地的前置联调项（见 §7 风险）。

---

## 6. 测试策略

- **引擎 `RoundTripSettler` 单测**：模拟 开仓→加仓→平仓 序列，断言生成一条 `closed` RoundTrip 且 `net_pnl` 正确；部分平仓不应误结算为 closed；同 symbol 多次开平交叉场景标记为已知限制（ponytail 范围外）。
- **summary 服务接口测试**：
  - 模板 CRUD 正常路径。
  - 写总结时字段类型校验：非法值（如 text 字段传 number、必填缺失）返回 400。
  - 越权：用 trader A 的 token 访问 trader B 的总结/模板返回 403。
  - 模板快照防漂移：改模板后，旧总结仍按 `template_snapshot` 正确展示。
- **前端测试**：字段 registry 渲染快照测试（仿 `PretradeCheckFormPage.test.tsx`）、模板编辑器必填校验。
- **JSONB 往返**：7 种类型 serialize→deserialize 后值保真。

---

## 7. 待决 / 风险（评审时确认）

1. **RoundTrip 展示字段**：已决定不冗余——`instrument_id REFERENCES instruments(id)`，展示名（含 exchange/symbol/name）经 `instruments` 反查。✅ 已解决。
2. **RoundTrip 的 `open` 态**：平仓未完成时是否写 `open` 行供提前总结？倾向首版仅 `closed` 可总结，简化。
3. **前端真实数据源联调**：`crypto/web` 当前 `TradeRecord` 为 mock，RoundTrip 列表需经 summary 路由（`GET /api/summary/round-trips`）接真实数据——**owner 服务已定为 `services/trading` 聚合进程，写入（settler）与读取（summary 路由）同进程同库，拓扑已明确**。✅ 已解决。
4. **trader_id 来源与鉴权**：
   - **settler 侧**：`round_trips.trader_id` 本期取平台**单一操作主体 ID**（所有 OKX 订单归同一主体），无需按交易员区分。
   - **summary 路由侧**：写/读接口从 JWT 解析 `trader_id`（`UUID`，对齐 `users.id`）。**当前 `services/trading` 无鉴权**（靠 `DEFAULT_USER_ID` 注入 `dev-user`，无 `requireAuth`）——需补鉴权。
   - **⚠️ 分层约束（修订）**：鉴权不能"复用 ai-orchestrator 的 JWT 校验"——`requireAuth`/`verifyToken` 现位于 `ai-orchestrator/server/src/middleware/auth.ts` 与 `auth/jwt.ts`，而按 §5 静态依赖规则 `ai-orchestrator`（上层）不可被 `services/trading`（下层）反向 import。正确做法：**本期先在 `shared/` 新建 auth 模块**（将 `requireAuth`/`verifyToken`/`JwtPayload` 从 orchestrator 下沉到 `shared/`，`JwtPayload` 已在 `shared/core-types/src/user.ts`），`ai-orchestrator` 与 `services/trading` 都改为从 `shared/` 引用。这一步是独立前置任务，且需改 orchestrator 现有 import。否则 §6 的越权 403 测试无法成立。
5. **`UNIQUE(round_trip_id)` 冲突处理**：同一笔交易重复提交走 `ON CONFLICT (round_trip_id) DO UPDATE`（upsert 更新已有总结），且服务端强制 `summaries.trader_id == round_trips.trader_id`，已在 §1 DDL 注释明确。✅ 已解决。
6. **归档同步完成事件发布点（后续优化，非本期必做）**：settler 首版用定时轮询（见 §2），故 `archive.sync.done` / `fill.landed` 事件发布点**降级为后续优化**——待需要实时聚合时，再给 `sync-engine` 的 `sync:fills`/`sync:orders`/`sync:server` 在写入 `trade_fills`/`trade_orders` 后补发布点，settler 切到事件订阅。**当前 `sync-engine` 的 `sync:server` 仅回 200、未发事件**，补发布点属未来工作量，排期单列。Rust 引擎 fill 发布点属**未来规划**（平台支持手动/自动交易时），本期不做。

---

## 8. 范围边界（YAGNI）

- **不做**复盘二次分析/统计聚合（本期仅总结 CRUD）。
- **不做**字段类型用户自定义扩展（仅内置 7 种，A1 已确认）。
- **不做**跨 symbol 多次开平精细拆分（ponytail 范围）。
- **不做**总结的分享/导出/评论（多用户隔离，仅本人可见，除非后续需求）。

---

## 9. 分期排期（已全部完成 ✅）

本设计虽有"一期闭环"的诱惑，但包含两个**与总结功能解耦的横切依赖**（`shared/` 鉴权插件、归档链路事件发布点），且前端当前为 mock 数据。硬塞一期会导致 PR 过大、Review 困难、任一依赖卡住全盘卡住。故分 **3 期**，核心原则：**先让后端逻辑闭环跑通（不依赖两个横切改动），再补前端真实联调，最后做生产化加固**。

> **2026-07-17 状态同步**：Phase A / B / C 均已落地，代码已合并至 `main`，测试通过。以下勾选为实际完成记录。

### Phase A — 后端核心闭环（无鉴权、轮询聚合）✅

> 目标：后端可端到端自测（curl / 测试脚本），不依赖任何横切改动。

- [x] §1 三张表 DDL（自动建表，仿 `pretrade.ts` 幂等建表，无独立迁移文件）
- [x] §3 Summary 服务 CRUD 路由 + `FieldTypeRegistry` 类型校验（owner 从 `DEFAULT_USER_ID` 注入，鉴权留 Phase C）
- [x] §2 `RoundTripSettler`：**定时轮询 `trade_fills`**（与 `sync:fills` 同频，如每小时）做差量聚合，不依赖发布点
- [x] §4 后端 `FieldTypeRegistry`（7 种类型校验）
- [x] §6 测试：聚合单测（开仓→加仓→平仓生成 closed RoundTrip、部分平仓不结算、净持仓 >0 不结算反例）、JSONB 7 种类型往返、字段校验 400

**完成判据**：后端能对任意已归档 OKX 订单聚合出 RoundTrip，并能写/读总结。✅

### Phase B — 前端 + 真实数据联调 ✅

> 目标：交易员真正可用。

- [x] §5 前端 3 个页面（`summary-templates/` / `round-trip-summary/` / `summary-detail/`）+ `RoutesConfig.tsx` 路由（仿 `pretrade-check` 注册方式）
- [x] §5 接 `GET /api/summary/round-trips` 真实数据，**替换 `crypto/web` 当前 `TradeRecord` mock**
- [x] §4 前端 `fieldTypeRegistry.tsx`（7 种类型绑定 shadcn/ui 组件）+ 模板编辑器实时预览
- [x] §6 测试：registry 渲染快照测试（仿 `PretradeCheckFormPage.test.tsx`）、模板编辑器必填校验、快照防漂移展示

**完成判据**：交易员能在 UI 上建模板、选 RoundTrip、写总结、查看历史。✅

### Phase C — 横切加固（鉴权下沉，可与 A/B 并行）✅

> 目标：生产化（多用户隔离）。可与 A/B 并行开发，不阻塞功能上线。
>
> **⚠️ 分层前置任务**：鉴权不能让 `services/trading` 反向 import `ai-orchestrator`。本期先在 `shared/` 新建 auth 模块（将 `requireAuth`/`verifyToken`/`JwtPayload` 从 `ai-orchestrator/server/src/{middleware/auth,auth/jwt}.ts` 下沉到 `shared/`，再让 `ai-orchestrator` 与 `services/trading` 都改从 `shared/` 引用。这一步需改动 orchestrator 现有 import，是独立任务。

- [x] **`shared/` auth 模块**：下沉 `requireAuth`/`verifyToken` 到 `@hon/edgeloop/shared-auth`，`ai-orchestrator` 改为从 `shared/` 引用（消除重复、修正分层）
- [x] **`services/trading` 加 `requireAuth` 中间件**：summary 路由接入鉴权，从 JWT 解析 `trader_id`（消解 §7:4 越权风险，§6 的 403 测试方成立）
- [x] §6 测试：越权 403（trader A 访问 trader B 的总结/模板）

**完成判据**：多用户隔离生效、全量测试通过。✅

> **归档链路事件发布点**（§7:6）已从本期移除，列为**后续优化**——settler 首版用定时轮询（Phase A），不进任何 Phase。待需实时聚合时单独排期。

### 分期依赖图

```
Phase A (后端闭环·定时轮询)  ──→  Phase B (前端联调)  ──→ 用户可用
     │                                         
     └──→  Phase C (shared/ 鉴权下沉 + trading 鉴权，并行)  ──→ 生产化
```

> **ponytail 标注**：Phase A 用轮询而非事件，是用最小改动跑通；Phase C 的事件发布点是"该有的优雅"，但不在首期关键路径上。先交付可用，再升级。

