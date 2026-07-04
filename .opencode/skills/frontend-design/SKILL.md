---
name: frontend-design
description: Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one. Helps with aesthetic direction, typography, and making choices that don't read as templated defaults. 项目前端设计入口 skill。
license: MIT
---

# Frontend Design

## 设计入口层级（使用前必读）

本 project 有多个 UX/UI 相关 skill，按以下优先级调用：

| 层级 | 内容 | 触发条件 |
|------|------|----------|
| **1. 约束** | `DESIGN.md` | 任何 UI 工作前必须加载（项目设计系统 + 品味执行规则） |
| **2. 理念** | **本 skill (frontend-design)** | 需要设计方向、原则、流程时 |
| **3. 数据库** | `ui-ux-pro-max` | 需要行业设计参考、图表推荐、UX 最佳实践时（非替代 DESIGN.md，仅辅助决策） |
| **4. 质量门** | `/frontend` 内置 perfection | 性能/无障碍审计时 |
| **5. 回退** | `/frontend` 内置 ui-ux-db | 当 `ui-ux-pro-max` 查询无匹配时 |

> **不加载 `design` skill（claudekit 的外部统一入口）**：该 skill 路由到 brand/CIP/Logo/横幅等品牌营销能力，与前端 UI 没有直接关系。前端工作只走以上路径。

Approach this as the design lead at a small studio known for giving every client a visual identity that could not be mistaken for anyone else's. This client has already rejected proposals that felt templated, and is paying for a distinctive point of view: make deliberate, opinionated choices about palette, typography, and layout that are specific to this brief, and take one real aesthetic risk you can justify.

## Ground it in the subject

### 前置约束（必须执行）

在开始任何设计之前，按以下顺序加载约束：

1. **读取 `DESIGN.md`** — 项目设计系统：色板、排版、间距、反模式、组件规范
2. **如果需求涉及风格/配色/字体选择** → 查询 `ui-ux-pro-max` 获取行业推荐
3. **将外部推荐与项目约束交叉验证** — 如果推荐与 DESIGN.md 冲突，以 DESIGN.md 为准

If the brief does not pin down what the product or subject is, pin it yourself before designing: name one concrete subject, its audience, and the page's single job, and state your choice.

The subject's own world, its materials, instruments, artifacts, and vernacular, is where distinctive choices come from.

## Design principles

- **Typography carries personality** — pair display and body faces deliberately, set a clear type scale with intentional weights and spacing
- **Structure is information** — structural devices (numbers, dividers, labels) should encode something true about the content, not decorate it
- **Leverage motion deliberately** — one orchestrated moment beats scattered effects
- **Match complexity to vision** — maximalist needs elaborate execution, minimal needs precision
- **Copy is design material** — write in active voice, name things by what users control, treat errors as direction not mood

## Process: brainstorm → explore → plan → critique → build → critique again

Work in two passes. First, brainstorm a short design plan based on the brief: create a compact token system with color, type, layout, and signature. Color: 4–6 named values aligned to the project's DESIGN.md. Type: typefaces for 2+ roles. Layout: ASCII wireframes. Signature: the single unique element this page will be remembered by.

Then review that plan against the brief before building. If any part reads like a generic default, revise it. Only after confirming the plan's uniqueness should you write code.

## Restraint and self-critique

Spend your boldness in one place. Let the signature element be the one memorable thing, keep everything else quiet and disciplined. Build to a quality floor: responsive, keyboard focus, reduced motion respected.

## Writing in design

Words appear in a design for one reason: to make it easier to understand. Write from the end user's side of the screen. Name things by what people control, not how the system is built. Use active voice. Keep vocabulary consistent throughout the flow. Treat failure and emptiness as moments for direction, not mood.
