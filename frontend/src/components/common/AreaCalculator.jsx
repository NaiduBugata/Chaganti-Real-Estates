import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Modal from '../ui/Modal'
import { Check, Copy, RotateCcw } from '../ui/icons'
import { useToast } from '../../context/ToastContext'
import { AREA_UNITS, LENGTH_UNITS, areaInAll, convertLength, plotArea, roundInput } from '../../utils/measure'
import { unitShort } from '../../utils/format'

const SIDES = ['north', 'east', 'south', 'west']
const EMPTY = { east: '', west: '', north: '', south: '' }
const fmt = (x) => (x == null ? '' : x.toLocaleString('en-IN', { maximumFractionDigits: x < 10 ? 4 : 2 }))

/** Schematic plot: North at the top, East on the right. Proportions follow the average sides; unequal sides are drawn as a rectangle marked "Not to scale". */
function PlotSketch({ sides, unit, result, t }) {
  const W = 300, H = 190, pad = 44
  let w = 150, h = 100
  if (result) {
    const ratio = Math.min(2.4, Math.max(0.42, result.widthFt / result.lengthFt))
    const maxW = W - pad * 2, maxH = H - pad * 2 + 8
    if (ratio >= maxW / maxH) { w = maxW; h = maxW / ratio } else { h = maxH; w = maxH * ratio }
  }
  const x = (W - w) / 2, y = (H - h) / 2
  const lab = (k) => (String(sides[k] ?? '').trim() ? `${sides[k]} ${t(`units.length_short.${unit}`)}` : '—')
  return (
    <svg className="acalc-sketch" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('areaCalc.sides')}>
      <rect x={x} y={y} width={w} height={h} rx="3" className="acalc-plot" />
      <text x={W / 2} y={y - 10} textAnchor="middle" className="acalc-side">{t('areaCalc.north')} · {lab('north')}</text>
      <text x={W / 2} y={y + h + 20} textAnchor="middle" className="acalc-side">{t('areaCalc.south')} · {lab('south')}</text>
      <text x={x - 10} y={H / 2} textAnchor="middle" className="acalc-side" transform={`rotate(-90 ${x - 10} ${H / 2})`}>{t('areaCalc.west')} · {lab('west')}</text>
      <text x={x + w + 10} y={H / 2} textAnchor="middle" className="acalc-side" transform={`rotate(90 ${x + w + 10} ${H / 2})`}>{t('areaCalc.east')} · {lab('east')}</text>
      <g transform={`translate(${W - 20} 22)`} className="acalc-compass"><path d="M0 -13 L5 3 L0 0 L-5 3 Z" /><text y="14" textAnchor="middle">N</text></g>
      {result?.estimated && <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" className="acalc-nts">{t('areaCalc.not_to_scale')}</text>}
    </svg>
  )
}

/**
 * The one Area Calculator. Opened from the header it is a standalone tool (nothing is saved).
 * Opened from a form, pass `initial` ({ east, west, north, south, unit }) and `onUse` to offer "Use Calculated Area".
 */
