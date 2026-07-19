import { useCallback, useState } from 'react'
import { getTimeDisplayPref, setTimeDisplayPref, type TimeDisplayPref } from './exchange-time'

/**
 * 读取并管理时间显示偏好（交易所 UTC 基准 / 浏览器本地）。
 *
 * 返回当前偏好与切换函数；切换同时持久化到 localStorage 并触发组件重渲染，
 * 使页面所有时间列按新基准重算。
 *
 * @returns 包含当前偏好 `pref` 与 `setPref` 切换函数的元组。
 */
export function useTimePref(): {
  pref: TimeDisplayPref
  setPref: (pref: TimeDisplayPref) => void
} {
  const [pref, setPrefState] = useState<TimeDisplayPref>(() => getTimeDisplayPref())

  const setPref = useCallback((next: TimeDisplayPref) => {
    setTimeDisplayPref(next)
    setPrefState(next)
  }, [])

  return { pref, setPref }
}
