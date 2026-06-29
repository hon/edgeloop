import { describe, it, expect } from 'vitest'
import { executeValidators } from '../../src/views/validators'
import type { ValidatorConfig } from '../../src/types'

// 导入注册内置校验器
import '../../src/views/validators/registerBuiltin'

describe('executeValidators', () => {
  it('passes when no validators', () => {
    const result = executeValidators([], 'hello')
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('required validator rejects empty string', () => {
    const rules: ValidatorConfig[] = [{ rule: 'required', message: '不能为空' }]
    const result = executeValidators(rules, '')
    expect(result.valid).toBe(false)
    expect(result.errors[0].message).toBe('不能为空')
  })

  it('required validator rejects null', () => {
    const rules: ValidatorConfig[] = [{ rule: 'required' }]
    const result = executeValidators(rules, null)
    expect(result.valid).toBe(false)
  })

  it('required validator passes non-empty string', () => {
    const rules: ValidatorConfig[] = [{ rule: 'required' }]
    const result = executeValidators(rules, 'hello')
    expect(result.valid).toBe(true)
  })

  it('positive validator rejects zero', () => {
    const rules: ValidatorConfig[] = [{ rule: 'positive' }]
    const result = executeValidators(rules, 0)
    expect(result.valid).toBe(false)
  })

  it('positive validator rejects negative number', () => {
    const rules: ValidatorConfig[] = [{ rule: 'positive' }]
    const result = executeValidators(rules, -5)
    expect(result.valid).toBe(false)
  })

  it('positive validator passes positive number', () => {
    const rules: ValidatorConfig[] = [{ rule: 'positive' }]
    const result = executeValidators(rules, 10)
    expect(result.valid).toBe(true)
  })

  it('multiple validators execute in order — stops on first failure', () => {
    const rules: ValidatorConfig[] = [
      { rule: 'required', message: '不能为空' },
      { rule: 'positive', message: '必须大于 0' },
    ]
    // 空值触发 required 失败，不继续到 positive
    const result = executeValidators(rules, '')
    expect(result.valid).toBe(false)
    expect(result.errors[0].rule).toBe('required')
  })

  it('skips unknown validators', () => {
    const rules: ValidatorConfig[] = [{ rule: 'unknown-rule' }]
    const result = executeValidators(rules, 'anything')
    expect(result.valid).toBe(true)
  })
})
