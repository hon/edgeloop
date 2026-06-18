# 文档-代码结构同步规则

> 从 arch-guardian SKILL.md 提取。第四层扫描的详细规则——检查 openspec specs、README.md、inventory.json 与实际 src/ 代码目录结构是否同步。

---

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
