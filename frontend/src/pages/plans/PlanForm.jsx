import { useState } from 'react'
import { FileUp, Save, Send } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import { applyServerErrors } from '../../components/forms/serverErrors'
import { useToast } from '../../context/ToastContext'
import { api, upload } from '../../services/api'
import { bytes } from '../../utils/format'
import PlanFields, { planBody } from './PlanFields'
import { useTranslation } from 'react-i18next'

const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png']

export default function PlanForm() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm()

  const save = async (v, submit) => {
    setError('')
    if (file && !ACCEPT.includes(file.type)) { setError(t('plans.only_pdf_images')); return }
    if (submit && !file) { setError(t('errors.FILE_REQUIRED')); return }
    let plan
    try {
      plan = (await api.post('/plans', planBody(v))).plan
      if (file) {
        const fd = new FormData()
        fd.append('file', file)
        setProgress(0)
        await upload(`/plans/${plan.id}/versions`, fd, setProgress)
      }
      if (submit) await api.post(`/plans/${plan.id}/submit`, {})
      toast.success(submit ? t('plans.submitted') : t('plans.draft_saved'))
      navigate(`/plans/${plan.id}`)
    } catch (e) {
      setProgress(null)
      if (plan) { toast.error(t('plans.draft_created_but', { message: e.message })); navigate(`/plans/${plan.id}`); return }
      setError(applyServerErrors(e, setFieldError, ['title', 'category']) || '')
    }
  }
  return (
    <div>
      <PageHeader title={t('plans.upload_title')} crumbs={[{ label: t('nav.plans'), to: '/plans' }, { label: t('common.new') }]} />
      <form className="card" onSubmit={handleSubmit((v) => save(v, false))} noValidate>
        {error && <div style={{ padding: '16px 20px 0' }}><div className="alert alert-danger">{error}</div></div>}
        <div className="form-section"><h3>{t('plans.details')}</h3><p className="muted small">{t('plans.submit_scope')}</p><PlanFields register={register} errors={errors} /></div>
        <div className="form-section">
          <h3><FileUp />{t('plans.document')}</h3>
          <p className="muted small">{t('media.document_hint')}</p>
          <label className="dropzone" style={{ display: 'block' }}>
            <FileUp />
            <div style={{ fontWeight: 600 }}>{file ? file.name : t('plans.choose_document')}</div>
            <div className="small muted">{file ? bytes(file.size) : 'PDF · JPG · PNG'}</div>
            <input type="file" hidden accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          {progress !== null && <div className="progress" style={{ marginTop: 10 }}><div style={{ width: `${progress}%` }} /></div>}
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>{t('actions.cancel')}</button>
          <button className="btn btn-secondary" disabled={isSubmitting}><Save /> {t('plans.save_draft')}</button>
          <button type="button" className="btn btn-primary" disabled={isSubmitting} onClick={handleSubmit((v) => save(v, true))}>{isSubmitting ? <span className="spinner" /> : <Send />} {t('plans.submit')}</button>
        </div>
      </form>
    </div>
  )
}

