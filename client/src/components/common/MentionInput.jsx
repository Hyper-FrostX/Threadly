import { useEffect, useRef, useState } from 'react'
import { getUsers } from '../../services/userService.js'

export default function MentionInput({ value, onChange, ...props }) {
  const [cursor, setCursor] = useState(0)
  const [active, setActive] = useState(false)
  const [results, setResults] = useState({ token: '', users: [] })
  const field = useRef(null)
  const token = active ? /(?:^|[^\w@])(@[\w]{1,32})$/.exec(value.slice(0, cursor))?.[1] : null
  const users = results.token === token ? results.users : []

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const found = await getUsers(token, controller.signal)
        if (!controller.signal.aborted) setResults({ token, users: found.slice(0, 6) })
      } catch {
        if (!controller.signal.aborted) setResults({ token, users: [] })
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [token])

  function pick(username) {
    const before = value.slice(0, cursor - token.length)
    const after = value.slice(cursor).replace(/^\w*/, '')
    const inserted = '@' + username + ' '
    onChange(before + inserted + after)
    setActive(false)
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(before.length + inserted.length, before.length + inserted.length)
    })
  }

  return (
    <div className="relative" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setActive(false)
    }}>
      <textarea {...props} ref={field} value={value}
        onSelect={(event) => setCursor(event.currentTarget.selectionStart)}
        onFocus={() => setActive(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && users.length) {
            event.stopPropagation()
            setActive(false)
          }
          if (event.key === 'ArrowDown' && users.length && event.altKey) {
            event.preventDefault()
            event.currentTarget.nextElementSibling?.querySelector('button')?.focus()
          }
        }}
        onChange={(event) => { setActive(true); setCursor(event.target.selectionStart); onChange(event.target.value) }} />
      {users.length ? (
        <ul aria-label="Mention suggestions" className="absolute z-10 mt-1 max-h-44 w-full overflow-auto rounded-xl border border-line bg-surface shadow-lg">
          {users.map((user) => <li key={user.id}>
            <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-background" onClick={() => pick(user.username)}>
              <span className="font-bold">@{user.username}</span> <span className="text-muted">{user.displayName}</span>
            </button>
          </li>)}
        </ul>
      ) : null}
    </div>
  )
}
