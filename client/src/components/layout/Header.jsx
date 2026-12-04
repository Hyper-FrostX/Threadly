import { Menu, Moon, Plus, Search, Sun } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useTheme } from '../../context/theme.js'
import { useThreadly } from '../../context/threadly.js'
import Dropdown from '../common/Dropdown.jsx'
import Logo from '../common/Logo.jsx'
import Avatar from '../common/Avatar.jsx'

export default function Header({ onMenuClick, menuOpen, discover }) {
  const [query, setQuery] = useState('')
  const { isDark, toggleTheme } = useTheme()
  const { currentUser, sessionLoading, showComposer, requireSignIn, signOut } = useThreadly()
  const navigate = useNavigate()

  return (
    <header className="workspace-header" inert={menuOpen}>
      <div className="workspace-top">
        <div className="workspace-brand">
          <button type="button" className="icon-button mobile-header-action" aria-label="Open navigation" aria-expanded={menuOpen}
            aria-controls="workspace-rail" onClick={onMenuClick}><Menu size={20} /></button>
          <Logo />
        </div>
        {!discover ? <form className="global-search" onSubmit={(event) => { event.preventDefault(); navigate('/explore?q=' + encodeURIComponent(query.trim())) }} role="search">
          <Search size={18} aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100}
            type="search" placeholder="Search SocialEcho" aria-label="Search SocialEcho" />
        </form> : null}
        <div className="header-actions">
          {!discover ? <Link to="/explore" className="icon-button mobile-search" aria-label="Search SocialEcho"><Search size={18} /></Link> : null}
          <button type="button" className="icon-button mobile-create" aria-label="Create post" disabled={sessionLoading} onClick={() => showComposer()}><Plus size={20} /></button>
          <button type="button" className="icon-button theme-switch" aria-label={'Switch to ' + (isDark ? 'light' : 'dark') + ' theme'} onClick={toggleTheme}>
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {currentUser ? <Dropdown width="w-52"
            trigger={<button type="button" className="account-trigger" aria-label="Open profile menu"><Avatar name={currentUser.displayName} source={currentUser.avatar} /></button>}>
            <div className="border-b border-line px-4 py-3">
              <p className="truncate text-sm font-bold">{currentUser.displayName}</p>
              <p className="mt-0.5 truncate text-xs text-muted">@{currentUser.username}</p>
            </div>
            <Link to="/profile" className="block px-4 py-2.5 text-sm hover:bg-background">Your profile</Link>
            <Link to="/saved" className="block px-4 py-2.5 text-sm hover:bg-background">Your bookmarks</Link>
            <button type="button" className="block w-full border-t border-line px-4 py-2.5 text-left text-sm hover:bg-background" onClick={signOut}>Sign out</button>
          </Dropdown> : <>
            <button type="button" className="button-secondary whitespace-nowrap" disabled={sessionLoading} onClick={requireSignIn}>Sign in</button>
            <Link to="/register" className="button-primary hidden whitespace-nowrap sm:inline-flex">Join SocialEcho</Link>
          </>}
        </div>
      </div>
    </header>
  )
}
