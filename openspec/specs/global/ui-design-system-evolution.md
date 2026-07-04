# UI 设计系统演进规划

> 最后更新: 2026-06-30 | 版本: v1

---

## 1. 概述

Edgeloop 当前有 3 个前端应用（admin、crypto、a-shares），各自使用独立的 CSS 方案和色值体系，缺乏统一的设计语言和品牌一致性。AI agent 在生成 UI 时**没有设计规范可循**，产出质量取决于模型训练数据本身，而非项目特有设计意图。

本规划定义了一条从「零规范」到「品牌级一致 UI」的渐进演进路径，核心理念是：

- **不引入运行时框架** — 全部在 AI agent 工作流层面解决（纯文本规范文件）
- **不造中间引擎** — 拒绝 ChatGPT 幻觉架构中的 "Design Compiler"、"Runtime Validator" 等不存在组件
- **零依赖低摩擦** — 每一步都可独立交付、可回退

---

## 2. 现状分析

| 维度 | crypto scanner | admin dashboard | a-shares scanner |
|------|:-------------:|:---------------:|:----------------:|
| CSS 方案 | 手写 CSS 变量 | Tailwind v4 + shadcn/ui | 手写 CSS 变量 |
| 颜色体系 | `#0f1117` 暗色 + `#4f8cff` 蓝 | oklch 语义变量 | 同 crypto |
| 字体 | 系统字体栈 | 系统字体栈 | 系统字体栈 |
| 组件库 | @hon/edgeloop/shared-ui（4 组件） | Radix UI + shadcn/ui 独立副本 | shared-ui |
| DESIGN.md | ❌ 无 | ❌ 无 | ❌ 无 |
| taste-skill | ❌ 无 | ❌ 无 | ❌ 无 |
| 设计令牌 | 应用内独有 CSS 变量 | 应用内独有 CSS 变量 | 应用内独有 CSS 变量 |
| 暗色模式 | 仅暗色 | 亮/暗双模式 | 仅暗色 |

**问题清单**：

1. **视觉分裂** — admin 用 Tailwind + shadcn，crypto 和 a-shares 用纯手工 BEM 风格 CSS，二者用不同色值
2. **无设计参考** — AI agent 生成 UI 时没有 DESIGN.md，只能猜风格
3. **shared-ui 样式缺失** — 4 个共享组件（MarketSelector, RulePicker, ScanButton, ScanResult）仅提供 JSX 骨架，样式靠消费端覆盖
4. **shadcn/ui 组件重复** — admin 有独立的 components/ui/ 副本，其他 app 没有接入
5. **无品味调教** — 没有 taste-skill 指导 AI 的设计执行，易生成平庸 UI

---

## 3. 目标架构

```
                               ┌──────────────────────┐
                               │   AI Agent (OpenCode)  │
                               │                        │
                               │  生成时加载：            │
                               │  ├── DESIGN.md         │  ← 品牌设计系统定义
                               │  ├── taste-skill       │  ← 设计品味执行规则
                               │  └── AGENTS.md         │  ← 项目构建规范
                               └──────────┬─────────────┘
                                          │
                     ┌────────────────────┼────────────────────┐
                     ▼                    ▼                    ▼
             ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
             │   admin web  │   │  crypto web  │   │ a-shares web │
             │  Tailwind v4  │   │  Tailwind v4  │   │  Tailwind v4  │
             │  + shadcn/ui  │   │  + shadcn/ui  │   │  + shadcn/ui  │
             └──────┬───────┘   └──────┬───────┘   └──────┬───────┘
                    │                  │                  │
                    └──────────────────┼──────────────────┘
                                       ▼
                             ┌─────────────────────┐
                             │     shared/ 层       │
                             │                     │
              ┌──────────────┴──────────────┐      │
              │  @hon/edgeloop/shared-ui     │      │
              │  ├─ tokens.css              │      │
              │  ├─ ui/ (shadcn 组件)        │      │
              │  ├─ components/ (业务组件)    │      │
              │  └─ hooks/                  │      │
              └──────────────┬──────────────┘      │
                             │ 消费 tokens + shadcn │
              ┌──────────────▼──────────────┐      │
              │  @hon/edgeloop/grid-engine   │      │
              │  (独立大型组件包)             │      │
              │  ├─ schema/registry/        │      │
              │  ├─ TableView/BoardView/... │      │
              │  └─ 未来 fcharts/            │      │
              └─────────────────────────────┘      │
                             │                     │
                             └─────────────────────┘
```

