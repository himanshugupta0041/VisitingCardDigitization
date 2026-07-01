import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

function formatTime(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function App() {
  const [sessions, setSessions] = useState([])
  const [activeSessionId, setActiveSessionId] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const messagesEndRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const loadSessions = useCallback(async () => {
    const data = await api.listSessions()
    setSessions(data)
    return data
  }, [])

  const loadSession = useCallback(async (sessionId) => {
    const session = await api.getSession(sessionId)
    setMessages(session.messages || [])
    setActiveSessionId(sessionId)
  }, [])

  useEffect(() => {
    async function init() {
      try {
        const existing = await loadSessions()
        if (existing.length > 0) {
          await loadSession(existing[0].session_id)
        } else {
          const created = await api.createSession()
          await loadSessions()
          await loadSession(created.session_id)
        }
      } catch (e) {
        setError(e.message)
      }
    }
    init()
  }, [loadSessions, loadSession])

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleNewSession = async () => {
    try {
      setError('')
      const created = await api.createSession()
      await loadSessions()
      await loadSession(created.session_id)
    } catch (e) {
      setError(e.message)
    }
  }

  const handleDeleteSession = async (sessionId) => {
    try {
      await api.deleteSession(sessionId)
      const remaining = await loadSessions()
      if (activeSessionId === sessionId) {
        if (remaining.length > 0) {
          await loadSession(remaining[0].session_id)
        } else {
          const created = await api.createSession()
          await loadSessions()
          await loadSession(created.session_id)
        }
      }
    } catch (e) {
      setError(e.message)
    }
  }

  const appendAssistantReply = (response) => {
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: response.reply,
        timestamp: new Date().toISOString(),
        metadata: {
          is_duplicate: response.is_duplicate,
          sheet_row_id: response.sheet_row_id,
          contact: response.contact,
          audio_url: response.audio_url,
        },
      },
    ])
  }

  const handleSend = async () => {
    if (!input.trim() || !activeSessionId || loading) return
    const text = input.trim()
    setInput('')
    setLoading(true)
    setError('')

    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
        attachment_type: 'none',
      },
    ])

    try {
      const response = await api.sendMessage(activeSessionId, text)
      appendAssistantReply(response)
      await loadSessions()
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCardUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !activeSessionId) return
    e.target.value = ''
    setLoading(true)
    setError('')

    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'user',
        content: 'Uploaded visiting card',
        timestamp: new Date().toISOString(),
        attachment_type: 'image',
        attachment_url: URL.createObjectURL(file),
      },
    ])

    try {
      const response = await api.uploadCard(activeSessionId, file)
      appendAssistantReply(response)
      await loadSessions()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAudioUpload = async (file) => {
    if (!file || !activeSessionId) return
    setLoading(true)
    setError('')

    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'user',
        content: 'Uploaded voice note',
        timestamp: new Date().toISOString(),
        attachment_type: 'audio',
      },
    ])

    try {
      const response = await api.uploadAudio(activeSessionId, file)
      appendAssistantReply(response)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      audioChunksRef.current = []
      recorder.ondataavailable = (e) => audioChunksRef.current.push(e.data)
      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' })
        stream.getTracks().forEach((t) => t.stop())
        await handleAudioUpload(file)
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch (e) {
      setError('Microphone access denied or unavailable.')
    }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    setRecording(false)
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1>Card Agent</h1>
          <button onClick={handleNewSession}>+ New Chat</button>
        </div>
        <div className="session-list">
          {sessions.map((s) => (
            <div
              key={s.session_id}
              className={`session-item ${s.session_id === activeSessionId ? 'active' : ''}`}
              onClick={() => loadSession(s.session_id)}
            >
              <div>
                <strong>{s.title}</strong>
                <small>{s.message_count} messages</small>
              </div>
              <button
                className="delete-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  handleDeleteSession(s.session_id)
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </aside>

      <main className="chat-panel">
        <header className="chat-header">
          <h2>Visiting Card Assistant</h2>
          <p>Upload cards, extract contacts, sync to Google Sheets, attach voice notes</p>
        </header>

        {error && <div className="error-banner">{error}</div>}

        <div className="messages">
          {messages.map((msg) => (
            <div key={msg.id} className={`message ${msg.role}`}>
              <div className="bubble">
                {msg.attachment_type === 'image' && msg.attachment_url && (
                  <img src={msg.attachment_url} alt="Visiting card" className="card-preview" />
                )}
                {msg.attachment_type === 'audio' && (
                  <span className="audio-badge">Voice note</span>
                )}
                <p>{msg.content}</p>
                {msg.metadata?.is_duplicate && (
                  <span className="duplicate-badge">Duplicate contact</span>
                )}
                {msg.metadata?.sheet_row_id && (
                  <small className="meta">Row ID: {msg.metadata.sheet_row_id}</small>
                )}
                {msg.metadata?.audio_url && (
                  <audio controls src={msg.metadata.audio_url} className="audio-player" />
                )}
              </div>
              <small className="time">{formatTime(msg.timestamp)}</small>
            </div>
          ))}
          {loading && <div className="loading">Agent is thinking...</div>}
          <div ref={messagesEndRef} />
        </div>

        <footer className="composer">
          <label className="icon-btn" title="Upload visiting card">
            📇
            <input type="file" accept="image/*" hidden onChange={handleCardUpload} />
          </label>
          <label className="icon-btn" title="Upload audio file">
            🎵
            <input
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => handleAudioUpload(e.target.files?.[0])}
            />
          </label>
          <button
            className={`icon-btn ${recording ? 'recording' : ''}`}
            onClick={recording ? stopRecording : startRecording}
            title={recording ? 'Stop recording' : 'Record voice note'}
          >
            {recording ? '⏹' : '🎙'}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Type a message..."
            disabled={loading}
          />
          <button className="send-btn" onClick={handleSend} disabled={loading || !input.trim()}>
            Send
          </button>
        </footer>
      </main>
    </div>
  )
}
