import { ImagePlus, Link2, PenLine } from 'lucide-react'
import { useThreadly } from '../context/threadly.js'
import Avatar from '../components/common/Avatar.jsx'
import HealthBadge from '../components/common/HealthBadge.jsx'
import PostFeed from '../components/posts/PostFeed.jsx'

const dateLabel = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' })
  .format(new Date())
  .toUpperCase()

export default function HomePage() {
  const { currentUser, sessionLoading, showComposer } = useThreadly()
  return (
    <div className="space-y-5">
      <section className="page-heading">
        <div>
          <p className="eyebrow">{dateLabel}</p>
          <h1 className="mt-1 text-[26px] font-extrabold tracking-[-0.04em]">Your community, in the loop.</h1>
          <p className="mt-1 text-sm text-muted">The conversations you care about, all in one place.</p>
        </div>
        <HealthBadge />
      </section>
      <button type="button" disabled={sessionLoading} onClick={() => showComposer()} className="composer-card">
        <Avatar name={currentUser?.displayName} source={currentUser?.avatar} />
        <span className="flex-1 text-left text-sm text-muted">Share something with your communities...</span>
        <span className="hidden items-center gap-3 text-muted sm:flex">
          <ImagePlus size={18} />
          <Link2 size={17} />
        </span>
        <span className="compose-action"><PenLine size={15} /> Create</span>
      </button>
      <PostFeed initialSort="latest" />
    </div>
  )
}
