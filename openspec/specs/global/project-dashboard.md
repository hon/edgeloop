# 项目 Dashboard 设计

## 背景

原有的项目进度展示放在 `openspec/dashboard/` 目录下，但 `openspec/` 的语义是设计规范（specs），不适合存放项目运营类面板。需要将 dashboard 迁至更合适的位置，并扩充内容。

## 目标

在项目根目录创建 `dashboard/`，集中展示三类信息：

1. **项目进度** — 功能完成率、架构层覆盖、测试覆盖率
2. **架构健康度** — 依赖边界合规、README 覆盖率、TSDoc 覆盖率
3. **智能体团队** — Agent 角色与职责、工作流编排、Skill 列表

## 目录结构

```
dashboard/
  index.html              — Dashboard 主页面（静态 HTML，读取多个 JSON 数据源渲染）
  data/
    inventory.json         — 功能清单与进度数据（从 openspec/dashboard/ 迁入）
    arch-health.json       — 架构健康度数据（新增）
    agents.json            — 智能体团队数据（新增）
```

## 板块设计

### 1. 项目进度

**数据源**: `dashboard/data/inventory.json`

沿用现有 `inventory.json` 的 schema。展示内容：
- 完成率环形图（已实现 / 部分完成 / 计划中）
- 按功能分类的进度条（基础设施、数据源插件、后端、前端、测试、核心包）
- 架构层覆盖状态（5/22 完成，建设中/占位分类）
- 测试覆盖统计（文件数、用例数）

**迁移**: 将 `openspec/dashboard/inventory.json` 移至 `dashboard/data/inventory.json`；将 `openspec/dashboard/index.html` 逻辑移至 `dashboard/index.html`。更新 `cto-progress` skill 中 `sync-inventory.ts` 的路径引用。

### 2. 架构健康度

**数据源**: `dashboard/data/arch-health.json`

四项指标，各 25 分，总分 100：

| 指标 | 权重 | 数据来源 | 评分逻辑 |
|------|------|---------|---------|
| 依赖边界合规 | 25 分 | `dashboard/scripts/check-deps.ts` | 检查各包 import 是否越过 allowedDependencies / peerDependencies 边界。每项违规扣 5 分，最多扣 25 分 |
| README 覆盖率 | 25 分 | 文件系统扫描 | `src/` 下核心包目录中 README.md 缺失比例。缺失一个扣 5 分，最多扣 25 分 |
| 架构层覆盖 | 25 分 | inventory.json archLayers | 已实现层数 / 总层数 × 25 |
| TSDoc 覆盖率 | 25 分 | 正则扫描导出符号 | 检查 `export` 符号有无 `/** */` 注释。覆盖率 × 25 |

总分 = 四项得分之和。展示每个指标的得分条 + 总体健康度环形图。

### 3. 智能体团队

**数据源**: `dashboard/data/agents.json`

从 `.opencode/agent/*.md` 和 `.opencode/skills/*/SKILL.md` 提取。

#### Agent 列表

| Agent | Mode | 职责 | 触发时机 |
|-------|------|------|---------|
| CTO | primary | 架构治理、工作流编排、进度统计 | 用户主动对话 |
| arch-guardian | subagent | Monorepo 依赖边界合规检查 | /openspec-apply-change 期间 |
| security-scanner | subagent | 硬编码凭证、敏感日志、未认证路由检测 | /openspec-apply-change 每个任务完成后 |
| code-reviewer | subagent | 聚合安全+架构结果，多维度代码审查 | /openspec-apply-change 全部任务完成后 |
| test-quality | subagent | 测试 5 维质量评估 | code-reviewer 之后 |

#### 工作流

```
用户需求 → CTO (brainstorming → openspec-propose)
         → /openspec-apply-change 创建 worktree
         → arch-guardian 检查边界
         → security-scanner 检查安全
         → [任务循环...]
         → code-reviewer 聚合审查
         → test-quality 评估质量
         → /openspec-archive-change 归档
```

#### Skill 索引

列出 12 个 skill 的名称和用途。

## 技术方案

- **渲染**: 纯静态 HTML，JavaScript 从 `data/` 目录 fetch JSON 渲染
- **服务**: 从项目根目录用 `npx serve .` 或 `python3 -m http.server` 启动后，访问 `/dashboard/`
- **数据生成**: inventory.json 由 `cto-progress/sync-inventory.ts` 维护；arch-health.json 和 agents.json 由新增脚本生成，可手动运行或集成到 CI

## 迁移步骤

1. 创建 `dashboard/` 和 `dashboard/data/` 目录
2. 复制 `openspec/dashboard/inventory.json` → `dashboard/data/inventory.json`
3. 重写 `index.html` 但复用现有渲染逻辑，增加架构健康度和智能体板块
4. 新增 `arch-health.json` 生成脚本
5. 新增 `agents.json` 生成脚本
6. 更新 `cto-progress` skill 中的路径引用
7. 删除旧的 `openspec/dashboard/` 目录
8. 更新 AGENTS.md 和 architecture-overview.md 中的相关引用
