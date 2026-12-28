import { PALETTE, SIZES } from './engine'
import { LAYOUTS } from './layouts'
import { PHOTO_FREE_LAYOUTS } from './photoFree'
import { PLOT_LAYOUTS } from './plotAds'

const ALL_LAYOUTS = { ...LAYOUTS, ...PHOTO_FREE_LAYOUTS, ...PLOT_LAYOUTS }

/**
 * Versioned template registry. Each entry names its archetype (composition) and the treatment of every section,
 * so the five templates of a category always differ in geometry, image framing, information arrangement and
 * decoration, not only in colour. Colour variations are listed per template.
 */
export const REGISTRY_VERSION = '1.0.0'

export const THEMES = {
  emerald: { bg: '#0D4A3E', dark: PALETTE.emerald, panel: PALETTE.forest, accent: PALETTE.gold, ink: PALETTE.emerald, inkSoft: '#46564F', paper: PALETTE.ivory },
  navy: { bg: '#123559', dark: PALETTE.navy, panel: '#173E66', accent: PALETTE.gold, ink: PALETTE.navy, inkSoft: '#4A5566', paper: '#F6F3EA' },
  charcoal: { bg: '#25303B', dark: PALETTE.charcoal, panel: '#2C3946', accent: PALETTE.champagne, ink: PALETTE.charcoal, inkSoft: '#4D5661', paper: '#F7F4EC' },
  forest: { bg: '#24624E', dark: '#0B3529', panel: PALETTE.forest, accent: PALETTE.champagne, ink: '#0B3529', inkSoft: '#46564F', paper: '#F5F2E6' },
  // image-free templates carry their own fixed palettes (see photoFree.js)
  executive: { bg: '#0B4F40', dark: '#062F27', panel: '#0B4F40', accent: '#C9A24B', ink: '#0B2F27', inkSoft: '#53665F', paper: '#FFFFFF' },
  ivory: { bg: '#F7F2E7', dark: '#1F2326', panel: '#F7F2E7', accent: '#B89656', ink: '#1F2326', inkSoft: '#6A6560', paper: '#F7F2E7' },
  blueprint: { bg: '#FFFFFF', dark: '#111111', panel: '#FFFFFF', accent: '#111111', ink: '#111111', inkSoft: '#444444', paper: '#FFFFFF' },
  corpplot: { bg: '#F7FAF8', dark: '#174C3C', panel: '#36745F', accent: '#36745F', ink: '#163A30', inkSoft: '#5C6F67', paper: '#F7FAF8' },
  plotmap: { bg: '#EEF6F1', dark: '#0F3D33', panel: '#2E7D57', accent: '#2E7D57', ink: '#163A30', inkSoft: '#5F716A', paper: '#FFFFFF' },
  teal: { bg: '#0E4F57', dark: '#0A3940', panel: '#2E8B57', accent: '#2E8B57', ink: '#10343A', inkSoft: '#557276', paper: '#FFFFFF' },
}
const PAPER_LAYOUTS = new Set(['framed', 'collage', 'windowed'])

const T = (id, name, category, layout, s, variants) => ({
  id, name, category, version: '1.0', layout, variants,
  sections: s, // heading, price, specs, footer treatments
  placeholders: ['company_logo', 'company_name', 'quotation', 'property_type', 'property_title', 'project_name', 'property_images', 'location', 'price', 'area', 'facing', 'floors', 'agent_name', 'agency_name', 'phone', 'whatsapp', 'cta', 'property_id'],
  image: layout === 'collage' ? { main: 1, secondary: 2 } : { main: 1, secondary: 0 },
  typography: { heading: 'Playfair Display', body: 'Montserrat', telugu: 'Noto Sans Telugu' },
  sizes: Object.keys(SIZES),
})

