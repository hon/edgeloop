# Phase 1: 目录重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task.

**目标：** 将现有 `packages/*` 和 `apps/*` 按新架构分层迁移，跑通全量测试

**架构：** 6 层单向依赖结构 — `apps → ai-orchestrator → strategy-signal → trading-engine → market-interface` + `data-storage`，`shared/` 跨层共享

**技术栈：** git mv, pnpm workspace, TypeScript, tsup, Vitest

---

## 文件迁移映射

### Packages → 新位置

| 当前路径 | 目标路径 | 包名 (不变) |
|---------|---------|------------|
| `packages/core-types/` | `shared/core-types/` | `@hon/trading-agents-types` |
| `packages/market-data/` | `market-interface/data/` | `@hon/trading-agents/market-data` |
| `packages/market-data-tickflow-plugin/` | `market-interface/plugins/tickflow/` | `@hon/trading-agents/market-data-tickflow-plugin` |
| `packages/market-data-okx-plugin/` | `market-interface/plugins/okx/` | `@hon/trading-agents/market-data-okx-plugin` |
| `packages/market-data-sync/` | `data-storage/sync-engine/` | `@hon/trading-agents/market-data-sync` |
| `packages/market-data-local/` | `data-storage/local-db/` | `@hon/trading-agents/market-data-local` |

### Apps → 新位置

| 当前路径 | 目标路径 | 包名 (不变) |
|---------|---------|------------|
| `apps/scanner/` | `strategy-signal/scanner/` | `@hon/trading-agents/scanner` |
| `apps/scanner/web/` | `apps/dashboard/web/` | `@hon/trading-agents/scanner-ui` |

### 新建的空目录

```
apps/dashboard/        ← web 迁移到这里
ai-orchestrator/       ← 骨架 (Phase 3 填充)
trading-engine/        ← 骨架 (Phase 2 填充)
```

---

### Task 1: 创建目标目录结构

**Files:**
- Create: `market-interface/`
- Create: `market-interface/plugins/`
- Create: `strategy-signal/`
- Create: `data-storage/`
- Create: `shared/`
- Create: `apps/dashboard/`
- Create: `ai-orchestrator/` (空骨架)
- Create: `trading-engine/` (空骨架)

- [ ] **Step 1: 创建所有目标目录**

```bash
mkdir -p market-interface/plugins \
         strategy-signal \
         data-storage \
         shared \
         apps/dashboard \
         ai-orchestrator \
         trading-engine
```

- [ ] **Step 2: 验证目录已创建**

```bash
ls -d market-interface strategy-signal data-storage shared apps/dashboard ai-orchestrator trading-engine
# 预期: 所有目录存在
```

- [ ] **Step 3: 提交**

```bash
git add market-interface/ strategy-signal/ data-storage/ shared/ apps/dashboard/ ai-orchestrator/ trading-engine/
git commit -m "chore: create architecture tier directories"
```

---

### Task 2: git mv 所有 packages 到目标位置

**Files:**
- Move: `packages/core-types/` → `shared/core-types/`
- Move: `packages/market-data/` → `market-interface/data/`
- Move: `packages/market-data-tickflow-plugin/` → `market-interface/plugins/tickflow/`
- Move: `packages/market-data-okx-plugin/` → `market-interface/plugins/okx/`
- Move: `packages/market-data-sync/` → `data-storage/sync-engine/`
- Move: `packages/market-data-local/` → `data-storage/local-db/`

- [ ] **Step 1: 迁移 packages**

```bash
git mv packages/core-types/ shared/core-types/
git mv packages/market-data/ market-interface/data/
git mv packages/market-data-tickflow-plugin/ market-interface/plugins/tickflow/
git mv packages/market-data-okx-plugin/ market-interface/plugins/okx/
git mv packages/market-data-sync/ data-storage/sync-engine/
git mv packages/market-data-local/ data-storage/local-db/
```

- [ ] **Step 2: 确认迁移结果**

```bash
# 旧位置不应存在
ls packages/ 2>/dev/null | wc -l
# 预期: 0

# 新位置应存在
ls -d shared/core-types market-interface/data market-interface/plugins/tickflow market-interface/plugins/okx data-storage/sync-engine data-storage/local-db
# 预期: 所有路径都存在
```

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "chore: move packages to tier directories"
```

---

### Task 3: git mv scanner 服务并拆分 web 到 apps/dashboard

**Files:**
- Move: `apps/scanner/` → `strategy-signal/scanner/`
- Move: `strategy-signal/scanner/web/` → `apps/dashboard/web/`

- [ ] **Step 1: 迁移 scanner 根目录到 strategy-signal**

```bash
git mv apps/scanner/ strategy-signal/scanner/
```

- [ ] **Step 2: 将 web 从 strategy-signal 下迁移到 apps/dashboard**

```bash
git mv strategy-signal/scanner/web/ apps/dashboard/web/
```

- [ ] **Step 3: 确认结构**

```bash
# strategy-signal 下应有 scanner 但不含 web
ls strategy-signal/scanner/
# 预期: server/, package.json, tsconfig.json, tsup.config.ts, vitest.config.ts 等 (不含 web/)

