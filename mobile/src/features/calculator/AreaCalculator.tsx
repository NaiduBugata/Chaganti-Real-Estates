import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { AREA_UNITS, LENGTH_UNITS, areaInAll, convertLength, plotArea, roundInput } from '../../shared/generated/measure'
import { Button, Row, T } from '../../components/ui'
import { Segmented, SelectField, TextField } from '../../components/forms'
import { useToast } from '../../components/feedback'
import { font, radius, space } from '../../theme/tokens'
import { unitShort } from '../../utils/format'

export type CalcInitial = { east?: string; west?: string; north?: string; south?: string; unit?: string }
export type CalcResult = { east: string; west: string; north: string; south: string; unit: string; sqft: number; areaUnit: string; area: number; estimated: boolean }

const SIDES = ['east', 'west', 'north', 'south'] as const
const EMPTY = { east: '', west: '', north: '', south: '' }
const fmt = (x?: number | null) => (x == null ? '' : x.toLocaleString('en-IN', { maximumFractionDigits: x < 10 ? 4 : 2 }))

/** North at the top, East on the right; drawn to the average proportions; unequal sides marked "Not to scale". */
function PlotSketch({ sides, unit, result }: { sides: Record<string, string>; unit: string; result: ReturnType<typeof plotArea>['result'] }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const W = 300, H = 190, pad = 44
  let w = 150, h = 100
  if (result) {
    const ratio = Math.min(2.4, Math.max(0.42, result.widthFt / result.lengthFt))
    const maxW = W - pad * 2, maxH = H - pad * 2 + 8
    if (ratio >= maxW / maxH) { w = maxW; h = maxW / ratio } else { h = maxH; w = maxH * ratio }
  }
  const x = (W - w) / 2, y = (H - h) / 2
  const lab = (k: string) => (String(sides[k] ?? '').trim() ? `${sides[k]} ${t(`units.length_short.${unit}`)}` : '—')
  return (
    <Svg width="100%" height={190} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={t('areaCalc.sides')}>
      <Rect x={x} y={y} width={w} height={h} rx={3} fill={c.primarySoft} stroke={c.primary} strokeWidth={2} />
      <SvgText x={W / 2} y={y - 10} textAnchor="middle" fontSize={11.5} fill={c.text}>{`${t('areaCalc.north')} · ${lab('north')}`}</SvgText>
      <SvgText x={W / 2} y={y + h + 20} textAnchor="middle" fontSize={11.5} fill={c.text}>{`${t('areaCalc.south')} · ${lab('south')}`}</SvgText>
      <SvgText x={x - 10} y={H / 2} textAnchor="middle" fontSize={11.5} fill={c.text} rotation={-90} origin={`${x - 10}, ${H / 2}`}>{`${t('areaCalc.west')} · ${lab('west')}`}</SvgText>
      <SvgText x={x + w + 10} y={H / 2} textAnchor="middle" fontSize={11.5} fill={c.text} rotation={90} origin={`${x + w + 10}, ${H / 2}`}>{`${t('areaCalc.east')} · ${lab('east')}`}</SvgText>
      <G x={W - 20} y={22}>
        <Path d="M0 -13 L5 3 L0 0 L-5 3 Z" fill={c.primary} />
        <SvgText y={14} textAnchor="middle" fontSize={10} fontWeight="700" fill={c.text2}>N</SvgText>
      </G>
      {result?.estimated ? <SvgText x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={11} fill={c.text2} fontStyle="italic">{t('areaCalc.not_to_scale')}</SvgText> : null}
    </Svg>
  )
}

/**
 * The Area Calculator: four sides in ft / yd / m, area updates as you type, shown in every supported unit.
 * Same formulas as the web app (shared measure.js). Nothing is saved.
 */
