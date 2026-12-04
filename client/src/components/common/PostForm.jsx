import { ImagePlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import MentionInput from './MentionInput.jsx'

export default function PostForm({ post, space, communities, onCancel, onSubmit }) {
  const [communityId, setCommunityId] = useState(post?.communityId || space?.id || '')
  const selected = communityId || communities[0]?.id || ''
  const [title, setTitle] = useState(post?.title || '')
  const [body, setBody] = useState(post?.body || '')
  const [selection, setSelection] = useState(null)
  const file = selection?.file
  const [removeImage, setRemoveImage] = useState(false)
  const [urlMode, setUrlMode] = useState(false)
  const [image, setImage] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!selection) return
    return () => URL.revokeObjectURL(selection.url)
  }, [selection])

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    setPending(true)
    try {
      await onSubmit({ communityId: selected, title, body, file, removeImage, ...(image.trim() ? { image: image.trim() } : {}) })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setPending(false)
    }
  }

  function selectImage(event) {
    const next = event.target.files[0]
    event.target.value = ''
    if (!next) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type) || next.size > 5 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP image no larger than 5 MB.')
      return
    }
    setError('')
    setSelection({ file: next, url: URL.createObjectURL(next) })
    setImage('')
    setUrlMode(false)
  }

  const shownImage = (file ? selection.url : image || (!removeImage && post?.image)) || ''
  const options = new Map(communities.map((item) => [item.id, item]))
  if (space) options.set(space.id, space)
  if (post && !options.has(post.communityId)) options.set(post.communityId, { id: post.communityId, name: post.community })
  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="form-label">Space
        <select className="form-control" value={selected} onChange={(event) => setCommunityId(event.target.value)} required disabled={pending}>
          <option value="">Choose a Space</option>
          {[...options.values()].map((item) => <option key={item.id} value={item.id}>{item.title || item.name}</option>)}
        </select>
      </label>
      {!options.size ? <p className="text-sm text-muted">Create a Space before publishing a post.</p> : null}
      <label className="form-label">Title
        <input name="title" className="form-control" value={title} onChange={(event) => setTitle(event.target.value)} minLength={5} maxLength={200} required disabled={pending} />
      </label>
      <div className="form-label"><label htmlFor="post-body">Your post</label><p className="mt-1 text-xs font-normal text-muted">Use # for a topic or @ to mention someone.</p>
        <MentionInput id="post-body" className="form-control min-h-28 resize-y" value={body} onChange={setBody} maxLength={10000} disabled={pending} />
      </div>
      <div className="space-y-2 rounded-xl border border-dashed border-line p-3">
        <label className="form-label"><span className="flex items-center gap-2"><ImagePlus size={16} /> Add an image</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="form-control py-2" onChange={selectImage} disabled={pending} />
        </label>
        {!file ? <button type="button" className="text-xs font-semibold text-primary" disabled={pending} onClick={() => { setUrlMode(!urlMode); setImage('') }}>{urlMode ? 'Hide image URL' : 'Use an image URL'}</button> : null}
        {urlMode ? <label className="form-label">Image URL
          <input type="url" className="form-control" value={image} maxLength={2048} onChange={(event) => setImage(event.target.value)} disabled={pending} />
        </label> : null}
        {shownImage ? <div>
          <img src={shownImage} alt="Post image preview" className="max-h-44 w-full rounded-xl border border-line bg-background object-contain" />
          <button type="button" className="mt-2 text-xs font-semibold text-primary" disabled={pending} onClick={() => { setSelection(null); setImage(''); setRemoveImage(true) }}>Remove image</button>
        </div> : null}
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" className="button-secondary" disabled={pending} onClick={onCancel}>Cancel</button>
        <button type="submit" className="button-primary" disabled={pending || !options.size}>
          {pending ? file ? 'Uploading…' : 'Saving…' : post ? 'Save changes' : 'Publish post'}
        </button>
      </div>
    </form>
  )
}
