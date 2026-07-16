import { useEffect, useRef, useState } from 'react'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { Maximize, Minimize } from 'lucide-react'
import { FullscreenPlugin, useFullscreen } from './FullscreenPlugin'
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  TEXT_FORMAT_TRANSFORMERS,
  ELEMENT_TRANSFORMERS,
} from '@lexical/markdown'
import { $createHeadingNode, $isHeadingNode, HeadingNode, type HeadingTagType } from '@lexical/rich-text'
import { $insertList, $removeList, $isListNode, ListNode, ListItemNode } from '@lexical/list'
import {
  $getRoot, $createParagraphNode, $createTextNode,
  $getSelection, $isRangeSelection, $isParagraphNode, $isRootOrShadowRoot, $isElementNode,
  FORMAT_TEXT_COMMAND,
  INDENT_CONTENT_COMMAND, OUTDENT_CONTENT_COMMAND, KEY_TAB_COMMAND, COMMAND_PRIORITY_EDITOR,
  type TextFormatType,
} from 'lexical'
import { mergeRegister } from '@lexical/utils'

const transformers = [
  ...TEXT_FORMAT_TRANSFORMERS,
  ...ELEMENT_TRANSFORMERS,
]

const theme = {
  paragraph: 'mb-2',
  heading: {
    h1: 'text-xl font-bold mb-2',
    h2: 'text-lg font-bold mb-2',
    h3: 'text-base font-semibold mb-2',
  },
  list: {
    ul: 'list-disc pl-5 mb-2',
    ol: 'list-decimal pl-5 mb-2',
    listitem: 'mb-0.5',
  },
  text: {
    bold: 'font-bold',
    italic: 'italic',
    underline: 'underline',
    strikethrough: 'line-through',
  },
}

function onError(error: Error) {
  console.error(error)
}

/** 将纯文本初始化为 Lexical 节点（首次加载使用） */
function prepopulatePlainText(text: string) {
  const root = $getRoot()
  if (root.getFirstChild() !== null) return
  root.clear()
  const p = $createParagraphNode()
  p.append($createTextNode(text))
  root.append(p)
}

/**
 * Lexical 编辑器内部插桩 — 处理初始化值 + 变更通知。
 */
function EditorHook({
  initialValue,
  onChange,
}: {
  initialValue: string
  onChange: (markdown: string) => void
}) {
  const [editor] = useLexicalComposerContext()
  const initialized = useRef(false)

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true

    editor.update(() => {
      if (!initialValue) {
        prepopulatePlainText('')
        return
      }
      try {
        $convertFromMarkdownString(initialValue, transformers)
      } catch {
        prepopulatePlainText(initialValue)
      }
    })
  }, [editor, initialValue])

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
        if (!initialized.current) return
        if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return
        editorState.read(() => {
          onChange($convertToMarkdownString(transformers))
        })
      }),
    )
  }, [editor, onChange])

  return null
}

function TabPlugin() {
  const [editor] = useLexicalComposerContext()

  useEffect(() => {
    return editor.registerCommand(
      KEY_TAB_COMMAND,
      (event: KeyboardEvent) => {
        event.preventDefault()
        editor.dispatchCommand(
          event.shiftKey ? OUTDENT_CONTENT_COMMAND : INDENT_CONTENT_COMMAND,
          undefined,
        )
        return true
      },
      COMMAND_PRIORITY_EDITOR,
    )
  }, [editor])

  return null
}

interface RichEditorProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

/**
 * 基于 Lexical 的富文本编辑器。
 *
 * 序列化格式为 **Markdown** 字符串，兼容现有纯文本数据。
 * 支持加粗/斜体/下划线/删除线/标题/有序列表/无序列表/全屏。
 */
