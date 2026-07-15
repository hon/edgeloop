# 经验：归档/记录类表应外键引用已存在的「真相源表」，而非存原生标识字符串

- topic: `canonical-truth-source-fk`
- domain: `data-pipeline` / `trading-engine`
- related: lesson-021（持久化层单一真相源）、lesson-020（架构分层边界）、lesson-033（服务粒度判定）

## 上下文

ADR-005（本地交易数据归档）初版为 `trade_fills` / `trade_orders` 设计 DDL 时，把 `inst_id TEXT` 存成 OKX 原生 instId 字符串（如 `PUMP-USDT-SWAP`），并额外冗余一个 `exchange TEXT` 列，理由是「每张表冗余 exchange，一条 SQL 即可覆盖全平台」。

## 问题

项目 `src/data-storage/sync-engine/migrations/002-instruments.sql` **早已存在**一张 `instruments` 表，其注释明写：

> 作为所有交易标的的统一元数据真相源，供盘前检查、交易记录等功能通过 UUID FK 引用

即「交易记录应通过 UUID FK 引用 `instruments.id`」是这张表被创建时的**设计意图**。ADR 完全无视它，自己又存了一份原生字符串 + 冗余 exchange——既重复建模，又让「统一真相源」形同虚设。

## 根因

- 写 ADR 时**没有先盘点现有 migrations / specs 是否已有该实体的规范表**，凭空假设「每张表冗余 exchange 最省事」。
- 「exchange 冗余在每张表」是个被误用的原则：它适用于**没有专门真相源表**的场景；一旦项目已建了 `instruments` 这种规范表，冗余就与该表「统一真相源」的定位自相矛盾。

## 解决方案

1. 归档表去掉 `inst_id TEXT` 与冗余 `exchange TEXT`，改为 `instrument_id UUID NOT NULL REFERENCES instruments(id)`。
2. 唯一约束改为 `(instrument_id, trade_id)` / `(instrument_id, order_id)`（标的已蕴含 exchange，语义更准）。
3. 同步写入前，把 OKX `instId`（`PUMP-USDT-SWAP`）解析为 `(symbol, instrument_type)` → 查 `instruments` 得到 UUID `id` 再写入。
4. 迁移文件必须排在 `002-instruments.sql` 之后（FK 依赖）。

## 可迁移的通用原则（ponytail）

**新增一张「记录/归档某实体」的表前，先 grep `src/**/migrations` 与 `openspec/specs` 确认该实体（用户、标的、订单、symbol…）是否已有规范「真相源表」。有 → 外键引用它；没有 → 才新建并明确它成为真相源。** 不要为每个消费者重复存一份原生标识 + 冗余维度。

## 关联

- `knowledge/decisions/ADR-005-local-trade-data-archive.md`
- `openspec/specs/global/trade-data-archive-implementation-plan.md`
- `src/data-storage/sync-engine/migrations/002-instruments.sql`
- `openspec/specs/global/architecture-overview.md` §4.2（sync-engine 是数据入口唯一权威）、§5（依赖规则：下层不可 import 上层）
