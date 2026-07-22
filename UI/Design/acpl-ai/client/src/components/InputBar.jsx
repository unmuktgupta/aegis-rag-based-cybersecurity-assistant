import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Mic, Camera, Paperclip, Lightbulb, Compass, ChevronDown,
  ArrowUp, Square, Share2, Bookmark, X, FileText, Image as ImageIcon,
} from 'lucide-react'

const MODES = [
  { id: 'lite', label: 'Lite', desc: 'Fast, short answers' },
  { id: 'medium', label: 'Medium', desc: 'Balanced (default)' },
  { id: 'pro', label: 'Pro', desc: 'Thorough, expert answers' },
  { id: 'deep', label: 'Deep Researcher', desc: 'In-depth analysis' },
]

const HINTS = [
  'Explain this like I am 5...',
  'Compare the pros and cons of...',
  'Summarize this document for me',
  'Write an email to my team about...',
  'Create a study plan for...',
]

function fileToAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const data = reader.result.split(',')[1]
      if (file.type === 'application/pdf') {
        resolve({ type: 'pdf', name: file.name, mediaType: file.type, data })
      } else if (file.type.startsWith('image/')) {
        resolve({ type: 'image', name: file.name, mediaType: file.type, data })
      } else {
        reject(new Error('Only images and PDF files are supported.'))
      }
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default function InputBar({
  t, streaming, autoRun, draft, onDraftUsed, onSend, onStop,
  activeChat, messages, onToggleSaved, onShowSaved,
}) {
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [mode, setMode] = useState(() => localStorage.getItem('acpl_mode') || 'medium')
  const [modeOpen, setModeOpen] = useState(false)
  const [hintsOpen, setHintsOpen] = useState(false)
  const [listening, setListening] = useState(false)
  const [shared, setShared] = useState(false)
  const textareaRef = useRef(null)
  const fileRef = useRef(null)
  const cameraRef = useRef(null)
  const recognitionRef = useRef(null)
  const dropdownRef = useRef(null)

  useEffect(() => {
    if (draft) {
      setText(draft)
      textareaRef.current?.focus()
      onDraftUsed()
    }
  }, [draft, onDraftUsed])

  useEffect(() => {
    const close = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setModeOpen(false)
        setHintsOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = Math.min(el.scrollHeight, 200) + 'px'
    }
  }, [text])

  const send = () => {
    if (streaming) return
    const value = text.trim()
    if (!value && attachments.length === 0) return
    onSend(value, attachments)
    setText('')
    setAttachments([])
  }

  const addFiles = async (fileList) => {
    for (const file of Array.from(fileList)) {
      try {
        const a = await fileToAttachment(file)
        setAttachments((as) => [...as, a])
      } catch (err) {
        alert(err.message)
      }
    }
  }

  const toggleMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return alert('Voice input is not supported in this browser. Try Chrome or Edge.')
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const rec = new SR()
    recognitionRef.current = rec
    rec.lang = 'en-IN'
    rec.interimResults = true
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join('')
      setText(transcript)
      if (e.results[e.results.length - 1].isFinal && autoRun) {
        rec.stop()
        onSend(transcript, [])
        setText('')
      }
    }
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    rec.start()
    setListening(true)
  }

  const shareChat = async () => {
    const body = messages.map((m) => `${m.role === 'user' ? 'You' : 'ACPL AI'}: ${m.content}`).join('\n\n')
    const payload = { title: activeChat?.title || 'ACPL AI chat', text: body || 'Chat with ACPL AI' }
    if (navigator.share) {
      try { await navigator.share(payload) } catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(body || location.origin)
      setShared(true)
      setTimeout(() => setShared(false), 1500)
    }
  }

  // The tool cluster stays out of the way until there is something to work
  // on — a resting bar is just "ask ACPL AI" plus send.
  const expanded = text.length > 0 || attachments.length > 0 || listening

  const iconBtn = 'p-2 rounded-xl text-steel-400 hover:text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors'
  const popover = 'absolute bottom-12 left-0 rounded-2xl border border-steel-200 dark:border-white/10 bg-white dark:bg-steel-900 shadow-2xl p-2 z-40'

  // The send/stop control rides the resting row, then hops to the tool row.
  const actionBtn = streaming ? (
    <button
      onClick={onStop}
      className="grid place-items-center w-9 h-9 rounded-full bg-steel-200 dark:bg-steel-700
                 hover:bg-steel-300 dark:hover:bg-steel-600 transition-colors shrink-0"
      title={t('stop')}
    >
      <Square size={14} />
    </button>
  ) : (
    <button
      onClick={send}
      disabled={!text.trim() && attachments.length === 0}
      className="grid place-items-center w-9 h-9 rounded-full bg-brand-500 text-white shrink-0
                 shadow-lg shadow-brand-500/35 hover:bg-brand-600 hover:shadow-brand-500/50
                 disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed transition-all"
      title={t('send')}
    >
      <ArrowUp size={17} strokeWidth={2.5} />
    </button>
  )

  return (
    <div ref={dropdownRef}>
      {/* Attachment chips */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2 justify-center">
          {attachments.map((a, i) => (
            <span key={i} className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-300 text-xs font-medium border border-brand-500/20">
              {a.type === 'pdf' ? <FileText size={13} /> : <ImageIcon size={13} />}
              <span className="max-w-40 truncate">{a.name}</span>
              <button onClick={() => setAttachments((as) => as.filter((_, j) => j !== i))} className="p-0.5 rounded-full hover:bg-brand-500/20">
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Docked input capsule */}
      <div className="dock px-2 py-1.5">
        {/* Resting row: just the question, a paperclip and send */}
        <div className="flex items-end gap-1">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
            }}
            placeholder={listening ? 'Listening…' : t('askAnything')}
            className="flex-1 min-w-0 resize-none bg-transparent outline-none px-3 py-2 text-[15px] leading-6 placeholder:text-steel-400"
          />
          {!expanded && (
            <>
              <button onClick={() => fileRef.current?.click()} className={iconBtn} title="Upload image or PDF">
                <Paperclip size={18} />
              </button>
              {actionBtn}
            </>
          )}
        </div>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="tools"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
        <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
          <div className="flex items-center min-w-0">
            <button onClick={toggleMic} className={`${iconBtn} ${listening ? '!text-brand-500 animate-pulse' : ''}`} title="Voice input">
              <Mic size={18} />
            </button>
            <button onClick={() => cameraRef.current?.click()} className={iconBtn} title="Camera / photo">
              <Camera size={18} />
            </button>
            <button onClick={() => fileRef.current?.click()} className={iconBtn} title="Upload image or PDF">
              <Paperclip size={18} />
            </button>

            {/* Hints */}
            <div className="relative">
              <button onClick={() => { setHintsOpen((o) => !o); setModeOpen(false) }} className={iconBtn} title="Hints">
                <Lightbulb size={18} />
              </button>
              {hintsOpen && (
                <div className={`${popover} w-72`}>
                  {HINTS.map((h) => (
                    <button key={h} onClick={() => { setText(h); setHintsOpen(false); textareaRef.current?.focus() }}
                      className="w-full text-left px-3 py-2 rounded-xl text-sm hover:bg-brand-50 dark:hover:bg-brand-500/10 hover:text-brand-600 dark:hover:text-brand-300">
                      {h}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button onClick={() => { setText('Help me explore a topic: '); textareaRef.current?.focus() }} className={iconBtn} title="Explorer">
              <Compass size={18} />
            </button>

            {/* Mode picker */}
            <div className="relative ml-1">
              <button
                onClick={() => { setModeOpen((o) => !o); setHintsOpen(false) }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-wider
                           border border-steel-200 dark:border-white/10 text-steel-500 dark:text-steel-300
                           hover:border-brand-500/50 hover:text-brand-500 transition-colors"
              >
                {MODES.find((m) => m.id === mode)?.label}
                <ChevronDown size={13} />
              </button>
              {modeOpen && (
                <div className={`${popover} w-60`}>
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => { setMode(m.id); localStorage.setItem('acpl_mode', m.id); setModeOpen(false) }}
                      className={`w-full text-left px-3 py-2 rounded-xl hover:bg-brand-50 dark:hover:bg-brand-500/10 ${m.id === mode ? 'bg-brand-50 dark:bg-brand-500/10' : ''}`}
                    >
                      <p className={`text-sm font-medium ${m.id === mode ? 'text-brand-600 dark:text-brand-300' : ''}`}>{m.label}</p>
                      <p className="text-xs text-steel-400">{m.desc}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {actionBtn}
        </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Share / Saved */}
      <div className="flex items-center justify-center gap-5 mt-2.5">
        <button onClick={shareChat} className="flex items-center gap-1.5 text-[11px] font-medium text-steel-400 hover:text-brand-500 transition-colors">
          <Share2 size={13} /> {shared ? 'Copied!' : t('shareChat')}
        </button>
        <button onClick={onShowSaved} className="flex items-center gap-1.5 text-[11px] font-medium text-steel-400 hover:text-brand-500 transition-colors">
          <Bookmark size={13} /> {t('savedChats')}
        </button>
        {activeChat && (
          <button onClick={() => onToggleSaved(activeChat)} className={`flex items-center gap-1.5 text-[11px] font-medium transition-colors hover:text-brand-500 ${activeChat.saved ? 'text-brand-500' : 'text-steel-400'}`}>
            <Bookmark size={13} fill={activeChat.saved ? 'currentColor' : 'none'} />
            {activeChat.saved ? 'Saved' : 'Save this chat'}
          </button>
        )}
      </div>

      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
    </div>
  )
}
