import { useState } from 'react'
import { Eye, EyeOff, Lock } from '../ui/icons'
import FormInput from './FormInput'
import { useTranslation } from 'react-i18next'

export default function PasswordInput(props) {
  const [show, setShow] = useState(false)
  const { t } = useTranslation()
  return (
    <FormInput type={show ? 'text' : 'password'} icon={Lock} autoComplete="current-password" {...props}
      suffix={<button type="button" className="icon-btn sm" onClick={() => setShow((s) => !s)} aria-label={show ? t('auth.hide_password') : t('auth.show_password')}>{show ? <EyeOff /> : <Eye />}</button>} />
  )
}

