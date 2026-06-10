## 1. 类型定义 — ReconnectionConfig

- [x] 1.1 创建 reconnection.test.ts（5 个测试）
- [x] 1.2 实现 ReconnectionConfig 接口和 DEFAULT_RECONNECTION_CONFIG
- [x] 1.3 运行测试确认通过后提交

## 2. 核心重试工具 — withRetryFn

- [x] 2.1 编写 withRetryFn 的完整测试用例（6 个场景）
- [x] 2.2 实现 RetryOptions 接口、defaultIsRetryable、withRetryFn
- [x] 2.3 运行测试确认通过后提交

## 3. 装饰器 — withRetry

- [x] 3.1 编写 withRetry 包装器的测试用例（7 个场景）
- [x] 3.2 实现 withRetry(plugin) 装饰器函数
- [x] 3.3 运行全部测试确认无回归后提交

## 4. 导出与构建

- [x] 4.1 更新 index.ts 导出所有新符号
- [x] 4.2 修复 DTS 构建（添加 @types/node + types config）
- [x] 4.3 确认构建和测试通过后提交

## 5. 项目元数据

- [x] 5.1 更新 inventory.json 状态和计数
- [x] 5.2 编写设计规范 openspec/specs/error-handling/spec.md