### 3.1 各层职责

| 层 | 内容 | 谁维护 |
|----|------|--------|
| **DESIGN.md** | 品牌设计系统（色板、字体、组件规则、布局原则） | AI agent 生成时读取 |
| **taste-skill** | 设计品味执行规则（间距、层次、动效、反模式） | AI agent 生成时读取 |
| **shared-ui/tokens.css** | 从 DESIGN.md 提取的 CSS 变量（oklch 格式） | 开发维护 |
| **shared-ui/ui/** | shadcn/ui 组件（Button, Card, Dialog, Tabs...） | 开发维护 |
| **shared-ui/components/** | 业务组件（MarketSelector, ScanButton, ...） | 开发维护 |
| **grid-engine** | 独立大型组件包（TableView/BoardView/GridView），以 TanStack Table 为基础，消费 shared-ui 的令牌和组件 | 开发维护 |
| **各 app web/** | 页面组装 + 特有逻辑 | 各 app 维护 |

### 3.2 设计原则

```
ponytail: 不引入运行时、不造中间引擎。
          设计规范 = 纯文本文件。
          设计令牌 = CSS 变量。
          组件 = shadcn/ui（已在使用）。
```

---

## 4. 阶段路线图

### 阶段 0 — 立即见效（5 分钟）

**目标**：让 AI agent 下一次生成 UI 时就有品牌感和品位。

**动作清单**：

| # | 动作 | 产出 |
|---|------|------|
| 0.1 | 安装 taste-skill：`npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"`（或使用 fallback） | `.opencode/skills/taste-skill/SKILL.md` |
| 0.2 | 从 awesome-design-md 选择一款 DESIGN.md 复制到项目根目录（或手动创建） | `DESIGN.md` 在项目根目录 |
| 0.3 | 安装 frontend-design skill：`npx skills add https://github.com/anthropics/skills --skill "frontend-design"`（或手动创建） | `.opencode/skills/frontend-design/SKILL.md` |

> **Fallback 备选**：若 GitHub 仓库不可用（网络限速等），手动创建最小化版本即可——taste-skill 至少包含间距规则（4px 网格）、Z 轴分层规则、反模式清单、品牌色使用规则；frontend-design 至少包含设计思考流程（色板/字体/布局/签名元素 → 自我 critique → 构建）。先落地后调优。

**推荐品牌设计**：

| 品牌 | 风格 | 匹配理由 |
|------|------|---------|
| Stripe | 紫色渐变 + 金融感 + 双主题 | 交易/金融扫描场景最贴切 |
| Linear | 极简 + 暗色 + 精密间距 | 开发者工具感，admin 后台适配 |
| Vercel | 黑/白极致 + 干净理性 | 最通用的安全选择 |

> **选型建议**：项目做交易/扫描，选 Stripe。金融级紫色系 + 深色主题天然匹配仪表盘场景。

**交付条件**（✅ 已于 2026-06-30 执行完成）：
- [x] project root 存在 `DESIGN.md`（Stripe 风格，124 行）
- [x] `.opencode/skills/taste-skill/SKILL.md`（间距/Z 轴/反模式/品牌色规则，44 行）
- [x] `.opencode/skills/frontend-design/SKILL.md`（设计思考流程，35 行）

---

### 阶段 1 — 设计令牌统一（本轮 sprint）

**目标**：让 3 个 app 共享同一套颜色/字体/间距令牌，消除视觉分裂。

**动作清单**：

| # | 动作 | 产出 | 工作量 |
|---|------|------|--------|
| 1.1 | 创建 `src/shared/ui/src/tokens.css`，内容为从 DESIGN.md 提取的 oklch CSS 变量 | 共享设计令牌文件 | 低（30 行 CSS） |
| 1.2 | admin web 的 `index.css` 替换色值为 tokens.css | admin 用共享令牌 | 低（改色值） |
| 1.3 | crypto web 和 a-shares web 先安装 Tailwind v4 (`npm install tailwindcss @tailwindcss/vite`)，将手写 BEM CSS 逐段替换为 Tailwind utility class，然后 `@import` tokens.css | scanner 用共享令牌 + Tailwind v4 | **中**（每 app 约 1-2 天） |

> **注意**：crypto 和 a-shares 当前各有一个 474 行手写 CSS（BEM 风格），与 Tailwind v4 不兼容。阶段 1.3 不是简单改色值，而是 CSS 架构迁移——将 `.market-btn` / `.rule-item` 等 BEM className 替换为 Tailwind utility class，同时保留 shared-ui 组件渲染不变。建议逐组件替换，每替换一个就跑一次对应测试确认不回归。

**tokens.css 结构示例**：

```css
/* src/shared/ui/src/tokens.css */
/* 源自 DESIGN.md（Stripe 风格） */

