# apps--crypto--trading-journal--dashboard Specification

## Purpose

Crypto 应用 `/trading-journal` 路由下的交易统计看板，展示交易员信息栏、核心指标卡、盈亏走势图、品种分布饼图与持仓盈亏排行。

## Requirements

### Requirement: 统计看板展示聚合指标

系统 SHALL 在 `/trading-journal` 路由下展示交易统计看板，包含交易员信息栏和 6 个核心指标卡。

#### Scenario: 交易员信息栏展示

- **WHEN** 用户访问 `/trading-journal`
- **THEN** 页面顶部显示交易员信息栏（头像字母、名称、ID、策略、入驻日期）和四个关键数字（总盈亏、本月收益率、最大回撤、夏普比率）

#### Scenario: 六个指标卡展示

- **WHEN** 用户访问 `/trading-journal`
- **THEN** 以 6 列 Grid 布局展示以下指标卡（跟随参考 HTML 定义）：
  - 今日盈亏（数值 + vs 昨日变化）
  - 成交笔数（数值 + vs 昨日变化）
  - 胜率（百分比 + vs 上周变化）
  - 平均持仓（时长 + vs 上周变化）
  - 盈亏比（数值 + vs 上月变化）
  - 今日亏损笔（数值 + vs 昨日变化）

#### Scenario: 指标卡使用 DESIGN.md 色板

- **WHEN** 渲染指标卡
- **THEN** 正数指标使用 success 色（#22c55e），负数指标使用 error 色（#ef4444），数值列使用等宽字体右对齐

### Requirement: 盈亏走势图

系统 SHALL 在统计看板中展示累计盈亏折线图，支持 7d/30d/90d/1y 四个周期切换。

#### Scenario: 盈亏走势图渲染

- **WHEN** 用户访问 `/trading-journal`
- **THEN** 页面左侧显示 Chart.js 折线图，包含累计盈亏线（绿色填充）和日盈亏虚线（灰色虚线），默认显示 7 日数据

#### Scenario: 周期切换

- **WHEN** 用户点击"7日"/"30日"/"90日"/"1年"切换按钮
- **THEN** 图表更新为对应周期的累计盈亏和日盈亏数据

### Requirement: 品种分布饼图

系统 SHALL 在统计看板右侧展示品种分布环形饼图。

#### Scenario: 品种分布图展示

- **WHEN** 用户访问 `/trading-journal`
- **THEN** 右侧面板显示 Chart.js 环形饼图，展示各品种的交易笔数占比，饼图中央显示品种总数

#### Scenario: 图例展示

- **WHEN** 品种分布图渲染
- **THEN** 饼图下方显示图例列表（品种名 + 百分比），每个图例项 hover 时高亮

### Requirement: 持仓盈亏 TOP

系统 SHALL 在统计看板右侧展示持仓盈亏排名前 5 的品种。

#### Scenario: 持仓排名展示

- **WHEN** 用户访问 `/trading-journal`
- **THEN** 品种分布图下方显示持仓盈亏排行，按盈亏金额降序排列，正数绿色、负数红色
