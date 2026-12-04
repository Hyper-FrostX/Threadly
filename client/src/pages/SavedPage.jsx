import { Bookmark } from 'lucide-react'
import PostFeed from '../components/posts/PostFeed.jsx'
import { useThreadly } from '../context/threadly.js'

export default function SavedPage() {
  const { currentUser, sessionLoading, requireSignIn } = useThreadly()
  return <div className="space-y-5">
    <header className="surface-panel page-heading"><div><h1>Bookmarks</h1><p className="mt-2 text-sm text-muted">Find the posts you’ve saved to revisit.</p></div><span className="notification-icon"><Bookmark size={17} /></span></header>
    {sessionLoading ? <p className="empty-state" role="status">Loading account…</p> : currentUser
      ? <PostFeed saved showTabs={false} emptyMessage="Bookmark a post to find it here later." />
      : <section className="empty-state"><button type="button" className="button-primary mx-auto" onClick={requireSignIn}>Sign in to see saved posts</button></section>}
  </div>
}
