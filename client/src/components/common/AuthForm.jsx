import { useState } from 'react'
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
      <label className="form-label">Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} className="form-control" minLength={register ? 8 : undefined} maxLength={72} required /></label>
      {confirm && register ? <label className="form-label">Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" className="form-control" minLength={8} maxLength={72} required /></label> : null}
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