export default function AreaCalculator({ visible, onClose, initial, onUse }: { visible: boolean; onClose: () => void; initial?: CalcInitial; onUse?: (r: CalcResult) => void }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const [sides, setSides] = useState<Record<string, string>>(EMPTY)
  const [unit, setUnit] = useState('ft')
  const [out, setOut] = useState('sq_yard')
  useEffect(() => {
    if (!visible) return
    setSides({ ...EMPTY, ...Object.fromEntries(SIDES.map((k) => [k, initial?.[k] ?? ''])) })
    setUnit(initial?.unit || 'ft')
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  const { invalid, result } = plotArea(sides as any, unit)
  const all = result ? areaInAll(result.sqft) : null
  const changeUnit = (next: string) => {
    if (next === unit) return
    // keep the physical length: 30 ft becomes 10 yd, not 30 yd
    setSides((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => {
      if (String(v).trim() === '') return [k, '']
      const conv = convertLength(v, unit, next)
      return [k, conv != null ? roundInput(conv) : v]
    })))
    setUnit(next)
  }
  const reset = () => { setSides(EMPTY); setUnit('ft'); setOut('sq_yard') }
  const label = result ? t(result.estimated ? 'areaCalc.estimated' : 'areaCalc.area') : t('areaCalc.area')
  const copy = async () => {
    if (!result || !all) return
    const u = t(`units.length_short.${unit}`)
    const lines = [
      t('areaCalc.title'),
      `${t('areaCalc.east')} ${sides.east} ${u} · ${t('areaCalc.west')} ${sides.west} ${u} · ${t('areaCalc.north')} ${sides.north} ${u} · ${t('areaCalc.south')} ${sides.south} ${u}`,
      `${label}: ${fmt(all[out])} ${unitShort(out)}`,
      AREA_UNITS.filter((k) => k !== out).map((k) => `${fmt(all[k])} ${unitShort(k)}`).join(' · '),
      t(result.estimated ? 'areaCalc.est_note' : 'areaCalc.rect_note'),
    ]
    try { await Clipboard.setStringAsync(lines.join('\n')); toast.success(t('areaCalc.copied')) } catch { toast.error(t('areaCalc.copy_failed')) }
  }
  const use = () => {
    if (!result || !all || !onUse) return
    onUse({ ...(sides as any), unit, sqft: result.sqft, areaUnit: out, area: all[out], estimated: result.estimated })
    toast.success(t('areaCalc.used'))
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('actions.close')} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '94%', paddingBottom: insets.bottom }}>
          <Row between style={{ paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm }}>
            <Row gap={8}><Ionicons name="calculator" size={22} color={c.primary} /><T variant="h3">{t('areaCalc.title')}</T></Row>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('actions.close')}><Ionicons name="close" size={26} color={c.text2} /></Pressable>
          </Row>
          <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md }}>
            <View style={{ gap: 6 }}>
              <T variant="label">{t('areaCalc.side_unit')}</T>
              <Segmented value={unit} onChange={changeUnit} options={LENGTH_UNITS.map((u) => ({ value: u, label: t(`units.length.${u}`) }))} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
              {SIDES.map((k) => (
                <TextField key={k} style={{ flexBasis: '46%', flexGrow: 1 }} label={t(`areaCalc.${k}`)} value={sides[k]} keyboardType="decimal-pad"
                  onChangeText={(v) => setSides((s) => ({ ...s, [k]: v.replace(/[^0-9.]/g, '') }))} suffix={t(`units.length_short.${unit}`)}
                  error={invalid.includes(k) ? ' ' : null} />
              ))}
            </View>
            {invalid.length > 0 ? <T variant="small" color={c.danger}>{t('areaCalc.invalid')}</T> : null}
            <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, paddingVertical: 4 }}><PlotSketch sides={sides} unit={unit} result={result} /></View>
            <View style={{ backgroundColor: c.mint, borderRadius: radius.lg, padding: space.lg, gap: space.sm }} accessibilityLiveRegion="polite">
              <Row between>
                <T variant="label" color={c.secondary === '#12483C' ? c.secondary : c.text}>{label}</T>
                <SelectField style={{ width: 170 }} value={out} onChange={setOut} options={AREA_UNITS.map((u) => ({ value: u, label: t(`enums.area_units.${u}`) }))} />
              </Row>
              {result && all ? (
                <>
                  <T style={{ fontSize: 32, fontWeight: font.bold }} color={c.primary}>{fmt(all[out])} <T variant="h3" muted>{unitShort(out)}</T></T>
                  <T variant="small" muted>{t(result.estimated ? 'areaCalc.est_note' : 'areaCalc.rect_note')}</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {AREA_UNITS.filter((u) => u !== out).map((u) => (
                      <View key={u} style={{ backgroundColor: c.surface, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 }}>
                        <T variant="small"><T variant="small" weight={font.bold}>{fmt(all[u])}</T> {unitShort(u)}</T>
                      </View>
                    ))}
                  </View>
                </>
              ) : <T variant="small" muted>{t('areaCalc.enter_all')}</T>}
            </View>
          </KeyboardAwareScrollView>
          <Row gap={space.sm} style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md }}>
            <Button title={t('areaCalc.reset')} icon="refresh" kind="ghost" small onPress={reset} />
            <Button title={t('areaCalc.copy')} icon="copy-outline" kind="secondary" small onPress={copy} disabled={!result} style={{ flex: onUse ? 0 : 1 }} />
            {onUse ? <Button title={t('areaCalc.use')} icon="checkmark" small onPress={use} disabled={!result} style={{ flex: 1 }} /> : null}
          </Row>
        </View>
      </View>
    </Modal>
  )
}
