## ADDED Requirements

### Requirement: 归档后自动清理 active 变更目录

`openspec-archive-change` skill SHALL 在归档移动操作成功后，自动删除 `openspec/changes/<name>` 源目录。

#### Scenario: 归档成功清理目录

- **WHEN** `openspec-archive-change` 步骤 5 的 `mv openspec/changes/<name> ...` 执行成功
- **THEN** 源目录 `openspec/changes/<name>` SHALL 不再存在（已被移动到 archive 下）
- **THEN** skill SHALL 打印 "🧹 Active change directory removed"

### Requirement: 归档后删除本地 opsx/ 分支

`openspec-archive-change` skill SHALL 在归档完成后，检查本地是否存在 `opsx/<change-name>` 分支。若存在且已合并到 main，SHALL 使用 `git branch -d` 删除。

#### Scenario: 本地分支存在且已合并

- **WHEN** `opsx/some-feature` 分支已合入 main 且本地存在
- **THEN** skill SHALL 执行 `git branch -d opsx/some-feature`
- **THEN** skill SHALL 打印 "🧹 Deleted local branch opsx/some-feature"

#### Scenario: 本地分支不存在跳过

- **WHEN** 本地没有 `opsx/<change-name>` 分支
- **THEN** skill SHALL 打印 "ℹ️ No local branch opsx/<change-name> to clean up"

### Requirement: 归档后询问远程分支清理

`openspec-archive-change` skill SHALL 在归档完成后，检查远程是否存在 `opsx/<change-name>` 分支。若存在，MUST 询问用户是否删除。

#### Scenario: 远程分支存在且用户确认删除

- **WHEN** `git ls-remote --heads origin opsx/some-feature` 返回存在
- **WHEN** 用户确认删除
- **THEN** skill SHALL 执行 `git push origin --delete opsx/some-feature`

#### Scenario: 远程分支存在但用户拒绝

- **WHEN** `git ls-remote --heads origin opsx/some-feature` 返回存在
- **WHEN** 用户选择不删除
- **THEN** skill SHALL 打印 "ℹ️ 远程分支 opsx/some-feature 保留"

### Requirement: 归档后 worktree prune

`openspec-archive-change` skill SHALL 在归档完成后，运行 `git worktree prune` 清理已失效的 worktree 注册信息。

#### Scenario: worktree 清理

- **WHEN** 归档完成
- **THEN** skill SHALL 执行 `git worktree prune`
- **THEN** skill SHALL 打印 "🧹 Worktree references pruned"
