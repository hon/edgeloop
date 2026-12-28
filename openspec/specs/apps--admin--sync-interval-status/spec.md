# sync-interval-status

## Purpose

Admin 同步总览页的周期标签展示与单周期统计视图切换。

## Requirements

### Requirement: Overview 卡片显示已同步周期标签

同步总览页（`SyncOverview`）中每个数据源卡片 SHALL 以可点击标签形式展示已同步的 K 线周期名称，
标签按时间从低到高排序（如 `1m, 3m, 15m, 1h, 1D`）。
标签文本 SHALL 替换原"周期：N"为"已同步"。

数据源配置中启用但尚无同步记录的周期 SHALL 以灰色禁用标签展示，不可点击。

周期排序规则 SHALL 为：按 K 线周期字符串解析为毫秒后升序排列
（`1m < 3m < 5m < 15m < 30m < 1h < 4h < 1D < 1W < 1M`）。

#### Scenario: 数据源有 3 个已同步周期和 2 个未同步周期

- **WHEN** 数据源 OKX 配置了 1m, 3m, 5m, 15m, 1D 五个周期，其中 1m, 3m, 1D 已同步
- **THEN** 卡片显示"已同步："后跟蓝色标签 `[1m] [3m] [1D]`
- **THEN** 卡片显示"未同步："后跟灰色禁用标签 `[5m] [15m]`
- **THEN** 所有标签按时间从低到高排序

#### Scenario: 数据源所有配置周期均已同步

- **WHEN** 数据源 TICKFLOW 配置了 1D, 1W，且两个周期均已同步
- **THEN** 仅显示"已同步："后跟 `[1D] [1W]` 蓝色标签
- **THEN** 不显示"未同步"区域

#### Scenario: 数据源从未同步过

- **WHEN** 数据源 PYTDX 配置了 1D，但从未执行同步
- **THEN** 显示"未同步"区域，内含灰色禁用标签 `[1D]`
- **THEN** 不显示"已同步"区域

### Requirement: 点击已同步周期切换卡片统计视图

用户点击某个已同步周期标签时，卡片底部统计数据 SHALL 切换为该周期的数据。
再次点击已选中的标签 SHALL 回到聚合视图。

聚合视图 SHALL 显示：标的（总 symbolCount）、行数（总 totalRows）、最近同步（最新 lastSyncTime）。
聚合视图 SHALL NOT 显示"待同步"字段。

单周期视图 SHALL 显示：标的（该周期 symbolCount）、待同步（该周期 estimatedMissingBars，前缀 `≈`）、
行数（该周期 totalRows）、最近同步（该周期 lastSyncTime）。

#### Scenario: 点击周期标签切换到单周期视图

- **WHEN** 用户在 OKX 卡片点击 `[3m]` 标签
- **THEN** `[3m]` 标签变为高亮选中态
- **THEN** 卡片的"标的"显示该周期的 symbolCount
- **THEN** 卡片的"待同步"显示 `≈` + 该周期的 estimatedMissingBars
- **THEN** 卡片的"行数"显示该周期的 totalRows
- **THEN** 卡片的"最近同步"显示该周期的 lastSyncTime

#### Scenario: 再次点击已选中标签回到聚合视图

- **WHEN** `[3m]` 标签当前为选中态，用户再次点击 `[3m]`
- **THEN** 标签取消高亮，卡片回到聚合视图
- **THEN** "待同步"字段消失

#### Scenario: 切换数据源时清除选中状态

- **WHEN** 用户点击 OKX 的 `[3m]` 进入单周期视图后，再点击 TICKFLOW 的 `[1D]`
- **THEN** OKX 卡片回到聚合视图，TICKFLOW 卡片进入单周期视图

### Requirement: Sync 详情页选择条件后显示同步状态预览

Sync 详情页（`ExchangeDetail`）在「同步配置」面板和「同步日志」面板之间
SHALL 新增「同步状态」预览面板。

预览面板 SHALL 在用户选择数据源且选择时间周期后自动出现。
预览数据 SHALL 通过 `fetchExchangeStatus(exchange)` 获取，
从中匹配选中周期的 `IntervalSyncStatus` 条目。

预览面板 SHALL 展示：标的、待同步（`≈` + estimatedMissingBars）、行数、最近同步。

#### Scenario: 选择数据源和周期后自动显示预览

- **WHEN** 用户选择数据源"OKX"且选择时间周期"1D"
- **THEN** 「同步状态」面板出现在配置面板下方
- **THEN** 面板显示该周期的标的数量、待同步根数、行数、最近同步时间

#### Scenario: 未选数据源或未选周期时不显示预览

- **WHEN** 数据源下拉为空或时间周期为空
- **THEN** 「同步状态」预览面板不显示

#### Scenario: 选中周期从未同步过

- **WHEN** 用户选择"TICKFLOW" + "5m"，但该周期尚无同步记录
- **THEN** 预览面板显示"该周期尚未同步"

#### Scenario: 切换数据源时刷新预览

- **WHEN** 用户将数据源从"OKX"切换为"TICKFLOW"
- **THEN** 预览面板清空旧数据，重新拉取新数据源的周期状态

### Requirement: estimatedMissingBars 计算与展示

`estimatedMissingBars` SHALL 表示某个周期自上次同步以来市场新产生的 K 线根数（预估值）。
计算公式 SHALL 为 `max(0, floor((当前时间 - lastTimestamp) / 周期毫秒数))`。

`estimatedMissingBars` SHALL 由后端 `aggregateIntervalStatus` 计算，
包含在 `IntervalSyncStatus` 响应中返回。

前端展示时 SHALL 以 `≈` 前缀标注为预估值（如 `≈ 2`），
提醒用户实际值可能因市场休市等因素存在偏差。

#### Scenario: 日线周期两天未同步

- **WHEN** 日线周期（1D）的 lastTimestamp 为 2026-06-15 00:00:00，当前时间为 2026-06-17 12:00:00
- **THEN** estimatedMissingBars = 2

#### Scenario: 分钟线周期刚同步完

- **WHEN** 5m 周期的 lastTimestamp 为当前时间前 2 分钟
- **THEN** estimatedMissingBars = 0
