/*
 * Copies the web app's shared, framework-free pieces into the mobile app (read-only for the web app):
 *   - English and Telugu translations
 *   - the measurement and calculation utilities (one unit table for web, mobile and backend)
 *   - the offline copy of /meta option lists
 * and bundles the web advertisement templates into one offline HTML page for the ad WebView.
 * Generated files go to src/shared/generated (ignored by git). Run: npm run sync
 */
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobile = resolve(here, '..')
const web = resolve(mobile, '../frontend')
const out = join(mobile, 'src/shared/generated')
mkdirSync(join(out, 'locales'), { recursive: true })

if (!existsSync(join(web, 'node_modules'))) {
  console.error('frontend/node_modules is missing: run "npm install" in the frontend folder once, then "npm run sync" here.')
  process.exit(1)
}

copyFileSync(join(web, 'src/i18n/locales/en.json'), join(out, 'locales/en.json'))
copyFileSync(join(web, 'src/i18n/locales/te.json'), join(out, 'locales/te.json'))
copyFileSync(join(web, 'src/utils/measure.js'), join(out, 'measure.js'))
copyFileSync(join(web, 'src/utils/calc.js'), join(out, 'calc.js'))
copyFileSync(join(web, 'src/constants/metaFallback.json'), join(out, 'metaFallback.json'))

writeFileSync(join(out, 'measure.d.ts'), `export const FT_PER: Record<string, number>
export const LENGTH_UNITS: string[]
export const SQFT: Record<string, number>
export const AREA_UNITS: string[]
export function positive(v: unknown): number | null
export function convertLength(v: unknown, from: string, to: string): number | null
export function convertArea(v: unknown, from: string, to: string): number | null
export function roundInput(x: number | null | undefined, places?: number): string
export function plotArea(sides: { east: unknown; west: unknown; north: unknown; south: unknown }, unit?: string): {
  invalid: string[]
  result: null | { sqft: number; rect: boolean; estimated: boolean; lengthFt: number; widthFt: number; sides: Record<string, number> }
}
export function areaInAll(sqft: number): Record<string, number> | null
`)
writeFileSync(join(out, 'calc.d.ts'), `export const SQFT: Record<string, number>
export const AREA_UNITS: string[]
export const SQM_PER_ACRE: number
export function num(v: unknown): number | null
export function convert(area: unknown, from: string, to: string): number | null
export function allUnits(area: unknown, unit: string): Record<string, number> | null
export function floorList(text: unknown): number[]
export function dimsEstimate(d?: Record<string, unknown>): any
export function propertyCalc(category: string, v?: Record<string, any>): Record<string, any>
export function savedCalc(p: Record<string, any>): Record<string, any>
export function buyerCalc(r?: Record<string, any>): Record<string, any>
`)

// Advertisement engine: one self-contained page (scripts, styles and fonts inline)
// The poster code needs no UI icon font; Latin, Latin Extended (₹) and Telugu font subsets are enough.
const trimPlugin = {
  name: 'trim',
  setup(b) {
    b.onResolve({ filter: /^material-symbols\// }, (args) => ({ path: args.path, namespace: 'empty' }))
    b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: '', loader: 'css' }))
    b.onLoad({ filter: /@fontsource[\\/].*\.css$/ }, (args) => {
      const text = readFileSync(args.path, 'utf8')
      const kept = text.split(/(?=\/\*\s*[\w-]+-\d+-(?:normal|italic)\s*\*\/)/).filter((blk) => !/-(cyrillic|cyrillic-ext|vietnamese|greek|greek-ext)-\d+-/.test(blk.slice(0, 80)))
      return { contents: kept.join(''), loader: 'css', resolveDir: dirname(args.path) }
    })
  },
}
const result = await build({
  plugins: [trimPlugin],
  entryPoints: [join(here, 'ad-engine/entry.js')],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: ['chrome90', 'safari15'],
  outdir: join(here, 'ad-engine/out'),
  nodePaths: [join(web, 'node_modules')],
  loader: { '.woff2': 'dataurl', '.woff': 'empty', '.json': 'json' },
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' },
  legalComments: 'none',
  logLevel: 'warning',
})
const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text
// keep only woff2 sources (smaller); .woff fallbacks are not needed by Android WebView or WKWebView
const css = (result.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '').replace(/,\s*url\([^)]*\)\s*format\(["']woff["']\)/g, '')
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:;">
<style>${css}</style></head><body><script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
writeFileSync(join(out, 'adEngineHtml.ts'), `// Generated by scripts/sync-shared.mjs from frontend/src/studio. Do not edit.\nconst html: string = ${JSON.stringify(html)}\nexport default html\n`)
const kb = (n) => `${Math.round(n / 1024)} KB`
console.log(`Shared files synced. Ad engine: ${kb(html.length)} (from the web studio, ${readFileSync(join(web, 'src/studio/templates.js'), 'utf8').match(/T\('/g)?.length || 0} photo templates).`)