# apps/dashboard 下应有 web
ls apps/dashboard/web/
# 预期: package.json, src/, vite.config.ts, index.html 等

# apps 下不应再有 scanner
ls apps/
# 预期: dashboard/ (不含 scanner/)
```

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "chore: move scanner to strategy-signal, dashboard web to apps"
```

---

### Task 4: 更新 pnpm-workspace.yaml

**Files:**
- Modify: `pnpm-workspace.yaml`

- [ ] **Step 1: 读取当前 workspace 配置**

```bash
cat pnpm-workspace.yaml
```

- [ ] **Step 2: 替换为新的包路径**

写入 `pnpm-workspace.yaml`:

```yaml
packages:
  - 'apps/dashboard/web'
  - 'strategy-signal/*'
  - 'market-interface/*'
  - 'market-interface/plugins/*'
  - 'data-storage/*'
  - 'shared/*'
```

- [ ] **Step 3: 验证 pnpm 能解析新 workspace**

```bash
pnpm ls -r 2>&1 | head -30
# 预期: 列出所有已迁移的包，无错误
```

- [ ] **Step 4: 提交**

```bash
git add pnpm-workspace.yaml
git commit -m "chore: update pnpm-workspace.yaml for new tier structure"
```

---

### Task 5: 更新 package.json names (可选 — 建议做)

**Files:**
- Modify: `shared/core-types/package.json` — `name` 字段
- Modify: `market-interface/data/package.json`
- Modify: `market-interface/plugins/tickflow/package.json`
- Modify: `market-interface/plugins/okx/package.json`
- Modify: `data-storage/sync-engine/package.json`
- Modify: `data-storage/local-db/package.json`
- Modify: `strategy-signal/scanner/package.json`
- Modify: `apps/dashboard/web/package.json`

包名建议改为反映新层级的命名，例如：

| 当前名 | 建议新名 | 说明 |
|--------|---------|------|
| `@hon/trading-agents-types` | `@tier/shared-core-types` | shared 层 |
| `@hon/trading-agents/market-data` | `@tier/market-data` | market 层 |
| `@hon/trading-agents/market-data-tickflow-plugin` | `@tier/market-plugin-tickflow` | market 层 |
| `@hon/trading-agents/market-data-okx-plugin` | `@tier/market-plugin-okx` | market 层 |
| `@hon/trading-agents/market-data-sync` | `@tier/data-sync-engine` | data 层 |
| `@hon/trading-agents/market-data-local` | `@tier/data-local-db` | data 层 |
| `@hon/trading-agents/scanner` | `@tier/strategy-scanner` | strategy 层 |
| `@hon/trading-agents/scanner-ui` | `@tier/app-dashboard` | apps 层 |

- [ ] **Step 1: 更新所有 package.json 的 name 字段**

对每个包，读取当前 `package.json`，修改 `name` 字段为映射表中的新名。

- [ ] **Step 2: 更新所有 cross-package dependencies**

查找所有引用了旧包名的文件，更新为新名：

```bash
# 查找所有引用了旧 @hon/trading-agents 名的文件
rg '@hon/trading-agents' --type-add 'all:*' -t all -l | grep -v node_modules
```

逐文件替换，例如：
- `strategy-signal/scanner/package.json` 的 `dependencies` 中的旧名 → 新名
- `market-interface/data/package.json` 的 `dependencies` 中的旧名 → 新名
- 等等

- [ ] **Step 3: 重新安装依赖**

```bash
pnpm install
```

- [ ] **Step 4: 验证包名变更**

```bash
pnpm ls -r 2>&1 | head -20
# 预期: 显示新包名，无 error
```

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "chore: rename packages to match tier conventions"
```

---

### Task 6: 运行全量测试

- [ ] **Step 1: 运行测试**

```bash
pnpm test 2>&1 | tail -20
```

预期输出: 全部测试通过，无 FAIL

如果测试失败，逐一检查：
1. import 路径是否使用了 workspace 包名（应该用包名，不是相对路径）
2. pnpm-workspace.yaml 是否覆盖了所有包
3. 检查 tsconfig.json 中的 `references` 是否需要更新

- [ ] **Step 2: 类型检查**

```bash
pnpm typecheck 2>&1
# 预期: 无类型错误
```

---

### Task 7: 最终清理与提交

- [ ] **Step 1: 删除空的旧目录**

```bash
rmdir packages/ 2>/dev/null; rmdir apps/scanner/ 2>/dev/null; ls packages/ 2>/dev/null || echo "packages/ is gone"
```

- [ ] **Step 2: 确认工作区干净**

```bash
git status
# 预期: clean
```

- [ ] **Step 3: 最终提交**

```bash
git add -A
git commit -m "chore: cleanup empty old directories"
```

---

## 验证清单

- [ ] `pnpm ls -r` 列出所有包，无缺失
- [ ] `pnpm build` 全量构建通过
- [ ] `pnpm test` 所有测试通过
- [ ] `pnpm typecheck` 无类型错误
- [ ] `git status` 干净，无残留文件
- [ ] 目录结构与 `openspec/specs/global/architecture-overview.md` 一致