@custom-variant dark (&:is(.dark *));

:root {
  /* ── 品牌色（设计系统基础层） ── */
  --brand-50:  oklch(0.95 0.05 280);
  --brand-100: oklch(0.90 0.10 280);
  --brand-500: oklch(0.55 0.25 280);  /* 主品牌色 */
  --brand-700: oklch(0.40 0.20 280);  /* hover */
  --brand-900: oklch(0.25 0.15 280);  /* active */

  /* 语义色 */
  --success: oklch(0.60 0.18 150);
  --warning: oklch(0.70 0.20 80);
  --error:   oklch(0.55 0.23 25);

  /* 中性色 */
  --gray-50:  oklch(0.98 0 0);
  --gray-200: oklch(0.92 0 0);
  --gray-700: oklch(0.40 0 0);
  --gray-900: oklch(0.20 0 0);

  /* ── shadcn 语义变量（消费层，映射到品牌色） ── */
  /* shadcn 组件依赖 --background / --primary 等名称，不能改名 */
  --primary:       var(--brand-500);
  --primary-hover: var(--brand-700);
  --background:    oklch(1 0 0);       /* 亮色 */
  --foreground:    oklch(0.145 0 0);
  --muted:         var(--gray-200);
  --muted-foreground: var(--gray-700);
  --destructive:   var(--error);

  /* 间距与圆角 */
  --radius-sm: 0.375rem;
  --radius-md: 0.5rem;
  --radius-lg: 0.75rem;
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --primary: oklch(0.55 0.25 280);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
}
```

> **命名迁移策略**：tokens.css 同时暴露品牌色（`--brand-*`）和 shadcn 语义变量（`--primary: var(--brand-500)`）。品牌色是"原料"，语义变量是"成品"——shadcn 组件消费成品，品牌色供需要定制的地方直接使用。三层演进：① tokens.css 先定义品牌色变量 → ② admin 的 index.css 改为 `@import` tokens.css 并映射 `--primary: var(--brand-500)` → ③ 最终语义变量直接写在 tokens.css 中，各 app 不再自建色值。

**交付条件**：
- [ ] `src/shared/ui/src/tokens.css` 存在且被 3 个 app 引用
- [ ] 3 个 app 的主色值统一
- [ ] 亮/暗色模式在 admin 中保持正常工作
- [ ] crypto 和 a-shares 的 BEM→Tailwind 迁移逐组件完成，每组件替换后对应测试通过

---

### 阶段 2 — shadcn/ui 上提到 shared-ui（短期）

**目标**：统一组件实现，消除 admin 单独维护 shadcn/ui 副本的局面。

**现状**：admin 的 `src/components/ui/` 下有 button.tsx、card.tsx、dialog.tsx 等 shadcn/ui 组件。crypto 和 a-shares 没有这些组件。

**动作清单**：

| # | 动作 | 产出 | 工作量 |
|---|------|------|--------|
| 2.1 | 将 admin 的 `components/ui/` 8 个 shadcn 组件 + `lib/utils.ts`（cn 工具函数）移到 `src/shared/ui/src/components/ui/`，并更新 import 路径 | shared shadcn/ui + cn utility | **中** |
| 2.2 | 更新 admin 的组件 import 路径为 `@hon/edgeloop/shared-ui`（删除 `src/components/ui/` 本地副本） | admin import 一致 | 低 |
| 2.3 | crypto 和 a-shares 安装 shadcn 组件需要的全部依赖（见下） | 依赖就绪 | 低 |

> **shared-ui 需要新增的依赖**（写在 shared-ui 的 `package.json` → `peerDependencies`，各 app 安装自己的副本）：
>
> | 包 | 用途 | 来源 |
> |----|------|------|
> | `@radix-ui/react-select` | Select 组件 | Radix |
> | `@radix-ui/react-dialog` | Dialog 组件 | Radix |
> | `@radix-ui/react-tabs` | Tabs 组件 | Radix |
> | `@radix-ui/react-checkbox` | Checkbox（阶段 3 用） | Radix |
> | `@radix-ui/react-badge` | Badge（阶段 3 用） | Radix |
> | `class-variance-authority` | `cva()` 组件变体 | shadcn |
> | `clsx` + `tailwind-merge` | `cn()` utility | shadcn |
> | `lucide-react` | 图标 | shadcn |
> | `tailwindcss-animate` | Tailwind 动画插件 | shadcn |
> | `tailwindcss` v4 | CSS 框架（各 app 已有或待引入） | — |

**交付条件**：
- [ ] `src/shared/ui/src/components/ui/` 包含所有 shadcn/ui 组件
- [ ] admin import 指向 shared-ui
- [ ] 各 app 构建通过

---

### 阶段 3 — Scanner 组件重构（短期-中期）

**目标**：shared-ui 上 4 个 scanner 组件从无样式骨架改为使用 shadcn/ui 的有样式组件。

**动作清单**：

| 组件 | 当前实现 | 目标实现 |
|------|---------|---------|
| MarketSelector | div + button（BEM 样式） | shadcn Select + Card |
| RulePicker | div + checkbox（BEM 样式） | shadcn Checkbox + Card |
| ScanButton | button（BEM 样式） | shadcn Button |
| ScanResult | div + span（BEM 样式） | shadcn Card + Badge |

**原则**：**功能逻辑不变**，只改 className 和组件引用。

```
// ponytail: 不重写逻辑，只换皮肤。
// 改 className 从 BEM 到 Tailwind utility class，
// 或包裹 shadcn 组件即可。
```

**i18n 预备约束（参见 §9）**：改组件时顺手将散落的 UI 文字提取到文件级 `LABELS` 常量区，避免后加 i18n 时满文件搜字符串。

```tsx
// 改前：
<Button>{status === 'running' ? '扫描中…' : '开始扫描'}</Button>

