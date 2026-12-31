import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Calculator } from '../ui/icons'
import AreaCalculator from './AreaCalculator'

/**
 * One Area Calculator for the agent workspace, opened from a floating button (hidden on Home, which
 * has its own tile). A form can register itself as the target so the calculator offers
 * "Use Calculated Area" and starts from the form's current dimensions.
 */
const CalcCtx = createContext(null)

export function CalculatorProvider({ children }) {
  const target = useRef(null)
  const [state, setState] = useState({ open: false, initial: undefined, onUse: undefined })
  const open = () => {
    const tg = target.current?.current
    setState({ open: true, initial: tg?.initial?.(), onUse: tg?.onUse })
  }
  return (
    <CalcCtx.Provider value={{ target, open }}>
      {children}
      <AreaCalculator open={state.open} initial={state.initial} onUse={state.onUse} onClose={() => setState((s) => ({ ...s, open: false }))} />
    </CalcCtx.Provider>
  )
}

/** Registers the calling form as the calculator target while it is mounted. */
export function useCalculatorTarget({ initial, onUse }) {
  const ctx = useContext(CalcCtx)
  const me = useRef(null)
  me.current = { initial, onUse }
  useEffect(() => {
    if (!ctx) return undefined
    ctx.target.current = me
    return () => { if (ctx.target.current === me) ctx.target.current = null }
  }, [ctx])
}

export function FloatingCalculatorButton() {
  const ctx = useContext(CalcCtx)
  const { t } = useTranslation()
  const { pathname } = useLocation()
  if (!ctx || pathname === '/home') return null
  return (
    <button type="button" className="calc-fab" data-tour="calc" onClick={ctx.open} title={t('areaCalc.open')} aria-label={t('areaCalc.open')}>
      <Calculator />
    </button>
  )
}
