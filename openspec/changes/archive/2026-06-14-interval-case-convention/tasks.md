# Interval 命名规范对齐 — 实施任务

## 1. 核心类型变更：interval.ts

- [x] 1.1 修改 `src/shared/core-types/src/interval.ts` 中的正则、TSDoc 和示例

  将正则从 `/^\d+[mhdw]$/` 改为 `/^\d+[smhDWM]$/`，更新 JSDoc 注释和示例：

  ```typescript
  /** K 线周期类型 — branded string，格式：
   *  - 日线以下（秒/分/时）用小写: `'30s'`, `'5m'`, `'1h'`
   *  - 日线以上（含）（日/周/月）用大写: `'1D'`, `'1W'`, `'1M'`
   */
  export type Interval = string & { __brand: 'Interval' }

  /**
   * 创建 Interval 值。
   *
   * @param s - 周期字符串，格式：数字 + 单位
   *   `s`=秒, `m`=分钟（小写）, `h`=小时（小写）,
   *   `D`=天（大写）, `W`=周（大写）, `M`=月（大写）
   * @returns 类型安全的 Interval
   * @throws 格式不匹配时抛出错误
   *
   * @example
   * ```ts
   * interval('15m') // => '15m' as Interval
   * interval('1D')  // => '1D' as Interval
   * interval('1W')  // => '1W' as Interval
   * interval('1M')  // => '1M' as Interval
   * interval('x')   // throws Error
   * ```
   */
  export function interval(s: string): Interval {
    if (!/^\d+[smhDWM]$/.test(s)) throw new Error('无效的周期格式')
    return s as Interval
  }
  ```

  验证: `pnpm --filter @hon/trading-agents-types build`

- [x] 1.2 更新 `src/shared/core-types/src/interval.test.ts` 中的测试用例

  ```typescript
  it('creates valid interval for "1m"', () => {
    expect(interval('1m')).toBe('1m')
  })

  it('creates valid interval for "1D"', () => {
    expect(interval('1D')).toBe('1D')
  })

  it('creates valid interval for "1W"', () => {
    expect(interval('1W')).toBe('1W')
  })
  ```

  验证: `pnpm --filter @hon/trading-agents-types test`

## 2. 文档更新

- [x] 2.1 更新 `openspec/specs/shared--core-types/spec.md` 中的 Interval 定义

  需要修改的章节：
  - `## K线周期` 段落后面的正则从 `^\d+[mhdw]$` 改为 `^\d+[smhDWM]$`
  - 更新代码示例中的正则和错误消息保持不变
  - 标准值列表: 从 `'1m'`、`'5m'`、`'15m'`、`'30m'`、`'1h'`、`'4h'`、`'1d'`、`'1w'` 改为 `'30s'`、`'1m'`、`'5m'`、`'15m'`、`'30m'`、`'1h'`、`'4h'`、`'1D'`、`'1W'`、`'1M'`
  - `### 需求: Interval 校验` 下的场景 "合法 Interval 创建": 传入值改为新格式
  - 新增场景 "旧格式被拒绝（BREAKING）"

- [x] 2.2 更新 `AGENTS.md` 中的 K 线周期约定

  第 55 行：将 `K线周期格式: Branded string 类型 — '1m', '5m', '1h', '1d'` 更新为：
  ```
  - K线周期格式: Branded string 类型
    - 日线以下（秒/分/时）用小写: `'30s'`, `'5m'`, `'1h'`
    - 日线以上（含）（日/周/月）用大写: `'1D'`, `'1W'`, `'1M'`
  ```

- [x] 2.3 更新 `src/shared/core-types/README.md` 中的 Interval 格式

  - 第 22-23 行: `interval('1d')` → `interval('1D')`
  - 第 42 行: 格式列表更新为 `'1m'`, `'5m'`, `'1h'`, `'1D'`, `'1W'`, `'1M'`

- [x] 2.4 更新 `src/strategy-signal/scanner/README.md` 中引用的周期格式

  第 69 行: `'1d'` → `'1D'`

## 3. 适配器层更新

