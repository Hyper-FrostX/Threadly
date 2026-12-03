import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useThreadly } from '../../context/threadly.js'
import Dropdown from '../common/Dropdown.jsx'

export default function PostOwnershipActions({ post, compact = false }) {
  const { setEditingPost, deletePost } = useThreadly()
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  if (!post.canEdit && !post.canDelete) return null

  async function removePost() {
    if (pending || !window.confirm('Delete this post and its discussion?')) return
    setPending(true)
    const deleted = await deletePost(post.id)
    setPending(false)
    if (deleted && !compact) navigate('/')
  }

  const edit = post.canEdit ? <button type="button" className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-background" onClick={() => setEditingPost(post)}><Pencil size={14} /> Edit post</button> : null
  const remove = post.canDelete ? <button type="button" className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-background dark:text-red-400" disabled={pending} onClick={removePost}><Trash2 size={14} /> Delete post</button> : null
  return (
    <Dropdown width="w-44" trigger={<button type="button" className="icon-button -mr-2 -mt-1 h-8 w-8" aria-label="More post options"><MoreHorizontal size={19} /></button>}>
      {edit}{remove}
    </Dropdown>
  )
}
