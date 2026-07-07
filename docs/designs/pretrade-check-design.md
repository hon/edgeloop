# 盘前检查 (Pre-trade Check) 设计文档

## 概述

在交易前对策略配置的检查项和评分项进行模板化管理，每次交易前执行检查并归档结果。

## 导航结构

策略管理改为父菜单，展开后包含：
```
策略管理
  ├─ 策略列表     /strategies
  ├─ 模版列表     /pretrade-check/templates
  └─ 检查列表     /pretrade-check/checks
```

## 数据模型

### PretradeTemplate（检查模版）

```
id: string
name: string              // 模版名称
strategy_id?: string      // 关联策略
description: string       // 说明
items: CheckItem[]        // 检查项列表
created_at: number
updated_at: number
```

### CheckItem（检查项）

```
id: string
type: 'check' | 'score'   // 勾选项或打分项
label: string              // 显示名称
description?: string       // 说明
weight?: number            // 权重（打分项）
max_score?: number         // 满分（打分项）
```

### PretradeCheck（检查记录）

```
id: string
template_id: string
template_name: string
strategy_name: string
status: 'passed' | 'failed' | 'pending'
items: CheckResultItem[]
score?: number
note?: string
checked_at: number
created_at: number
```

### CheckResultItem（检查结果项）

```
item_id: string
type: 'check' | 'score'
label: string
checked: boolean
score_value?: number
remark?: string
```

## 路由表

| 路径 | 页面 | 说明 |
|------|------|------|
| `/strategies` | 策略列表 | 已有，不变 |
| `/strategies/create` | 创建策略 | 已有 |
| `/strategies/:id/edit` | 编辑策略 | 已有 |
| `/pretrade-check/templates` | 模版列表 | 新增 |
| `/pretrade-check/templates/create` | 创建模版 | 新增 |
| `/pretrade-check/templates/:id/edit` | 编辑模版 | 新增 |
| `/pretrade-check/checks` | 检查列表 | 新增 |
| `/pretrade-check/checks/:id` | 检查详情 | 新增 |

## 实施计划

1. 修改 Sidebar.tsx — 策略管理改为父菜单结构
2. 修改 RoutesConfig.tsx — 添加盘前检查路由
3. 创建 pretrade-api.ts — 类型定义 + API 层 + mock 数据
4. 创建 PretradeTemplateListPage.tsx — 模版列表页
5. 创建 PretradeTemplateCreatePage.tsx — 模版创建/编辑页
6. 创建 PretradeCheckListPage.tsx — 检查列表页
7. 创建 PretradeCheckDetailPage.tsx — 检查详情页
