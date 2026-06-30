## Context

阶段 2 将 shadcn/ui 8 个基础组件（Button/Card/Dialog/Input/Select/Table/Tabs/Badge）从 admin 迁移到了 `@hon/edgeloop/shared-ui`。crypto 和 a-shares 的 4 个 scanner 业务组件（MarketSelector/RulePicker/ScanButton/ScanResult）仍使用 BEM 手写 CSS，定义在两个 app 各自的 App.css 中（各 474 行），与设计系统割裂。

## Goals / Non-Goals

**Goals:**
- MarketSelector/ScanButton/RulePicker/ScanResult 使用 shadcn/ui 组件替代 BEM 手写样式
- 删除 App.css 中对应的 400+ 行 BEM CSS
- 新增 Checkbox 组件到 shared-ui（shadcn copy-paste 模式）
- UI 字符串提取到 LABELS 常量（i18n 预备）
- 功能逻辑和 Props 接口不变

**Non-Goals:**
- 不修改 IntervalPicker（各 app 不同 intervals）
- 不引入 shadcn Progress 组件（ScanResult 进度条保持 div-based）
- 不修改 scanner page 的业务逻辑和 API 调用
- 不做 Tailwind v4 全量迁移（仅用已可用的 shadcn 组件和 cn utility）

## Decisions

### 1. Checkbox 采用 shadcn copy-paste 模式
与阶段 2 的 Button/Card 等组件相同的策略——从 Radix UI 复制源码到 shared-ui，消费端各自安装 @radix-ui/react-checkbox。

### 2. 进度条保持 div-based
shadcn 提供的是 Progress 组件（Radix Progress），但当前实现只有两个 div（track + fill），逻辑简单。保持 div-based 实现，减少依赖。

### 3. ScanButton gradient 保留
当前 gradient 背景（linear-gradient(135deg, accent, #6366f1)）是品牌特征。shadcn Button 默认使用纯色，通过 className 覆盖保留 gradient。

### 4. 组件 Props 不做任何修改
所有组件 Props 接口不变，消费方（crypto/a-shares ScannerPage）无需修改调用代码。

### 5. CSS 样式迁移到 cn() + Tailwind class
当前 BEM 样式转换为 Tailwind utility class，通过 cn() 组合。使用 tokens.css 中的 --brand-* 语义变量。

## Risks / Trade-offs

- [低] Checkbox 新增 peerDependency @radix-ui/react-checkbox → 各 app package.json 需新增依赖
- [低] 暂不引入 tailwindcss-animate → shadcn Checkbox 的动画效果可能缺失
- [低] cn() 在 shared-ui 中可用 → 组件内部 import 路径已就绪
