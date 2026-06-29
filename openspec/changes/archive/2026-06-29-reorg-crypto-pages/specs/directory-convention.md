## ADDED Requirements

### Requirement: Pages directory convention

路由级页面组件 SHALL 放置在 `pages/` 目录下，一个文件对应一个页面。

- 页面组件是 `RoutesConfig.tsx` 中 `<Route>` 直接渲染的组件
- 页面组件不包含业务逻辑——逻辑下沉到 `components/`、`api/`、`hooks/` 等目录
- `pages/` 目录与 `components/`、`api/`、`hooks/` 平级，位于 `src/apps/{app}/web/src/` 下

#### Scenario: 新加页面时直接在 pages/ 下加文件

- **WHEN** 开发者需要新增一个页面
- **THEN** 在 `src/apps/{app}/web/src/pages/` 下创建新文件，并在 `RoutesConfig.tsx` 中添加路由

#### Scenario: 页面组件不包含业务逻辑

- **WHEN** 审查代码时
- **THEN** 页面组件仅负责组合子组件和传递数据，不包含数据获取、状态管理、复杂计算等业务逻辑
