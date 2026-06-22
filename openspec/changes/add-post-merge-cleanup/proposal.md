## Why

当前 OpenSpec 工作流在变更合并归档后，不检查旧路径的残留引用。Scanner 迁移后，`src/strategy-signal/scanner/` 残留了 build 产物，`scripts/`、`AGENTS.md`、多个 Skill 文件中存在过期引用——这些都在归档后才被发现。

需要在阶段五合并后增加一个自动清理扫描步骤，由 knowledge-curator 发现残留、cto-orchestrate 执行修复。

## What Changes

- knowledge-curator SKILL.md 新增步骤 6「post-merge 残留清理扫描」
  - 检查旧目录是否有残留文件
  - 搜索过期代码/文档引用（src/、scripts/、.opencode/skills/、AGENTS.md、openspec/specs/、knowledge/、dashboard/）
  - 跳过 `openspec/changes/archive/` 中的历史文件
  - 输出结构化报告（残留目录 + 过期引用清单 + 需跳过的归档文件）
- cto-orchestrate SKILL.md 阶段五新增「变更后清理」步骤
  - 合并后、archive 前调用 knowledge-curator 执行清理扫描
  - 根据报告执行 `rm -rf`（删除旧目录）、`edit`（修正引用）、重新生成 dashboard 数据

## Capabilities

### Modified Capabilities
- （skill 修改，无需新增/修改 openspec/specs/ 下的能力 spec）

## Impact

- `.opencode/skills/knowledge-curator/SKILL.md` — 新增步骤 6
- `.opencode/skills/cto-orchestrate/SKILL.md` — 阶段五新增清理步骤
