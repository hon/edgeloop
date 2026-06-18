---
topic: "worktree-safety"
gotcha: "git worktree remove --force 导致未提交代码永久丢失，合并前必须确认无未提交变更"
related_skills: ["cto-orchestrate"]
domain: "architecture"
lesson_number: 9
created: 2026-06-08
updated: 2026-06-18
---

# worktree 合并到主分支后，构建产物和未提交修改容易丢失

## 上下文

使用 `git worktree` 在 `.worktrees/` 中开发 `feat/scanner-scan-progress` 分支，基于 `finishing-a-development-branch` skill 将分支合并回 `main`。分支包含前端 UI 修改（App.tsx、ScanResult.tsx）和后端数据源路由修复（index.ts）。

## 问题/现象

1. 合并到 main 后刷新浏览器，新开发的进度条功能消失，显示旧的"正在扫描..."文本
2. 后端数据源选择修复（从单插件 fallback 改为多插件 Record 映射）在 main 上不存在，合并像没发生过一样

## 根因分析

### 问题 1：构建产物不跟踪

| 阶段 | 前端源码 | 构建产物 `dist-public/` |
|------|----------|------------------------|
| worktree 开发 | ✅ 修改 `.tsx` | ✅ 之前 `vite build` 过 |
| git commit | ✅ 提交了 | ❌ 不在 `.gitignore` 也不在 commit 中 |
| merge 到 main | ✅ 有了 | ❌ **仍是旧的** |

`dist-public/` 由 `vite build` 生成，git 不追踪构建产物（符合最佳实践）。但合并后只更新了源码，忘记重新构建前端，导致浏览器继续使用旧的 JS/CSS。

### 问题 2：未提交修改被永久丢失

`finishing-a-development-branch` skill 的流程是：

1. 验证测试 → 2. 检测环境 → 3. 确认基准分支 → 4. 展示选项 → 5. 执行选择 → 6. 清理 worktree

在第 4 步选"合并到 main"后，skill 执行 merge，然后清理 worktree（`git worktree remove`）。但清理前**没有检查 worktree 是否有未提交的修改**。

worktree 中的 `index.ts` 和 `scanner-all-routes.ts` 修改了但未 `git commit`。当 `git worktree remove --force`（因 dist/ 等临时文件导致普通 remove 失败）时，这些修改随 worktree 一起消失。

## 结论/方案

### 补救措施（当前）
- 前端：合并后执行 `vite build` 重新生成 `dist-public/`
- 后端：重新在 main 上应用数据源选择修复并提交

### 预防措施（未来）
1. **worktree 合并前检查未提交修改**：在 `finishing-a-development-branch` 流程中，选 merge 前应 `git status` 检查 worktree 是否有未提交修改，若有则提示用户先 commit
2. **合并后重建前端**：如果分支包含 web 修改，merge 后应执行 `vite build`
3. **worktree 清理使用 `git worktree remove`（无 `--force`）**：如果普通 remove 失败，提示用户先处理脏文件，而不是用 `--force` 丢弃

## 相关参考
- `.opencode/skills/finishing-a-development-branch` — 当前 skill，缺少未提交检查步骤
- `apps/scanner/web/` — 前端源码，构建至 `dist-public/`
- `apps/scanner/server/index.ts` — 数据源修复所在的文件