export const TEMPLATES = [
  T('OP01', 'Emerald Luxury', 'open_plot', 'arch', { heading: 'rule', price: 'serif-center', specs: 'columns', footer: 'centered' }, ['emerald', 'navy']),
  T('OP02', 'Premium Residential', 'open_plot', 'framed', { heading: 'caps', price: 'box', specs: 'list', footer: 'line' }, ['emerald', 'navy']),
  T('OP03', 'Modern Urban Plot', 'open_plot', 'diagonal', { heading: 'bar', price: 'tag', specs: 'tiles', footer: 'split' }, ['charcoal', 'navy']),
  T('OP04', 'Corporate Investment', 'open_plot', 'split', { heading: 'bar', price: 'seal', specs: 'list', footer: 'band' }, ['navy', 'charcoal']),
  T('OP05', 'Royal Golden Estate', 'open_plot', 'polaroid', { heading: 'ribbon', price: 'seal', specs: 'columns', footer: 'centered' }, ['emerald', 'forest']),

  T('AL01', 'Green Acres', 'agricultural_land', 'fullbleed', { heading: 'rule', price: 'pill', specs: 'tiles', footer: 'band' }, ['forest', 'emerald']),
  T('AL02', 'Premium Farmland', 'agricultural_land', 'windowed', { heading: 'caps', price: 'seal', specs: 'columns', footer: 'split' }, ['forest', 'emerald']),
  T('AL03', 'Nature Estate', 'agricultural_land', 'panorama', { heading: 'rule', price: 'serif-center', specs: 'tiles', footer: 'glass' }, ['forest', 'emerald']),
  T('AL04', 'Agricultural Investment', 'agricultural_land', 'stripe', { heading: 'none', price: 'bar', specs: 'list', footer: 'band' }, ['navy', 'emerald']),
  T('AL05', 'Heritage Land', 'agricultural_land', 'framed', { heading: 'ribbon', price: 'serif', specs: 'chips', footer: 'line' }, ['forest', 'charcoal']),

  T('AS01', 'Premium Residences', 'apartment', 'magazine', { heading: 'bar', price: 'serif', specs: 'list', footer: 'band' }, ['charcoal', 'navy']),
  T('AS02', 'Urban Lifestyle', 'apartment', 'collage', { heading: 'caps', price: 'bar', specs: 'chips', footer: 'band' }, ['navy', 'charcoal']),
  T('AS03', 'Luxury Living', 'apartment', 'backdrop', { heading: 'rule', price: 'pill', specs: 'chips', footer: 'glass' }, ['navy', 'emerald']),
  T('AS04', 'Modern Apartments', 'apartment', 'circle', { heading: 'bar', price: 'pill', specs: 'tiles', footer: 'glass' }, ['charcoal', 'navy']),
  T('AS05', 'Signature Homes', 'apartment', 'arch', { heading: 'ribbon', price: 'box', specs: 'columns', footer: 'centered' }, ['emerald', 'navy']),

  T('CB01', 'Corporate Excellence', 'commercial_building', 'split', { heading: 'caps', price: 'seal', specs: 'list', footer: 'split' }, ['navy', 'charcoal']),
  T('CB02', 'Business Landmark', 'commercial_building', 'backdrop', { heading: 'bar', price: 'bar', specs: 'tiles', footer: 'band' }, ['charcoal', 'navy']),
  T('CB03', 'Executive Spaces', 'commercial_building', 'stripe', { heading: 'none', price: 'tag', specs: 'chips', footer: 'split' }, ['charcoal', 'navy']),
  T('CB04', 'Commercial Investment', 'commercial_building', 'fullbleed', { heading: 'bar', price: 'bar', specs: 'columns', footer: 'centered' }, ['navy', 'emerald']),
  T('CB05', 'Premium Business Centre', 'commercial_building', 'windowed', { heading: 'rule', price: 'seal', specs: 'tiles', footer: 'line' }, ['navy', 'charcoal']),

  T('HV01', 'Royal Villa', 'house_villa', 'backdrop', { heading: 'ribbon', price: 'serif-center', specs: 'columns', footer: 'centered' }, ['emerald', 'navy']),
  T('HV02', 'Dream Residence', 'house_villa', 'collage', { heading: 'rule', price: 'bar', specs: 'tiles', footer: 'line' }, ['emerald', 'forest']),
  T('HV03', 'Contemporary Living', 'house_villa', 'diagonal', { heading: 'caps', price: 'tag', specs: 'chips', footer: 'glass' }, ['charcoal', 'navy']),
  T('HV04', 'Elegant Family Home', 'house_villa', 'circle', { heading: 'rule', price: 'serif', specs: 'list', footer: 'split' }, ['forest', 'emerald']),
  T('HV05', 'Signature Luxury', 'house_villa', 'magazine', { heading: 'ribbon', price: 'box', specs: 'chips', footer: 'band' }, ['navy', 'charcoal']),
]

/** Image-free designs for every category: no photo area at all; recommended when a property has no photographs. */
const PF = (id, name, layout, variant) => ({ ...T(id, name, 'all', layout, {}, [variant]), photoFree: true, image: { main: 0, secondary: 0 } })
export const PHOTO_FREE_TEMPLATES = [
  PF('PF01', 'Corporate Executive', 'executive', 'executive'),
  PF('PF02', 'Luxury Minimalist', 'minimal', 'ivory'),
  PF('PF03', 'Modern Property Showcase', 'showcase', 'teal'),
]

/** Plot diagram designs drawn from the stored boundary dimensions and road facings: open plots only. */
const DG = (id, name, layout, variant) => ({ ...PF(id, name, layout, variant), diagram: true, category: 'open_plot' })
export const DIAGRAM_TEMPLATES = [
  DG('DG01', 'Classic Plot Blueprint', 'blueprint', 'blueprint'),
  DG('DG02', 'Corporate Plot Blueprint', 'corpPlot', 'corpplot'),
  DG('DG03', 'Modern Property Map', 'plotMap', 'plotmap'),
]

export const templatesFor = (category) => [...TEMPLATES.filter((t) => t.category === category), ...DIAGRAM_TEMPLATES.filter((t) => t.category === category), ...PHOTO_FREE_TEMPLATES]

/**
 * Render a template onto a canvas at full resolution. imgs: decoded photographs (first = main), or [] when the
 * property has none. opts: { size, variant, crop }.
 */
export function renderPoster(canvas, tpl, data, imgs, { size = 'portrait', variant, crop } = {}) {
  const [W, H] = SIZES[size] || SIZES.portrait
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, W, H)
  ctx.imageSmoothingQuality = 'high'
  const base = THEMES[variant && tpl.variants.includes(variant) ? variant : tpl.variants[0]]
  const t = { ...base, priceInk: PAPER_LAYOUTS.has(tpl.layout) ? base.ink : PALETTE.champagne, footerInk: PAPER_LAYOUTS.has(tpl.layout) ? base.ink : undefined }
  ALL_LAYOUTS[tpl.layout](ctx, { ...data, quotation: data.quotation }, imgs, { W, H, t, s: { ...tpl.sections, crop } })
  return canvas
}
