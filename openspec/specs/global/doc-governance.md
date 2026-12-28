# 文档治理指南

> 定义项目文档从活跃到废弃的完整治理规则。与 `skill-governance.md`（Skill 治理 — 引用/使用驱动）互补，本文档聚焦**设计规范文档**的治理（代码结构驱动）。
>
> 知识来源：项目实战中"文档只生不死"的问题——50+ spec 文件持续膨胀，模块已重构但旧 spec 无人标记过时。

## §1 定位与范围

### 1.1 一句话

定义 `openspec/specs/` 下设计规范文档的生命周期治理规则：基于**代码结构驱动**的 orphan 检测，自动发现、标记、废弃、归档已不反映当前代码架构的 spec。

### 1.2 与 `skill-governance.md` 的关系

| 维度 | `skill-governance.md` | `doc-governance.md`（本文档） |
|------|----------------------|-----------------------------|
| 治理对象 | Skill（`.opencode/skills/`） | 设计规范（`openspec/specs/`） |
| 检测驱动 | 引用/使用驱动（lesson `related_skills`、变更引用、agent 加载） | **代码结构驱动**（spec 命名 → `src/` 路径存在性） |
| 生命周期 | draft → active → deprecated → archived（< 20 Skill 简化模式；≥ 20 后引入 stale/decaying 子状态） | active → orphan(WARN) → deprecated → archived |
| 执行者 | knowledge-curator | knowledge-curator |
| 治理频率 | 轻型（每次变更）+ 全量（周期/手动） | 全量模式（周期/手动），不做轻型 |

### 1.3 治理原则

| 原则 | 含义 |
|------|------|
| **代码结构驱动** | spec 的存活性由其映射的代码模块路径是否存在决定，而非引用计数 |
| **自动化 > 人工** | orphan 检测、超时推进、归档移动由 knowledge-curator 自动执行 |
| **可见性优于阻断** | 治理系统报告 orphan WARN，注入 CTO 审查列表，**不阻断**代码变更流程 |
| **复用已有机制** | CTO 审查列表、归档位置、冷却期等与 skill-governance.md 共享基础设施 |
| **global 豁免** | 不映射特定代码路径的全局 spec 不做 orphan 检测 |
| **资产不删除** | 归档后原资产保留在 `archive/`，不做物理删除 |

### 1.4 与 skill-governance.md 的边界

| 治理维度 | 守护者 | 守护对象 | 政策依据 |
|---------|--------|---------|---------|
| Skill 生命周期 | knowledge-curator | `.opencode/skills/` | `skill-governance.md` |
| **Spec 生命周期** | **knowledge-curator** | **`openspec/specs/`** | **`doc-governance.md`（本文档）** |
| 代码架构 | arch-guardian | 依赖边界、文档-代码结构同步 | arch-guardian/SKILL.md |
| 知识层同步 | knowledge-curator | README、INDEX、domains、lessons | knowledge-curator/SKILL.md |

---

## §2 生命周期管理

### 2.1 四阶段状态机

```
  active ──────→ orphan(WARN) ──────→ deprecated ──────→ archived
     │                │                    │
  默认状态       代码结构驱动          CTO 确认后       冷却 7 天后
                 自动检测             标记 deprecated   自动移至 archive
```

### 2.2 各阶段判定标准

| 阶段 | 进入条件 | 主要标志 | 自动化程度 |
|------|---------|---------|-----------|
| **active** | spec 创建时 | 默认状态 | — |
| **orphan (WARN)** | 主映射路径和回退父路径均不存在 | 注入 CTO 审查列表，写入持久化状态 | 自动 |
| **deprecated** | CTO 确认废弃 或 orphan 持续 ≥ 30 天（自动建议） | frontmatter `status: deprecated` | CTO 确认 / 自动建议 |
| **archived** | deprecated 标记 ≥ 7 天 | 移动到 `archive/` | 自动 |

### 2.3 治理动作对照表

