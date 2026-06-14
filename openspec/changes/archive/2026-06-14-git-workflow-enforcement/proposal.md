## Why

当前 git 工作流策略在文档层面定义完善，但执行层面缺乏技术强制力：
- 最后 11 个 commit 全部绕过 OpenSpec 流程直接提交到 main，包括功能特性
- 已归档的变更残留本地分支不清理（6 个僵尸分支）
- 归档后 active 变更目录不清理，目录结构混乱
- `opsx/` 分支从不推送到远程，WIP 无备份

这些问题不是策略问题，是**执行保障缺失**。需要通过自动化工具（git hooks）和流程增强（archive 自动清理）来补上执行缺口。

## What Changes

1. **新增 `scripts/git-hooks/pre-push`** — 拒绝直接推送 main 分支（只允许从 `opsx/` 分支推送到 main），同时主动建议推送 `opsx/` 分支到远程做备份
2. **新增 `scripts/git-hooks/install-hooks.sh`** — 将 `core.hooksPath` 指向 `scripts/git-hooks/`，一次配置永久生效
3. **修改 `.opencode/skills/openspec-archive-change/SKILL.md`** — 归档完成后自动清理 active 变更目录、删除本地 `opsx/` 分支、询问是否删除远程分支
4. **修改 `.opencode/skills/cto-orchestrate/SKILL.md`** — 功能流程阶段五的合并归档步骤补充分支清理和 worktree prune

## Capabilities

### New Capabilities
- `workflow--git-hooks`: 提供 git pre-push hook 强制策略（禁止直接推送 main、建议推送 opsx/ 分支）以及安装机制
- `workflow--archive-cleanup`: 定义归档后自动清理规则（删除 active 目录、删除本地分支、询问远程分支）

### Modified Capabilities
<!-- 无现有 spec 需要修改 -->

## Impact

- **新增目录**: `scripts/git-hooks/` — hook 脚本目录（应被提交到仓库）
- **修改 Skill**: `.opencode/skills/openspec-archive-change/SKILL.md` — 归档步骤 5 后追加清理步骤
- **修改 Skill**: `.opencode/skills/cto-orchestrate/SKILL.md` — 功能流程阶段五补充清理步骤
- **新增 npm script**: 在 `package.json` 中新增 `setup-hooks` script
- **不涉及**: 业务代码（src/）、依赖包、API、测试
