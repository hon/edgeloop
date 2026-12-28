# 同步日志实时流

## Purpose

管理后台同步操作面板的实时日志展示规范，采用终端风格样式，通过 SSE 流式接收并追加日志内容。

## Requirements

### Requirement: 实时日志区块展示

同步操作面板下方 SHALL 在同步开始时显示一个日志展示区块。

日志区块 SHALL 使用终端风格样式：深色背景（`#1e1e1e`）、浅色文字（`#d4d4d4`）、等宽字体（`"SF Mono", Monaco, "Cascadia Code", monospace`）。

日志区块 SHALL 在同步开始后自动滚动到底部，模拟 `tail -f` 效果。

#### Scenario: 同步开始后显示日志区块

- **WHEN** 用户点击"开始同步"
- **THEN** 下方显示标题为"同步日志"的卡片
- **THEN** 卡片内包含深色背景的 `<pre>` 元素
- **THEN** 日志内容区域自动聚焦底部

### Requirement: 日志内容实时追加

日志区块 SHALL 通过 SSE 流式接收日志行（格式参考 `data-storage--sync-engine--sse-sync-run` 规范）。

每收到一条 `log` 事件，SHALL 将其追加到日志内容的末尾。

日志区块 SHALL 在同步过程中持续追加日志，无需用户手动刷新。

#### Scenario: 收到日志行后追加到末尾

- **WHEN** 收到 SSE `event: log` / `data: [时间戳] 进度信息`
- **THEN** 日志 `<pre>` 内容末尾添加该行
- **THEN** 自动滚动到底部以显示最新内容

### Requirement: 日志区块最大行数限制

为防止内存溢出，日志区块 SHALL 限制最多保留 2000 行。

超过 2000 行时，SHALL 丢弃最早的行。

#### Scenario: 日志超过上限

- **WHEN** 日志行数超过 2000
- **THEN** 丢弃最早的行，保留最近的 2000 行

### Requirement: 同步完成显示完成信息

当收到 SSE `event: complete` 事件时，日志区块 SHALL 在日志末尾追加完成信息。

完成信息 SHALL 包含：同步状态（成功/失败）、插入行数、总耗时。

#### Scenario: 同步成功完成

- **WHEN** 收到 `event: complete` / `data: {"status":"ok","totalRows":1500,"durationMs":45000}`
- **THEN** 日志末尾追加 `✅ 同步完成：插入 1500 行，耗时 45.0 秒`

#### Scenario: 同步失败

- **WHEN** 收到 `event: complete` / `data: {"status":"error","message":"XXX失败"}`
- **THEN** 日志末尾追加 `❌ 同步失败：XXX失败`
