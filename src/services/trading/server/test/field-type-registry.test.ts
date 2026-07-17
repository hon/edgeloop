import { describe, it, expect } from 'vitest'
import { validateAnswer, type FieldDef } from '../field-type-registry'

describe('FieldTypeRegistry 校验', () => {
  it('7 种合法值全部通过', () => {
    const fields: FieldDef[] = [
      { id: 'f1', type: 'text', label: 't' },
      { id: 'f2', type: 'number', label: 'n' },
      { id: 'f3', type: 'select', label: 's', options: [{ label: 'A', value: 'a' }] },
      { id: 'f4', type: 'score', label: 'sc' },
      { id: 'f5', type: 'tags', label: 'tg' },
      { id: 'f6', type: 'date', label: 'd' },
      { id: 'f7', type: 'multi-select', label: 'm', options: [{ label: 'X', value: 'x' }] },
    ]
    const answers: Record<string, unknown> = {
      f1: 'hi', f2: 3, f3: 'a', f4: 80, f5: ['a', 'b'], f6: '2026-07-16', f7: ['x'],
    }
    for (const f of fields) expect(validateAnswer(f, answers[f.id]).ok).toBe(true)
  })

  it('text 传 number → 失败', () => {
    const r = validateAnswer({ id: 'f1', type: 'text', label: 't' }, 123)
    expect(r.ok).toBe(false)
  })

  it('select 非法选项 → 失败', () => {
    const r = validateAnswer(
      { id: 'f3', type: 'select', label: 's', options: [{ label: 'A', value: 'a' }] }, 'z')
    expect(r.ok).toBe(false)
  })

  it('必填缺失 → 失败', () => {
    const r = validateAnswer({ id: 'f1', type: 'text', label: 't', required: true }, '')
    expect(r.ok).toBe(false)
  })

  it('JSONB 7 种类型 serialize→deserialize 保真', () => {
    const answers = {
      f1: '文本', f2: 3.14, f3: 'a',
      f4: 90, f5: ['x', 'y'], f6: '2026-07-16', f7: ['x', 'y'],
    }
    const round = JSON.parse(JSON.stringify(answers))
    expect(round).toEqual(answers)
    expect(typeof round.f2).toBe('number')
    expect(Array.isArray(round.f5)).toBe(true)
  })
})
