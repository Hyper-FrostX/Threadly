import { useThreadly } from '../../context/threadly.js'
import { updatePost } from '../../services/postService.js'
import Modal from './Modal.jsx'
import PostForm from './PostForm.jsx'

export default function EditPostModal() {
  const { editingPost, setEditingPost, communities, rememberPost, refreshPosts } = useThreadly()
  const close = () => setEditingPost(null)
  async function submit(fields) {
    rememberPost(await updatePost(editingPost.id, fields))
    refreshPosts()
    close()
  }
  return <Modal title="Edit your post" onClose={close}><PostForm post={editingPost} communities={communities} onCancel={close} onSubmit={submit} /></Modal>
}
