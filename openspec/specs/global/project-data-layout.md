# 项目数据布局规范

## 概述
项目运行时数据目录约定 — 统一管理各包的数据库文件、同步状态、缓存等运行时数据。

## 新增需求

### 需求: 项目运行时数据目录约定

项目 SHALL 将运行时数据（数据库文件、同步状态、缓存等）统一存放在项目根目录的 `data/` 下，各包以 `data/<package-name>/` 命名子目录。

#### 场景: data 目录结构

- **WHEN** 一个包产生运行时数据文件（如 DuckDB 数据库、JSON 状态文件）
- **THEN** 这些文件 SHALL 存放在 `data/<package-name>/` 下
- **AND** `data/<package-name>/` 中的配置文件（如 `.json`）SHALL 提交到 git
- **AND** 运行时生成的文件（如 `.db`、`.state`）SHALL 在 `.gitignore` 中排除

#### 场景: 数据目录跨包消费

- **WHEN** 一个包需要消费另一个包产生的运行时数据
- **THEN** 消费方 SHALL 使用相对于项目根目录的路径 `data/<producer-package-name>/<filename>` 访问
- **AND** 消费方 SHOULD 提供可配置的路径选项（如环境变量或构造函数参数），默认值为约定路径