- [x] 3.1 更新 `src/data-storage/sync-engine/src/sources/okx/mappers.ts`

  修改 `intervalToOkxBar()` 函数：由于日周现在已是大写传入，只需转换小时单位 `h → H`：

  ```typescript
  /**
   * 将统一 Interval 格式转为 OKX API 的 bar 参数格式。
   *
   * 转换规则：小时单位 `'1h'` → `'1H'`。
   * `'1m'`、`'1D'`、`'1W'` 保持原样（大小写已与 OKX 格式一致）。
   *
   * @param interval - 统一 Interval
   * @returns OKX bar 格式字符串
   */
  export function intervalToOkxBar(interval: Interval): string {
    return interval.replace(/h$/, 'H')
  }
  ```

  同时更新 TSDoc 中的示例说明（第 25 行）。

- [x] 3.2 更新 `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts`

  第 174 行: `const count = period === '1d' ? 5000 : 4000` → `const count = period === '1D' ? 5000 : 4000`
  
  第 44 行注释: `'1d'` → `'1D'`

- [x] 3.3 保持 `sync-eligibility.ts` 不变

  该文件已兼容大小写（`'1d'` 和 `'1D'` 都映射到 86_400_000），无需修改。注释中的示例无需强制更新为严格格式。

## 4. 源代码硬编码更新

- [x] 4.1 更新 `src/ai-orchestrator/server/src/clients/scanner-client.ts`

  所有 `'1d'`（默认值 4 处，注释 1 处）→ `'1D'`：
  - 第 12 行: 注释 `'1d'` → `'1D'`
  - 第 94 行: `body.interval ?? '1d'` → `body.interval ?? '1D'`
  - 第 119 行: 同上
  - 第 146 行: 同上

- [x] 4.2 更新 `src/strategy-signal/scanner/server/scanner-all-routes.ts`

  第 32、71 行: `interval = '1d'` → `interval = '1D'`

- [x] 4.3 更新 `src/strategy-signal/scanner/server/types.ts`

  第 9 行: 注释 `'1d'` → `'1D'`

- [x] 4.4 更新 `src/data-storage/sync-engine/src/sources/tickflow/types.ts`

  第 56 行: 注释 `'1d'` → `'1D'`

- [x] 4.5 更新 `src/data-storage/sync-engine/src/sources/tickflow/tickflow-adapter.ts`

  第 15、63 行: 注释中的 `'1d'` → `'1D'`

## 5. 测试文件更新

- [x] 5.1 更新 `src/ai-orchestrator/server/src/routes/admin.test.ts`

  全部 `'1d'` → `'1D'`（约 4 处）

- [x] 5.2 更新 `src/ai-orchestrator/server/src/routes/admin.e2e.test.ts`

  全部 `'1d'` → `'1D'`（约 3 处）

- [x] 5.3 更新 `src/apps/admin/web/src/test/mocks/handlers.ts`

  第 31、50 行: `'1d'` → `'1D'`

- [x] 5.4 更新 `src/market-interface/data/src/local-store.test.ts`

  全部 `'1d'` → `'1D'`（约 6 处）

- [x] 5.5 更新 `src/data-storage/sync-engine/test/` 下的测试文件

  - `db-writer.test.ts`: 第 86 行 `'1d'` → `'1D'`
  - `schema.test.ts`: 第 167 行 `'1d'` → `'1D'`
  - `sync-manager.test.ts`: 第 76 行 `'1d'` → `'1D'`
  - `sync-state.test.ts`: 全部 `'1d'` → `'1D'`（约 8 处）
  - `config.test.ts`: 第 14、20、40、42 行 `'1d'` → `'1D'`
  - `tickflow-adapter.test.ts`: 第 47 行 `'1d'` → `'1D'`

- [x] 5.6 更新 `src/strategy-signal/scanner/server/` 下的测试文件

  - `scanner.integration.test.ts`: 第 29 行 `'1d'` → `'1D'`
  - `scanner-service.test.ts`: 第 118、141、170 行 `'1d'` → `'1D'`

- [x] 5.7 更新 `src/apps/dashboard/web/src/test/mocks/handlers.ts`

  第 24 行: `interval: '1d'` → `interval: '1D'`

## 6. 配置文件更新

- [x] 6.1 更新 `data/market-data-sync/sync.config.json`

  将 `intervals` 数组和 `minIntervalMs` 中的 `"1d"` → `"1D"`:
  - 第 10 行: `"1d"` → `"1D"`
  - 第 29 行: `"1d"` → `"1D"`
  - 第 36 行: `"1d"` → `"1D"`

## 7. 校验

- [x] 7.1 构建并运行全部测试，确认无故障

  ```bash
  pnpm -r build
  pnpm -r test
  ```

  如果测试失败，逐个修复。
