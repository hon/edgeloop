# 常见遗漏模式与对策

> 从 code-reviewer SKILL.md 提取。审查时遇到以下信号应停下来复查。

---

## 常见遗漏（Red Flags）

| 信号 | 应该检查什么 |
|------|-------------|
| 变更包含 `package.json` 修改 | 检查新增依赖的许可证、安全记录 |
| 变更仅包含 `export` 添加 | 确认导出的符号都有 TSDoc |
| 变更涉及 `.env` 附近 | 检查是否有密钥硬编码 |
| 变更涉及 `setTimeout`/`setInterval` | 检查定时器是否正确清理 |
| 变更涉及 `new Promise` | 检查是否 resolve/reject 都可能被漏掉 |
| 变更包含 TODO/FIXME 注释 | 确保不是遗漏的安全/正确性问题 |
| 变更文件 >200 行 | 重点检查是否缺少模块拆分 |

## 常见漏报与对策

| 漏报场景 | 根因 | 对策 |
|----------|------|------|
| 有 TSDoc 块但缺 @param/@returns | 看到 `/** */` 就跳过，没验证内容 | **强制规则**：每个 TSDoc 块必须逐标签检查完整性 |
| 类型安全的代码在测试文件中大量 `any` | 审查时自动降级，但未区分测试/生产 | 区分文件类型：`*.test.ts` 中 `as any` → Minor，`*.ts` 中 → Important |
| 新增文件未检查文件放置层级 | 只检查 diff 内容，不检查目录 | 每个新增文件对照 AGENTS.md 的 workspace 目录约定 |
| 性能问题只检查同步 I/O，忽略异步链 | 只搜索 `readFileSync` 等关键词 | 同时检查 Promise.all 是否可能被单个慢请求阻塞 |
| 错误处理只检查空 catch，忽略无 catch | 只检查 `catch { }` 模式 | 同时检查 `async function` 中是否有未处理的 await |
