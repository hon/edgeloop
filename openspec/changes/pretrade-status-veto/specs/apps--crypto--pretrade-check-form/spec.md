## MODIFIED Requirements

### Requirement: 保存检查记录

系统 SHALL 保存完整 status 对象（含 type/rank/text），不再保存 pending。

#### Scenario: 创建检查记录（无 veto）
- **WHEN** 用户点击"保存"且无 veto 项触发
- **THEN** 系统 SHALL 发送 `POST /api/pretrade/checks` 请求
- **AND** 请求体包含 `status` 和 `status_meta`（含 type/rank/text）
- **AND** `status` 为阈值匹配结果的 type（如 'passed' / 'failed'）
- **AND** `status_meta` 包含完整对象 `{ type, rank, text }`

#### Scenario: 创建检查记录（有 veto 触发）
- **WHEN** 用户点击"保存"且有 veto 项触发
- **THEN** 系统 SHALL 发送 `POST /api/pretrade/checks` 请求
- **AND** `status` 为 'error'
- **AND** `status_meta.text` 为 `"{item.title}未通过"`

#### Scenario: 更新检查记录
- **WHEN** 用户点击"保存"（编辑模式）
- **THEN** 系统 SHALL 发送 `PUT /api/pretrade/checks/:id` 请求
- **AND** 请求体包含 `status` 和 `status_meta`

### Requirement: 状态计算增加 veto 检查

系统 SHALL 在计算 status 时先检查否决权项，再回退到阈值匹配。

#### Scenario: veto 触发覆盖阈值
- **WHEN** 某个 item 有 `veto.trigger_values` 且用户的 `score_value` 匹配其中之一
- **THEN** 计算结果 SHALL 覆盖所有阈值条件
- **AND** status.type 为 'error'
- **AND** status.text 为 `"{item.title}未通过"`
- **AND** status.rank 为 'C'

#### Scenario: 无 veto 时使用阈值匹配
- **WHEN** 所有 items 均未触发 veto
- **THEN** 系统 SHALL 按 score 匹配 template.status[] 的 threshold（降序匹配首个 >= threshold 的条目）
- **AND** 返回匹配到的 type/rank/text
