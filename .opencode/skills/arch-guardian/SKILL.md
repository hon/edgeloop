---
name: arch-guardian
description: 当代码变更需要检查依赖边界合规性和文档-代码同步时使用
category: code-quality-review
status: active
created: 2026-06-07
updated: 2026-06-18
---

# 架构守护者 Skill

加载技能后，按以下流程执行。从 `.opencode/skills/arch-guardian/arch-guardian.json` 读取规则配置。

## 1. 读取配置

```json
{
  "layers": [...],    // 项目分层结构
  "rules": [...],     // 边界规则
  "docSync": {...},   // 文档-代码同步规则
  "techStacks": {...} // 各技术栈检测配置
}
```

## 2. 确定检查范围

- 如果用户指定了文件或目录（如 `/arch-guardian check src/foo.ts`），只检查指定范围
- 如果用户说"检查当前改动"，用 `git diff --name-only` 获取变更文件列表
- 如果没指定，检查整个项目（但聚焦于 src/ 和 packages/ 等有效代码目录）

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

### 第四层：文档-代码结构同步

检查文档（openspec/specs/、README.md、inventory.json）与实际 src/ 代码目录结构是否同步。

按 `docSync.checks` 逐项执行：

**4a. spec→code（spec-has-code）**：
1. 列出 `openspec/specs/*/spec.md` 下的所有 spec
2. 从 spec 名称推导应存在的代码位置（如 `scanner` → `src/strategy-signal/scanner/`、`market-interface--local-data-store` → `src/market-interface/data/`）
3. 检查该代码目录是否存在
4. 不存在 → **WARN**: `spec 'X' 无对应代码目录，可能已过时`

**4b. code→spec（code-has-spec-or-readme）**：
1. 列出 `src/` 下所有子包目录（如 `src/strategy-signal/scanner/`）
2. 检查是否至少满足一项：有对应 spec 或有 README.md
3. 排除占位目录（`docSync.placeholderDirs`）
4. 都不满足 → **WARN**: `目录 'X' 缺少 openspec spec 和 README.md`

**4c. README 完整性（readme-required）**：
1. 遍历所有非占位 `src/` 子包目录
2. 检查 README.md 是否存在
3. 检查内容是否包含必要元素：
   - 一句话描述
   - 快速开始示例
   - API 概览
   - 关联文档链接
4. 缺失任一必要元素 → **ERROR** / **WARN**

**4d. 孤立 spec（orphan-specs）**：
1. 列出 `openspec/specs/` 下所有 spec
2. 逐一核实是否有对应活跃代码
3. 无对应代码且无活跃 change 引用 → **ERROR**: `孤立的 spec 'X' — 建议归档或删除`

**4e. 孤儿代码（orphan-code）**：
1. 列出所有非占位 `src/` 子包
2. 检查是否有 spec 或 README
3. 两者都无 → **WARN**: `孤儿代码目录 'X' — 建议添加 spec 或 README`

**4f. inventory 同步（inventory-sync）**：
1. 读取 `dashboard/data/inventory.json`（如存在）
2. 将 `features[].name` 与实际 `src/` 代码包交叉比对
3. inventory 中有但代码中无 → **WARN**: `inventory 中的 'X' 无对应代码`
4. 代码中有但 inventory 中无 → **WARN**: `代码包 'X' 未在 inventory 中记录`

## 4. 输出报告

```
## 架构检查报告

### ERROR (N 项)
| 文件 | 行 | 违规规则 | 说明 |
|---|---|---|---|

### WARN (N 项)
| 文件 | 行 | 违规规则 | 说明 |
|---|---|---|---|

### DOC_SYNC (N 项) — 文档-代码同步问题
| 类型 | 目标 | 规则 | 说明 |
|------|------|------|------|
| orphan-spec | openspec/specs/xxx/ | orphan-specs | spec 无对应代码 |

### LEGACY_WARN (N 项)
来自知识图谱发现的已存在的架构债务，不阻塞但建议逐步清理。

### 通过检查
- 扫描 N 个文件
- 各层的引用统计
- 文档-代码同步：N 个 spec / N 个包 / N 个 README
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

## Gotchas

<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->
