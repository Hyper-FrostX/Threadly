const pending = new Map()

// The local application runs one API process. Serialize writes that span records for the same resource.
export async function serialize(key, operation) {
  const previous = pending.get(key) || Promise.resolve()
  let release
  const done = new Promise((resolve) => { release = resolve })
  pending.set(key, done)
  await previous
  try {
    return await operation()
  } finally {
    if (pending.get(key) === done) pending.delete(key)
    release()
  }
}
