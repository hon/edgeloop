## Context

当前 git 工作流有完善的文档策略但没有技术强制力。多次出现绕过 OpenSpec 流程直接提交到 main 的情况，且已归档变更的分支和目录从不清理。需要在两个层面解决问题：

1. **预防层** — git hook 在推送时阻断违规操作
2. **自动清理层** — 归档时自动清理残留

### 相关文件

| 文件 | 角色 |
|------|------|
| `scripts/git-hooks/pre-push` | git pre-push hook — 推送策略执行 |
| `scripts/git-hooks/install-hooks.sh` | 将 `core.hooksPath` 指向 `scripts/git-hooks/` |
| `.opencode/skills/openspec-archive-change/SKILL.md` | 归档 skill — 追加自动清理步骤 |
| `.opencode/skills/cto-orchestrate/SKILL.md` | CTO 编排 — 功能流程阶段五补充清理 |

## Goals / Non-Goals

**Goals:**
- 阻断直接推送 main 分支（不包括来自 `opsx/` 的 merge push）
- 归档完成后自动删除 active 变更目录和本地 `opsx/` 分支
- 归档完成后询问是否删除远程 `opsx/` 分支
- 归档完成后自动运行 `git worktree prune` 清理残留
- CTO 工作流补充分支清理步骤

**Non-Goals:**
- 不涉及业务代码修改
- 不添加 CI/CD 系统（如 GitHub Actions）— 那是独立改进项
- 不修改 git commit message 规范

## Decisions

### 决策 1: pre-push hook 策略

选择 `pre-push` 而非 `pre-commit` hook：

| | pre-commit | pre-push |
|--|-----------|----------|
| 拦截时机 | 每次 commit | 每次 push |
| 优点 | 更早发现违规 | 不干扰本地 WIP commit |
| 缺点 | 本地 amend/soft reset 可绕过 | 违规 commit 已存在本地 |

选择 **pre-push** 的原因：
- 本地 commit 是开发者的自由工作流，不应受约束
- 只有推送到远程时才触发策略，仍然留有本地修正空间
- 不影响 `git stash`、`git rebase` 等本地操作

### 决策 2: hooksPath 安装方式

使用 `git config core.hooksPath scripts/git-hooks` 而非符号链接：

- **符号链接** `.git/hooks/` → `scripts/git-hooks/` 对 `.gitignore` 不友好，且跨平台兼容性差
- **`core.hooksPath`** 是 git 原生支持的配置项，单行命令即可设置，无平台依赖

提供安装脚本 `install-hooks.sh`，同时支持手动 `git config` 方式。

### 决策 3: 归档清理集成方式

直接在 `openspec-archive-change` skill 的步骤 5（归档执行）后追加步骤 6（清理），而非创建独立的 skill：

- 清理是归档的自然延续，拆成独立 skill 会增加工作流复杂度
- 但需注意：`openspec-archive-change` 是 OpenSpec 标准 skill，项目本地副本可安全修改

### 决策 4: 远程分支删除策略

**不自动删除**远程分支，改为**询问用户**：
- 远程分支可能被其他人使用（虽然当前单开发者，但需预留协作空间）
- 删除远程分支是破坏性操作，应显式确认

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| Hook 未安装时策略无效（旧 clone 或不运行 install 脚本） | `pre-push` 脚本自身检查是否在正确的上下文中运行，若 hooksPath 未设置则在 stderr 打印提醒 |
| `core.hooksPath` 在 CI 环境中可能干扰 | Hook 脚本检测 `CI`/`GITHUB_ACTIONS` 环境变量，CI 中跳过所有检查 |
| 归档 skill 中的 `git branch -d` 可能在 worktree 未清理时失败 | 先执行 `git worktree remove .worktrees/opsx-<name>`，再删分支；若失败则报错但不阻断归档 |
| 强制删除分支（`-D` vs `-d`） | 使用 `-d`（安全删除，仅当已合并），未合并时失败并提示手动处理 |

## Open Questions

<!-- 无未解决的设计问题 -->
