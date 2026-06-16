# Tasks: migrate-experiences-to-knowledge

## 1. 填充 lessons/lesson-index.md

读入 `.opencode/experiences/` 下的 11 个 `.md` 文件，按话题分类写入 `knowledge/lessons/lesson-index.md`。

**分组**：
- 网络/代理：node-fetch-proxy-env, proxy-connection-reuse
- 扫描/重试：network-retry-in-scanner
- 测试：react19-act-settimeout-test, external-api-smoke-test
- React/Hooks：useref-staleness-pattern, callback-to-promise-status-loss
- 构建/工具链：tsup-dts-types-node, worktree-merge-lost-changes
- 架构/模式：decorator-retry-pattern, orchestrator-foundation-http-not-grpc

每条经验格式：`### lesson-NNN：标题` → 场景/问题/原因/方案/关联领域，并标注来源文件路径。

**验证**：
```bash
grep -c "### lesson-" knowledge/lessons/lesson-index.md
# 预期：11
```

## 2. 更新 knowledge/INDEX.md 已知陷阱

将 5 个领域条目的「已知陷阱」从"*暂无已知 Bug 模式，待实际修复后积累*"更新为指向 lessons/ 的实际链接。

**验证**：
```bash
grep "已知陷阱" knowledge/INDEX.md | grep -v "待积累\|暂无"
```

## 3. 重定向 experiences/INDEX.md

将 `.opencode/experiences/INDEX.md` 内容替换为重定向说明，指向 `knowledge/lessons/lesson-index.md`。保留原始经验文件不动。

**验证**：
```bash
grep "knowledge/lessons/lesson-index.md" .opencode/experiences/INDEX.md
```

## 4. 更新 AGENTS.md

将会话启动步骤 4 的路径从 `.opencode/experiences/INDEX.md` 改为 `knowledge/lessons/lesson-index.md`。

**验证**：
```bash
grep "knowledge/lessons/lesson-index.md" AGENTS.md
```

## 5. 更新 knowledge-layer.md §11.3

标记 §11.3 为已完成。

**验证**：
```bash
grep "11.3.*已完成\|✅.*11.3" openspec/specs/global/knowledge-layer.md
```

---

## 自检清单

- [ ] 11 条经验全部写入 lesson-index.md
- [ ] 5 个领域条目的已知陷阱已更新
- [ ] experiences/INDEX.md 已改为重定向
- [ ] AGENTS.md 已更新
- [ ] knowledge-layer.md §11.3 已标记完成
