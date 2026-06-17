# 同步续传与离开提醒修复 — 实施任务

## 1. Bug 2 修复：继续同步走增量模式

- [x] 1.1 修改 `ExchangeDetail.handleStartSync`：续传时固定发送 `mode: 'incremental'`

  在 `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx`，第 199 行 `runSyncStream({` 调用处：

  ```typescript
  const generator = runSyncStream({
    exchange: selectedExchange,
    intervals: selectedIntervals,
    // 续传时强制走增量模式，从 checkpoint 断点续传
    mode: syncState === 'paused' ? 'incremental' : syncMode,
    dataType: 'kline',
  }, abortController.signal)
  ```

  验证：暂停全量同步 → 点"继续同步" → 日志中显示 `断点续传: N → M 个标的（跳过 X 个已完成的）`

## 2. Bug 1 修复：SPA 导航加入同步进行中保护

- [x] 2.1 `ExchangeDetail` 挂载/卸载时设置全局标志

  在 `ExchangeDetail.tsx` 中新增 `useEffect`：

  ```typescript
  // 同步进行中标记（供 App 层 SPA 导航拦截使用）
  useEffect(() => {
    (window as any).__syncRunning = syncState === 'syncing'
  }, [syncState])
  ```

  验证：同步执行中时，浏览器控制台 `window.__syncRunning` 为 `true`

- [x] 2.2 `App.handleNavigate` 加入同步进行中检查

  在 `src/apps/admin/web/src/App.tsx` 修改 `handleNavigate`：

  ```typescript
  const handleNavigate = (pageKey: string) => {
    if ((window as any).__syncRunning) {
      const confirmed = window.confirm('同步任务正在进行中，离开后后台会自动暂停同步')
      if (!confirmed) return
    }
    for (const item of MENU_CONFIG) {
      if (item.page === pageKey) { navigate(item.path); return }
      if (item.children) {
        const child = item.children.find(c => c.page === pageKey)
        if (child) { navigate(child.path); return }
      }
    }
  }
  ```

  验证：同步执行中 → 点击侧边栏其他页面 → 弹出确认对话框 → 确认后跳转

## 3. 端到端验证

- [ ] 3.1 完整流程验证

  1. 启动全量同步 → 确认按钮变为"暂停同步"
  2. 点击侧边栏"日志" → 弹窗"同步任务正在进行中…" → 取消 → 停留在同步页 ✅
  3. 再次点击侧边栏"日志" → 弹窗 → 确认 → 跳转到日志页 ✅
  4. 返回同步页 → 记录中显示 paused → 按钮为"继续同步" ✅
  5. 点击"继续同步" → 日志显示断点续传（跳过已完成标的）✅
  6. 刷新页面 → 浏览器原生确认弹窗 ✅

## 自检清单

- [ ] "继续同步"请求体 `mode` 为 `'incremental'`
- [ ] SPA 导航时 `confirm()` 弹窗仅在同步进行中触发
- [ ] 非同步状态（idle/paused/completed）导航不弹窗
- [ ] `window.__syncRunning` 在组件卸载时不再为 true
- [ ] `beforeunload` 行为不变
- [ ] TypeScript 无编译错误
