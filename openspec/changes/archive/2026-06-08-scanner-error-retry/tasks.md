## 1. 工具函数 — sleep / isRetryable / RetryOptions / withRetry

- [x] 1.1 在 types.ts 中添加 RetryOptions 接口
- [x] 1.2 编写 withRetry、isRetryable、sleep 的测试用例
- [x] 1.3 实现 sleep、isRetryable、withRetry 工具函数
- [x] 1.4 运行测试确认通过后提交

## 2. 更新 handleFetch 使用 withRetry

- [x] 2.1 编写 handleFetch 重试行为的测试用例
- [x] 2.2 更新 handleFetch 支持 retryOptions 参数、内部使用 withRetry
- [x] 2.3 运行测试确认通过后提交

## 3. 更新 scanAllStream 使用 withRetry

- [x] 3.1 编写 scanAllStream 连接阶段重试的测试用例
- [x] 3.2 更新 scanAllStream 初始 fetch 使用 withRetry
- [x] 3.3 运行测试确认通过后提交

## 4. 创建 useApiCall hook

- [x] 4.1 编写 useApiCall hook 的完整测试用例
- [x] 4.2 创建 hooks/useApiCall.ts 实现状态管理
- [x] 4.3 运行测试确认通过后提交

## 5. 更新组件 UI — ScanResult + ScanButton + CSS

- [x] 5.1 编写 ScanResult 重试按钮和 ScanButton 重试态的测试
- [x] 5.2 更新 ScanResult 组件（新增 onRetry/autoRetrying/needsManualRetry props + 重试按钮渲染）
- [x] 5.3 更新 ScanButton 组件（新增 autoRetrying 文字显示）
- [x] 5.4 更新 App.css（新增重试按钮样式和脉冲动画）
- [x] 5.5 运行测试确认通过后提交

## 6. 更新 App.tsx 集成 useApiCall

- [x] 6.1 编写集成测试（规则加载重试、扫描失败重试流程）
- [x] 6.2 更新 App.tsx 使用 useApiCall 管理规则加载和扫描状态
- [x] 6.3 运行全部测试确认无回归后提交
