#!/bin/bash
# 一键创建隔离 worktree — 降低 friction 到 5 秒
#
# 用法: bash scripts/worktree-start.sh <change-name>
# 示例: bash scripts/worktree-start.sh add-user-auth
#       → 创建 .worktrees/opsx-add-user-auth/ + 分支 opsx/add-user-auth
#
# 与 /opsx-apply 的关系:
#   /opsx-apply 自动走此流程（AI 驱动时使用）
#   本脚本供手动开发 / 小改时快速进入隔离环境

set -euo pipefail

if [ $# -lt 1 ]; then
  echo "❌ 用法: bash scripts/worktree-start.sh <change-name>"
  echo "   示例: bash scripts/worktree-start.sh add-user-auth"
  exit 1
fi

CHANGE_NAME="$1"
BRANCH="opsx/${CHANGE_NAME}"
WORKTREE_PATH=".worktrees/opsx-${CHANGE_NAME}"
PROJECT_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || echo ".")

# 检查是否已在 worktree 中
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)
if [ "$GIT_DIR" != "$GIT_COMMON" ]; then
  echo "ℹ️  已在 worktree 中 ($(git rev-parse --show-toplevel))，跳过创建。"
  exit 0
fi

# 检查 worktree 是否已存在
if [ -d "$WORKTREE_PATH" ]; then
  echo "❌ Worktree 已存在: ${WORKTREE_PATH}"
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
echo "🧪 运行基线测试（首次可能较慢）..."
if pnpm test 2>/dev/null; then
  TEST_STATUS="✅ 全部通过"
else
  TEST_STATUS="⚠️  有失败（可能 main 分支上已有问题）"
fi

echo ""
echo "✅ Worktree 就绪!"
echo "   路径: ${PROJECT_ROOT}/${WORKTREE_PATH}"
echo "   分支: ${BRANCH}"
echo "   测试: ${TEST_STATUS}"
echo ""
echo "   下一步工作: cd ${WORKTREE_PATH}"
