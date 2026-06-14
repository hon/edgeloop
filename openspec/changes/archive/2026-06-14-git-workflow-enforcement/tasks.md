# Git Workflow Enforcement — Implementation Plan

> **For agentic workers:** Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 通过 git hook 和归档自动清理来保障 git 工作流策略得以执行

**Architecture:** 两个独立层面 — (1) pre-push hook 在推送时阻断违规；(2) 归档 skill 增强在归档结束后自动清理残留。互不依赖，可并行实施。

**Tech Stack:** Bash/git hook, Markdown (skill 文档)

---

### Task 1: 创建 pre-push hook 脚本

**Files:**
- Create: `scripts/git-hooks/pre-push`

- [x] **Step 1: 创建 scripts/ 目录和 hook 文件**

```bash
mkdir -p scripts/git-hooks
touch scripts/git-hooks/pre-push
chmod +x scripts/git-hooks/pre-push
```

- [x] **Step 2: 编写 pre-push hook 核心逻辑**

创建 `scripts/git-hooks/pre-push`，内容如下：

```bash
#!/bin/bash
# Git pre-push hook — 推送策略执行
# 由 core.hooksPath 激活，详见 install-hooks.sh
#
# 策略:
#   1. 禁止直接推送 main（必须通过 opsx/ 分支走合并流程）
#   2. 鼓励推送 opsx/ 分支到远程做备份
#   3. CI 环境中自动跳过

set -euo pipefail

# CI 环境跳过
if [ -n "${CI:-}" ] || [ -n "${GITHUB_ACTIONS:-}" ] || [ -n "${OPENCODE_CHILD_SESSION:-}" ]; then
  exit 0
fi

# 检查是否设置了 hooksPath（未设置时提醒）
if [ "$(git config core.hooksPath)" != "scripts/git-hooks" ]; then
  echo "⚠️  Git hooks 未安装，请运行: bash scripts/git-hooks/install-hooks.sh" >&2
fi

# 读取 stdin 中推送的引用信息
# 格式: <local-ref> <local-sha1> <remote-ref> <remote-sha1>
while read local_ref local_sha remote_ref remote_sha; do
  # 仅检查推送到 main 的情况
  if [ "$remote_ref" = "refs/heads/main" ]; then
    # 检查推送的 commit 是否为 merge commit（有至少两个父节点）
    # 如果是直接推送的 commit（非合并），拒绝
    parent_count=$(git cat-file -p "$local_sha" 2>/dev/null | grep "^parent " | wc -l | tr -d ' ')
    if [ "$parent_count" -lt 2 ]; then
      echo ""
      echo "❌ 禁止直接推送 main 分支。"
      echo "   请通过 opsx/<功能名> 分支开发，合并后再推送:"
      echo ""
      echo "   git checkout -b opsx/your-feature"
      echo "   # ... 开发完成后 ..."
      echo "   git checkout main && git merge opsx/your-feature --no-ff"
      echo "   git push origin main"
      echo ""
      exit 1
    fi
  fi

  # 推送 opsx/ 分支时鼓励备份
  if [[ "$local_ref" = refs/heads/opsx/* ]]; then
    echo "💡 提示: opsx/ 分支已推送到远程，定期推送可防止本地数据丢失。"
  fi
done

exit 0
```

**验证方法:** 确保文件可执行且有正确 shebang

```bash
file scripts/git-hooks/pre-push
# 预期输出: scripts/git-hooks/pre-push: Bourne-Again shell script text executable
```

- [x] **Step 3: 创建 install-hooks.sh**

创建 `scripts/git-hooks/install-hooks.sh`，用于配置 hooks 路径：

```bash
#!/bin/bash
# 安装 git hooks — 将 core.hooksPath 指向 scripts/git-hooks/
set -euo pipefail

HOOKS_DIR="scripts/git-hooks"
PROJECT_ROOT=$(cd "$(dirname "$0")/../.." && pwd -P)
RELATIVE_HOOKS_DIR="${PROJECT_ROOT}/${HOOKS_DIR}"

git config core.hooksPath "$RELATIVE_HOOKS_DIR"
echo "✅ Git hooks installed ($RELATIVE_HOOKS_DIR)"
```

```bash
chmod +x scripts/git-hooks/install-hooks.sh
```

**验证方法:**

```bash
bash scripts/git-hooks/install-hooks.sh
git config core.hooksPath
# 预期输出: /absolute/path/to/scripts/git-hooks
```

---

### Task 2: 更新 package.json 添加 setup-hooks script

**Files:**
- Modify: `package.json`

- [x] **Step 1: 在 scripts 中添加 setup-hooks**

编辑 `package.json` 的 `"scripts"` 对象，添加：

```json
"setup-hooks": "bash scripts/git-hooks/install-hooks.sh"
```

放在 `"inventory:status"` 条目之后。

**验证方法:**

```bash
pnpm run setup-hooks
# 预期输出: ✅ Git hooks installed (...)
```

---

### Task 3: 增强 openspec-archive-change skill — 归档后自动清理

**Files:**
- Modify: `.opencode/skills/openspec-archive-change/SKILL.md`

- [x] **Step 1: 阅读当前 skill 文件的步骤 5（归档执行）和步骤 6（摘要展示）**

