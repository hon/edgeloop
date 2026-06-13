## Context

上一轮改进（git-workflow-enforcement）添加了 pre-push hook，阻止直接推送 main，但不阻止在 main 上 commit。需要补上 pre-commit 层的防护。

同时，worktree 创建流程有三个 pain points：
1. 需要手动运行 `git worktree add` 并记住语法
2. 需要手动 `pnpm install`
3. 需要手动跑基线测试

这些摩擦导致开发者选择跳过。

## Goals / Non-Goals

**Goals:**
- 在 main 上 commit 时检测 worktree 状态，非 worktree 则阻断
- 提供一键 worktree 创建脚本，5 秒内完成创建工作空间
- 在 pre-push 中补充 worktree 来源检测（辅助信息，非阻断）

**Non-Goals:**
- 不修改现有的 worktree 使用策略（仍在 `.worktrees/` 下）
- 不修改现有的 `/opsx-apply` 流程
- 不涉及之前已归档的 spec/workflow--git-hooks 的同步（留待单独处理）

## Decisions

### 决策 1: pre-commit 阻断策略

| 场景 | 分支 | 在 worktree 中？ | 行为 |
|------|------|-----------------|------|
| 正确流程 | opsx/xxx | 是 | ✅ ALLOW |
| 合规合并 | main | 是 | ✅ ALLOW（合法合并 worktree 场景） |
| 违规 | main | 否 | ❌ BLOCK，引导使用 `/opsx-apply` |
| 边缘情况 | opsx/xxx | 否 | ⚠️ WARN 但不阻断 |

判定方法：
```bash
# 是否在 worktree 中：git dir != common dir
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)
IN_WORKTREE=$([ "$GIT_DIR" != "$GIT_COMMON" ] && echo true || echo false)
```

### 决策 2: pre-push 增强

在 pre-push 中，当推送到 main 时，额外检查推送的 commit 是否为在 worktree 中创建的（通过 commit message 或 git notes 标记）。但这种方法不可靠——commit 本身不携带"在哪创建的"信息。

更实用的做法：在 pre-push 中直接检查当前是否在 worktree 中，如果不是且在推送到 main，给出提示。

但这一步已经合并到了上一轮的 pre-push hook 逻辑中（merge commit 检查）。本次不再重复。

### 决策 3: 一键 worktree 脚本设计

`scripts/worktree-start.sh <change-name>` 的工作流：

1. 在 `.worktrees/` 下创建 worktree，分支 `opsx/<change-name>`
2. `cd` 到 worktree
3. 运行 `pnpm install --frozen-lockfile`（更快，不更新 lockfile）
4. 运行项目测试确保基线通过
5. 输出 worktree 路径和下一步指引

设计目标：**从输入名字到进入可用环境，不超过 5 秒**。

### 决策 4: 与现有 worktree 创建流程的关系

`scripts/worktree-start.sh` 不替代 `/opsx-apply` 中的 `using-git-worktrees` skill，而是提供 CLI 快捷方式。两者关系：

| 途径 | 适用场景 | friction |
|------|---------|---------|
| `/opsx-apply` | AI 驱动开发（自动创建 worktree） | 低（由 agent 执行） |
| `scripts/worktree-start.sh` | 手动开发 / 小改 | 极低（5 秒） |
| 手动 `git worktree add` | 高级用法 | 高 |

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| pre-commit hook 误阻断合法操作（如在 main 的 worktree 中开发） | hook 会检测 worktree 状态，在 worktree 中不阻断 |
| 开发者被阻断后直接 `GIT_WORKFLOW_BYPASS=1` 绕过，形成习惯 | bypass 在 stderr 打印警告，且建议事后补流程 |
| worktree-start.sh 在已有同名 worktree 时失败 | 脚本检测冲突并提示使用已有 worktree 或指定不同名称 |
| `pnpm install --frozen-lockfile` 在 lockfile 过期时失败 | 降级为 `pnpm install` |

## Open Questions

<!-- 无未解决问题 -->
