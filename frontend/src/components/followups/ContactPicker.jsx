import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Close, PhoneOff, Search, UserRound, Users } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import Modal from '../ui/Modal'
import { api } from '../../services/api'
import useDebounce from '../../hooks/useDebounce'
import { displayPhone } from '../../utils/phone'

/**
 * Select Contact: a field that opens a search window over the agent's own buyers or sellers (by name in any script,
 * full or partial mobile number, or reference ID). Pages load as the list is scrolled, so every record is reachable.
 */
export default function ContactPicker({ type, value, onChange, error, required, disabled }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <div className="field">
      <label className="label">{t('contact.select')}{required && <span className="req">*</span>}</label>
      <button type="button" className={`contact-field ${error ? 'invalid' : ''} ${value ? 'filled' : ''}`} onClick={() => setOpen(true)} disabled={disabled || !type} aria-invalid={!!error} aria-haspopup="dialog">
        {value ? (
          <span className="contact-field-main">
            <span className="type-customer-name truncate">{value.name}</span>
            <span className="xs muted num">{value.mobile ? displayPhone(value.mobile) : t('call_now.unavailable')}{value.ref ? ` · ${value.ref}` : ''}</span>
          </span>
        ) : <span className="muted">{type ? t('contact.select_placeholder', { type: t(`contact.types.${type}`) }) : t('contact.choose_type_first')}</span>}
        <ChevronRight size={18} />
      </button>
      {error && <span className="field-error">{error}</span>}
      {open && <ContactSearch type={type} value={value} onClose={() => setOpen(false)} onPick={(c) => { onChange(c); setOpen(false) }} onClear={() => { onChange(null); setOpen(false) }} />}
    </div>
  )
}

function ContactSearch({ type, value, onClose, onPick, onClear }) {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const dq = useDebounce(q, 250)
  const [state, setState] = useState({ items: [], page: 0, more: false, loading: true, error: null })
  const listRef = useRef(null)

  const load = async (page, reset) => {
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const d = await api.get('/follow-ups/related-search', { type, q: dq.trim() || undefined, page, page_size: 20 })
      setState((s) => ({ items: reset ? d.items : [...s.items, ...d.items], page, more: d.has_more, loading: false, error: null }))
    } catch (e) { setState((s) => ({ ...s, loading: false, error: e })) }
  }
  useEffect(() => { load(1, true); if (listRef.current) listRef.current.scrollTop = 0 }, [type, dq]) // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = (e) => {
    const el = e.currentTarget
    if (state.more && !state.loading && el.scrollTop + el.clientHeight > el.scrollHeight - 80) load(state.page + 1, false)
  }
  const Icon = type === 'buyer' ? Users : UserRound
  return (
    <Modal open onClose={onClose} title={t('contact.select_title', { type: t(`contact.types.${type}`) })} footer={<>
      {value && <button type="button" className="btn btn-secondary" onClick={onClear}><Close /> {t('contact.clear')}</button>}
      <span className="grow" />
      <button type="button" className="btn btn-secondary" onClick={onClose}>{t('actions.close')}</button>
    </>}>
      <div className="contact-search">
        <div className="input-group"><Search />
          <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('contact.search')} aria-label={t('contact.search')} />
        </div>
        <div className="contact-list" ref={listRef} onScroll={onScroll} role="listbox" aria-label={t('contact.select')}>
          {state.error ? (
            <div className="contact-state"><span className="field-error">{t('contact.load_failed')}</span><button type="button" className="btn btn-secondary btn-sm" onClick={() => load(1, true)}>{t('actions.retry')}</button></div>
          ) : state.items.length === 0 && state.loading ? (
            <div className="contact-state"><span className="spinner" /> {t('contact.loading')}</div>
          ) : state.items.length === 0 ? (
            <div className="contact-state"><Icon size={20} /><span>{dq.trim() ? t('contact.no_results') : t('contact.none', { type: t(`contact.types.${type}`) })}</span></div>
          ) : state.items.map((c) => (
            <button type="button" key={c.id} role="option" aria-selected={value?.id === c.id} className={`contact-option ${value?.id === c.id ? 'selected' : ''}`} onClick={() => onPick(c)}>
              <span className={`${type === 'buyer' ? 'brown' : 'green'}-icon-box contact-ico`}><Icon size={18} /></span>
              <span className="contact-field-main">
                <span className="type-customer-name truncate">{c.name}</span>
                <span className="xs muted num">{c.mobile ? displayPhone(c.mobile) : t('call_now.unavailable')}{c.ref ? ` · ${c.ref}` : ''}</span>
              </span>
              {!c.callable && <span className="call-unavailable xs" title={t('call_now.unavailable')}><PhoneOff size={16} /></span>}
            </button>
          ))}
          {state.items.length > 0 && state.loading && <div className="contact-state"><span className="spinner" /></div>}
        </div>
      </div>
    </Modal>
  )
}
