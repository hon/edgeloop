---
tags: [testing, integration-test, external-api, pytdx, data-sync]
related: [src/data-storage/sync-engine/src/sources/pytdx/, src/data-storage/sync-engine/src/sources/pytdx/mappers.ts]
date: 2026-06-13
importance: high
domain: [数据管道]
---

# 与外部 API 交互必须用真实数据验证连通性和格式

## 上下文

开发 PYTDX 数据源适配器时，所有单元测试使用 mock 数据（伪造的 JSON 输出、模拟的 Python 子进程返回值），测试全部通过后提交归档。然而首次实际运行时接连出现 4 个阻断性错误：

1. TDX 主站全部连接超时
2. K 线数据解析后 `timestampStart` 为 NaN
3. 证券列表因 GBK 解码崩溃
4. 单次请求超过 800 条时服务器静默返回空

## 问题/现象

| 问题 | 测试中 | 实际运行 |
|------|--------|---------|
| 主站可达性 | mock 了子进程，不涉及网络 | 4 个 IP 全部超时，需换主站 |
| 日期解析 | mock 数据没暴露格式问题 | `toISODateTime` 逻辑错误所有行 NaN |
| GBK 解码 | mock 证券名全为 ASCII | 真实数据含非法 GBK 序列，`decode()` 抛异常 |
| 分页限制 | 测试用 count=5 | 真实 count=5000 时服务器返回空 |

## 根因分析

问题的共同模式是：**与外部 API/服务交互的代码，只用 mock 测试覆盖不到真实世界的各种边界**。具体来说：

1. **连通性是隐式假设** — 代码假设主站 IP 列表有效，但外部环境（主站下线、网络策略变更）不受测试控制
2. **接口契约可能隐含未文档化的限制** — pytdx 的 `get_security_bars` 没有文档说明 count 上限
3. **数据格式与文档不一致** — 返回的日期格式 `'2026-06-08 15:00'` 不是标准 ISO，mapper 按错误预期解析

## 结论/方案

对于涉及外部 API/数据源的功能，测试策略应分层：

```
单元测试（快，mock 数据）→ 验证逻辑正确性
      ↓
冒烟测试（慢，真实调用）→ 验证连通性 + 真实数据格式
```

**开发完成的标准**：不是"单元测试通过"，而是"至少有一条冒烟测试在真实环境跑通"。

对于 PYTDX 这类数据源，冒烟测试至少应覆盖：

```ts
it('should connect to TDX and fetch real data', async () => {
  const rows = await adapter.fetchKlines('600519', '1d', 0, Date.now())
  expect(rows.length).toBeGreaterThan(0)
  expect(rows[0].timestampStart).not.toBeNaN()
  expect(rows[0].dateClosed).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})
```

这条测试不 mock 任何东西，直接调用真实服务器。它慢（可能 10 秒），但每次环境变更或主站列表更新后至少跑一次。

## 相关参考
- `src/data-storage/sync-engine/src/sources/pytdx/fetcher.py` — TDX 主站列表和分页逻辑
- `src/data-storage/sync-engine/src/sources/pytdx/mappers.ts` — 日期解析函数
- `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts` — 适配器实现
