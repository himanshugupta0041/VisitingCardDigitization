const API_BASE = import.meta.env.VITE_API_URL || '/api'

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    const detail = Array.isArray(err.detail)
      ? err.detail.map((d) => d.msg || d).join(', ')
      : err.detail
    throw new Error(detail || 'Request failed')
  }
  return res.json()
}

export const api = {
  createSession: (title = 'New Chat') =>
    request('/chat/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    }),

  listSessions: () => request('/chat/sessions'),

  getSession: (sessionId) => request(`/chat/sessions/${sessionId}`),

  deleteSession: (sessionId) =>
    request(`/chat/sessions/${sessionId}`, { method: 'DELETE' }),

  sendMessage: (sessionId, message) =>
    request('/chat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, message }),
    }),

  uploadCard: (sessionId, file) => {
    const form = new FormData()
    form.append('session_id', sessionId)
    form.append('file', file)
    return request('/chat/upload/card', { method: 'POST', body: form })
  },

  uploadAudio: (sessionId, file) => {
    const form = new FormData()
    form.append('session_id', sessionId)
    form.append('file', file)
    return request('/chat/upload/audio', { method: 'POST', body: form })
  },
}
