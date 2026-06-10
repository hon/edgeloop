---
name: arch-guardian
description: 项目架构守护者 - 跨技术栈检查 Monorepo 依赖边界合规性
---

# 架构守护者 Skill

加载技能后，按以下流程执行。从 `.opencode/skills/arch-guardian/arch-guardian.json` 读取规则配置。

## 1. 读取配置

```json
{
  "layers": [...],    // 项目分层结构
  "rules": [...],     // 边界规则
  "techStacks": {...} // 各技术栈检测配置
}
```

## 2. 确定检查范围

- 如果用户指定了文件或目录（如 `/arch-guardian check src/foo.ts`），只检查指定范围
- 如果用户说"检查当前改动"，用 `git diff --name-only` 获取变更文件列表
- 如果没指定，检查整个项目（但聚焦于 src/ 和 packages/ 等有效代码目录）

## 3. 执行检查（三层递进）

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

## 4. 输出报告

```
## 架构检查报告

### ERROR (N 项)
| 文件 | 行 | 违规规则 | 说明 |
|---|---|---|---|

### WARN (N 项)
| 文件 | 行 | 违规规则 | 说明 |
|---|---|---|---|

### LEGACY_WARN (N 项)
来自知识图谱发现的已存在的架构债务，不阻塞但建议逐步清理。

### 通过检查
- 扫描 N 个文件
- 各层的引用统计
```

## 5. 规则维护

当用户需要更新规则时，直接编辑 `.opencode/skills/arch-guardian/arch-guardian.json`：

```bash
# 添加新技术栈示例
techStacks: {
  "rust": {
    "extensions": [".rs"],
    "importPatterns": ["(?:use|mod)\\s+([a-zA-Z0-9_:]+)"],
    "tools": [{
      "name": "cargo-license",
      "command": "cargo deny check bans",
      "optional": true
    }]
  }
}
```

改完后立即生效，下次 `/arch-guardian` 使用新配置。
