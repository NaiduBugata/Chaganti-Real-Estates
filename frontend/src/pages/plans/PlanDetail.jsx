import { useEffect, useState } from 'react'
import { Download, Eye, FileText, History, Pencil, Send, Share2, ShieldCheck, Trash2, Upload } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import DocumentPreview from '../../components/common/DocumentPreview'
import FileUploader from '../../components/common/FileUploader'
import PageHeader from '../../components/common/PageHeader'
import ShareModal from '../../components/common/ShareModal'
import { applyServerErrors } from '../../components/forms/serverErrors'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import StatusBadge from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api, apiBase, downloadFile, upload } from '../../services/api'
import { bytes, dateTime } from '../../utils/format'
import PlanFields, { planBody } from './PlanFields'
import { useTranslation } from 'react-i18next'

const STEPS = ['draft', 'in_process', 'under_review', 'decision']

function Workflow({ status }) {
  const { t } = useTranslation()
  const idx = status === 'approved' || status === 'rejected' ? 3 : status === 'resubmission' ? 0 : STEPS.indexOf(status)
  const labels = [t('status.draft'), t('status.in_process'), t('status.under_review'), status === 'rejected' ? t('status.rejected') : t('status.approved')]
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {labels.map((l, i) => (
        <span key={l} className="row" style={{ gap: 6 }}>
          <span className={`badge ${i < idx ? 'badge-success' : i === idx ? (status === 'rejected' && i === 3 ? 'badge-danger' : 'badge-primary') : 'badge-muted'} plain`}>{i + 1}. {l}</span>
          {i < labels.length - 1 && <span className="muted">→</span>}
        </span>
      ))}
      {status === 'resubmission' && <span className="badge badge-warning plain">{t('plans.resubmission_draft')}</span>}
    </div>
  )
}

function EditModal({ open, onClose, plan, remarks, onSaved }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [error, setError] = useState('')
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors, isSubmitting } } = useForm()
  useEffect(() => { if (open) reset({ title: plan.title, category: plan.category, location: plan.location || '', description: plan.description || '', property_id: plan.property_id || '', submission_remarks: remarks || '' }) }, [open, plan, remarks, reset])
  const submit = async (v) => {
    try { await api.patch(`/plans/${plan.id}`, planBody(v)); toast.success(t('plans.updated')); onSaved(); onClose() } catch (e) { setError(applyServerErrors(e, setFieldError) || '') }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('plans.edit_details')} size="lg" footer={<>
      <button className="btn btn-secondary" onClick={onClose}>{t('actions.cancel')}</button>
      <button className="btn btn-primary" onClick={handleSubmit(submit)} disabled={isSubmitting}>{t('actions.save')}</button>
    </>}>
      {error && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{error}</div>}
      <PlanFields register={register} errors={errors} />
    </Modal>
  )
}

