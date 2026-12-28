# 决策演练示例

> 展示阶段〇任务类型判定的具体应用场景。CTO 在收到用户需求时，参照这些示例执行判定。

| 用户原话 | 任务类型 | 执行流程 |
|---------|---------|---------|
| "扫描 OKX 永续合约中途报 TLS 握手失败" | Bug | Bug 标准流程（阶段〇.五加载行情数据域 → systematic-debugging 根因调查） |
| "新增东方财富数据源插件" | 功能需求 | 功能完整流程（阶段二查数据管道域已知陷阱 → /openspec-propose → apply → archive） |
| "`TypeError: Cannot read property 'dataSource' of undefined`，之前 pytdx 同步是正常的" | Bug（回归）| Bug 标准流程（完整 systematic-debugging） |
| "把 Scanner 的扫描超时从 30s 改成 60s" | 功能需求（配置值）| 若为 .env / config.json 等配置文件值则属非代码修改例外；若为业务逻辑常量需走完整流程 |
| "合并 worktree 后前端构建产物丢失" | Bug | Bug 完整流程（涉及 git/worktree 领域，查架构总览域已知陷阱） |
| "这个 RSI 指标的计算逻辑能不能改成用 talib？" | 功能需求（改动既有行为）| 功能完整流程（涉及策略信号域，影响现有扫描规则） |
| "sync-engine 的 DuckDB 写入报错，不确定是数据问题还是环境问题" | Bug | Bug 完整流程（数据管道域，查 ADR-001 已知陷阱） |
