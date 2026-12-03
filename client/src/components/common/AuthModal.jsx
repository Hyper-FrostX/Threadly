import { useState } from 'react'
import Modal from './Modal.jsx'
import AuthForm from './AuthForm.jsx'
import { useThreadly } from '../../context/threadly.js'

export default function AuthModal() {
  const { setAuthOpen } = useThreadly()
  const [register, setRegister] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <Modal title={register ? 'Create your SocialEcho account' : 'Sign in to SocialEcho'} onClose={() => !pending && setAuthOpen(false)}>
      <AuthForm key={register ? 'register' : 'login'} register={register} onPending={setPending} switchMode={() => setRegister(!register)} />
    </Modal>
  )
}