当前 skill 结构：
- 步骤 5: 执行归档（`mv` 变更目录到 archive）
- 步骤 6: 显示摘要

需要在步骤 5 之后、步骤 6 之前插入清理步骤。

- [x] **Step 2: 在步骤 5 后插入步骤 6「清理残留」（当前步骤 6 改为 7）**

在步骤 5 的结束和 "6. Display summary" 之间插入以下内容：

```markdown
6. **Clean up residual artifacts**

   After a successful archive move, perform these cleanup operations:

   a. **Delete active change directory** (already done by the mv in step 5 — no extra action needed)

   b. **Delete local opsx/ feature branch**

      ```bash
      # Check if a branch opsx/<name> exists locally
      if git branch --list "opsx/<name>" | grep -q "opsx/<name>"; then
        # Safe delete (only if merged)
        git branch -d "opsx/<name>" && echo "🧹 Deleted local branch opsx/<name>"
      else
        echo "ℹ️  No local branch opsx/<name> to clean up"
      fi
      ```

   c. **Check and offer to delete remote opsx/ branch**

      ```bash
      # Check if remote branch exists
      if git ls-remote --heads origin "opsx/<name>" 2>/dev/null | grep -q "refs/heads/opsx/<name>"; then
        echo "🌐 远程分支 opsx/<name> 存在于 origin。是否删除？(y/N)"
        # Read user input — if 'y' or 'Y', delete
        # Otherwise, skip
      fi
      ```

      Use **AskUserQuestion tool** for this step:
      > Remote branch `opsx/<name>` exists on origin. Delete it? (y/N)

      If user confirms:
      ```bash
      git push origin --delete "opsx/<name>"
      echo "🧹 Deleted remote branch opsx/<name>"
      ```

   d. **Prune stale worktree references**

      ```bash
      git worktree prune
      echo "🧹 Worktree references pruned"
      ```
```

- [x] **Step 3: 调整步骤 6 的编号为 7，并更新摘要模板**

将原来的 "6. Display summary" 改为 "7. Display summary"。在摘要输出的完整版末尾输出清理结果：

```
**Cleanup:** ✓ Local branch deleted | ✓ Remote branch deleted | ✓ Worktree pruned
```

（具体状态根据实际执行情况填充）

- [x] **Step 4: 验证 skill 文件格式完整性**

```bash
# 确保 markdown 格式正确，步骤编号连续
grep -n "^[0-9]\. " .opencode/skills/openspec-archive-change/SKILL.md
# 预期: 1. 2. 3. 4. 5. 6. 7. 连续编号
```

---

### Task 4: 更新 cto-orchestrate skill — 补充归档阶段清理步骤

**Files:**
- Modify: `.opencode/skills/cto-orchestrate/SKILL.md`

- [x] **Step 1: 定位功能流程阶段五中的合并归档描述**

当前第 232-236 行：
```
3. **合并与归档**
   - 文档同步完成后，合并到主分支：`git checkout main && git merge <branch> --no-ff`
   - 推送：`git push origin main`
   - 使用 `/opsx-archive` 归档变更
```

- [x] **Step 2: 在推送步骤后追加分支清理提醒**

修改为：

```markdown
3. **合并与归档**
   - 文档同步完成后，合并到主分支：`git checkout main && git merge <branch> --no-ff`
   - 推送：`git push origin main && git push origin <branch>`
   - 使用 `/opsx-archive` 归档变更（归档时会自动清理本地/远程分支和 worktree）
```

并在该列表下方加一条说明：

> **注意**: `/opsx-archive` 现在包含自动清理步骤：删除 active 变更目录、删除已合并的本地 `opsx/` 分支、询问删除远程分支、清理 worktree 残留。归档完成后无需手动清理。

- [x] **Step 3: Bug 流程阶段四中的分支删除步骤保持，确保一致性**

Bug 流程第 112 行已经包含 `git branch -d <branch-name>`，保持不变。

---

### Task 5: 验证与功能测试

- [x] **Step 1: 验证 pre-push hook 的 main 阻截功能**

```bash
# 安装 hooks
bash scripts/git-hooks/install-hooks.sh

# 创建测试分支，直接提交到 main 模拟（不实际推送）
git checkout -b test-hook-main
echo "# test" >> README.md
git add README.md && git commit -m "test: 模拟直接提交"
# 模拟 push 到 main 的场景 — 通过 pipe 输入 mock refs
echo "refs/heads/main abc123 refs/heads/main def456" | bash scripts/git-hooks/pre-push
# 预期: 非零退出码 + 错误信息
```

- [x] **Step 2: 验证 pre-push hook 允许 opsx/ 推送**

```bash
echo "refs/heads/opsx/test-feature abc123 refs/heads/opsx/test-feature def456" | bash scripts/git-hooks/pre-push
# 预期: 零退出码
```

- [x] **Step 3: 验证 CI 环境跳过**

```bash
CI=true echo "refs/heads/main abc123 refs/heads/main def456" | bash scripts/git-hooks/pre-push
# 预期: 零退出码（无输出）
```

- [x] **Step 4: 清理测试分支**

```bash
git checkout main
git branch -D test-hook-main
```