// 改后（常量聚集）：
const LABELS = { running: '扫描中…', idle: '开始扫描' } as const
<Button>{LABELS[status]}</Button>
```

> **候选补充**：crypto 和 a-shares 的 `IntervalPicker`（K线周期选择器）在两个 app 中实现几乎相同，阶段 3 后可考虑提取到 `shared-ui/components/`，减少重复。

> **测试纪律**：每替换一个组件 → 运行对应测试文件确认不回归（涉及 `src/apps/*/web/src/**/*.test.tsx` 共 10 个测试文件）。阶段 3 完成后运行各 app 全量测试。

**交付条件**：
- [ ] 4 个组件渲染正常，使用 shadcn/ui 样式
- [ ] 各 app 全量测试通过（`pnpm --filter <app> test`）
- [ ] crypto 和 a-shares 的 App.css 使用共享样式，不再需要 474 行手写 CSS

---

### 阶段 4 — taste-skill 变体调优（持续）

**目标**：根据各 app 场景选择合适的 taste-skill 变体。

| App | 推荐变体 | 安装命令 |
|-----|---------|---------|
| admin dashboard | `minimalist-ui` | `npx skills add ... --skill "minimalist-ui"` |
| crypto scanner | `design-taste-frontend` (v2) | 同上阶段 0.1 |
| a-shares scanner | `high-end-visual-design` | `npx skills add ... --skill "high-end-visual-design"` |

**交付条件**：
- [ ] 每个 app 在其目录或全局 `.opencode/` 中有对应的 taste-skill 配置

---

## 5. 执行优先级矩阵

| 阶段 | 步骤 | 影响 | 成本 | 依赖 | 排期 |
|------|------|------|------|------|------|
| 0 | 0.1 安装 taste-skill | 🟢 高 | ⚪ 零 | 无 | **今天** ✅ |
| 0 | 0.2 复制 DESIGN.md | 🟢 高 | ⚪ 零 | 无 | **今天** ✅ |
| 0 | 0.3 安装 frontend-design | 🟢 高 | ⚪ 零 | 无 | **今天** ✅ |
| 1 | 1.1 tokens.css | 🟡 中 | ⚪ 低 | 阶段 0 的 DESIGN.md | 本轮 sprint |
| 1 | 1.2 admin 改用共享令牌 | 🟡 中 | ⚪ 低 | 1.1 | 本轮 sprint |
| 1 | 1.3 scanner 改用共享令牌 | 🟡 中 | ⚪ 低 | 1.1 | 本轮 sprint |
| 2 | 2.1 shadcn 上提到 shared-ui + 新增依赖 | 🟡 中 | 🟡 **中**（8 组件 + 依赖安装 + 路径更新，涉及 peer dep 协调） | 无 | 下轮 sprint |
| 2 | 2.2 admin import 迁移 | 🟢 高 | ⚪ 低 | 2.1 | 下轮 sprint |
| 2 | 2.3 crypto/a-shares 安装 shadcn 依赖链 | 🟡 中 | ⚪ 低 | 2.1 | 下轮 sprint |
| 3 | 3.1~3.4 scanner 组件重构 | 🟡 中 | 🟡 中 | 2.1 | 下轮 sprint |
| 4 | taste-skill 变体 | 🟢 高 | ⚪ 零 | 0.1 | 持续 |
| 3/5 | 字符串常量提纯（i18n 预备） | 🟡 中 | ⚪ 低（顺手做） | 阶段 3 各组件改时 | 随阶段 3 执行 |

---

## 6. 多语言（i18n）远期规划

### 6.1 原则

**现在不做，但不堵路。** 项目当前所有用户和开发者都是中文使用者，加 i18n 的实际收益为负（增加每次改 UI 的摩擦）。但 UI 架构设计应假设未来需要支持至少两种语言（中/英），避免到时大规模返工。

### 6.2 现在就要做的事（零成本习惯）

这些不引入任何依赖，只是代码摆放的约定：

| # | 约束 | 示例 |
|---|------|------|
| 1 | **UI 文字不得散落在 JSX 中**，一律提取到文件级 `LABELS`/`MESSAGES` 常量 | ✅ `const LABELS = { title: '扫描结果' }` <br> ❌ `<h2>扫描结果</h2>` |
| 2 | **组件 props 默认为中文**，无需额外抽象 | 直接写中文，不需要套 `t()` |
| 3 | **避免在字符串中拼接 HTML** | ❌ `` `${name} (${count})` `` → 会破坏翻译词序 |
| 4 | **共用文案放在 shared-ui 层**，而非各 app 重复定义 | sort、filter、loading 等词只在 shared-ui 出现一次 |

**实际影响**：改一个组件时顺手把散落的字符串提到常量区，成本几乎为零。

### 6.3 启动条件

```
第一个非中文用户提交 issue/PR 要求英文界面
    ↓
