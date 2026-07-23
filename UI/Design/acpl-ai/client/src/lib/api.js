// Streams a chat completion from the server (SSE over fetch).
export async function streamChat({ messages, mode, signal, onDelta }) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, mode }),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(`Server error (${res.status}). Is the server running?`)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n\n')
    buffer = lines.pop()
    for (const line of lines) {
      const payload = line.replace(/^data: /, '').trim()
      if (!payload || payload === '[DONE]') continue
      const evt = JSON.parse(payload)
      if (evt.error) throw new Error(evt.error)
      if (evt.delta) {
        full += evt.delta
        onDelta(evt.delta, full)
      }
    }
  }
  return full
}

export async function generateTitle(text) {
  try {
    const res = await fetch('/api/title', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    const { title } = await res.json()
    return title || 'New chat'
  } catch {
    return text.slice(0, 40) || 'New chat'
  }
}

// --- Uploaded-document features (upload -> summarize / quiz / harden) ---------
// Shared JSON POST helper: throws Error(message) on a non-2xx, surfacing the
// server's {error} text so the UI can show something actionable.
async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`)
  return data
}

// Upload a PDF and index it. Returns { doc_id, name, chunks }.
export async function uploadDoc(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api/upload', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Upload failed (${res.status}). Is the server running?`)
  return data
}

// Summarize a previously-uploaded doc. Returns { summary, name }.
export function summarizeDoc(docId) {
  return postJson('/api/summarize', { doc_id: docId })
}

// Build a quiz from a doc. Returns { questions: [{question, options:{A..D}, answer}] }.
export function quizDoc(docId, numQuestions = 5) {
  return postJson('/api/quiz', { doc_id: docId, num_questions: numQuestions })
}

// Two-level hardening/gap analysis. Returns { grounded: [...], general: [...] }.
export function hardenDoc(docId, mode) {
  return postJson('/api/harden', { doc_id: docId, mode })
}