| 阶段 | knowledge-curator 行为 |
|------|----------------------|
| **active** | 不告警 |
| **orphan (WARN)** | 注入 CTO 审查列表（CRITICAL 级），记录首次检出时间 |
| **deprecated** | 等待冷却期结束（7 天），不主动清理 |
| **archived** | 移动到 `openspec/specs/archive/`，更新持久化状态 |

### 2.4 冷却期与自动归档

| 冷却类型 | 时长 | 期间可复活？ | 期满动作 |
|---------|------|------------|---------|
| orphan → deprecated 建议 | 30 天 | 是（路径恢复 → 自动复活） | 自动建议 deprecated，注入 CTO 审查列表 |
| deprecated → archived | 7 天 | 是（CTO 可撤销 deprecated） | 自动移至 `archive/` |

---

## §3 Orphan 检测机制

### 3.1 核心逻辑

```
步骤 1: 遍历 openspec/specs/（排除 archive/、global/ 目录、以及名称以 `global--` 开头的 spec）

步骤 2: 对每个 spec，按命名规约推导主路径（完整映射）
         格式: <module>--<submodule>--<name>  →  src/<module>/<submodule>/<name>/
         示例: market-interface--data          →  src/market-interface/data/
               apps--scanner--server           →  src/apps/scanner/server/
               shared--core-types              →  src/shared/core-types/
               strategy-signal--strategy-runner--rsi →  src/strategy-signal/strategy-runner/rsi/

步骤 3: 检查主路径是否存在（ls）
         存在   → 保持 active
         不存在 → 进入步骤 3a（回退检测）

步骤 3a: 回退检测 — 提取父级路径
         若 spec 为 3 段式（module--submodule--name），提取父路径 src/<module>/<submodule>/
         若 spec 为 2 段式（module--name），提取父路径 src/<module>/
         若 spec 为 1 段式（module），无法回退 → 标记 orphan
         检查父路径是否存在:
           存在   → 保持 active，记录 INFO「功能级 spec，无独立代码目录」
           不存在 → 标记 orphan + 写入首次检出时间

步骤 4: 对已标记 orphan 的 spec，检查时间阈值
         首次发现             → WARN（注入 CTO 审查列表）
         持续 ≥ 30 天         → 自动建议 deprecated

步骤 5: 检查 deprecated > 7 天的 spec → 自动移至 archive/
```

### 3.2 命名规约 → 路径映射规则

**映射优先级**：先检查主路径（完整映射），不存在则回退到父路径。

| spec 文件名示例 | 主路径（完整映射） | 回退路径 | 判定 |
|----------------|-------------------|---------|------|
| `market-interface--data/spec.md` | `src/market-interface/data/` | `src/market-interface/` | 主路径存在 → **active** |
| `apps--scanner--server/spec.md` | `src/apps/scanner/server/` | `src/apps/scanner/` | 主路径存在 → **active** |
| `shared--core-types/spec.md` | `src/shared/core-types/` | `src/shared/` | 主路径存在 → **active** |
| `strategy-signal--strategy-runner--rsi/spec.md` | `src/strategy-signal/strategy-runner/rsi/` | `src/strategy-signal/strategy-runner/` | 主路径不存在 → 回退父路径存在 → **active + INFO**（功能级 spec） |
| `data-storage--sync-engine--auto-sync/spec.md` | `src/data-storage/sync-engine/auto-sync/` | `src/data-storage/sync-engine/` | 同上，回退父路径存在 → **active + INFO**（功能级 spec） |
| `apps--scanner/spec.md`（2 段式） | `src/apps/scanner/` | `src/apps/` | 主路径存在 → **active** |
| `some-module/spec.md`（1 段式） | `src/some-module/` | 无（无法回退） | 主路径存在 → active；不存在 → **orphan** |
| `global/architecture-overview.md` | 无映射 | — | **豁免**（global/ 目录） |
| `global/infrastructure.md` | 无映射 | — | **豁免**（global/ 目录） |
| `global--project-rename/spec.md` | `src/global/project-rename/` | — | **豁免**（`global--` 前缀，视为全局 spec） |
| 文件名不匹配 `--` 规约 | 无法推导 | — | **跳过**，记录 INFO 供人工确认 |

