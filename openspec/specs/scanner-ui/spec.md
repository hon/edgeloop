# Scanner UI — Phase 2 设计规范

## 概述

为 `apps/scanner/` 添加 React Web 界面，让用户通过浏览器选择市场、选择扫描规则、触发全市场扫描并查看结果。

## 架构

```
浏览器 ──HTTP──→ Fastify (apps/scanner/)
                    │
                    ├─ /api/scan-all  ← POST：扫描全市场
                    ├─ /api/rules     ← GET：规则列表
                    ├─ / (静态文件)    ← React SPA
                    │
                    └─ DataSourcePlugin
                         ├─ availableSymbols()  ← 获取全市场标的
                         └─ fetchHistorical()   ← 拉取 K 线
```

**关键决策：** React 静态文件由 Fastify 通过 `@fastify/static` 托管，单服务部署。

### 本地开发流程

```
Vite Dev Server (端口 5173)     Fastify API (端口 3000)
     │                                │
     │  /api/* 代理 ──────────────→  │
     │  / 本地 HMR                   │
```

Vite 配置代理：`/api` → `http://localhost:3000`，API 路由前缀统一加 `/api`。

## 后端 API

### POST /api/scan-all

扫描数据源支持的全部标的。

**请求：**

```typescript
{
  source: 'tickflow' | 'okx'   // 数据源
  interval?: string             // K 线周期，默认 '1d'
  from?: number                 // 起始时间戳 (Unix ms)，默认 90 天前
  to?: number                   // 截止时间戳 (Unix ms)，默认当前时间
  rules: [{                     // 规则列表（AND 条件，目前只传一条）
    type: string                // 规则类型 ID
    params: Record<string, unknown>  // 规则参数，在规则文件中写死
  }]
}
```

**请求示例：**

```json
{
  "source": "tickflow",
  "rules": [{ "type": "rsi", "params": {} }]
}
```

> `params` 在规则文件中已写死默认值，前端无需传入。如需覆盖可在 `params` 中传对应字段。

**响应：** 与 `POST /scan` 一致

```typescript
{
  matched: MatchedSymbol[]
}
```

**实现逻辑：**

1. 调用 `plugin.availableSymbols()` 获取该数据源下全部标的
2. 顺序遍历所有标的，对每个标的拉取 K 线并执行规则
3. 返回全部规则通过的匹配列表

### 路由注册

新增 `src/scanner-all-routes.ts`，内部调用 `performScan()`：

```typescript
// scanner-all-routes.ts
export async function registerScannerAllRoutes(
  app: FastifyInstance,
  plugin?: DataSourcePlugin,
): Promise<void> {
  app.post('/api/scan-all', async (request, reply) => {
    if (!plugin) return reply.status(503).send({ error: '无可用数据源' })
    const { source, interval = '1d', from = Date.now() - 90 * 86400000, to = Date.now(), rules } = request.body
    // 校验...
    const symbols = await plugin.availableSymbols()
    // 调用 performScan 对全部标的执行扫描
  })
}
```

## 前端 UI

### 技术选型

| 项 | 选择 |
|----|------|
| 构建工具 | Vite |
| 框架 | React 19 |
| 语言 | TypeScript |
| HTTP 客户端 | 原生 fetch（无需额外库） |
| CSS | 普通 CSS / CSS Modules（不引入 UI 组件库，保持轻量） |

### 目录结构

```
apps/scanner/
  server/                       ← 后端（Fastify 服务）
  web/                          ← 前端（React + Vite）
    index.html
    vite.config.ts
    src/
      main.tsx
      App.tsx
      App.css
      components/
        MarketSelector.tsx       ← 市场切换
        RulePicker.tsx           ← 规则列表 + 悬停说明
        ScanButton.tsx           ← 扫描按钮 + 加载态
        ScanResult.tsx           ← 结果列表
      api/
        scan.ts                  ← fetch 封装
```

### 组件树

```
<App>
  <MarketSelector />        ← [A股] [OKX]
  <RulePicker />            ← 7 条规则，单选用 radio
    <RuleItem />            ← 每条规则，悬停显示 description
  <ScanButton />            ← 点击触发扫描
  <ScanResult />            ← 匹配标的列表
```

### 状态管理

使用 React 内置状态（`useState`），无需外部状态库：

```typescript
// App.tsx 状态
const [source, setSource] = useState<'tickflow' | 'okx'>('tickflow')
const [selectedRule, setSelectedRule] = useState<string>('')
const [scanning, setScanning] = useState(false)
const [result, setResult] = useState<ScanResponse | null>(null)
const [error, setError] = useState<string | null>(null)
```

### 规则元数据

前端需要知道规则的名称、描述和 ID。当前规则信息存储在 `rules/*.ts` 中，有两种方案：

**方案 A：前端硬编码规则列表**
- 在 `web/src/` 中维护一份规则元数据数组
- 优点：简单，不依赖后端接口
- 缺点：新增规则时需同步更新

**方案 B：新增 `GET /api/rules` 端点**
- 后端返回注册的全部规则（id, name, description）
- 优点：自动同步，前端无需感知规则变更

选择方案 B，保持前后端规则列表一致。

### 构建与部署

1. **开发：** `vite dev` → 代理 `/api/*` 到 `localhost:3000`
2. **生产：** `vite build` → 输出到 `apps/scanner/dist-public/`
3. **部署：** Fastify 通过 `@fastify/static` 托管 `dist-public/`

```typescript
// index.ts 新增
import fastifyStatic from '@fastify/static'
app.register(fastifyStatic, {
  root: path.join(import.meta.dirname, '../dist-public'),
  prefix: '/',
})
```

## 新增依赖

### 后端（`apps/scanner/package.json`）

```json
{
  "dependencies": {
    "@fastify/static": "^8.x"
  }
}
```

### 前端（`apps/scanner/web/package.json`）

```json
{
  "devDependencies": {
    "vite": "^6.x",
    "@vitejs/plugin-react": "^4.x",
    "react": "^19.x",
    "react-dom": "^19.x",
    "@types/react": "^19.x",
    "@types/react-dom": "^19.x",
    "typescript": "^6.x"
  }
}
```

## 默认值说明

| 参数 | 默认值 | 理由 |
|------|--------|------|
| `from` | 90 天前 | 覆盖各规则所需最小数据量（RSI 14 需 14+ 根，MA cross 20+，MACD 26+，90 天日线约 90 根足够） |
| `to` | 当前时间 | — |
| `interval` | `'1d'` | 日线适合中长线扫描 |

## 未包含（后续迭代）

- 标的输入/筛选
- 时间范围自定义
- 规则参数自定义
- 多条规则组合（AND）
- OR 条件
- 结果排序/搜索
- 定时自动扫描
- WebSocket 实时推送
