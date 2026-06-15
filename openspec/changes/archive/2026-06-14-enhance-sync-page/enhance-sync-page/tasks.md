## 1. 后端 — SyncManager 添加 onLog 回调

- [x] 1.1 在 `SyncManager` 类中添加 `onLog?: (line: string) => void` 可选回调属性，通过构造函数注入
- [x] 1.2 将 `syncExchange`、`syncExchangeBatch`、`runAuto` 中的 `console.log` 替换为 `this.log()`，内部触发 `onLog` 回调
- [x] 1.3 运行现有测试确保没有破坏：`cd src/data-storage/sync-engine && pnpm test`（125 passed, 2 个预存失败，无新增失败）

## 2. 后端 — 新增 SSE 端点

- [x] 2.1 在 `admin.ts` 中新增 `POST /api/v1/admin/sync/run-stream` 路由，设置 SSE 响应头
- [x] 2.2 实现 SSE 事件推送：`onLog` 回调 → `res.write` SSE `log` 事件
- [x] 2.3 同步完成推送 `event: complete`（含 status, totalRows, durationMs）
- [x] 2.4 15 秒 keepalive 心跳 + try/finally 释放同步锁
- [x] 2.5 请求体 `mode` 字段映射到 `full` 布尔值传入 `manager.run()`

## 3. 前端 — 类型与 API 扩展

- [x] 3.1 在 `types.ts` 中新增 `RunSyncStreamRequest`、`SseLogEvent`、`SseCompleteEvent`、`SseEvent` 类型
- [x] 3.2 在 `sync.ts` 中新增 `runSyncStream()` 函数，使用 `fetch` + `ReadableStream` 消费 SSE 流

## 4. 前端 — 重构 ExchangeDetail 组件

- [x] 4.1 重构 UI 布局为两个卡片：SyncFormPanel（配置表单）+ SyncLogPanel（日志输出）
- [x] 4.2 实现数据源下拉：从 `fetchSyncSources` 获取列表，选中后触发时间周期加载
- [x] 4.3 实现同步模式下拉："增量同步" / "全量同步"，默认 "增量同步"
- [x] 4.4 实现数据种类下拉：当前仅 "K线数据"，默认选中
- [x] 4.5 实现时间周期下拉：根据选中数据源从配置文件动态加载，未选择时禁用
- [x] 4.6 实现"开始同步"按钮：点击后禁用按钮、调用 `runSyncStream()`、开启日志接收

## 5. 前端 — 实时日志展示

- [x] 5.1 实现 SyncLogPanel 组件：终端风格 `<pre>` 区块、标题"同步日志"
- [x] 5.2 实现日志行实时追加：收到 `event: log` 时追加到内容末尾，自动滚动到底部
- [x] 5.3 实现 2000 行上限：超出时丢弃最早的行
- [x] 5.4 实现完成状态显示：收到 `event: complete` 后追加完成/失败信息，恢复按钮状态

## 6. 验证与自检

- [x] 6.1 确认所有 spec 覆盖率：3 个 spec 共 24 条 Requirement/Scenario 全部覆盖
- [x] 6.2 确认无占位符代码（无 TODO / FIXME / placeholder）
- [x] 6.3 确认类型一致性：前端类型 `RunSyncStreamRequest` / `SseEvent` 与后端 SSE 端点契约对齐
