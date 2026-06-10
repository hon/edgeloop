# 实施计划：sync-data/ → data/market-data-sync/

**Goal:** 将 `sync-data/` 目录重命名为 `data/market-data-sync/`，更新所有引用路径。

**Architecture:** 纯路径重构，无功能逻辑变更。涉及 3 个包（market-data-sync、market-data-local、scanner）的源文件路径 + 2 份文档 + .gitignore。

**Tech Stack:** TypeScript, pnpm workspaces

**验证基线:** `pnpm test` 全量通过

---

### 自检清单

- [x] spec coverage: `project-data-layout` 规范的每条 scenario 都有对应 task
- [x] 无占位符：tasks 中的所有代码片段均为最终实现，不含 `// TODO`
- [x] 类型安全：路径字符串变更不会影响类型系统
- [x] 文档同步：design doc 和 plan 中的路径引用全部更新
- [x] 无残留：迁移后项目中没有 `sync-data` 的硬编码引用（历史 git 记录除外）

---

## 1. 目录迁移 + .gitignore 更新

- [x] 1.1 创建新目录并迁移文件

```bash
# 创建目标目录
mkdir -p data/market-data-sync

# 迁移配置文件
git mv sync-data/sync.config.json data/market-data-sync/sync.config.json

# 迁移 .gitkeep
git mv sync-data/.gitkeep data/market-data-sync/.gitkeep

# 删除旧目录（git mv 后应已空，确认无残留文件）
rmdir sync-data 2>/dev/null || ls sync-data
```

- [x] 1.2 更新 `.gitignore`

文件：`.gitignore`（第 19-21 行）

将：
```
# 本地市场数据 — DuckDB 数据库和同步状态
sync-data/kline.db
sync-data/sync.state
```

改为：
```
# 本地市场数据 — DuckDB 数据库和同步状态
data/market-data-sync/kline.db
data/market-data-sync/sync.state
```

验证：
```bash
grep -n 'sync-data\|data/market-data' .gitignore
```

---

## 2. 更新 cli.ts 路径常量

文件：`packages/market-data-sync/src/cli.ts`（第 16 行）

```typescript
// 改前:
const SYNC_DATA_DIR = resolve(PROJECT_ROOT, 'sync-data')
// 改后:
const SYNC_DATA_DIR = resolve(PROJECT_ROOT, 'data/market-data-sync')
```

`DB_PATH`、`STATE_PATH`、`CONFIG_PATH` 均基于 `SYNC_DATA_DIR` 拼接，无需单独修改。

验证：
```bash
npx tsx packages/market-data-sync/src/cli.ts --status  # 应正常显示状态或"暂无同步记录"
```

---

## 3. 更新 local-plugin.ts 默认路径

文件：`packages/market-data-local/src/local-plugin.ts`

### 3.1 更新 JSDoc（第 48 行）

```typescript
// 改前:
// const plugin = new LocalDataSourcePlugin('sync-data/kline.db')
// 改后:
// const plugin = new LocalDataSourcePlugin('data/market-data-sync/kline.db')
```

### 3.2 更新构造参数默认值（第 67 行）

```typescript
// 改前:
constructor(private dbPath: string = 'sync-data/kline.db') {}
// 改后:
constructor(private dbPath: string = 'data/market-data-sync/kline.db') {}
```

验证：
```bash
grep -n 'kline.db' packages/market-data-local/src/local-plugin.ts
```

---

## 4. 更新 db.ts JSDoc

文件：`packages/market-data-local/src/db.ts`（第 10 行）

```typescript
// 改前:
// const db = new LocalDb('sync-data/kline.db')
// 改后:
// const db = new LocalDb('data/market-data-sync/kline.db')
```

---

## 5. 更新 scanner 回退路径

文件：`apps/scanner/server/index.ts`（第 62 行）

```typescript
// 改前:
process.env.LOCAL_DB_PATH || 'sync-data/kline.db',
// 改后:
process.env.LOCAL_DB_PATH || 'data/market-data-sync/kline.db',
```

---

## 6. 更新文档路径

### 6.1 更新 design doc

文件：`docs/superpowers/specs/2026-06-09-local-market-data-sync-design.md`

需替换 4 处 `sync-data` 引用（第 48、168、273、326 行）：

```
# 改前 → 改后
sync-data/kline.db → data/market-data-sync/kline.db
sync-data/sync.state → data/market-data-sync/sync.state
sync-data/sync.config.yaml → data/market-data-sync/sync.config.yaml
sync-data/ → data/market-data-sync/
```

### 6.2 更新 plan

文件：`docs/superpowers/plans/2026-06-09-local-market-data-sync.md`

需替换 12 处 `sync-data` 引用（第 47、364、484、511、1412、1560、1812、1816、1822、1823、1833、1834 行），规则同上。

---

## 7. 最终验证

- [x] 7.1 检查无残留 `sync-data` 引用

```bash
# 应只输出文档中的历史引用和 .git 记录
rg -n 'sync-data' --type-add 'code:*.{ts,js,json,md}' -t code | grep -v '.git/' | grep -v 'node_modules/'
```

允许的残留：git 历史记录、plan 文件中的旧路径（作为历史上下文）

- [x] 7.2 运行全量测试

```bash
pnpm test
```

预期结果：234/234 passed（无功能变更，仅路径修改）
