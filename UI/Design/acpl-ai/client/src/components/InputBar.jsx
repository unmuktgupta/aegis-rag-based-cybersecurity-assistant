import { useEffect, useRef, useState } from 'react'
import {
  Paperclip, ArrowUp, Square, Share2, Bookmark, X, FileText,
  Image as ImageIcon,
} from 'lucide-react'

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
  t, streaming, onSend, onStop,
  activeChat, messages, onToggleSaved, onShowSaved,
}) {
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [shared, setShared] = useState(false)
  const textareaRef = useRef(null)
  const fileRef = useRef(null)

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

  const shareChat = async () => {
    const body = messages.map((m) => `${m.role === 'user' ? 'You' : 'Aegis'}: ${m.content}`).join('\n\n')
    const payload = { title: activeChat?.title || 'Aegis chat', text: body || 'Chat with Aegis' }
    if (navigator.share) {
      try { await navigator.share(payload) } catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(body || location.origin)
      setShared(true)
      setTimeout(() => setShared(false), 1500)
    }
  }

  const iconBtn = 'p-2 rounded-xl text-steel-400 hover:text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors shrink-0'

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
    <div>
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

      {/* Docked input capsule: the question, attach and send */}
      <div className="dock px-2 py-1.5">
        <div className="flex items-end gap-1">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
            }}
            placeholder={t('askAnything')}
            className="flex-1 min-w-0 resize-none bg-transparent outline-none px-3 py-2 text-[15px] leading-6 placeholder:text-steel-400"
          />

          <button onClick={() => fileRef.current?.click()} className={iconBtn} title="Upload image or PDF">
            <Paperclip size={18} />
          </button>
          {actionBtn}
        </div>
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
    </div>
  )
}
