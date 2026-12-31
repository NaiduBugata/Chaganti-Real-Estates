import { useMemo, useState } from 'react'
import { Bell, Blueprint, CaretDown, HelpCircle, KeyRound, LockKeyhole, Rocket, Share2, Store, Users } from '../../components/ui/icons'
import { useTranslation } from 'react-i18next'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import EmptyState from '../../components/ui/EmptyState'
import { useAppTour } from '../../components/tour/AppTour'

/** Help centre: categories of real topics with expandable answers, searchable. Contact goes through the administrator only. */
const TOPICS = [
  { key: 'start', icon: Rocket, mod: 'dashboard', items: ['workspace', 'first_steps'] },
  { key: 'sellers', icon: Store, mod: 'sellers', items: ['add', 'calculations', 'media'] },
  { key: 'buyers', icon: Users, mod: 'buyers', items: ['add', 'matching'] },
  { key: 'plans', icon: Blueprint, mod: 'plans', items: ['submit', 'meaning'] },
  { key: 'sharing', icon: Share2, mod: 'share', items: ['whatsapp', 'privacy', 'calling'] },
  { key: 'followups', icon: Bell, mod: 'followups', items: ['create', 'desktop', 'missing'] },
  { key: 'privacy', icon: LockKeyhole, mod: 'profile', items: ['who_sees', 'admin'] },
  { key: 'account', icon: KeyRound, mod: 'alerts', items: ['password', 'identity'] },
]

export default function Help() {
  const { t } = useTranslation()
  const tour = useAppTour()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const term = q.trim().toLowerCase()
  const visible = useMemo(() => TOPICS
    .filter((c) => !cat || c.key === cat)
    .map((c) => ({ ...c, items: c.items.filter((i) => !term || `${t(`help.topics.${c.key}.items.${i}.q`)} ${t(`help.topics.${c.key}.items.${i}.a`)} ${t(`help.topics.${c.key}.title`)}`.toLowerCase().includes(term)) }))
    .filter((c) => c.items.length), [cat, term, t])
  return (
    <div className="stack lg">
      <PageHeader title={t('nav.help')} />
      <div className="help-hero mod-dashboard">
        <div className="row" style={{ gap: 12 }}>
          <span className="section-ico" style={{ width: 40, height: 40 }}><HelpCircle weight="duotone" size={24} /></span>
          <div><h2 style={{ fontSize: '1.15rem' }}>{t('help.center_title')}</h2><p className="small muted">{t('help.description')}</p></div>
        </div>
        <SearchBar value={q} onChange={setQ} placeholder={t('help.search_placeholder')} />
        <div className="tour-start">
          <div><strong>{t('tour.start')}</strong><p className="xs muted">{t('tour.start_hint')}</p></div>
          <button type="button" className="btn btn-primary btn-sm" onClick={tour.start}><Rocket size={18} />{t('tour.start')}</button>
        </div>
      </div>
      <div className="help-cats">
        {TOPICS.map((c) => (
          <button type="button" key={c.key} className={`help-cat mod-${c.mod} ${cat === c.key ? 'active' : ''}`} onClick={() => setCat(cat === c.key ? '' : c.key)} aria-pressed={cat === c.key}>
            <span className="section-ico"><c.icon weight="duotone" /></span>
            <span><strong className="small" style={{ display: 'block' }}>{t(`help.topics.${c.key}.title`)}</strong><span className="xs muted">{t('help.articles', { count: c.items.length })}</span></span>
          </button>
        ))}
      </div>
      {visible.length === 0 ? <div className="card"><EmptyState icon={HelpCircle} title={t('help.no_results')} message={t('states.try_different')} /></div> : visible.map((c) => (
        <section key={c.key} className={`card mod-${c.mod}`}>
          <div className="card-header"><span className="section-title"><span className="section-ico"><c.icon weight="duotone" /></span>{t(`help.topics.${c.key}.title`)}</span></div>
          <div className="faq" style={{ borderTop: 0 }}>
            {c.items.map((i) => (
              <details key={i} open={!!term}>
                <summary><c.icon size={18} style={{ color: 'var(--mod)' }} />{t(`help.topics.${c.key}.items.${i}.q`)}<CaretDown className="caret" /></summary>
                <div>{t(`help.topics.${c.key}.items.${i}.a`)}</div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
