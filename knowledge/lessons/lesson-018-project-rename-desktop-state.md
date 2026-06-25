---
topic: "project-rename-desktop"
related_skills: []
gotcha: "项目目录重命名后 OpenCode Desktop 的 4 层状态（project 表、session 表、global.dat、项目配置文件）需全部同步更新；Desktop 运行时修改 global.dat 会被关闭时的内存覆盖"
---

# 项目目录重命名后 OpenCode Desktop 状态修复

## 背景

将项目目录名从 `trading-agents` 改为 `edgeloop` 后，OpenCode Desktop 仍尝试加载旧路径并返回 503 错误。

## 根因

Desktop 的数据存储在以下 4 层，重命名后如下层需要同步更新：

| 层级 | 文件/表 | 存储的路径 |
|------|---------|-----------|
| 数据库 project 表 | `~/.local/share/opencode/opencode.db` → `project.worktree` | 旧路径 |
| 数据库 session 表 | 同上 → `session.directory` | 旧路径 |
| Desktop 状态文件 | `~/Library/Application Support/ai.opencode.desktop/opencode.global.dat` → `server` 段 | 旧路径 |
| 项目配置文件 | `.opencode/opencode.json` | 末尾逗号导致 JSON 非法 |

Desktop 关闭时将内存状态写回 `global.dat`，如果在 Desktop 运行时修改该文件，会被覆盖。

## 修复步骤

### 1. 关闭 Desktop

终止所有 Desktop 进程（Helper/Renderer），保留 CLI 进程。

### 2. 更新数据库

```bash
# project 表
UPDATE project SET worktree = '/新路径' WHERE worktree LIKE '%旧路径%';

# project_directory 表（如果有）
UPDATE project_directory SET directory = '/新路径' WHERE project_id = '对应ID';

# session 表（重要！不然历史会话不显示）
UPDATE session SET directory = '/新路径' 
WHERE project_id = '对应ID' AND directory LIKE '%旧路径%';
```

### 3. 更新 Desktop 状态文件

编辑 `opencode.global.dat`：
- `server.projects.local[]` 中的 `worktree`
- `server.lastProject.local`
- `layout.page.lastProjectSession` 的 key

### 4. 检查项目配置

验证 `.opencode/opencode.json` 为合法 JSON（可能有尾逗号）。

## 注意事项

- `message` 表中的历史数据（`path.cwd`、对话文本）包含旧路径引用是正常的，不应修改
- Desktop 运行时修改 `global.dat` 无效，需关闭后修改
- Desktop 的 Node.js 服务（NodeService helper）持有内存状态，关闭时写回

## 相关文件路径

| 数据类型 | 路径 |
|---------|------|
| Desktop 主数据库 | `~/.local/share/opencode/opencode.db` |
| Desktop 全局状态 | `~/Library/Application Support/ai.opencode.desktop/opencode.global.dat` |
| Desktop 工作区状态 | `~/Library/Application Support/ai.opencode.desktop/opencode.workspace.*.dat` |
| 项目配置 | `项目根/.opencode/opencode.json` |
| 全局配置 | `~/.config/opencode/opencode.json` |
| LocalStorage | `~/Library/Application Support/ai.opencode.desktop/Local Storage/leveldb/` |
