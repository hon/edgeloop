## ADDED Requirements

### Requirement: 推送策略执行

项目 SHALL 提供一个 git pre-push hook，在 `git push` 时检查以下策略：

1. **禁止直接推送 main** — 当推送目标为 `refs/heads/main` 时，SHALL 检查推送上来的 commit 是否为 merge commit（来自 opsx/ 分支）。若非 merge commit，MUST 拒绝推送并提示使用 `opsx/` 分支流程。
2. **鼓励推送 opsx/ 分支** — 当推送来源为 `opsx/` 分支时，MUST 打印提示建议定期推送到远程做备份。
3. **CI 环境跳过** — 当检测到 `CI`、`GITHUB_ACTIONS` 或 `OPENCODE_CHILD_SESSION` 环境变量时，SHALL 跳过所有检查。

#### Scenario: 直接推送 main 被拒绝

- **WHEN** 用户尝试从本地 `main` 推送非 merge commit 到远程 `refs/heads/main`
- **THEN** hook SHALL 打印错误信息 "❌ 禁止直接推送 main 分支。请通过 opsx/<name> 分支开发合并后再推送。"
- **THEN** hook SHALL 以非零状态码退出，阻止推送

#### Scenario: 来自 opsx/ 分支的合并推送被允许

- **WHEN** 用户从 `opsx/some-feature` 推送 merge commit 到 `refs/heads/main`
- **THEN** hook SHALL 允许推送继续

#### Scenario: CI 环境中跳过检查

- **WHEN** `GITHUB_ACTIONS=true` 环境变量已设置
- **THEN** hook SHALL 以零状态码退出，不执行任何检查

#### Scenario: 推送 opsx/ 分支到远程

- **WHEN** 用户推送 `opsx/` 分支到远程（非 main）
- **THEN** hook SHALL 打印提示 "💡 提示：opsx/ 分支已推送到远程，定期推送可防止本地数据丢失。"
- **THEN** hook SHALL 以零状态码退出

### Requirement: Hook 安装机制

项目 SHALL 提供一个安装脚本到 `scripts/git-hooks/install-hooks.sh`，满足以下要求：

1. 执行 `git config core.hooksPath scripts/git-hooks` 配置项目级 hooks 路径
2. 安装完成后打印提示

#### Scenario: 安装 hooks

- **WHEN** 用户运行 `bash scripts/git-hooks/install-hooks.sh`
- **THEN** 脚本 SHALL 设置 `core.hooksPath` 为 `scripts/git-hooks`
- **THEN** 脚本 SHALL 打印 "✅ Git hooks installed (scripts/git-hooks)"

### Requirement: package.json 集成

项目 SHALL 在 `package.json` 的 `scripts` 中添加 `"setup-hooks": "bash scripts/git-hooks/install-hooks.sh"`，方便通过 `pnpm run setup-hooks` 安装。

#### Scenario: npm script 安装

- **WHEN** 用户运行 `pnpm run setup-hooks`
- **THEN** SHALL 等同于运行 `bash scripts/git-hooks/install-hooks.sh`
