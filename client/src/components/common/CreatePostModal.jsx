import { useNavigate } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { createPost } from '../../services/postService.js'
import Modal from './Modal.jsx'
import PostForm from './PostForm.jsx'

const composerFields = { image: 'input[type=file]', discussion: '#post-body', title: 'input[name=title]' }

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
    <Modal title="Create a post" onClose={closeComposer} initialFocus={composerFields[createPostOpen.focus]}>
      <PostForm space={createPostOpen.space} communities={communities} onCancel={closeComposer} onSubmit={submit} />
    </Modal>
  )
}
