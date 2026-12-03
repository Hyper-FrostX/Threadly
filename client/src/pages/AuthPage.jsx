import { Link, Navigate } from 'react-router-dom'
import AuthForm from '../components/common/AuthForm.jsx'
import Logo from '../components/common/Logo.jsx'
import { useThreadly } from '../context/threadly.js'

export default function AuthPage({ mode }) {
  const { currentUser, sessionLoading } = useThreadly()
  const register = mode === 'register'
  if (currentUser) return <Navigate to="/" replace />
  return <main className="flex min-h-screen items-center justify-center px-4 py-10">
    <div className="w-full max-w-[440px]">
      <div className="mb-8 flex justify-center"><Logo /></div>
      <section className="rounded-3xl border border-line bg-surface p-5 shadow-lg sm:p-8">
        <h1 className="mb-6 text-2xl font-extrabold tracking-tight">{register ? 'Create your SocialEcho account' : 'Sign in to SocialEcho'}</h1>
        {sessionLoading ? <p role="status" className="text-sm text-muted">Loading account…</p>
          : <AuthForm key={mode} register={register} confirm />}
        <Link to={register ? '/login' : '/register'} className="mt-5 inline-block text-sm font-semibold text-primary hover:underline">
          {register ? 'Already have an account? Sign in' : 'Create an account'}
        </Link>
      </section>
    </div>
  </main>
}
