---
title: 所有迁移 DDL 必须落在被扫描的唯一目录，跨目录 DDL 形成隐式顺序依赖
topic: migration-mechanism-scans-directory
related_skills: [doc-reviewer]
gotcha: 新表 DDL 必须放在 `src/data-storage/sync-engine/migrations/` 下并带 `NNN-` 前缀（如 `000-users.sql`）；散落在其它包目录（如 orchestrator 的 `migrations/`）的建表脚本不会被 `Writer.initialize()` / `db:migrate` 扫描，只会在全新数据库上以 `relation "xxx" does not exist` 的外键错误炸掉。
date: 2026-12-28
updated: 2026-12-28
---

# 所有迁移 DDL 必须落在被扫描的唯一目录

- domain: `data-pipeline`
- related: lesson-036（迁移执行机制应扫描目录）、lesson-035（归档表 FK 引用统一真相源）、lesson-041（dev seed 须匹配 UUID 列类型）

## 上下文

lesson-036 已把迁移执行端改成「扫描 `src/data-storage/sync-engine/migrations/*.sql` 按文件名升序执行」。但 `users` 表 DDL 仍留在 `src/ai-orchestrator/server/migrations/002-users.sql`，由 orchestrator 启动代码与 `scripts/seed-admin-user.ts` 各自单独执行。

同时 `001-init.sql` 的 `strategies` 表声明 `user_id UUID NOT NULL REFERENCES users(id)` —— 迁移序列内部对 `users` 有强依赖。

## 问题

在全新空数据库上执行迁移（`Writer.initialize()` / `pnpm db:migrate` / 集成测试）一律报 `relation "users" does not exist`：

- 执行端扫描的是 sync-engine 目录，orchestrator 目录的 `002-users.sql` 不在扫描范围内 → `users` 表根本没建。
- 顺序错位：即便 orchestrator 启动时手工执行了 002，也晚于 `instance.initialize()` 里已跑完的 `001-init.sql`。
- 旧的集成测试更糟：硬编码只跑 `001-init.sql`，连 002/003 都没执行。

## 根因

「迁移执行端扫描目录」不等于「迁移完整」。还缺一条约束：**所有参与同一依赖图的 DDL 必须在同一个被扫描的目录里**。把 DDL 拆到别的包目录并靠启动代码手工执行，会制造：

1. 隐式顺序依赖（执行时机由启动顺序而不是 `NNN-` 文件名决定）
2. 双真相源（orchestrator 里拷贝一份 DDL 会随 schema 演进漂移）
3. 测试/迁移脚本无法覆盖（`db:migrate` 不跑 orchestrator 目录）

## 解决方案

- 把 users DDL 移到 sync-engine 迁移目录首位 `000-users.sql`（`000-` 前缀显式表达「先于 001」），内容保持 `IF NOT EXISTS` 幂等。
- 删除 orchestrator 侧的 `002-users.sql` 与启动时手工执行代码；`Writer.initialize()` 统一执行全部迁移。
- `scripts/seed-admin-user.ts` 改读新路径，且文件缺失改为抛错而非静默跳过。
- 集成测试改为 `readdirSync(migrationsDir).filter(.sql).sort()` 依次执行全部迁移（与执行端同源），不再硬编码单个文件。

## 可迁移的通用原则（ponytail）

**迁移执行端扫描目录后，DDL 的放置位置就成为契约的一部分。** 新增/迁移建表语句前先回答：

1. 这张表会被哪个执行端创建？（`Writer.initialize()` / `db:migrate` / 测试）
2. 它依赖的表是否已在前缀更小的迁移文件里？（FK 依赖必须靠文件名排序可满足）
3. 有没有第二份 DDL 拷贝在别处被手工执行？（有 → 删除，保留单一真相源）

排序前缀不够用（新表要排在已有的最小序号之前）时，用 `000-` 而不是重排名 —— 避免改历史迁移文件名导致已有环境错乱。

## 关联

- `src/data-storage/sync-engine/migrations/000-users.sql`
- `src/data-storage/sync-engine/src/sink/writer.ts` — 目录扫描执行
- `src/market-interface/data/test/data-store.integration.test.ts` — 测试扫描目录
- `openspec/changes/fix-migration-users-order/` — 本变更
- `openspec/specs/data-storage--sync-engine--pg-writer/spec.md` — 已补「000-users 先于 001」需求
