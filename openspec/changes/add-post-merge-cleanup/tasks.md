# 实施任务

## 1. 更新 knowledge-curator SKILL.md — 新增步骤 6

**文件：** `.opencode/skills/knowledge-curator/SKILL.md`

在步骤 5（Skill 质量审查）之后，步骤 6（经验捕获）之前，插入新步骤：

```markdown
### 步骤 6：post-merge 残留清理扫描（合并后执行）

当 cto-orchestrate 在合并后调度时，执行以下扫描：

**6a. 检查旧目录残留**
- 读取 change 的 delta，获取被删除/移动的目录路径
- 对每个路径执行 `ls <path> 2>/dev/null` 检查是否仍有残留文件
- 若有残留 → 报告 `RESIDUAL_DIR: <path>`（含文件列表）

**6b. 搜索过期引用**
- 使用 grep 搜索变更中涉及的旧路径/旧名称
- 搜索范围：`src/`、`scripts/`、`.opencode/skills/`、`AGENTS.md`、`openspec/specs/`、`knowledge/`、`dashboard/`
- 排除范围：`openspec/changes/archive/`、`node_modules/`、`dist/`
- 对每个过期引用报告：`STALE_REF: <file>:<line> → 建议更新为 <new-path>`

**6c. 输出清理报告**
- 结构化 JSON 或 markdown 列表
- 分为两类：`residual_dirs`（需 `rm -rf`）和 `stale_refs`（需 `edit` 修正）
- 每项包含当前路径/内容和建议操作
```

## 2. 更新 cto-orchestrate SKILL.md — 阶段五新增清理步骤

**文件：** `.opencode/skills/cto-orchestrate/SKILL.md`

在阶段五「文档同步与知识层维护」之前，插入新步骤：

```markdown
2.5 **变更后清理扫描**（合并后执行）

   调用 knowledge-curator subagent 执行 post-merge 残留清理扫描：
   ```
   subagent: knowledge-curator
   prompt: 对变更 <change-name> 执行 post-merge 清理扫描。变更涉及的文件移动/删除：[列出变更中删除和移动的路径]。
   ```

   knowledge-curator 返回清理报告后，按报告执行：
   - `RESIDUAL_DIR` → `rm -rf <path>`
   - `STALE_REF` → `edit` 修正引用路径
   - 重新生成 dashboard 数据（`npx tsx dashboard/scripts/generate-arch-health.ts` 等）

   修复完成后，继续「步骤 3：文档同步与知识层维护」。
```

同时更新合并前置检查清单，新增：

```markdown
| 7 | post-merge 清理扫描已完成？ | knowledge-curator 报告中的残留已全部清理 |
```

## 3. 验证

- `pnpm --filter @hon/edgeloop/scanner typecheck` — 无错误
- `pnpm --filter @hon/edgeloop/scanner test` — 全量通过
- 手动 grep 确认 `strategy-signal/scanner` 仅在归档文件中出现