export default function RichEditor({ value, onChange, placeholder = '输入详细说明…' }: RichEditorProps) {
  const config = {
    namespace: 'DetailDescription',
    theme,
    onError,
    nodes: [HeadingNode, ListNode, ListItemNode],
  }

  return (
    <LexicalComposer initialConfig={config}>
      <FullscreenPlugin mode="page">
        <EditorShell placeholder={placeholder} />
        <HistoryPlugin />
        <EditorHook initialValue={value} onChange={onChange} />
        <TabPlugin />
      </FullscreenPlugin>
    </LexicalComposer>
  )
}

function EditorShell({ placeholder }: { placeholder: string }) {
  const { isFullscreen } = useFullscreen()

  return (
    <div
      data-editor-container
      className={`rounded border border-[var(--border)] bg-[var(--bg)] focus-within:border-[oklch(0.55_0.25_280)] focus-within:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] ${isFullscreen ? '!fixed !inset-0 !z-50 flex flex-col' : 'transition-all'}`}
    >
      <Toolbar />
      <div
        className={`relative px-3 py-2 text-sm ${isFullscreen ? 'flex-1 min-h-0' : ''}`}
        style={isFullscreen ? {} : { height: 500 }}
      >
        <RichTextPlugin
          contentEditable={
            <ContentEditable
              className="outline-none h-full overflow-y-auto"
              placeholder={null}
            />
          }
          placeholder={<div className="text-[var(--muted)] pointer-events-none absolute top-2 left-3 text-sm">{placeholder}</div>}
          ErrorBoundary={LexicalErrorBoundary}
        />
      </div>
    </div>
  )
}

/* ── 工具栏 ── */

const blockTags = [
  { tag: 'h1' as const, label: 'H1' },
  { tag: 'h2' as const, label: 'H2' },
  { tag: 'h3' as const, label: 'H3' },
]
const formatTags = [
  { tag: 'bold', label: 'B' },
  { tag: 'italic', label: 'I' },
  { tag: 'underline', label: 'U' },
  { tag: 'strikethrough', label: 'S' },
]

function Toolbar() {
  const [editor] = useLexicalComposerContext()
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen()
  const [activeFormats, setActiveFormats] = useState<Set<string>>(new Set())
  const [activeBlock, setActiveBlock] = useState<string>('paragraph')
  const [activeList, setActiveList] = useState<string | null>(null)

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const sel = $getSelection()
        if (!$isRangeSelection(sel)) {
          setActiveFormats(new Set())
          return
        }

        const formats = new Set<string>()
        for (const f of ['bold', 'italic', 'underline', 'strikethrough'] as TextFormatType[]) {
          if (sel.hasFormat(f)) formats.add(f)
        }
        setActiveFormats(formats)

        const anchor = sel.anchor.getNode()
        let block: any = $isElementNode(anchor) && !anchor.isInline() ? anchor : anchor.getParent()
        while (block && !$isRootOrShadowRoot(block.getParent())) block = block.getParent()
        if (block && $isHeadingNode(block)) setActiveBlock(block.getTag())
        else setActiveBlock('paragraph')

        let parent: any = $isElementNode(anchor) ? anchor : anchor.getParent()
        let inList: string | null = null
        while (parent) {
          if ($isListNode(parent)) { inList = parent.getListType(); break }
          if ($isRootOrShadowRoot(parent)) break
          parent = parent.getParent()
        }
        setActiveList(inList)
      })
    })
  }, [editor])

  return (
    <div className="px-3 py-2 text-xs text-[var(--muted)] border-b border-[var(--border)] flex gap-3 items-center flex-wrap">
      {blockTags.map(t => <BlockButton key={t.tag} tag={t.tag} label={t.label} isActive={activeBlock === t.tag} />)}
      <span className="w-px h-4 bg-[var(--border)]" />
      <ListButton listType="bullet" label="• 列表" isActive={activeList === 'bullet'} />
      <ListButton listType="number" label="1. 列表" isActive={activeList === 'number'} />
      <span className="w-px h-4 bg-[var(--border)]" />
      {formatTags.map(t => <FormatButton key={t.tag} tag={t.tag} label={t.label} isActive={activeFormats.has(t.tag)} />)}
      <span className="flex-1" />
      <button
        type="button"
        onMouseDown={e => { e.preventDefault(); toggleFullscreen() }}
        className="flex items-center gap-1 font-medium hover:text-[var(--brand)] transition-colors cursor-pointer"
      >
        {isFullscreen ? <><Minimize size={14} /> 退出</> : <><Maximize size={14} /> 全屏</>}
      </button>
    </div>
  )
}

