/**
 * Design tokens taken from the web app (frontend/src/styles/global.css and dark.css):
 * Sea Green primary, Deep Teal / forest secondary, soft neutral surfaces, smoked-green dark mode.
 */
export type Palette = {
  primary: string; primaryPressed: string; onPrimary: string; primarySoft: string
  secondary: string; deep: string; mint: string
  background: string; backgroundTint: string; surface: string; surface2: string; glass: string; glassBorder: string
  text: string; text2: string; text3: string; border: string; borderStrong: string
  success: string; successSoft: string; warning: string; warningSoft: string; danger: string; dangerSoft: string; info: string; infoSoft: string
  walnut: string; walnutSoft: string; overlay: string; shadow: string; tabBar: string; inputBg: string
}

export const light: Palette = {
  primary: '#287D56', primaryPressed: '#216344', onPrimary: '#FFFFFF', primarySoft: 'rgba(40,125,86,0.12)',
  secondary: '#12483C', deep: '#103D35', mint: '#DCEEE3',
  background: '#F4F6F8', backgroundTint: '#EAF3EE', surface: '#FFFFFF', surface2: '#F3F6F8',
  glass: 'rgba(255,255,255,0.86)', glassBorder: 'rgba(201,212,221,0.7)',
  text: '#243447', text2: '#64748B', text3: '#8A97A8', border: '#DCE3E9', borderStrong: '#C9D4DD',
  success: '#1E7A4C', successSoft: '#DCEEE3', warning: '#97601F', warningSoft: '#F8E8D2', danger: '#A63E48', dangerSoft: '#F7DFE1',
  info: '#315D91', infoSoft: '#DFEAF8', walnut: '#7A5A3A', walnutSoft: '#F1E8DC',
  overlay: 'rgba(16,32,40,0.45)', shadow: '#12483C', tabBar: 'rgba(255,255,255,0.96)', inputBg: '#FFFFFF',
}

export const dark: Palette = {
  primary: '#9AD4BC', primaryPressed: '#B5E2CF', onPrimary: '#10231C', primarySoft: 'rgba(154,212,188,0.14)',
  secondary: '#39745D', deep: '#30483F', mint: '#30483F',
  background: '#1C2523', backgroundTint: '#1F2A27', surface: '#22302B', surface2: '#283531',
  glass: 'rgba(34,48,43,0.92)', glassBorder: 'rgba(242,245,243,0.12)',
  text: '#F2F5F3', text2: '#C4D1CB', text3: '#93A39C', border: 'rgba(242,245,243,0.14)', borderStrong: 'rgba(242,245,243,0.22)',
  success: '#9AD4BC', successSoft: 'rgba(48,72,63,0.8)', warning: '#D8BEA2', warningSoft: 'rgba(73,64,57,0.8)', danger: '#F3A39A', dangerSoft: 'rgba(180,35,24,0.24)',
  info: '#9AD4BC', infoSoft: 'rgba(48,72,63,0.8)', walnut: '#D8BEA2', walnutSoft: 'rgba(73,64,57,0.8)',
  overlay: 'rgba(10,16,14,0.65)', shadow: '#000000', tabBar: 'rgba(28,37,35,0.98)', inputBg: '#283531',
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const
export const font = {
  xs: 12, sm: 13.5, md: 15, lg: 17, xl: 20, xxl: 24, title: 28,
  regular: '400' as const, medium: '500' as const, semibold: '600' as const, bold: '700' as const,
}
/** Minimum comfortable touch target. */
export const TOUCH = 44