export default function AreaCalculator({ open, onClose, initial, onUse }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [sides, setSides] = useState(EMPTY)
  const [unit, setUnit] = useState('ft')
  const [out, setOut] = useState('sq_yard')
  useEffect(() => {
    if (!open) return
    setSides({ ...EMPTY, ...Object.fromEntries(SIDES.map((k) => [k, initial?.[k] ?? ''])) })
    setUnit(initial?.unit || 'ft')
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const { invalid, result } = plotArea(sides, unit)
  const all = result ? areaInAll(result.sqft) : null
  const changeUnit = (next) => {
    // keep the physical length: 30 ft becomes 10 yd, not 30 yd
    setSides((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, String(v).trim() === '' ? '' : convertLength(v, unit, next) != null ? roundInput(convertLength(v, unit, next)) : v])))
    setUnit(next)
  }
  const reset = () => { setSides(EMPTY); setUnit('ft'); setOut('sq_yard') }
  const label = result ? t(result.estimated ? 'areaCalc.estimated' : 'areaCalc.area') : t('areaCalc.area')
  const copy = async () => {
    if (!result) return
    const u = t(`units.length_short.${unit}`)
    const lines = [
      `${t('areaCalc.title')}`,
      `${t('areaCalc.east')} ${sides.east} ${u} · ${t('areaCalc.west')} ${sides.west} ${u} · ${t('areaCalc.north')} ${sides.north} ${u} · ${t('areaCalc.south')} ${sides.south} ${u}`,
      `${label}: ${fmt(all[out])} ${unitShort(out)}`,
      AREA_UNITS.filter((k) => k !== out).map((k) => `${fmt(all[k])} ${unitShort(k)}`).join(' · '),
      t(result.estimated ? 'areaCalc.est_note' : 'areaCalc.rect_note'),
    ]
    try { await navigator.clipboard.writeText(lines.join('\n')); toast.success(t('areaCalc.copied')) } catch { toast.error(t('areaCalc.copy_failed')) }
  }
  const use = () => { onUse({ ...sides, unit, sqft: result.sqft, areaUnit: out, area: all[out], estimated: result.estimated }); onClose() }

  return (
    <Modal open={open} onClose={onClose} size="acalc-modal" title={t('areaCalc.title')} footer={<>
      <button type="button" className="btn btn-ghost" onClick={reset}><RotateCcw /> {t('areaCalc.reset')}</button>
      <button type="button" className="btn btn-secondary" onClick={copy} disabled={!result}><Copy /> {t('areaCalc.copy')}</button>
      {onUse && <button type="button" className="btn btn-primary" onClick={use} disabled={!result}><Check /> {t('areaCalc.use')}</button>}
    </>}>
      <div className="acalc">
        <div className="acalc-units">
          <span className="label">{t('areaCalc.side_unit')}</span>
          <div className="segmented" role="radiogroup" aria-label={t('areaCalc.side_unit')}>
            {LENGTH_UNITS.map((u) => <button key={u} type="button" role="radio" aria-checked={unit === u} className={unit === u ? 'active' : ''} onClick={() => unit !== u && changeUnit(u)}>{t(`units.length.${u}`)}</button>)}
          </div>
        </div>
        <div className="acalc-grid">
          {['east', 'west', 'north', 'south'].map((k) => (
            <label key={k} className="field">
              <span className="label">{t(`areaCalc.${k}`)}</span>
              <span className="input-group">
                <input className={`input${invalid.includes(k) ? ' invalid' : ''}`} type="number" inputMode="decimal" min="0" step="any" value={sides[k]} aria-invalid={invalid.includes(k) || undefined}
                  onChange={(e) => setSides((s) => ({ ...s, [k]: e.target.value }))} />
                <span className="suffix">{t(`units.length_short.${unit}`)}</span>
              </span>
            </label>
          ))}
        </div>
        {invalid.length > 0 && <p className="acalc-err">{t('areaCalc.invalid')}</p>}
        <PlotSketch sides={sides} unit={unit} result={result} t={t} />
        <div className="acalc-result" aria-live="polite">
          <div className="acalc-res-head">
            <span className="acalc-res-label">{label}</span>
            <select className="input acalc-out" value={out} onChange={(e) => setOut(e.target.value)} aria-label={t('areaCalc.show_in')}>
              {AREA_UNITS.map((u) => <option key={u} value={u}>{t(`enums.area_units.${u}`)}</option>)}
            </select>
          </div>
          {result ? <>
            <div className="acalc-big">{fmt(all[out])} <span>{unitShort(out)}</span></div>
            <p className="acalc-note">{t(result.estimated ? 'areaCalc.est_note' : 'areaCalc.rect_note')}</p>
            <div className="acalc-conv">{AREA_UNITS.filter((u) => u !== out).map((u) => <div key={u}><b>{fmt(all[u])}</b> {unitShort(u)}</div>)}</div>
          </> : <p className="acalc-note">{t('areaCalc.enter_all')}</p>}
        </div>
      </div>
    </Modal>
  )
}