export default function PlanDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { label } = useMeta()
  const [preview, setPreview] = useState(null)
  const [edit, setEdit] = useState(false)
  const [del, setDel] = useState(false)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [share, setShare] = useState(null)
  const { data, error, loading, reload } = useFetch(() => api.get(`/plans/${id}`), [id])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const { plan, versions, history } = data
  const current = versions.find((v) => v.version === plan.current_version)
  const editable = ['draft', 'resubmission'].includes(plan.status)
  const inReview = ['in_process', 'under_review'].includes(plan.status)
  const neverSubmitted = versions.every((v) => !v.locked)
  const approvedV = versions.find((v) => v.version === plan.approved_version)
  const fileUrl = (v, inline = true) => `${apiBase}/plans/${id}/download?version=${v.version}${inline ? '&inline=true' : ''}`
  const uploadFn = (file, onProgress) => { const fd = new FormData(); fd.append('file', file); return upload(`/plans/${id}/versions`, fd, onProgress) }

  return (
    <div className="stack lg">
      <PageHeader title={plan.title} crumbs={[{ label: t('nav.plans'), to: '/plans' }, { label: plan.plan_ref }]}
        actions={<>
          {approvedV && <button className="btn btn-secondary" onClick={() => downloadFile(fileUrl(approvedV, false), approvedV.filename).catch(toast.error)}><Download /> {t('plans.download_approved')}</button>}
          {approvedV && <button className="btn btn-secondary" onClick={() => setShare({ plan, version: approvedV })}><Share2 /> {t('actions.share')}</button>}
          {editable && <button className="btn btn-secondary" onClick={() => setEdit(true)}><Pencil /> {t('actions.edit')}</button>}
          {editable && <button className="btn btn-primary" onClick={() => setSubmitOpen(true)} disabled={!current?.has_file}><Send /> {plan.status === 'resubmission' ? t('plans.resubmit') : t('plans.submit')}</button>}
          {neverSubmitted && <button className="btn btn-danger-outline" onClick={() => setDel(true)}><Trash2 /> {t('plans.delete_draft')}</button>}
        </>} />
      <div className="card card-pad stack">
        <div className="row wrap between"><Workflow status={plan.status} /><StatusBadge status={plan.status} /></div>
        <dl className="dl">
          <div><dt>{t('fields.category')}</dt><dd>{label('plan_categories', plan.category)}</dd></div>
          <div><dt>{t('fields.location')}</dt><dd>{plan.location || '—'}</dd></div>
          <div><dt>{t('plans.current_version')}</dt><dd>{t('plans.version_short', { version: plan.current_version })}</dd></div>
          <div><dt>{t('plans.approved_version')}</dt><dd>{plan.approved_version ? t('plans.version_short', { version: plan.approved_version }) : '—'}</dd></div>
          <div><dt>{t('fields.property_reference_short')}</dt><dd>{plan.property_title || '—'}</dd></div>
          <div><dt>{t('fields.created')}</dt><dd>{dateTime(plan.created_at)}</dd></div>
          {plan.description && <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.description')}</dt><dd className="pre-wrap">{plan.description}</dd></div>}
        </dl>
        {plan.status === 'rejected' && current?.review_remarks && <div className="alert alert-danger"><FileText /><div className="alert-body"><strong>{t('plans.rejection_reason')}</strong><div className="pre-wrap">{current.review_remarks}</div><div className="small muted" style={{ marginTop: 4 }}>{t('plans.rejection_hint')}</div></div></div>}
        <div className="notice-strip"><ShieldCheck />{t('plans.internal_notice_short')}</div>
      </div>

      {!inReview && (
        <div className="card">
          <div className="card-header"><span className="section-title"><Upload />{editable && current && !current.locked ? (current.has_file ? t('plans.replace_draft_doc') : t('plans.upload_document')) : t('plans.upload_new_version')}</span></div>
          <div className="card-body">
            <FileUploader accept="application/pdf,image/jpeg,image/png" multiple={false} maxFiles={1} maxSizeMB={25} compress={false} uploadFn={uploadFn}
              onUploaded={() => { toast.success(t('plans.document_uploaded')); reload(true) }}
              label={editable && current && !current.locked ? t('plans.drop_document') : t('plans.create_version', { version: plan.current_version + 1 })}
              hint={plan.status === 'approved' ? t('plans.approved_unchanged') : t('media.document_hint')} />
          </div>
        </div>
      )}
      {inReview && <div className="alert alert-info"><History /><span className="alert-body">{t('plans.with_admin')}</span></div>}

      <div className="card">
        <div className="card-header"><span className="section-title"><FileText />{t('plans.versions')}</span></div>
        {versions.map((v) => (
          <div key={v.id} className="list-row" style={{ alignItems: 'flex-start' }}>
            <div className="list-icon"><FileText /></div>
            <div className="grow">
              <div className="row wrap" style={{ gap: 8 }}><strong>{t('plans.version_n', { version: v.version })}</strong><StatusBadge status={v.status} />{v.locked && <span className="badge badge-muted plain">{t('plans.locked')}</span>}</div>
              <div className="small muted">{v.has_file ? `${v.filename} · ${bytes(v.size)}` : t('documents.none_attached')}</div>
              {v.submitted_at && <div className="xs muted">{t('plans.submitted_at', { date: dateTime(v.submitted_at) })}{v.reviewed_at ? ` · ${t('plans.reviewed_at', { date: dateTime(v.reviewed_at) })}` : ''}</div>}
              {v.submission_remarks && <div className="xs">{t('plans.remarks_line', { text: v.submission_remarks })}</div>}
              {v.review_remarks && <div className="xs">{t('plans.review_line', { text: v.review_remarks })}</div>}
            </div>
            {v.has_file && <div className="actions">
              <button className="icon-btn sm" title={t('documents.preview')} aria-label={t('documents.preview')} onClick={() => setPreview(v)}><Eye /></button>
              <button className="icon-btn sm" title={t('actions.download')} aria-label={t('actions.download')} onClick={() => downloadFile(fileUrl(v, false), v.filename).catch(toast.error)}><Download /></button>
            </div>}
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-header"><span className="section-title"><History />{t('plans.history')}</span></div>
        <div className="card-body">
          {history.length === 0 ? <p className="small muted">{t('plans.not_submitted')}</p> : (
            <div className="timeline">
              {history.map((h, i) => (
                <div key={i} className="timeline-item">
                  <div className="row between wrap"><span className="row"><strong className="small">{t(`history_actions.${h.action}`, { defaultValue: h.action })}</strong><span className="xs muted">{t('plans.version_short', { version: h.version })}</span></span><span className="xs muted">{dateTime(h.created_at)}</span></div>
                  {h.remarks && <div className="small muted pre-wrap">{h.remarks}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview ? `${plan.title} — ${t('plans.version_short', { version: preview.version })}` : ''} size="xl">
        {preview && <DocumentPreview url={fileUrl(preview)} contentType={preview.content_type} title={preview.filename} />}
      </Modal>
      {editable && <EditModal open={edit} onClose={() => setEdit(false)} plan={plan} remarks={current?.submission_remarks} onSaved={() => reload(true)} />}
      <ConfirmDialog open={submitOpen} title={t('plans.submit')} confirmLabel={t('actions.submit')} requireReason reasonOptional reasonLabel={t('plans.remarks_optional')}
        message={t('plans.submit_confirm', { version: plan.current_version, file: current?.filename || '' })}
        onClose={() => setSubmitOpen(false)} onConfirm={async (remarks) => { await api.post(`/plans/${id}/submit`, { submission_remarks: remarks || null }); toast.success(t('plans.submitted')); reload(true) }} />
      <ConfirmDialog open={del} danger title={t('plans.delete_draft')} confirmLabel={t('actions.delete')} message={t('plans.delete_draft_confirm')} onClose={() => setDel(false)}
        onConfirm={async () => { await api.del(`/plans/${id}`); toast.success(t('plans.draft_deleted')); navigate('/plans', { replace: true }) }} />
      <ShareModal open={!!share} onClose={() => setShare(null)} kind="plan" data={share} title={t('plans.share_title')} fileUrl={approvedV ? fileUrl(approvedV, false) : null} fileName={approvedV?.filename} />
    </div>
  )
}
