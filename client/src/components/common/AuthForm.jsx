import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'
import { useThreadly } from '../../context/threadly.js'

export default function AuthForm({ register, switchMode, confirm, onPending }) {
  const { authenticate } = useThreadly()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (confirm && register && fields.password !== fields.confirmPassword) {
      setError('Your passwords do not match.')
      return
    }
    delete fields.confirmPassword
    setPending(true)
    onPending?.(true)
    setError('')
    try {
      await authenticate(register ? 'register' : 'login', fields)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
      onPending?.(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      {register ? <>
        {confirm ? <label className="form-label">Display name<input name="displayName" autoComplete="name" className="form-control" maxLength={80} required /></label> : null}
        <label className="form-label">Username<input name="username" autoComplete="username" className="form-control" pattern="[A-Za-z0-9_]{3,32}" maxLength={32} required /></label>
        <label className="form-label">Email<input name="email" type="email" autoComplete="email" className="form-control" maxLength={254} required /></label>
      </> : <label className="form-label">Email or username<input name="identity" autoComplete="username" className="form-control" maxLength={254} required /></label>}
      <PasswordField label="Password" name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} />
      {confirm && register ? <PasswordField label="Confirm password" name="confirmPassword" autoComplete="new-password" minLength={8} /> : null}
      {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {switchMode ? <button type="button" className="text-sm font-semibold text-primary" disabled={pending} onClick={switchMode}>
          {register ? 'Already have an account? Sign in' : 'Create an account'}
        </button> : null}
        <button type="submit" className="button-primary ml-auto" disabled={pending}>{pending ? 'Please wait…' : register ? 'Register' : 'Sign in'}</button>
      </div>
    </form>
  )
}

function PasswordField({ label, name, autoComplete, minLength }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return <div>
    <label className="form-label" htmlFor={id}>{label}</label>
    <div className="password-field">
      <input id={id} name={name} type={visible ? 'text' : 'password'} autoComplete={autoComplete} className="form-control" minLength={minLength} maxLength={72} required />
      <button type="button" className="icon-button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide ' + label.toLowerCase() : 'Show ' + label.toLowerCase()}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  </div>
}
