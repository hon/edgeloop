---
topic: "lexical-plugin-pattern"
gotcha: "Lexical 编辑器功能扩展应使用插件组件模式：独立组件 + useLexicalComposerContext + React Context"
related_skills: ["knowledge-curator"]
domain: "architecture"
lesson_number: 32
created: 2026-07-06
updated: 2026-07-06
---

# Lexical 编辑器插件扩展模式

## 上下文

`RichEditor`（`src/apps/crypto/web/src/components/RichEditor.tsx`）中使用 Lexical 构建富文本编辑器。
新增功能（全屏切换）需要以 Lexical 插件的方式扩展，而不是把逻辑堆在父组件中通过 props 下传。

## 问题/现象

全屏功能最初直接写在 `RichEditor` 组件中：

```tsx
// ❌ 反模式：全屏逻辑写在 RichEditor 里，通过 props 传给 Toolbar
function RichEditor() {
  const [isFullscreen, setIsFullscreen] = useState(false)
  // ... fullscreenchange 监听、toggleFullscreen ...
  return (
    <LexicalComposer>
      <div>
        <Toolbar isFullscreen={isFullscreen} toggleFullscreen={toggleFullscreen} />
        ...
      </div>
    </LexicalComposer>
  )
}
```

问题：
1. 全屏逻辑与编辑器核心组件耦合，增加功能就要改 `RichEditor` 和 `Toolbar` 的签名
2. 不遵循 Lexical 的插件扩展方式（`<HistoryPlugin />`、`<RichTextPlugin />` 都是独立组件）
3. 后续新增功能没有可遵循的模式

## 根因分析

Lexical 的设计哲学是"编辑器核心 + 插件生态"。任何功能都应该是：
- 一个独立组件（插件），放在 `<LexicalComposer>` 内部
- 通过 `useLexicalComposerContext()` 获取 editor 实例
- 通过 React Context 或自定义命令与其他组件通信

## 结论/方案

### 插件模式三要素

每个 Lexical 插件由三部分组成：

```
Plugin 组件 ──useLexicalComposerContext──→ editor 实例
     │
     ├→ registerCommand / registerUpdateListener
     ├→ React Context （状态共享给工具栏等组件）
     └→ 自身渲染（通常返回 null，或包装 children）
```

### 标准实现模板

```tsx
// 1. 上下文（插件与工具栏等消费者共享状态）
const Ctx = createContext<{ ... }>({ ... })
export function usePluginHook() { return useContext(Ctx) }

// 2. 插件组件（放在 <LexicalComposer> 内）
export function MyPlugin({ children }: { children: ReactNode }) {
  const [editor] = useLexicalComposerContext()
  const [state, setState] = useState(...)

  useEffect(() => {
    // 注册命令 / 监听器
    return editor.registerCommand(...)
  }, [editor])

  return (
    <Ctx.Provider value={{ state, ... }}>
      {children}
    </Ctx.Provider>
  )
}

// 3. 工具栏按钮中使用
function Toolbar() {
  const { state, ... } = usePluginHook()
  return <button onClick={...}>{state ? 'ON' : 'OFF'}</button>
}
```

### 以全屏插件为例

见 `src/apps/crypto/web/src/components/FullscreenPlugin.tsx`：

- `FullscreenPlugin` — 插件组件，接收 `mode` prop（`'page' | 'browser'`）
- `useFullscreen()` — 共享 hook，工具栏和外壳组件通过它读取状态
- `EditorShell` — 读取 `isFullscreen` 控制容器样式
- `Toolbar` — 读取 `{ isFullscreen, toggle }` 渲染按钮

使用方式：

```tsx
<LexicalComposer initialConfig={config}>
  <FullscreenPlugin mode="page">
    <div data-editor-container>
      <Toolbar />
      <RichTextPlugin ... />
    </div>
    <HistoryPlugin />
    <EditorHook ... />
    <TabPlugin />
  </FullscreenPlugin>
</LexicalComposer>
```

### 添加新功能 checklist

1. 在 `components/` 下创建插件文件（如 `MyPlugin.tsx`）
2. 插件用 `useLexicalComposerContext()` 获取 editor
3. 插件用 React Context 向外暴露状态/操作
4. 导出 hook（`useMyPlugin()`）供工具栏消费
5. 在 `RichEditor.tsx` 的 `<LexicalComposer>` 内添加插件组件
6. 工具栏按钮通过 hook 获取状态，不再接收 props

### 注意事项

- 插件需要包装 children 或返回 null（类 HistoryPlugin 模式）
- 容器 DOM 元素用 `data-editor-container` 属性标记，插件通过 `document.querySelector` 获取（用于全屏等需要 DOM ref 的场景）
- 不需要 `useLexicalComposerContext()` 的纯 UI 功能也应放在插件中保持一致性
- 两种全屏模式通过 `mode` prop 配置，`'page'` 用 CSS fixed，`'browser'` 用 Fullscreen API

## 相关参考

- `src/apps/crypto/web/src/components/FullscreenPlugin.tsx` — 插件实现
- `src/apps/crypto/web/src/components/RichEditor.tsx` — 插件使用方