添加 i18n，不需要提前 6 个月准备
```

### 6.4 推荐技术方案（届时选用）

| 方案 | 适合 | 原因 |
|------|------|------|
| **react-intl** (FormatJS) | 需要 ICU MessageFormat 语法 | 行业标准，支持复数/性别/选择器 |
| **i18next** + react-i18next | 需要运行时语言切换 + 命名空间 | 生态最大，但 API 较重 |

> **建议选 react-intl** — 交易项目中日期/数字/货币格式化是刚需，react-intl 原生集成 Intl.NumberFormat 和 Intl.DateTimeFormat，而 i18next 需要额外插件。

### 6.5 各阶段 i18n 预备清单

| 阶段 | 要做的 |
|------|--------|
| 阶段 0~1（设计令牌、DESIGN.md） | 无影响，纯 CSS + 规范文件 |
| 阶段 2（shadcn 上提） | 移动组件时注意保留常量区，不散落 |
| 阶段 3（scanner 重构） | **关键预备节点**：改 MarketSelector / RulePicker / ScanButton / ScanResult 时，所有 UI 字符串提到 `LABELS` 常量 |
| 阶段 4（taste-skill 变体） | 无影响 |
| 阶段 5（启动 i18n） | 安装 react-intl → 将 `LABELS` 替换为 `defineMessages` → 加载翻译文件 |

### 6.6 LABELS → i18n 迁移路径

**阶段 3 时的写法（预备态）**：

```tsx
// components/ScanButton.tsx
const LABELS = {
  running: '扫描中…',
  idle: '开始扫描',
} as const

export const ScanButton = ({ status }: Props) => (
  <Button>{LABELS[status]}</Button>
)
```

**阶段 5 启动 i18n 时（一行替换）**：

```tsx
import { defineMessages, useIntl } from 'react-intl'

const MSG = defineMessages({
  running: { defaultMessage: '扫描中…' },
  idle: { defaultMessage: '开始扫描' },
})

