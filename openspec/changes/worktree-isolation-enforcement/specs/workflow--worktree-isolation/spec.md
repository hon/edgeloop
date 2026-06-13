## ADDED Requirements

### Requirement: pre-commit hook 强制 worktree 隔离

项目 SHALL 提供一个 pre-commit hook，在 `git commit` 时执行 worktree 隔离检查。

检查逻辑 SHALL 如下：

1. 如果当前在 CI/GitHub Actions/OPENCODE_CHILD_SESSION 环境中 → 跳过
2. 如果设置了 `GIT_WORKFLOW_BYPASS` 环境变量 → 跳过（stderr 输出警告）
3. 如果当前在 worktree 中（`GIT_DIR != GIT_COMMON`） → 跳过
4. 如果当前不在 main 分支 → 允许（若在 `opsx/` 分支且不在 worktree 中，输出 warning 但不阻断）
5. 如果在 main 分支且不在 worktree 中 → **阻断**，输出指引信息

阻断信息 MUST 包含：
- ❌ 错误符号和说明"禁止在 main 分支直接提交代码"
- 引导使用 `/opsx-apply <change-name>`
- 或引导使用 `scripts/worktree-start.sh <change-name>`
- bypass 提示：`GIT_WORKFLOW_BYPASS=1 git commit`（仅限基础设施变更等合法场景）

#### Scenario: main 分支上直接 commit 被阻断

- **WHEN** 用户在 main 分支上运行 `git commit`
- **WHEN** 当前不在 worktree 中
- **WHEN** 未设置 GIT_WORKFLOW_BYPASS
- **THEN** hook SHALL 以非零状态码退出，阻止 commit
- **THEN** hook SHALL 输出详细的错误信息和引导

#### Scenario: main 分支的 worktree 中 commit 允许

- **WHEN** 用户在 main 分支上运行 `git commit`
- **WHEN** 当前在 worktree 中（GIT_DIR != GIT_COMMON）
- **THEN** hook SHALL 以零状态码退出，允许 commit

#### Scenario: opsx/ 分支上 commit 允许（带警告）

- **WHEN** 用户在 `opsx/` 分支上运行 `git commit`
- **WHEN** 当前不在 worktree 中
- **THEN** hook SHALL 以零状态码退出，允许 commit
- **THEN** hook SHALL 在 stderr 输出警告"⚠️ 建议在 worktree 中开发 opsx/ 分支"

#### Scenario: CI 环境中跳过

- **WHEN** `CI=true` 环境变量已设置
- **THEN** hook SHALL 以零状态码退出，不执行任何检查

### Requirement: 一键 worktree 创建脚本

项目 SHALL 提供 `scripts/worktree-start.sh` 脚本，满足以下要求：

1. 接受一个参数 `<change-name>`，作为分支名和 worktree 目录名
2. 在 `.worktrees/opsx-<change-name>/` 创建 worktree，分支为 `opsx/<change-name>`
3. 自动运行 `pnpm install --frozen-lockfile`（若 lockfile 过期则降级为 `pnpm install`）
4. 自动运行 `pnpm test` 验证基线
5. 输出 worktree 路径和当前状态
6. 若目录已存在，提示冲突并退出

#### Scenario: 正常创建 worktree

- **WHEN** 用户运行 `bash scripts/worktree-start.sh my-feature`
- **THEN** SHALL 在 `.worktrees/opsx-my-feature/` 创建 worktree
- **THEN** SHALL 创建并切换到 `opsx/my-feature` 分支
- **THEN** SHALL 运行 `pnpm install` 安装依赖
- **THEN** SHALL 运行 `pnpm test` 验证基线
- **THEN** SHALL 输出 worktree 完成的提示信息

#### Scenario: worktree 名称冲突

- **WHEN** `.worktrees/opsx-my-feature/` 已存在
- **THEN** 脚本 SHALL 输出错误提示并退出