/** 文字格式（加粗/斜体/下划线/删除线） */
function FormatButton({ tag, label, isActive }: { tag: string; label: string; isActive: boolean }) {
  const [editor] = useLexicalComposerContext()

  const handleClick = () => {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, tag as TextFormatType)
  }

  return (
    <button
      type="button"
      onMouseDown={e => { e.preventDefault(); handleClick() }}
      className={`font-bold transition-colors cursor-pointer ${isActive ? 'text-[var(--brand)]' : 'hover:text-[var(--brand)]'}`}
    >
      {label}
    </button>
  )
}

/** 标题按钮（H1/H2/H3） */
function BlockButton({ tag, label, isActive }: { tag: string; label: string; isActive: boolean }) {
  const [editor] = useLexicalComposerContext()

  const handleClick = () => {
    editor.update(() => {
      const sel = $getSelection()
      if (!$isRangeSelection(sel)) return

      const nodes = sel.getNodes()
      const processed = new Set<string>()

      for (const node of nodes) {
        let block: any = $isElementNode(node) && !node.isInline() ? node : node.getParent()
        while (block && !$isRootOrShadowRoot(block.getParent())) {
          const parent = block.getParent()
          if ($isRootOrShadowRoot(parent)) break
          block = parent
        }
        if (!block || processed.has(block.getKey())) continue
        processed.add(block.getKey())

        if ($isHeadingNode(block) && block.getTag() === tag) {
          const p = $createParagraphNode()
          const children = block.getChildren()
          for (const child of children) p.append(child)
          block.replace(p)
          p.select(0, 0)
        } else if ($isHeadingNode(block)) {
          block.setTag(tag as HeadingTagType)
          block.select(0, 0)
        } else if ($isParagraphNode(block) || block.isEmpty()) {
          const heading = $createHeadingNode(tag as HeadingTagType)
          const children = block.getChildren()
          for (const child of children) heading.append(child)
          block.replace(heading)
          heading.select(0, 0)
        }
      }
    })
  }

  return (
    <button
      type="button"
      onMouseDown={e => { e.preventDefault(); handleClick() }}
      className={`font-semibold transition-colors cursor-pointer ${isActive ? 'text-[var(--brand)]' : 'hover:text-[var(--brand)]'}`}
    >
      {label}
    </button>
  )
}

/** 列表按钮（有序/无序） */
function ListButton({ listType, label, isActive }: { listType: 'bullet' | 'number'; label: string; isActive: boolean }) {
  const [editor] = useLexicalComposerContext()

  const handleClick = () => {
    editor.update(() => {
      const sel = $getSelection()
      if (!$isRangeSelection(sel)) return

      const anchorNode = sel.anchor.getNode()
      let parent: any = anchorNode.getParent()
      let inSameList = false
      while (parent) {
        if ($isListNode(parent) && parent.getListType() === listType) {
          inSameList = true
          break
        }
        if ($isRootOrShadowRoot(parent)) break
        parent = parent.getParent()
      }

      if (inSameList) {
        $removeList()
      } else {
        $insertList(listType)
      }
    })
  }

  return (
    <button
      type="button"
      onMouseDown={e => { e.preventDefault(); handleClick() }}
      className={`font-medium transition-colors cursor-pointer ${isActive ? 'text-[var(--brand)]' : 'hover:text-[var(--brand)]'}`}
    >
      {label}
    </button>
  )
}