export const ScanButton = ({ status }: Props) => {
  const { formatMessage: t } = useIntl()
  return <Button>{t(MSG[status])}</Button>
}
```

**如果阶段 3 没做预备**：阶段 5 需要手动 grep 每个文件找散落的字符串，工作量是 3-10 倍。

---

## 7. 不做的事（Anti-Goals）

| 方案 | 不做的原因 |
|------|-----------|
| 引入 design-token 运行时库（如 style-dictionary、theo） | CSS 变量 + Tailwind v4 的 @theme 已经够用，加编译步骤徒增复杂度 |
| 搭建 design tokens 发布流水线 | 项目规模不需要独立的 token 发布流程，CSS 文件放在 shared-ui 里即可 |
| 重写组件库（如自己写 Button/Card） | shadcn/ui 已提供高质量、定制化的组件，项目没有足够差异化的设计需求来证明重写合理 |
| 引入 Figma → code 工具链 | 当前无专职设计师，Figma 集成没有消费者 |
| 造 "Design Compiler" / "UI Runtime Validator" | ChatGPT 幻觉。这些引擎在真实前端生态中不存在，不需要创造 |
| 阶段化设计系统评审会议 | 先做后审，用 agent 生成的 UI 本身做评审材料，早见实物早迭代 |
| 现在加 i18n 运行时（react-intl / i18next） | 当前 0 个非中文用户，每次改 UI 都要维护 N 份翻译，摩擦 > 收益 |

---

## 8. 技术选型决策记录

| 决策 | 选择 | 原因 |
|------|------|------|
| CSS 方案 | Tailwind v4 | admin 已在使用，v4 的 CSS-first 配置与 CSS 变量天然集成 |
| 组件库 | shadcn/ui (基于 Radix UI) | admin 已在使用，MIT 许可，可 copy-paste 到 shared-ui |
| 设计规范格式 | Google Stitch DESIGN.md | AI agent 原生理解 markdown，awesome-design-md 提供现成参考 |
| AI 品味调教 | taste-skill (SKILL.md) | 零依赖、框架无关、社区活跃（53k stars） |
| AI 设计流程 | frontend-design (SKILL.md) | Anthropic 官方 skill，提供设计思考流程（brainstorm → critique → build），补充 taste-skill 的过程层面 |
| 设计令牌格式 | oklch CSS 变量 | 比 HSL/RGB 更宽的色域 + 感知均匀，Tailwind v4 原生支持 |
| 共享组件分发 | pnpm workspace 内部包 | 已有 @hon/edgeloop/shared-ui，不引入新发布机制 |
| 多语言（远期） | react-intl (FormatJS) | 交易项目日期/数字/货币格式化是刚需，react-intl 原生集成 Intl 系列 API |
| 字符串预备模式 | `LABELS` 文件级常量 | 零运行时开销，后续迁移到 `defineMessages` 为一行替换 |

---

## 9. 关联文档

- [`./architecture-overview.md`](./architecture-overview.md) — 系统架构总览（§2.1 应用层 + shared/ui 层职责）
- [`./frontend-testing-strategy.md`](./frontend-testing-strategy.md) — 前端测试策略
- [`./grid-engine-architecture.md`](./grid-engine-architecture.md) — Grid Engine 架构（与 shared-ui 并列的独立大型组件包）
- `../specs/apps--admin--sync-management/spec.md` — Admin 数据同步管理设计规范
- `../specs/global/project-dashboard.md` — 项目仪表盘规范
- 外部: [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) — 73+ 品牌 DESIGN.md 集合
- 外部: [taste-skill](https://github.com/Leonxlnx/taste-skill) — Anti-slop 前端品味 skill

> **注意**：本计划执行过程中，`architecture-overview.md` 的 §2.1 "各层职责"中 `shared/ui` 的描述可能需要同步更新——当前写道"禁止放入 app 专属样式"，应明确为"shared/ui 承载共享的设计系统令牌和通用组件，app 专属样式仍由各 app 管理"。

### 10. 变更记录（2026-07-04）

**taste-skill 内容合并入 DESIGN.md**：原 `.opencode/skills/taste-skill/SKILL.md` 的设计品味执行规则（间距系统、Z 轴分层、通用反模式、金融数据展示反模式、品牌色使用规则、引用优先级、设计参考查询）已全部合并至 `DESIGN.md`，形成单一设计约束源。taste-skill 文件及其目录已删除。所有外部引用更新为仅指向 `DESIGN.md`。
