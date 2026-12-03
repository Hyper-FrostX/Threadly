import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { createCommunity, editCommunity } from '../../services/communityService.js'
import Modal from './Modal.jsx'

export default function CreateCommunityModal({ space, onClose }) {
  const { closeCommunityForm, changeCommunity, reloadDirectory } = useThreadly()
  const close = onClose || closeCommunityForm
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setPending(true)
    try {
      const updated = space ? await editCommunity(space.id, fields) : await createCommunity(fields)
      changeCommunity(updated)
      reloadDirectory()
      close()
      if (!space) navigate('/c/' + updated.name)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal title={space ? 'Edit Space' : 'Create a Space'} onClose={() => !pending && close()}>
      <form className="space-y-4" onSubmit={submit}>
        {!space ? <label className="form-label">Space name
          <span className="relative block">
            <span className="absolute left-3 top-2.5 text-sm text-muted">t/</span>
            <input name="name" className="form-control pl-8" pattern="[A-Za-z0-9_]{3,32}" maxLength={32} placeholder="yourspace" required />
          </span>
        </label> : null}
        <label className="form-label">Display name
          <input name="title" className="form-control" defaultValue={space?.title} minLength={3} maxLength={80} required />
        </label>
        <label className="form-label">Description
          <textarea name="description" className="form-control min-h-24 resize-y" defaultValue={space?.description} minLength={10} maxLength={280} required />
        </label>
        {space ? <label className="form-label">About<textarea name="about" className="form-control min-h-20" defaultValue={space.about} maxLength={1000} /></label> : null}
        {error ? <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="button-secondary" disabled={pending} onClick={close}>Cancel</button>
          <button type="submit" className="button-primary" disabled={pending}>{pending ? 'Saving…' : space ? 'Save changes' : 'Create Space'}</button>
        </div>
      </form>
    </Modal>
  )
}
