import { ImagePlus, MessageSquareText, Plus, UserRound } from 'lucide-react'
import { useThreadly } from '../../context/threadly.js'
import Avatar from '../common/Avatar.jsx'

export default function QuickComposer() {
  const { currentUser, sessionLoading, showComposer } = useThreadly()

  return <section className="home-panel home-composer" aria-label="Quick post">
    <div className="composer-prompt">
      {currentUser ? <Avatar name={currentUser.displayName} source={currentUser.avatar} />
        : <span className="home-guest-avatar"><UserRound size={18} aria-hidden="true" /></span>}
      <button type="button" className="composer-trigger" disabled={sessionLoading} onClick={() => showComposer(undefined, 'title')}>
        Share something with your world...
      </button>
    </div>
    <div className="composer-actions">
      <button type="button" className="composer-option" aria-label="Create a post with an image" disabled={sessionLoading} onClick={() => showComposer(undefined, 'image')}>
        <ImagePlus size={17} aria-hidden="true" /><span>Photo</span>
      </button>
      <button type="button" className="composer-option" disabled={sessionLoading} onClick={() => showComposer(undefined, 'discussion')}>
        <MessageSquareText size={17} aria-hidden="true" /><span>Discussion</span>
      </button>
      <button type="button" className="button-primary composer-publish" disabled={sessionLoading} onClick={() => showComposer()}>
        <Plus size={16} aria-hidden="true" />Create post
      </button>
    </div>
  </section>
}
