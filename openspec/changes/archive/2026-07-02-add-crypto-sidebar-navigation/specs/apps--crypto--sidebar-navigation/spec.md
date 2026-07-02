## ADDED Requirements

### Requirement: 侧边导航栏显示

系统 SHALL 在页面左侧显示一个固定宽度（200px）的导航栏，包含以下导航项：
- 首页 → `/`
- 扫描器 → `/scanner`
- 交易记录（可展开） → 子项：
  - 新增 → `/trading-journal/ledger`
  - 历史 → `/trading-journal/list`

#### Scenario: 首页导航项点击
- **WHEN** 用户点击"首页"
- **THEN** 页面导航到 `/`，且"首页"项高亮

#### Scenario: 扫描器导航项点击
- **WHEN** 用户点击"扫描器"
- **THEN** 页面导航到 `/scanner`，且"扫描器"项高亮

### Requirement: 子菜单展开/收起

导航栏 SHALL 支持"交易记录"子菜单的展开和收起。

#### Scenario: 点击可展开项
- **WHEN** 用户点击"交易记录"
- **THEN** 子菜单（新增、历史）展开或收起，箭头图标旋转

#### Scenario: 首次加载自动展开
- **WHEN** 用户首次加载页面，且当前路径在 `/trading-journal` 下
- **THEN** "交易记录"子菜单自动展开，当前子项高亮

### Requirement: 当前路由高亮

导航栏 SHALL 根据当前 URL 高亮对应的菜单项。子页面激活时，父菜单也同步高亮。

#### Scenario: 扫描器页面高亮
- **WHEN** 用户访问 `/scanner`
- **THEN** "扫描器"菜单项显示品牌色高亮

#### Scenario: 新增交易页面高亮父菜单
- **WHEN** 用户访问 `/trading-journal/ledger`
- **THEN** "新增"子项高亮，"交易记录"父菜单同步高亮

### Requirement: 左右布局

页面 SHALL 从单列居中布局改为左侧导航 + 右侧内容区的左右布局。

#### Scenario: 布局渲染
- **WHEN** 页面加载
- **THEN** 左侧显示 200px 导航栏，右侧内容区占据剩余宽度

### Requirement: 移除页面内返回链接

各页面顶部的"← 返回"链接 SHALL 被移除，由侧边导航栏提供页面切换能力。

#### Scenario: 交易日志页面无返回链接
- **WHEN** 用户访问交易日志页面
- **THEN** 页面顶部不显示"← 返回"链接
