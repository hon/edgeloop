## 1. Docker 环境 + 迁移 SQL

- [x] 1.1 创建 `docker-compose.yml`：PG17 + TimescaleDB 容器，含 healthcheck、持久化 volume
- [x] 1.2 创建 `src/data-storage/sync-engine/migrations/001-init.sql`：7 张表建表 + Hypertable 注册
- [x] 1.3 添加 `db:*` scripts 到根 `package.json`：`db:up`、`db:down`、`db:wait`、`db:migrate`、`db:reset`
- [ ] 1.4 验证：`docker compose up -d && docker compose exec postgres pg_isready` 确认 PG 就绪

## 2. 测试数据生成脚本

- [x] 2.1 创建 `scripts/phase0-data-gen.ts`：生成 kline_crypto 测试数据（含边界值、正常值、极端值）
- [x] 2.2 实现数据生成器：生成 100k 行 crypto K 线数据，时间戳单调递增，OHLCV 值符合真实分布
- [x] 2.3 实现双写逻辑：将同一批数据写入 DuckDB 和 PG（确保输入完全一致）
- [x] 2.4 添加 `--quick` 模式（10k 行）和 `--table` 参数支持 kline_a 数据生成

## 3. Phase 0 验证脚本（0.2 ~ 0.6）

- [x] 3.1 创建 `scripts/phase0-verify.ts` 主框架：CLI 参数解析、连接管理、报告生成
- [x] 3.2 实现 0.2：BIGINT 范围查询性能对比（DuckDB vs PG，含 EXPLAIN ANALYZE）
- [x] 3.3 实现 0.3：DECIMAL vs DOUBLE 聚合精度对比（SUM/AVG 在两张表上的误差计算）
- [x] 3.4 实现 0.4：PG 大小写敏感性验证（`"interval"` vs `interval` 等 7 列的引用测试）
- [x] 3.5 实现 0.5：TIMESTAMPTZ 转换开销基准测试
- [x] 3.6 实现 0.6：读取 DuckDB schema 确认 kline_a OHLC 实际存储类型
- [x] 3.7 实现统一报告输出：`phase0-report.md` + `phase0-report.json`

## 4. 执行验证与收尾（需 Docker 环境）

- [ ] 4.1 执行 db:up 启动 PG，运行 db:migrate 建表
- [ ] 4.2 运行 `npx tsx scripts/phase0-data-gen.ts --rows 100000` 生成并双写数据
- [ ] 4.3 运行 `npx tsx scripts/phase0-verify.ts` 执行全部 6 项检查
- [ ] 4.4 检查 `phase0-report.md` 是否全部 PASS，误差 ≤ 0.01%
- [ ] 4.5 归档报告到 `openspec/specs/global/phase0-report-<date>.md`

## 5. 自检清单

- [ ] 5.1 Docker PG 容器可正常启动和停止
- [ ] 5.2 `001-init.sql` 可重复执行（`IF NOT EXISTS` 保证幂等）
- [ ] 5.3 所有 7 张表在 PG 中存在且列名与 DuckDB 一致
- [ ] 5.4 TimescaleDB 扩展已启用，hypertable 已注册
- [ ] 5.5 数据生成器的随机种子可复现
- [ ] 5.6 验证脚本每个检查项独立运行不依赖顺序
- [ ] 5.7 报告 JSON 可被 `JSON.parse()` 解析
