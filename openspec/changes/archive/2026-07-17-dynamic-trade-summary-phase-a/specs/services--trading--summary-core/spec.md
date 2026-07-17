## ADDED Requirements

### Requirement: 三表幂等建表
`services/trading` 聚合进程在启动时（summary 路由模块注册时）SHALL 通过 `CREATE TABLE IF NOT EXISTS` 幂等创建 3 张表：`round_trips`、`summary_templates`、`summaries`。重复启动不得报错或重复建表。

#### Scenario: 服务重启后表已存在
- **WHEN** 进程重启且三表已存在
- **THEN** 路由模块注册成功，不抛错，已有数据保留

#### Scenario: 首次启动自动建表
- **WHEN** 进程首次启动且三表不存在
- **THEN** 三表被创建，含设计文档 §1 定义的全部列与索引（trader_id / instrument_id / round_trip_id 索引）

### Requirement: RoundTrip 定时轮询结算
系统 SHALL 提供 `RoundTripSettler` 后台任务，按配置间隔（默认每小时）轮询 `trade_fills`，对 `instrument_id + pos_side` 分组计算净持仓，当净持仓从 >0 归零时结算一条 `status='closed'` 的 `round_trips` 记录。

#### Scenario: 开仓→加仓→平仓生成 closed RoundTrip
- **WHEN** 某 `instrument_id + pos_side` 出现买入 fills 使净持仓 >0，随后出现卖出 fills 使净持仓归零
- **THEN** 生成一条 `status='closed'` 的 round_trip，entry_time/exit_time 取首尾 fill 时间，net_pnl 为 pnl 之和（或回退成交额−手续费），entry_order_ids/exit_order_ids 按 instrument_id 限定归类

#### Scenario: 部分平仓不结算
- **WHEN** 净持仓从 >0 变为 >0（平仓未完全平仓，仍有敞口）
- **THEN** 不生成 closed round_trip，等待后续平仓

#### Scenario: 净持仓 >0 不结算反例
- **WHEN** 仅有开仓 fills（净持仓 >0 但无对应平仓使其归零）
- **THEN** 不生成任何 round_trip

#### Scenario: 差量聚合幂等
- **WHEN** settler 重复轮询同一批已结算 fills
- **THEN** 不产生重复 round_trip（基于已结算边界幂等）

### Requirement: 总结模板 CRUD
系统 SHALL 提供模板 CRUD 接口：`POST /api/summary/templates`、`GET /api/summary/templates`、`GET /api/summary/templates/:id`、`PUT /api/summary/templates/:id`、`DELETE /api/summary/templates/:id`。模板 `fields` 为 JSONB 数组，结构为 `{id, type, label, required, options?}`。

#### Scenario: 创建模板
- **WHEN** 客户端 POST 含 name 与 fields JSONB
- **THEN** 返回 201 与新模板（含生成的 id、trader_id=DEFAULT_USER_ID）

#### Scenario: name 缺失返回 400
- **WHEN** 客户端 POST 无 name 或空 name
- **THEN** 返回 400 错误

#### Scenario: 按策略过滤列表
- **WHEN** GET /api/summary/templates?strategy_id=xxx
- **THEN** 仅返回绑定该策略的模板

#### Scenario: 删除模板级联删除总结
- **WHEN** DELETE 某模板
- **THEN** 该模板关联 summaries 一并删除，返回 204

### Requirement: 总结 CRUD 与字段类型校验
系统 SHALL 提供总结 CRUD 接口：`POST /api/summary`、`GET /api/summary`、`GET /api/summary/:id`、`PUT /api/summary/:id`、`DELETE /api/summary/:id`。写总结时服务端用 `FieldTypeRegistry` 按模板 `fields` 校验 `answers` 类型合法性。

#### Scenario: 写总结成功并落模板快照
- **WHEN** POST 含合法 template_id 与按字段类型校验通过的 answers
- **THEN** 返回 201，写入 `template_snapshot`（创建时模板 fields）与 answers，trader_id=DEFAULT_USER_ID

#### Scenario: 非法字段类型返回 400
- **WHEN** 某 text 字段传入 number，或必填字段缺失
- **THEN** 返回 400，错误指明具体字段与原因

#### Scenario: 同一 RoundTrip 重复提交走 upsert
- **WHEN** 对同一 round_trip_id 重复 POST 总结
- **THEN** 更新已有总结（ON CONFLICT round_trip_id DO UPDATE），不产生重复行

#### Scenario: 模板快照防漂移
- **WHEN** 模板被编辑后，旧总结按原 template_snapshot 展示
- **THEN** 历史总结的字段结构不受影响

### Requirement: RoundTrip 列表查询
系统 SHALL 提供 `GET /api/summary/round-trips` 供前端选择已结算 RoundTrip，仅读同进程内 `round_trips` 表。

#### Scenario: 返回已结算 RoundTrip 列表
- **WHEN** GET /api/summary/round-trips
- **THEN** 返回全部 closed round_trips（含 instrument 展示信息经 instruments 反查）

### Requirement: 后端字段类型注册表
系统 SHALL 提供后端 `FieldTypeRegistry`，注册 7 种内置类型（text / number / select / score / tags / date / multi-select），每种含 `validate(value)` 与 `defaultValue()`。新增类型只通过 `registry.set` 注册，不修改已有校验主流程。

#### Scenario: 7 种类型全部通过合法值校验
- **WHEN** 对每种类型传入其合法值域
- **THEN** validate 返回 {ok:true}

#### Scenario: select 非法选项返回 400
- **WHEN** select 字段传入 options 之外的值
- **THEN** validate 返回 {ok:false, error}

#### Scenario: JSONB 7 种类型 serialize→deserialize 保真
- **WHEN** 7 种类型的值经 JSONB 往返（存 summaries.answers 再读出）
- **THEN** 值类型与原值一致，无精度/结构丢失
