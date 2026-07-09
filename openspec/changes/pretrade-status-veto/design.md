## Context

`pretrade_checks.status` 当前为 `VARCHAR(16)` 带 CHECK constraint（passed/failed/pending）。保存时仅存字符串，丢失 rank/text 信息。否决权逻辑需在 `calcScore` 阶段注入。

## Goals / Non-Goals

**Goals:**
- 否决权（veto）覆盖阈值评分
- status 保存完整信息（type/rank/text）
- 去掉 pending 保存逻辑

**Non-Goals:**
- 不改变 pretrade_checks 已有 records 的兼容性
- 不改变列表页主显示逻辑

## Decisions

| 决策 | 选型 | 理由 |
|------|------|------|
| status 存储方案 | **status (VARCHAR) + status_meta (JSONB)** | 向后兼容：列表页继续读 status 字符串；详情页读 status_meta 获取完整信息 |
| CHECK constraint | **DROP** | 允许存储 'error' 等新类型 |
| veto触发格式 | **text = "{title}未通过"** | 用户指定的错误提示格式 |
| 匹配顺序 | **veto 优先于阈值** | 否决权语义上应覆盖一切阈值判断 |

## Risks / Trade-offs

- 已有 pending records 仍保留 pending 值，不影响新逻辑
- 列表页若需展示 rank/emoji，后续可改为读 status_meta
