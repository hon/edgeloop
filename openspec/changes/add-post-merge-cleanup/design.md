## Context

OpenSpec 的 arch-guardian 已经检查「文档-代码同步」，但只在代码变更时运行。当某个模块的代码被删除或移动后，其他文件中的旧引用不会自动被扫描。

本次 design 扩展 knowledge-curator 的职责范围：从「只维护知识层文档」延伸到「扫描整个仓库的残留引用」。

## Decisions

### D1: 扫描由谁发起？

**选择：cto-orchestrate 在阶段五合并后调度 knowledge-curator**

流程：合并完成 → 调用 knowledge-curator 执行清理扫描 → 根据报告修复 → 继续原有知识层维护 → 归档。

### D2: 清理扫描的数据源

| 扫描目标 | 内容 | 方法 |
|---------|------|------|
| 旧目录残留 | 被删除/移动的目录下仍有文件 | 检查 change 中列出的 deleted/moved 路径 |
| 过期代码引用 | `import` / `require` 指向已删除文件 | grep 搜索旧路径 |
| 过期文档引用 | Skill、README、AGENTS.md 等中的硬编码路径 | grep 搜索旧路径 |
| 过期生成数据 | inventory.json、arch-health.json | 重新运行生成脚本 |
| 跳过文件 | `openspec/changes/archive/` | 归档文件不应修改 |

### D3: 修复由谁执行？

knowledge-curator 产出结构化报告，cto-orchestrate 按报告执行修复：
- 目录删除 → `rm -rf`
- 代码修正 → `edit`
- 文档修正 → knowledge-curator 已有此能力
- 数据重新生成 → 运行生成脚本

## Goals / Non-Goals

**Goals:**
- 合并后自动检测残留引用
- knowledge-curator 报告残留清单
- cto-orchestrate 执行修复

**Non-Goals:**
- 不修改归档目录中的历史文件
- 不做自动化的 `sed` 批量替换（每个引用手动确认）
