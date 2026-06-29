import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useEditState } from '../../src/views/useEditState'

describe('useEditState', () => {
  it('starts with null editCell', () => {
    const { result } = renderHook(() => useEditState())
    expect(result.current.editCell).toBeNull()
  })

  it('enterEdit sets editCell', () => {
    const { result } = renderHook(() => useEditState())
    act(() => result.current.enterEdit(1, 'col-a'))
    expect(result.current.editCell).toEqual({ rowIndex: 1, columnId: 'col-a' })
  })

  it('exitEdit clears editCell', () => {
    const { result } = renderHook(() => useEditState())
    act(() => result.current.enterEdit(0, 'col-b'))
    expect(result.current.editCell).toEqual({ rowIndex: 0, columnId: 'col-b' })
    act(() => result.current.exitEdit())
    expect(result.current.editCell).toBeNull()
  })

  it('cancelEdit clears editCell', () => {
    const { result } = renderHook(() => useEditState())
    act(() => result.current.enterEdit(2, 'col-c'))
    act(() => result.current.cancelEdit())
    expect(result.current.editCell).toBeNull()
  })
})
