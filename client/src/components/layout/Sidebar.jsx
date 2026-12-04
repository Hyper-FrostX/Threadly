import { Bell, Bookmark, Compass, House, Layers, MessageCircle, Plus, UserRound, X } from 'lucide-react'
import { NavLink, useMatch } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import Logo from '../common/Logo.jsx'

const links = [
  { to: '/', label: 'Home', icon: House },
  { to: '/explore', label: 'Discover', icon: Compass },
  { to: '/communities', label: 'Spaces', icon: Layers },
  { to: '/messages', label: 'Messages', icon: MessageCircle, count: 'messages' },
  { to: '/notifications', label: 'Notifications', icon: Bell, count: 'notifications' },
  { to: '/saved', label: 'Bookmarks', icon: Bookmark },
  { to: '/profile', label: 'Profile', icon: UserRound },
]

export function WorkspaceNav({ mobile, onNavigate }) {
  const { unread } = useThreadly()
  const spaceDetail = useMatch('/c/:communityName')
  const entries = mobile ? links.slice(0, 5) : links

  return <nav aria-label={mobile ? 'Mobile navigation' : 'Main navigation'} className={mobile ? 'mobile-nav' : 'rail-links'}>
    {entries.map(({ to, label, icon: Icon, count }) => {
      const total = count ? unread[count] : 0
      const spaceActive = to === '/communities' && spaceDetail
      return <NavLink key={to} to={to} end={to === '/'} onClick={onNavigate}
        aria-label={total ? label + ', ' + total + ' unread' : label}
        className={({ isActive }) => (mobile ? 'mobile-nav-link' : 'rail-link') + (isActive || spaceActive ? ' is-active' : '')}>
        <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
        <span className={mobile ? undefined : 'rail-caption'} aria-hidden="true">{label}</span>
        {total ? <span className="nav-count" aria-hidden="true">{total > 99 ? '99+' : total}</span> : null}
      </NavLink>
    })}
  </nav>
}

export default function Sidebar({ open, onNavigate, onClose }) {
  const { sessionLoading, showComposer, showCommunityForm } = useThreadly()
  return <aside id="workspace-rail" role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label="SocialEcho workspace" className={'workspace-rail' + (open ? ' drawer-open' : '')}>
    <div className="rail-brand">
      <Logo onClick={onNavigate} />
      <button type="button" className="icon-button rail-close" onClick={onClose} aria-label="Close navigation"><X size={19} /></button>
    </div>
    <WorkspaceNav onNavigate={onNavigate} />
    <div className="rail-bottom">
      <button type="button" className="rail-link drawer-create-space" disabled={sessionLoading} onClick={() => { onNavigate(); showCommunityForm() }}>
        <Layers size={21} aria-hidden="true" /> Create Space
      </button>
      <button type="button" className="button-primary rail-create" aria-label="Create post"
        disabled={sessionLoading} onClick={() => { onNavigate(); showComposer() }}>
        <Plus size={23} strokeWidth={1.9} aria-hidden="true" /><span className="rail-caption" aria-hidden="true">Create post</span>
      </button>
    </div>
  </aside>
}
