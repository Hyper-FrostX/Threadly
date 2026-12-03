import { useNavigate } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { createPost } from '../../services/postService.js'
import Modal from './Modal.jsx'
import PostForm from './PostForm.jsx'

export default function CreatePostModal() {
  const { communities, createPostOpen, closeComposer, refreshPosts } = useThreadly()
  const navigate = useNavigate()
  async function submit(fields) {
    const post = await createPost(fields)
    closeComposer()
    refreshPosts()
    navigate('/post/' + encodeURIComponent(post.id))
  }
  return (
    <Modal title="Create a post" onClose={closeComposer}>
      <PostForm space={createPostOpen === true ? null : createPostOpen} communities={communities} onCancel={closeComposer} onSubmit={submit} />
    </Modal>
  )
}
