import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Copy, Check, ChevronRight } from 'lucide-react'
import aegisLogo from '../assets/aegis_logo-removebg-preview.png'

// rag_server.py appends its citations to the answer text using this exact
// marker (see format_sources()). We split them back out so they can live
// behind a toggle instead of sitting under every answer.
const SOURCES_MARKER = '\n\n---\n**Sources**\n'

function splitSources(content = '') {
  const i = content.indexOf(SOURCES_MARKER)
  if (i === -1) return { body: content, sources: [] }
  const sources = content
    .slice(i + SOURCES_MARKER.length)
    .split('\n')
    .map((line) => line.replace(/^-\s*/, '').trim())
    .filter(Boolean)
  return { body: content.slice(0, i), sources }
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1200)
      }}
      className="flex items-center gap-1.5 text-[11px] font-medium text-steel-400
                 hover:text-brand-500 transition-colors"
      title="Copy answer"
    >
      {copied ? <Check size={13} className="text-brand-500" /> : <Copy size={13} />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

// Citations stay collapsed until asked for — the arrow turns as it opens.
function Sources({ items }) {
  const [open, setOpen] = useState(false)
  if (!items.length) return null
  return (
    <div className="mt-2.5">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-[11px] font-medium text-steel-400 hover:text-brand-500 transition-colors"
      >
        <ChevronRight size={13} className={`transition-transform duration-200 ${open ? 'rotate-90' : ''}`} />
        {items.length} source{items.length > 1 ? 's' : ''}
      </button>
      {open && (
        <ul className="mt-2 space-y-1 pl-3 border-l border-steel-200 dark:border-white/10">
          {items.map((s, i) => (
            <li key={i} className="text-[11px] text-steel-400 dark:text-steel-500">{s}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function ChatArea({ messages, user, avatar }) {
  const scrollRef = useRef(null)

  // Keep the newest content in view as it streams in.
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const initials = (user.name || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
      <div className="w-full max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-5">
        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div key={m.id} className="flex items-start justify-end gap-3">
                <div className="max-w-[85%] rounded-2xl rounded-tr-md px-4 py-2.5
                                bg-brand-500 text-white text-[15px] leading-relaxed
                                whitespace-pre-wrap break-words shadow-sm shadow-brand-500/25">
                  {m.content}
                </div>
                {avatar ? (
                  <img src={avatar} alt={user.name} className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5" />
                ) : (
                  <span className="grid place-items-center w-7 h-7 rounded-full shrink-0 mt-0.5
                                   bg-steel-200 dark:bg-steel-700 text-[10px] font-bold">
                    {initials}
                  </span>
                )}
              </div>
            )
          }

          const { body, sources } = splitSources(m.content)
          const isTyping = m.id === 'streaming' && !m.content

          return (
            <div key={m.id} className="flex items-start gap-3">
              <img
                src={aegisLogo}
                alt=""
                draggable={false}
                className="w-7 h-7 object-contain shrink-0 mt-0.5"
              />
              <div className="min-w-0 flex-1">
                {isTyping ? (
                  <span className="flex gap-1.5 py-2">
                    <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
                  </span>
                ) : (
                  <>
                    <div className="prose-chat break-words text-[15px] [&>*:first-child]:mt-0">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                    </div>
                    <Sources items={sources} />
                    {m.id !== 'streaming' && (
                      <div className="mt-2">
                        <CopyButton text={body} />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