> **回退检测的核心假设**：功能级 spec（如 `strategy-signal--strategy-runner--rsi`）描述的是父模块内的子功能，父路径 `src/strategy-signal/strategy-runner/` 存在即可证明 spec 映射的代码域仍然活跃。仅在主路径和父路径**均不存在**时才标记 orphan。

### 3.3 边缘情况处理

| 情况 | 判定 | 理由 |
|------|------|------|
| 主路径不存在但父路径存在 | **不触发 orphan**，标记 active + INFO | 功能级 spec（如 `strategy-signal--strategy-runner--bollinger`）描述父模块内的子功能，父路径存在即证明代码域活跃 |
| 主路径和父路径均不存在 | **触发 orphan** | 映射的整个代码模块域已不存在 |
| 模块被重命名或重构到新位置（路径 A 消失，路径 B 出现相似功能） | **触发 orphan** + 在治理报告中追加「疑似重命名：原路径 X → 疑似新路径 Y」建议，供 CTO 决策 | 自动化无法确定两个路径的语义等价性，需人工确认 |
| 模块被删除但代码未被其他模块取代 | **触发 orphan** → 后续自动推进 deprecated | 正常生命周期终结 |
| 路径存在但 spec 的 `updated` 日期早于对应 `src/` 目录下所有文件最后修改时间 > 180 天 | **不触发 orphan**，但记录 INFO「spec 可能过时」（非 WARN，仅提示） | 路径存在证明代码域活跃，但 spec 长期未更新可能已不反映当前架构；INFO 级信号供 CTO 在审查时关注 |
| global/ 目录下 spec | **豁免** | 不映射到特定代码路径，不应参与路径检测 |
| `global--` 前缀 spec | **豁免** | 全局性 spec 命名变体，同样不映射到单一代码路径 |
| 文件名不匹配命名规约 | **跳过 + INFO** | 无法自动推导路径，留待人工处理 |

### 3.4 自动复活

orphan 状态的 spec 如果在后续扫描中发现其**主路径或父路径恢复存在**（模块已重建或有新模块），则：

- 从持久化 orphans 列表中移除
- 清除 `firstDetectedAt` 记录
- 状态回退为 **active**（若仅是父路径恢复，额外记录 INFO「功能级 spec，通过回退路径复活」）

这确保了临时性重构（模块名暂空但后续重建）不会错误地废弃 spec。也覆盖了模块从路径 A 重命名到路径 B 后，通过回退路径（父路径）实现自动复活的场景。

### 3.5 持久化状态

**文件位置**：`knowledge/meta/doc-governance-state.json`

```json
{
  "lastScanAt": "2026-06-22",
  "orphans": {
    "<spec-path>": {
      "firstDetectedAt": "2026-06-01",
      "pathChecked": "src/<module>/<submodule>/<name>/",
      "fallbackChecked": "src/<module>/<submodule>/",
      "reason": "main-and-fallback-missing",
      "status": "orphan"
    }
  },
  "deprecated": {
    "<spec-path>": {
      "deprecatedAt": "2026-06-15",
      "archived": false
    }
  }
}
```

**字段说明**：
- `lastScanAt`：上次全量扫描时间
- `orphans`：当前所有 orphan spec 的 map
  - key：spec 在 `openspec/specs/` 下的相对路径（如 `market-interface--deprecated-source/spec.md`）
  - `firstDetectedAt`：首次检出的日期，用于 30 天阈值判定
  - `pathChecked`：实际检查的主路径
  - `fallbackChecked`：回退检查的父路径（1 段式 spec 无回退路径，此字段为 `null`）
  - `reason`：orphan 原因（`main-and-fallback-missing` / `single-segment-no-fallback` / `manual`）
  - `status`：当前状态（`orphan` 或待确认）
