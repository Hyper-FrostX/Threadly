let server

export const userRoom = (userId) => 'user:' + userId
export const sessionRoom = (sessionId) => 'session:' + sessionId

export function bindRealtime(io) {
  server = io
}

export function emitTo(userId, event, value) {
  server?.to(userRoom(userId)).emit(event, value)
}

export function disconnectSession(sessionId) {
  server?.in(sessionRoom(sessionId)).disconnectSockets(true)
}

export function isOnline(userId) {
  return Boolean(server?.sockets.adapter.rooms.get(userRoom(userId))?.size)
}
