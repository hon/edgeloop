## Context

当前 Strategy Runner 的 Rule 接口只有 `{ id, name, description, evaluate() }`，所有规则在 `/api/rules` 中平铺返回，前端无法区分"基础规则"和"规则模版"。用户希望在 Scanner 页面上将两类规则分开展示，并使用组合了多个指标的复合规则进行扫描。

已有基础设施：
- `runOneShot` 支持多 ruleIds AND 逻辑
- RuleContext 提供 `ctx.compute()` 访问所有内置指标
- `ruleRegistry` 是全局注册表，`registerBuiltinRules()` 统一注册

## Goals / Non-Goals

**Goals:**
- Rule 接口支持 `type?: 'template'` 标识，缺省为 basic
- 新增 `oversold-bounce` 规则模版（RSI 超卖 + MACD 金叉）
- `/api/rules` 返回 `type` 字段
- 前端按 type 分组展示基础规则和规则模版

**Non-Goals:**
- 不改动 Scanner 服务（纯代理，规则透传）
- 不改动扫描调用流程（模版是单条 Rule，走现有链路）
- 不涉及用户自定义规则编辑器（未来再说）
- 不涉及 dashboard UI 修改

## Decisions

### 1. 用 `type?: 'template'` 而非独立注册表
- **选择**：在 Rule 接口加一个可选字段
- **理由**：改动最小，现有规则零迁移（缺省即 basic），前端逻辑简单
- **替代方案**：独立 template registry — 过于复杂，当前只有 1 个模版

### 2. 模版写在 `rules/builtin/` 目录
- **选择**：与现有基础规则同目录，统一通过 `registerBuiltinRules()` 注册
- **理由**：继承了 RuleContext 全部能力，复用已有基础设施
- **替代方案**：写在 Scanner 服务 — 虽然逻辑上模版属于应用层，但当前 Runner 没有接受外部规则注册的 API，先跑通再说

### 3. 模版名不单独建 spec
- **选择**：规则模版作为 Strategy Runner 的一个 capability 建 spec，具体到每个模版不再独立建 spec
- **理由**：模版数量会增长，但每个模版只是 evaluate() 内的业务逻辑差异，不需要独立 spec 文档

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|----------|
| 模板写在 Runner 中，未来迁移到应用层需要重构 | 当前先最小化改动跑通，未来可加 `POST /api/rules` 动态注册接口 |
| 基础规则和模版的边界可能模糊 | `type` 字段显式区分，前端展示清晰 |
