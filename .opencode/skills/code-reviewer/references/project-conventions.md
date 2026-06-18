# 项目专属检查规则（trading-agents）

> 从 code-reviewer SKILL.md 提取。基于 AGENTS.md 的约定规范，审查时需逐项确认。

---

基于 AGENTS.md 的约定规范：

- **时间戳**：检查是否使用 `Date.now()`（Unix 毫秒）而非 `Date.now() / 1000`（秒）
- **交易对格式**：硬编码的交易对应为 `"EXCHANGE:BASE/QUOTE"` 格式（如 `"ALPACA:BTC/USD"`），而非 `"BTC/USD"`
- **K 线周期**：检查 K 线周期是否使用 branded string 类型，而非裸 `string`
- **数据源插件命名**：新增插件包名是否遵循 `market-data-{source}-plugin` 格式
- **app 内部目录**：后端文件是否在 `server/` 下，前端文件是否在 `web/` 下
- **数据格式**：检查跨层数据传递是否正确使用 shared 层定义的类型而非本地重复定义
