import { Moon, Sun } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import AuthForm from '../components/common/AuthForm.jsx'
import Logo from '../components/common/Logo.jsx'
import { useThreadly } from '../context/threadly.js'
import { useTheme } from '../context/theme.js'

export default function AuthPage({ mode }) {
  const { currentUser, sessionLoading } = useThreadly()
  const { isDark, toggleTheme } = useTheme()
  const register = mode === 'register'
  if (currentUser) return <Navigate to="/" replace />
  return <main className="auth-layout">
    <div className="echo-banner auth-banner">
      <div className="echo-banner-copy">
        <p>Find your people.</p>
        <h2>Good conversations start here.</h2>
        <p>Discover Spaces for your interests and keep the conversation going.</p>
      </div>
    </div>
    <div className="auth-main">
      <header className="flex items-center justify-between">
        <Logo />
        <button type="button" className="icon-button" aria-label={'Switch to ' + (isDark ? 'light' : 'dark') + ' theme'} onClick={toggleTheme}>
          {isDark ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </header>
      <section className="auth-form-panel">
        <h1>{register ? 'Create your SocialEcho account' : 'Sign in to SocialEcho'}</h1>
        <p className="mb-6 text-muted">{register ? 'Create a profile to join Spaces and share posts.' : 'Welcome back. Pick up where you left off.'}</p>
        {sessionLoading ? <p role="status" className="text-sm text-muted">Loading account…</p>
          : <AuthForm key={mode} register={register} confirm />}
        <Link to={register ? '/login' : '/register'} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">
          {register ? 'Already have an account? Sign in' : 'Create an account'}
        </Link>
      </section>
    </div>
  </main>
}
