import { useState } from 'react'
import { BookOpenCheck, CheckCircle2, Download, FileSearch, History, Pencil, ShieldCheck, XCircle } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import Modal from '../../components/ui/Modal'
import { Link, useParams } from 'react-router-dom'
import DocumentPreview from '../../components/common/DocumentPreview'
import PageHeader from '../../components/common/PageHeader'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import StatusBadge from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api, downloadFile } from '../../services/api'
import { bytes, dateTime } from '../../utils/format'
import { useTranslation } from 'react-i18next'
import { byLabel } from '../../utils/notifications'

/** Approval (with catalogue metadata review) or later catalogue edits. Other agents only ever see these fields. */
function CatalogueModal({ submission, approving, onClose, onSaved }) {
  const { t } = useTranslation()
  const { options } = useMeta()
  const toast = useToast()
  const c = submission.catalogue
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { title: c.title, category: c.category, location: c.location || '', published: approving ? true : c.published, remarks: '' },
  })
  const save = async (v) => {
    const catalogue = { title: v.title.trim(), category: v.category, location: v.location.trim() || null, published: !!v.published }
    try {
      const d = approving
        ? await api.post(`/admin/plan-submissions/${submission.id}/approve`, { remarks: v.remarks.trim() || null, catalogue })
        : await api.patch(`/admin/plan-submissions/${submission.id}/catalogue`, catalogue)
      onSaved(d)
      toast.success(approving ? t('admin.act.decision_recorded') : t('admin.catalogue.saved'))
      onClose()
    } catch (e) { toast.error(e) }
  }
  return (
    <Modal open onClose={onClose} title={approving ? t('admin.act.approve_plan') : t('admin.catalogue.edit')}
      footer={<><button className="btn btn-ghost" onClick={onClose}>{t('actions.cancel')}</button><button className="btn btn-primary" form="catalogue-form" disabled={isSubmitting}>{isSubmitting && <span className="spinner" />}{approving ? t('admin.act.approve') : t('actions.save')}</button></>}>
      <form id="catalogue-form" className="stack" onSubmit={handleSubmit(save)} noValidate>
        {approving && <p className="small muted">{t('admin.act.approve_plan_msg')}</p>}
        {approving && <FormInput label={t('admin.act.review_remarks_optional')} {...register('remarks')} />}
        <div className="section-title"><BookOpenCheck />{t('admin.catalogue.title')}</div>
        <p className="xs muted">{t('admin.catalogue.hint')}</p>
        <FormInput label={t('fields.title')} required error={errors.title?.message} {...register('title', { required: t('validation.required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } })} />
        <SelectInput label={t('fields.category')} placeholder={null} options={options('plan_categories')} {...register('category')} />
        <FormInput label={t('admin.catalogue.general_location')} hint={t('admin.catalogue.location_hint')} {...register('location')} />
        <label className="checkbox"><input type="checkbox" {...register('published')} /><span className="small">{t('admin.catalogue.publish')}</span></label>
      </form>
    </Modal>
  )
}

export default function PlanApprovalDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const toast = useToast()
  const { label } = useMeta()
  const [action, setAction] = useState(null)
  const [catalogue, setCatalogue] = useState(null)
  const { data, error, loading, reload, setData } = useFetch(() => api.get(`/admin/plan-submissions/${id}`), [id])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const s = data.submission
  const open = ['in_process', 'under_review'].includes(s.status)
  const ACTIONS = {
    review: { title: t('admin.act.review_title'), label: t('admin.act.mark_review'), reason: true, optional: true, reasonLabel: t('admin.act.review_remarks_optional'), run: (r) => api.post(`/admin/plan-submissions/${id}/review`, { remarks: r || null }) },
    reject: { title: t('admin.act.reject_plan'), label: t('admin.act.reject'), danger: true, reason: true, reasonLabel: t('plans.rejection_reason'), message: t('admin.act.reject_plan_msg'), run: (r) => api.post(`/admin/plan-submissions/${id}/reject`, { reason: r }) },
  }
  const cfg = action && ACTIONS[action]
  return (
    <div className="stack lg">
      <PageHeader title={s.title} crumbs={[{ label: t('nav.plan_approvals'), to: '/admin/plan-approvals' }, { label: `${s.plan_ref} ${t('plans.version_short', { version: s.version })}` }]}
        actions={<>
          <button className="btn btn-secondary" onClick={() => downloadFile(`${s.file_url}?download=true`, s.filename).catch(toast.error)}><Download /> {t('actions.download')}</button>
          {s.status === 'in_process' && <button className="btn btn-secondary" onClick={() => setAction('review')}><FileSearch /> {t('admin.act.mark_review')}</button>}
          {open && <button className="btn btn-danger-outline" onClick={() => setAction('reject')}><XCircle /> {t('admin.act.reject')}</button>}
          {open && <button className="btn btn-primary" onClick={() => setCatalogue('approve')}><CheckCircle2 /> {t('admin.act.approve')}</button>}
        </>} />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(280px, 1fr)' }}>
        <div className="card card-pad"><DocumentPreview url={s.file_url} contentType={s.content_type} title={s.filename} /></div>
        <div className="stack">
          <div className="card card-pad stack">
            <div className="row wrap"><StatusBadge status={s.status} /><span className="badge badge-muted plain">{t('plans.version_short', { version: s.version })}</span>{s.is_resubmission && <span className="badge badge-warning plain">{t('status.resubmission')}</span>}</div>
            <dl className="dl" style={{ gridTemplateColumns: '1fr' }}>
              <div><dt>{t('fields.category')}</dt><dd>{label('plan_categories', s.category)}</dd></div>
              <div><dt>{t('entities.agent')}</dt><dd>{s.agent_name} <span className="mono muted small">({s.agent_ref})</span></dd></div>
              <div><dt>{t('fields.location')}</dt><dd>{s.location || '—'}</dd></div>
              <div><dt>{t('fields.submitted')}</dt><dd>{dateTime(s.submitted_at)}</dd></div>
              <div><dt>{t('plans.document')}</dt><dd className="small">{s.filename} · {bytes(s.size)}</dd></div>
              {s.description && <div><dt>{t('fields.description')}</dt><dd className="pre-wrap small">{s.description}</dd></div>}
              {s.submission_remarks && <div><dt>{t('fields.submission_remarks')}</dt><dd className="pre-wrap small">{s.submission_remarks}</dd></div>}
              {s.review_remarks && <div><dt>{t('admin.review_remarks')}</dt><dd className="pre-wrap small">{s.review_remarks}</dd></div>}
            </dl>
            <div className="notice-strip"><ShieldCheck />{t('admin.immutable_copy')}</div>
          </div>
          {s.status === 'approved' && (
            <div className="card card-pad stack">
              <div className="row between"><span className="section-title"><BookOpenCheck />{t('admin.catalogue.title')}</span><button className="btn btn-secondary btn-sm" onClick={() => setCatalogue('edit')}><Pencil /> {t('actions.edit')}</button></div>
              <dl className="dl" style={{ gridTemplateColumns: '1fr' }}>
                <div><dt>{t('fields.status')}</dt><dd>{s.catalogue.published ? <span className="badge badge-success plain">{t('admin.catalogue.published')}</span> : <span className="badge badge-muted plain">{t('admin.catalogue.hidden')}</span>}</dd></div>
                <div><dt>{t('fields.title')}</dt><dd>{s.catalogue.title}</dd></div>
                <div><dt>{t('fields.category')}</dt><dd>{label('plan_categories', s.catalogue.category)}</dd></div>
                <div><dt>{t('admin.catalogue.general_location')}</dt><dd>{s.catalogue.location || '—'}</dd></div>
              </dl>
            </div>
          )}
          {data.versions.length > 1 && (
            <div className="card">
              <div className="card-header"><span className="section-title">{t('admin.all_versions')}</span></div>
              {data.versions.map((v) => (
                <Link key={v.id} to={`/admin/plan-approvals/${v.id}`} className="list-row">
                  <div className="grow small"><strong>{t('plans.version_short', { version: v.version })}</strong> · {dateTime(v.submitted_at)}{v.review_remarks && <div className="xs muted truncate">{v.review_remarks}</div>}</div>
                  <StatusBadge status={v.status} />
                </Link>
              ))}
            </div>
          )}
          <div className="card">
            <div className="card-header"><span className="section-title"><History />{t('admin.review_history')}</span></div>
            <div className="card-body"><div className="timeline">
              {data.history.map((h, i) => (
                <div key={i} className="timeline-item">
                  <div className="row between wrap"><strong className="small">{t(`history_actions.${h.action}`, { defaultValue: h.action })}</strong><span className="xs muted">{dateTime(h.created_at)}</span></div>
                  <div className="xs muted">{byLabel(h.by)}</div>
                  {h.remarks && <div className="small muted pre-wrap">{h.remarks}</div>}
                </div>
              ))}
            </div></div>
          </div>
        </div>
      </div>
      <style>{`@media (max-width: 1000px){ .stack > .grid[style] { grid-template-columns: 1fr !important; } }`}</style>
      {catalogue && <CatalogueModal submission={s} approving={catalogue === 'approve'} onClose={() => setCatalogue(null)} onSaved={setData} />}
      {cfg && <ConfirmDialog open title={cfg.title} confirmLabel={cfg.label} danger={cfg.danger} message={cfg.message || t('admin.act.confirm')} requireReason={cfg.reason}
        reasonOptional={cfg.optional} reasonLabel={cfg.reasonLabel} onClose={() => setAction(null)} onConfirm={async (r) => { setData(await cfg.run(r)); toast.success(t('admin.act.decision_recorded')) }} />}
    </div>
  )
}
