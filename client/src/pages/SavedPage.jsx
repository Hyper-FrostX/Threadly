import PostFeed from '../components/posts/PostFeed.jsx'
import { useThreadly } from '../context/threadly.js'

export default function SavedPage() {
  const { currentUser, sessionLoading, requireSignIn } = useThreadly()
  return <div className="space-y-5">
    <header className="page-heading"><h1 className="text-2xl font-extrabold tracking-tight">Saved posts</h1></header>
    {sessionLoading ? <p className="empty-state" role="status">Loading account…</p> : currentUser
      ? <PostFeed saved showTabs={false} emptyMessage="Bookmark a post to find it here later." />
      : <section className="empty-state"><button type="button" className="button-primary mx-auto" onClick={requireSignIn}>Sign in to see saved posts</button></section>}
  </div>
}
