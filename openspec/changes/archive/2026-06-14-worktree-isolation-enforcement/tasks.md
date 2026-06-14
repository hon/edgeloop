# Worktree Isolation Enforcement — Implementation Plan

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 通过 pre-commit hook 强制 worktree 隔离 + 一键 worktree 创建脚本降低 friction

**Architecture:** 两层独立 — (1) pre-commit hook 在 commit 阶段拦截 main 上的直接修改；(2) worktree-start.sh 一键创建隔离环境。互不依赖，可并行实施。

**Tech Stack:** Bash/git hook, git worktree

---

### Task 1: 创建 pre-commit hook

**Files:**
- Create: `scripts/git-hooks/pre-commit`

- [x] **Step 1: 创建 pre-commit hook 文件**

```bash
touch scripts/git-hooks/pre-commit
chmod +x scripts/git-hooks/pre-commit
```

- [x] **Step 2: 编写核心逻辑**

创建 `scripts/git-hooks/pre-commit`，完整内容如下：

```bash
#!/bin/bash
# Git pre-commit hook — worktree 隔离强制检查
#
# 策略:
#   1. main 分支 + 不在 worktree → 阻断
#   2. main 分支 + 在 worktree → 允许（合法合并 worktree）
#   3. opsx/ 分支 + 不在 worktree → 警告但不阻断
#   4. CI/绕过变量 → 跳过

set -euo pipefail

# CI 环境跳过
if [ -n "${CI:-}" ] || [ -n "${GITHUB_ACTIONS:-}" ] || [ -n "${OPENCODE_CHILD_SESSION:-}" ]; then
  exit 0
fi

# 显式绕过
if [ -n "${GIT_WORKFLOW_BYPASS:-}" ]; then
  echo "⚠️  GIT_WORKFLOW_BYPASS 已设置，跳过 pre-commit 检查" >&2
  exit 0
fi

BRANCH=$(git branch --show-current 2>/dev/null || echo "")
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)

# 检测是否在 worktree 中
IN_WORKTREE=false
if [ "$GIT_DIR" != "$GIT_COMMON" ]; then
  IN_WORKTREE=true
fi

# main 分支检查
if [ "$BRANCH" = "main" ]; then
  if [ "$IN_WORKTREE" = false ]; then
    echo ""
    echo "❌ 禁止在 main 分支直接提交代码。"
    echo "   请在隔离 worktree 中开发："
    echo ""
    echo "   方法一（推荐）: /opsx-apply <change-name>"
    echo "   方法二（快速）: bash scripts/worktree-start.sh <change-name>"
    echo ""
    echo "   紧急绕过: GIT_WORKFLOW_BYPASS=1 git commit"
    echo "   （仅限基础设施变更等无法使用 worktree 的合法场景）"
    echo ""
    exit 1
  fi
  # 在 worktree 中的 main — 允许（合法合并 worktree 场景）
  exit 0
fi

# opsx/ 分支不在 worktree 中 — 警告但不阻断
if [ "$IN_WORKTREE" = false ]; then
  echo "⚠️  当前在分支 '$BRANCH' 但未使用 worktree 隔离。" >&2
  echo "   建议使用: bash scripts/worktree-start.sh $(echo "$BRANCH" | sed 's|opsx/||')" >&2
fi

exit 0
```

**验证方法:** 确保文件可执行

```bash
file scripts/git-hooks/pre-commit
# 预期: scripts/git-hooks/pre-commit: Bourne-Again shell script text executable
```

---

### Task 2: 创建一键 worktree 脚本

**Files:**
- Create: `scripts/worktree-start.sh`

- [x] **Step 1: 创建脚本文件**

```bash
touch scripts/worktree-start.sh
chmod +x scripts/worktree-start.sh
```

- [x] **Step 2: 编写 worktree-start.sh**

创建 `scripts/worktree-start.sh`，完整内容如下：

