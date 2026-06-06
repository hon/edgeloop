## 1. 依赖与准备

- [x] 1.1 安装 wickra 依赖到 apps/scanner/package.json
- [x] 1.2 调研 wickra API 用法（constructor + batch() 模式）
- [x] 1.3 确认 wickra 在本机可用（npm install + import 验证）

## 2. RSI 规则

- [x] 2.1 实现 rules/ta/rsi.ts（RSI 超买超卖检测 + signal 类型选择）
- [x] 2.2 编写 rules/ta/rsi.test.ts（8 个测试用例：超卖、超买、自定义、正常区域、signal 过滤）
- [x] 2.3 验证所有测试通过

## 3. MACD 规则

- [x] 3.1 实现 rules/ta/macd.ts（金叉/死叉/柱线方向检测 + 自定义周期）
- [x] 3.2 编写 rules/ta/macd.test.ts（7 个测试用例）
- [x] 3.3 验证所有测试通过

## 4. 布林带规则

- [x] 4.1 实现 rules/ta/bollinger.ts（上下轨突破/带宽收窄检测 + 自定义参数）
- [x] 4.2 编写 rules/ta/bollinger.test.ts（6 个测试用例）
- [x] 4.3 验证所有测试通过

## 5. 随机指标规则

- [x] 5.1 实现 rules/ta/stochastic.ts（超买超卖/K-D 交叉检测 + 自定义参数）
- [x] 5.2 编写 rules/ta/stochastic.test.ts（6 个测试用例）
- [x] 5.3 验证所有测试通过

## 6. 集成与验证

- [x] 6.1 在 rules/index.ts 注册 4 条新规则
- [x] 6.2 运行全量 scanner 测试（47 测试全部通过）
- [x] 6.3 通过 POST /scan 验证规则可在真实数据上触发
