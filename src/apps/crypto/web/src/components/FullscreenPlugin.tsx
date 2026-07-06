import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'

export type FullscreenMode = 'page' | 'browser'

interface FullscreenValue {
  isFullscreen: boolean
  toggle: () => void
  mode: FullscreenMode
}

const Ctx = createContext<FullscreenValue>({
  isFullscreen: false,
  toggle: () => {},
  mode: 'page',
})

export function useFullscreen() {
  return useContext(Ctx)
}

/**
 * 全屏插件 — 放在 <LexicalComposer> 内，为工具栏提供全屏切换能力。
 *
 * @param mode - 全屏模式：
 *   - 'page'（默认）：通过 CSS fixed 定位占满页面视口
 *   - 'browser'：使用浏览器 Fullscreen API（requestFullscreen / exitFullscreen）
 */
export function FullscreenPlugin({
  children,
  mode = 'page',
}: {
  children: ReactNode
  mode?: FullscreenMode
}) {
  const [editor] = useLexicalComposerContext()
  const [isFullscreen, setIsFullscreen] = useState(false)
  const containerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    containerRef.current = document.querySelector('[data-editor-container]') as HTMLElement | null
  }, [])

  useEffect(() => {
    if (mode !== 'browser') return
    const handler = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', handler)
    return () => document.removeEventListener('fullscreenchange', handler)
  }, [mode])

  const toggle = () => {
    const el = containerRef.current
    if (!el) return

    if (mode === 'browser') {
      if (isFullscreen) {
        document.exitFullscreen()
      } else {
        el.requestFullscreen().catch(() => {})
      }
    } else {
      setIsFullscreen(v => !v)
    }
  }

  return (
    <Ctx.Provider value={{ isFullscreen, toggle, mode }}>
      {children}
    </Ctx.Provider>
  )
}