```bash
#!/bin/bash
# 一键创建隔离 worktree — 降低 friction 到 5 秒
#
# 用法: bash scripts/worktree-start.sh <change-name>
# 示例: bash scripts/worktree-start.sh add-user-auth
#       创建 .worktrees/opsx-add-user-auth/ + 分支 opsx/add-user-auth

set -euo pipefail

if [ $# -lt 1 ]; then
  echo "❌ 用法: bash scripts/worktree-start.sh <change-name>"
  echo "   示例: bash scripts/worktree-start.sh add-user-auth"
  exit 1
fi

CHANGE_NAME="$1"
BRANCH="opsx/${CHANGE_NAME}"
WORKTREE_PATH=".worktrees/opsx-${CHANGE_NAME}"
PROJECT_ROOT=$(git rev-parse --show-toplevel)

# 检查是否已在 worktree 中
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)
if [ "$GIT_DIR" != "$GIT_COMMON" ]; then
  echo "ℹ️  已在 worktree 中 ($(git rev-parse --show-toplevel))，跳过创建。"
  exit 0
fi

# 检查 worktree 是否已存在
if [ -d "$WORKTREE_PATH" ]; then
  echo "❌ worktree 已存在: ${WORKTREE_PATH}"
  echo "   如要继续，请先删除: git worktree remove ${WORKTREE_PATH}"
  exit 1
fi

# 检查分支是否已存在
if git branch --list "$BRANCH" | grep -q "$BRANCH"; then
  echo "❌ 分支已存在: ${BRANCH}"
  echo "   如需基于已有分支创建 worktree: git worktree add ${WORKTREE_PATH} ${BRANCH}"
  exit 1
fi

echo "🚀 正在创建 worktree: ${WORKTREE_PATH} (分支: ${BRANCH})"

# 创建 worktree
git worktree add "$WORKTREE_PATH" -b "$BRANCH" 2>&1 | tail -1

cd "$WORKTREE_PATH"

# 安装依赖
echo "📦 安装依赖..."
if [ -f "pnpm-lock.yaml" ]; then
  pnpm install --frozen-lockfile 2>/dev/null || pnpm install
else
  pnpm install
fi

# 基线测试
echo "🧪 运行基线测试..."
pnpm test 2>/dev/null && TEST_STATUS="✅ 通过" || TEST_STATUS="⚠️  有失败（可能在 main 上已有问题）"

echo ""
echo "✅ Worktree 就绪!"
echo "   路径: ${PROJECT_ROOT}/${WORKTREE_PATH}"
echo "   分支: ${BRANCH}"
echo "   测试: ${TEST_STATUS}"
echo ""
echo "   下一步: cd ${WORKTREE_PATH}"
```

**验证方法:**

```bash
bash scripts/worktree-start.sh
# 预期: 输出用法提示（无参数时）
```

---

### Task 3: 验证与功能测试

- [x] **Step 1: 测试 pre-commit — main + 不在 worktree → 阻断**

```bash
# 需要 mock 为 main 分支且不在 worktree
# 使用脚本模拟（不实际创建）
GIT_SKIP_CHECKS=1 bash scripts/git-hooks/pre-commit
```

实际上需要在正确的 git 上下文中测试。当前我们就在 main 上且不在 worktree，所以可以直接测试：

```bash
bash scripts/git-hooks/pre-commit
# 预期: 输出错误信息，exit 1
```

- [x] **Step 2: 测试 pre-commit — CI 环境跳过**

```bash
CI=true bash scripts/git-hooks/pre-commit
# 预期: exit 0，无输出
```

- [x] **Step 3: 测试 pre-commit — bypass 跳过**

```bash
GIT_WORKFLOW_BYPASS=1 bash scripts/git-hooks/pre-commit
# 预期: 输出绕过警告，exit 0
```

- [x] **Step 4: 测试 worktree-start.sh 无参数**

```bash
bash scripts/worktree-start.sh
# 预期: 输出用法提示，exit 1
```