- `deprecated`：已标记 deprecated 的 spec
  - `deprecatedAt`：标记 deprecated 的日期，用于 7 天归档阈值
  - `archived`：是否已完成归档

---

## §4 Spec 废弃与归档

### 4.1 废弃判定条件

| 条件 | 判定方式 | 自动化 |
|------|---------|--------|
| 代码模块路径已不存在 + orphan 持续 ≥ 30 天 | 自动建议 deprecated | 是 |
| 代码模块被明确删除（有删除 commit 记录）+ 无其他模块取代 | 可直接标记 deprecated，跳过 30 天等待 | 否（需 CTO 确认） |
| CTO 在审查列表中手动确认废弃 | 手动标记 deprecated | 否 |
| CTO 在审查列表中手动标记"更新 spec" | 从 orphans 中移除（手动复活） | 否 |

### 4.2 废弃流程

```
orphan 检出 ──→ 注入 CTO 审查列表
                  │
                  ├── CTO "确认废弃" → frontmatter status: deprecated
                  │    → 7 天冷却 → 自动移至 archive/
                  │
                  ├── CTO "模块已删除，快速废弃" → frontmatter status: deprecated
                  │    → 跳过 30 天等待，直接进入 7 天冷却 → 自动移至 archive/
                  │
                  ├── CTO "更新 spec" → 修改路径引用 + 从 orphans 移除
                  │    → 状态回退 active
                  │
                  └── CTO 不操作（30 天沉默）
                       → 自动建议 deprecated
                       → 再 7 天 → 自动移至 archive/
```

### 4.3 归档位置

```
openspec/specs/archive/<original-spec-name>/
```

归档时在 spec frontmatter 追加：

```yaml
---
status: archived
archived_at: <YYYY-MM-DD>
archived_reason: "模块路径 <path> 已不存在"
superseded_by: <新 spec 路径，如有>
---
```

### 4.4 归档后状态

- 保留原始目录结构（含 `spec.md` 及可能的引用文件）
- `openspec/changes/` 中指向该 spec 的变更记录**不删除**（历史记录不应修改）
- CTO 审查列表中清除该 spec 的 CRITICAL 项

---

## §5 CTO 审查流程

### 5.1 复用已有机制

spec orphan 检测直接复用 `skill-governance.md` §9.2 定义的 **CRITICAL 审查列表机制**，不另起炉灶。

两种治理的 CRITICAL 项在同一份报告中展示：

```
当前 CRITICAL 项 (3):
  ⚠️ stale-gotchas: error-handling-guide
  ⚠️ orphan-skill: cto-progress
  ⚠️ orphan-spec: market-interface--deprecated-source (首次检出 2026-06-01)
```

### 5.2 CTO 的决策空间

| 决策 | 操作 | 效果 |
|------|------|------|
| 确认废弃 | 在审查列表中标记 deprecated | spec 进入 7 天冷却期 → 自动归档 |
| 快速废弃（模块已删除） | 在审查列表中标记 deprecated（跳过 30 天等待） | spec 直接进入 7 天冷却期 → 自动归档 |
| 更新 spec | 修改 spec 文件名/路径引用 | 从 orphans 移除，状态回退 active |
| 忽略（确认模块将重建） | 在 orphan 项追加备注 | 暂不推进，下次扫描继续提醒 |
| 不操作 | — | 30 天后自动建议 deprecated |

---

## §6 knowledge-curator 集成

> ⚠️ **依赖状态**：本节的集成依赖 knowledge-curator 全量模式。当前 knowledge-curator 仅实现了轻型模式（每次 `/openspec-apply-change` 后运行），全量模式（含 governance 报告、orphan 检测等）属于 `skill-governance.md` §11 第三批规划，尚未实施。本文档描述的集成逻辑将在全量模式落地时生效。

### 6.1 集成定位

仅集成到 **全量模式**（规范定义见 `skill-governance.md` §8.3），**不修改轻型模式**。理由是 spec orphan 检测是全局扫描，每次 `/openspec-apply-change` 都跑成本高且大部分时候无产出。

