# 边界规则详细定义

> 从 arch-guardian SKILL.md 提取。三层递进式边界规则检查流程。

---

## 3. 执行检查（四层递进）

### 第一层：通用导入扫描（语言无关）

对每个源文件：
1. 根据文件扩展名匹配 `techStacks` 中的技术栈，确定该语言使用的 `importPatterns`
2. 用正则提取所有导入路径
3. 解析导入路径，判断它指向哪个层（匹配 `layers[].paths`）
4. 对照 `rules` 判断是否违规

> **技术实现**：直接用 `grep` 或 Node.js 脚本扫描文件。不依赖任何外部工具，所以对任何语言都有效。

### 第二层：调用技术栈专用工具

对每个有配置 `tools` 的技术栈，按顺序尝试调用：

**Node.js：**
```bash
dependency-cruiser: pnpm exec depcruise --config .dependency-cruiser.js . --output-type err 2>&1 || true
```
如果工具不存在（`command not found`），跳过，不视为错误。解析工具输出中的违规行，与第一层结果合并。

**未来其他技术栈（Rust、Go、Python 等）：**
在 `techStacks` 中声明对应的 `tools` 即可（cargo-deny、staticcheck、pylint 等），本 skill 自动发现并调用。

### 第三层：架构级分析

如果存在 `.understand-anything/knowledge-graph.json`：
- 读取知识图谱中的边数据，交叉验证实际依赖方向是否与层定义一致
- 检查是否有循环依赖链
- 标记长期"不该存在"的历史包袱依赖为 `LEGACY_WARN`
