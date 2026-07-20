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