### 6.2 全量模式新增步骤

在 knowledge-curator 全量模式工作流（`skill-governance.md` §8.3）现有 8 步后新增 **Spec Orphan 检测步骤**：

```
Spec Orphan 检测

输入: doc-governance.md（政策依据）
      doc-governance-state.json（持久化状态）

操作:
  1. 读取 doc-governance-state.json，加载已知 orphans
  2. 遍历 openspec/specs/（排除 archive/、global/ 目录、以及名称以 `global--` 开头的 spec）
  3. 对每个 spec，按 §3.2 映射规则执行 2 级检测（主路径 → 回退父路径）
  4. 更新状态：
     - 新检出 orphan（主路径和父路径均不存在） → 写入 firstDetectedAt
     - 路径恢复 → 从 orphans 中移除（自动复活）
     - 现存 orphan → 计算 firstDetectedAt 距今时间
     - ≥ 30 天 → 自动建议 deprecated
  5. 对路径存在但 spec 长期未更新的情况（§3.3 内容过时检测），记录 INFO
  6. 检查 deprecated > 7 天的 spec → 执行归档移动
  7. 持久化写入 doc-governance-state.json

输出:
  - orphan 列表 → 注入 CTO 审查列表（CRITICAL 项）
  - 疑似重命名建议 → 注入治理报告 WARN 区
  - 内容过时提示 → 注入治理报告 INFO 区
  - 归档列表 → 记录在全量治理报告中
```

### 6.3 触发时机

沿用 `skill-governance.md` §10.5 的现有规则：

| 触发方式 | 条件 |
|---------|------|
| 自动 | 每 10 个 `/openspec-archive-change` 归档变更 |
| 手动 | `/knowledge-govern` 命令 |

无需特殊加速——spec orphan 不是紧急问题，全量扫描的现有节奏足够。

### 6.4 轻型模式说明

明确**不加入**轻型模式（轻型模式规范见 `skill-governance.md` §8.2）：

| 维度 | 轻型模式 | 全量模式 |
|------|---------|---------|
| 触发时机 | 每次 `/openspec-apply-change` 后 | 每 10 个归档 / 手动 |
| 含 Spec Orphan 检测？ | ❌ 否 | ✅ 是 |
| 理由 | — | spec 生命周期变化慢，每次变更都扫成本高 |

---

## §7 实施路线图

### 第一批：治理基础（v1）

| 交付物 | 说明 |
|--------|------|
| 本文档定稿 | `openspec/specs/global/doc-governance.md` 发布 |
| `knowledge/meta/doc-governance-state.json` | 创建持久化状态文件模板 |
| knowledge-curator 全量模式步骤 9 实现 | 在现有全量模式中新增 Spec Orphan 检测步骤 |
| 首次全量扫描 | 对当前 ~50 个 spec 执行首次扫描，建立基线 |
| CTO 审查列表集成 | 确保 spec orphan 和 skill orphan 共用同一审查列表 |

### 第二批：治理深化（v2，待定）

| 交付物 | 说明 |
|------|--------|
| lessons 废弃检测 | $2.2 扩展，lesson 引用路径不存在 → orphan |
| ADRs 废弃检测 | $2.2 扩展，ADR 引用背景变化检测 |
| READMEs 废弃检测 | $2.2 扩展，包目录不存在 → orphan |
| 归档统计看板 | 在 `cto-progress` 中展示归档数量和原因分析 |

---

## §8 维护规则

### 8.1 文档更新触发条件

| 事件 | 需更新章节 |
|------|-----------|
| 新增文档类型到治理范围 | §1.2 + §2.2 |
| 生命周期判定调整 | §2 |
| Orphan 检测逻辑变更 | §3 |
| 废弃/归档规则变更 | §4 |
| knowledge-curator 集成方式变更 | §6 |

### 8.2 审查周期

- **每次全量 governance 扫描时**：审视本文档与实际治理实践的一致性
- **新增命名规约时**：检查 §3.2 映射规则是否需要同步更新
