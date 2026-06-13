#!/bin/bash
# 安装 git hooks — 将 core.hooksPath 指向 scripts/git-hooks/
set -euo pipefail

HOOKS_DIR="scripts/git-hooks"
PROJECT_ROOT=$(cd "$(dirname "$0")/../.." && pwd -P)
ABSOLUTE_HOOKS_DIR="${PROJECT_ROOT}/${HOOKS_DIR}"

git config core.hooksPath "$ABSOLUTE_HOOKS_DIR"
echo "✅ Git hooks installed (${ABSOLUTE_HOOKS_DIR})"
echo "   Pre-commit hook: 禁止在 main 分支直接 commit（必须使用 worktree）"
echo "   Pre-push hook: 禁止直接推送 main、鼓励备份 opsx/ 分支"
echo "   绕过（全局）: GIT_WORKFLOW_BYPASS=1 git <command>"
echo "   如需移除: git config --unset core.hooksPath"
