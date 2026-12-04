import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import CreateCommunityModal from '../common/CreateCommunityModal.jsx'
import EditPostModal from '../common/EditPostModal.jsx'
import CreatePostModal from '../common/CreatePostModal.jsx'
import AuthModal from '../common/AuthModal.jsx'
import Header from './Header.jsx'
import RightSidebar from './RightSidebar.jsx'
import Sidebar, { WorkspaceNav } from './Sidebar.jsx'
import { useThreadly } from '../../context/threadly.js'

export default function MainLayout() {
  const { createPostOpen, createCommunityOpen, editingPost, authOpen, notice, dismissNotice } = useThreadly()
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const section = pathname.split('/')[1]
  const contextual = section === 'popular'
  const openConversation = section === 'messages' && Boolean(pathname.split('/')[2])
  const closeNav = () => setSidebarOpen(false)
  const closeDrawer = useCallback(() => {
    setSidebarOpen(false)
    requestAnimationFrame(() => document.querySelector('[aria-controls="workspace-rail"]')?.focus())
  }, [])

  useEffect(() => {
    if (!sidebarOpen) return
    const narrow = window.matchMedia('(max-width: 767px)')
    const focusFrame = requestAnimationFrame(() => document.querySelector('.rail-close')?.focus())
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const wideLayout = () => { if (!narrow.matches) setSidebarOpen(false) }
    narrow.addEventListener('change', wideLayout)
    function onKeyDown(event) {
      if (event.key === 'Escape' && !event.defaultPrevented) closeDrawer()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(focusFrame)
      narrow.removeEventListener('change', wideLayout)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [sidebarOpen, closeDrawer])

  const contentClass = ['workspace-content', !section && 'dashboard-content', contextual && 'with-context', section === 'messages' && 'chat-content']
    .filter(Boolean).join(' ')

  return (
    <div className={'workspace' + (openConversation ? ' active-chat' : '')}>
      <a className="skip-link" href="#main-content" inert={sidebarOpen}>Skip to content</a>
      <Header discover={section === 'explore'} onMenuClick={() => setSidebarOpen(true)} menuOpen={sidebarOpen} />
      <Sidebar open={sidebarOpen} onNavigate={closeNav} onClose={closeDrawer} />
      {sidebarOpen ? <button type="button" className="drawer-backdrop" tabIndex={-1} aria-label="Dismiss navigation" onClick={closeDrawer} /> : null}
      <div className="workspace-body" inert={sidebarOpen}>
        <div className={contentClass}>
          <main id="main-content" tabIndex={-1} className="min-w-0"><Outlet /></main>
          {contextual ? <RightSidebar /> : null}
        </div>
        <WorkspaceNav mobile />
      </div>
      {notice ? <div className={'toast ' + (notice.type === 'error' ? 'toast-error' : '')} role={notice.type === 'error' ? 'alert' : 'status'}>
        <span>{notice.message}</span><button type="button" onClick={dismissNotice}>Dismiss</button>
      </div> : null}
      {createPostOpen ? <CreatePostModal /> : null}
      {createCommunityOpen ? <CreateCommunityModal /> : null}
      {editingPost ? <EditPostModal key={editingPost.id} /> : null}
      {authOpen ? <AuthModal /> : null}
    </div>
  )
}
