import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../services/api'

/**
 * Guided tour of the real agent interface: a spotlight on each element with a small card beside it. It only reads
 * the page and navigates; it never creates, changes or deletes records. Shown once per account (the flag is saved on
 * the account, so web and mobile share it) and replayed from Help & Support.
 */
const STEPS = [
  { key: 'home', route: '/home' },
  { key: 'properties', route: '/properties' },
  { key: 'buyers', route: '/buyers' },
  { key: 'locker', route: '/locker' },
  { key: 'bell', route: '/home' },
  { key: 'calc', route: '/home' },
]
const Ctx = createContext({ start: () => {} })
export const useAppTour = () => useContext(Ctx)

/** The visible element for a step (desktop sidebar or mobile bottom bar). */
function findTarget(key) {
  for (const el of document.querySelectorAll(`[data-tour="${key}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

export function AppTourProvider({ children }) {
  const { user, setUser } = useAuth()
  const [step, setStep] = useState(-1)
  const start = useCallback(() => setStep(0), [])
  useEffect(() => {
    if (!user || user.status !== 'approved' || user.preferences?.tour_completed !== false) return
    if (sessionStorage.getItem('cre-tour-seen')) return
    const id = setTimeout(() => setStep((s) => (s < 0 ? 0 : s)), 700)
    return () => clearTimeout(id)
  }, [user])
  const end = useCallback(() => {
    setStep(-1)
    sessionStorage.setItem('cre-tour-seen', '1')
    if (user && user.preferences?.tour_completed !== true) {
      setUser({ ...user, preferences: { ...(user.preferences || {}), tour_completed: true } })
      api.patch('/auth/preferences/tour', { completed: true }).catch(() => {})
    }
  }, [user, setUser])
  return (
    <Ctx.Provider value={{ start }}>
      {children}
      {step >= 0 && <TourLayer step={step} setStep={setStep} end={end} />}
    </Ctx.Provider>
  )
}

function TourLayer({ step, setStep, end }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const s = STEPS[step]
  const [rect, setRect] = useState(null)
  const [vw, setVw] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))

  useEffect(() => { if (!pathname.startsWith(s.route)) navigate(s.route) }, [s.route]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    let alive = true; let raf = 0; let tries = 0
    const measure = () => {
      if (!alive) return
      const el = findTarget(s.key)
      if (el) {
        if (tries === 0) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        const r = el.getBoundingClientRect()
        setRect((p) => (p && p.x === r.x && p.y === r.y && p.width === r.width && p.height === r.height ? p : { x: r.x, y: r.y, width: r.width, height: r.height }))
      } else if (tries > 90) setRect(null)
      tries += 1
      raf = requestAnimationFrame(measure)
    }
    setRect(null); measure()
    const onResize = () => setVw({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', onResize) }
  }, [s.key, pathname])
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft' && step > 0) setStep(step - 1) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })
  const last = step === STEPS.length - 1
  const next = () => (last ? end() : setStep(step + 1))

  const pad = 6
  const hole = rect && { left: rect.x - pad, top: rect.y - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }
  const cardW = Math.min(320, vw.w - 24)
  let pos = { left: (vw.w - cardW) / 2, top: vw.h / 2 - 90 }
  if (hole) {
    const below = hole.top + hole.height + 12, above = hole.top - 12
    const right = hole.left + hole.width + 12
    if (hole.height > vw.h * 0.5 && right + cardW < vw.w - 12) pos = { left: right, top: Math.max(12, Math.min(hole.top, vw.h - 220)) }
    else if (below + 200 < vw.h) pos = { left: hole.left + hole.width / 2 - cardW / 2, top: below }
    else pos = { left: hole.left + hole.width / 2 - cardW / 2, top: Math.max(12, above - 190), up: true }
    if (hole.width < vw.w * 0.3 && hole.height < 90 && right + cardW < vw.w - 12 && hole.left < 300) pos = { left: right, top: Math.max(12, Math.min(hole.top - 8, vw.h - 220)) }
    pos.left = Math.max(12, Math.min(pos.left, vw.w - cardW - 12))
  }
  return createPortal(
    <div className="tour-layer" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {hole ? <div className="tour-hole" style={hole} /> : <div className="tour-dim" />}
      <div className="tour-card" style={{ left: pos.left, top: pos.top, width: cardW }}>
        <div className="tour-top">
          <span className="tour-count">{t('tour.progress', { n: step + 1, total: STEPS.length })}</span>
          <button type="button" className="tour-skip" onClick={end}>{t('tour.skip')}</button>
        </div>
        <h3 id="tour-title">{t(`tour.steps.${s.key}.title`)}</h3>
        <p>{t(`tour.steps.${s.key}.text`)}</p>
        <div className="tour-dots" aria-hidden="true">{STEPS.map((x, i) => <span key={x.key} className={i === step ? 'on' : i < step ? 'done' : ''} />)}</div>
        <div className="tour-actions">
          {step > 0 ? <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep(step - 1)}>{t('tour.back')}</button> : <span />}
          <button type="button" className="btn btn-primary btn-sm" onClick={next} autoFocus>{last ? t('tour.finish') : t('tour.next')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
