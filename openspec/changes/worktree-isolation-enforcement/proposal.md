## Why

当前的 pre-push hook 阻止了直接推送 main，但不阻止在 main 上直接 commit。开发者在 main 上 commit 后往往不会回头重做。同时，worktree 创建流程繁琐（`git worktree add` + `pnpm install` + 基线测试），增加了跳过的诱因。

需要通过 pre-commit hook 在 commit 阶段拦截 + 一键 worktree 创建脚本降低 friction 来解决。

## What Changes

1. **新增 `scripts/git-hooks/pre-commit`** — 在 main 分支上 commit 时检测是否在 worktree 中。不在 worktree 中则阻断并引导使用 `/opsx-apply`
2. **新增 `scripts/worktree-start.sh`** — 一键创建 worktree + 安装依赖 + 跑基线测试，将 friction 从 30s+ 降到 5s
3. **修改 `scripts/git-hooks/pre-push`** — 新增 worktree 源检测：检查推送到 main 的 commit 是否来自于 worktree（非阻断，仅警告）
4. **可选的 pre-push 增强** — 上述检测帮助开发者意识到自己在 main 上做了修改

## Capabilities

### New Capabilities

- `workflow--worktree-isolation`: 提供 pre-commit hook 强制 worktree 隔离策略 + 低 friction 的一键 worktree 创建工具

### Modified Capabilities

- `workflow--git-hooks`: 新增 pre-commit hook 文件，pre-push hook 增加 worktree 检测逻辑

## Impact

- **新增**: `scripts/git-hooks/pre-commit` — 新的 pre-commit hook
- **新增**: `scripts/worktree-start.sh` — 一键 worktree 创建脚本
- **修改**: `scripts/git-hooks/pre-push` — 增加 worktree 检测警告
