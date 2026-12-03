import { Bell, Menu, MessageCircle, Moon, Plus, Search, Sun } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useTheme } from '../../context/theme.js'
import { useThreadly } from '../../context/threadly.js'
import Dropdown from '../common/Dropdown.jsx'
import Logo from '../common/Logo.jsx'
import Avatar from '../common/Avatar.jsx'

export default function Header({ onMenuClick }) {
  const [query, setQuery] = useState('')
  const { isDark, toggleTheme } = useTheme()
  const { currentUser, sessionLoading, showComposer, requireSignIn, signOut, unread } = useThreadly()
  const navigate = useNavigate()

  function submitSearch(event) {
    event.preventDefault()
    navigate(`/explore?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-1 px-2 sm:gap-3 sm:px-6 lg:px-8">
        <button
          type="button"
          className="icon-button max-[350px]:w-8 lg:hidden"
          aria-label="Open navigation"
          onClick={onMenuClick}
        >
          <Menu size={20} />
        </button>
        <div className="shrink-0 lg:hidden">
          <Logo hideTagline />
        </div>
        <div className="hidden shrink-0 lg:block">
          <Logo />
        </div>
        <form
          className="ml-auto hidden w-full max-w-[500px] flex-1 items-center gap-2 rounded-2xl border border-line bg-background px-3 transition focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10 sm:flex lg:mx-auto"
          onSubmit={submitSearch}
          role="search"
        >
          <Search size={17} className="shrink-0 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search SocialEcho"
            aria-label="Search SocialEcho"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </form>
        <div className="ml-auto flex items-center gap-0.5 sm:ml-0 sm:gap-2">
          <button
            type="button"
            onClick={() => showComposer()}
            disabled={sessionLoading}
            aria-label="Create post"
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-2.5 text-sm font-semibold text-white shadow-sm shadow-primary/20 transition hover:bg-primary-dark sm:h-10 sm:px-3.5"
          >
            <Plus size={17} />
            <span className="hidden sm:inline">Create post</span>
          </button>
          <button
            type="button"
            className="icon-button max-[350px]:w-8"
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            onClick={toggleTheme}
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {currentUser ? (
          <>
            <InboxLink to="/messages" label="Messages" count={unread.messages} icon={MessageCircle} className="hidden lg:inline-flex" />
            <InboxLink to="/notifications" label="Notifications" count={unread.notifications} icon={Bell} />
            <Dropdown
              width="w-52"
              trigger={<button type="button" className="flex h-9 w-9 items-center justify-center rounded-full" aria-label="Open profile menu"><Avatar name={currentUser.displayName} source={currentUser.avatar} /></button>}
            >
              <div className="border-b border-line px-4 py-3">
                <p className="truncate text-sm font-bold">{currentUser.displayName}</p>
                <p className="mt-0.5 truncate text-xs text-muted">@{currentUser.username}</p>
              </div>
              <Link to="/profile" className="block px-4 py-2.5 text-sm hover:bg-background">Your profile</Link>
              <Link to="/saved" className="block px-4 py-2.5 text-sm hover:bg-background">Saved posts</Link>
              <Link to="/communities" className="block px-4 py-2.5 text-sm hover:bg-background">Spaces</Link>
              <button type="button" className="block w-full border-t border-line px-4 py-2.5 text-left text-sm hover:bg-background" onClick={signOut}>Sign out</button>
            </Dropdown>
          </>
          ) : <>
            <button type="button" className="button-secondary whitespace-nowrap px-2 sm:px-3" disabled={sessionLoading} onClick={requireSignIn}>Sign in</button>
            <Link to="/register" className="hidden whitespace-nowrap rounded-xl bg-primary/10 px-3 py-2 text-sm font-semibold text-primary sm:inline-flex">Join SocialEcho</Link>
          </>}
        </div>
      </div>
    </header>
  )
}

function InboxLink({ to, label, count, icon: Icon, className = '' }) {
  return (
    <Link to={to} className={'icon-button relative max-[350px]:w-8 ' + className} aria-label={count ? label + ', ' + count + ' unread' : label}>
      <Icon size={19} />
      {count ? <span className="absolute right-0 top-0 rounded-full bg-primary px-1 text-[9px] font-bold text-white">{count > 99 ? '99+' : count}</span> : null}
    </Link>
  )
}
