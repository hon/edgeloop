## MODIFIED Requirements

### 需求: Interval 校验

`interval()` 函数 SHALL 在运行时校验输入格式。

- 匹配模式从 `/^\d+[mhdw]$/` 变更为 `/^\d+[smhDWM]$/`
- 大写/小写规则：日线以下用小写（`s`, `m`, `h`），日线以上（含）用大写（`D`, `W`, `M`）

```typescript
type Interval = string & { __brand: 'Interval' }

function interval(s: string): Interval {
  if (!/^\d+[smhDWM]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
```

标准值: `'30s'`, `'1m'`, `'5m'`, `'15m'`, `'30m'`, `'1h'`, `'4h'`, `'1D'`, `'1W'`, `'1M'`

#### 场景: 合法 Interval 创建（新格式）
- **WHEN** 传入 `'30s'`、`'1m'`、`'5h'`、`'1D'`、`'1W'`、`'1M'` 等规范格式的值
- **THEN** 返回对应的 `Interval` 类型值

#### 场景: 非法 Interval 拒绝
- **WHEN** 传入 `'abc'`、`'1'`、`'1x'`、`''` 等非法值
- **THEN** 抛出 `Error('无效的周期格式')`

#### 场景: 旧格式被拒绝（BREAKING）
- **WHEN** 传入旧格式 `'1d'`、`'1w'`（小写日/周）
- **THEN** 抛出 `Error('无效的周期格式')`
