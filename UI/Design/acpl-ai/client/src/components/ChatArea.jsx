import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Copy, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import acplLogo from '../assets/acpl-logo.svg'

// One "turn" = a question and the answer it produced. The orbital surface
// shows a single turn at a time; earlier turns stay reachable by swiping,
// arrow keys, or the segment rail beneath the panel.
function groupTurns(messages) {
  const turns = []
  for (const m of messages) {
    if (m.role === 'user') {
      turns.push({ id: m.id, question: m, answer: null })
    } else {
      const last = turns[turns.length - 1]
      if (!last || last.answer) turns.push({ id: m.id, question: null, answer: m })
      else last.answer = m
    }
  }
  return turns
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

export default function ChatArea({ messages, streaming, user, avatar }) {
  const turns = useMemo(() => groupTurns(messages), [messages])
  const [index, setIndex] = useState(turns.length - 1)
  const [direction, setDirection] = useState(1)
  const bodyRef = useRef(null)
  const touchX = useRef(null)

  // A new turn always pulls focus to itself.
  useEffect(() => {
    setDirection(1)
    setIndex(turns.length - 1)
  }, [turns.length])

  // Keep the newest text in view while the answer streams in.
  const current = turns[index]
  const streamingHere = streaming && index === turns.length - 1
  useEffect(() => {
    if (streamingHere) bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight })
  }, [current?.answer?.content, streamingHere])

  // Reset scroll when moving between turns.
  useEffect(() => { bodyRef.current?.scrollTo({ top: 0 }) }, [index])

  const go = (delta) => {
    const next = index + delta
    if (next < 0 || next >= turns.length) return
    setDirection(delta)
    setIndex(next)
  }

  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'TEXTAREA' || tag === 'INPUT') return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!current) return null

  const initials = (user.name || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const isTyping = streamingHere && !current.answer?.content
  const hasPrev = index > 0
  const hasNext = index < turns.length - 1

  return (
    /* overflow-y-auto + min-h-full centres the panel when there is room and
       scrolls when there isn't — plain justify-center clips unreachably. */
    <div
      className="flex-1 min-h-0 overflow-y-auto"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return
        const dx = e.changedTouches[0].clientX - touchX.current
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
        touchX.current = null
      }}
    >
      <div className="min-h-full flex items-center justify-center px-3 md:px-6 py-3">
      <div className="relative w-full max-w-3xl">
        {/* Neighbouring turns peek at the edges to signal the deck */}
        {hasPrev && <div className="focus-peek hidden md:block -left-5 w-10 h-[62%]" />}
        {hasNext && <div className="focus-peek hidden md:block -right-5 w-10 h-[62%]" />}

        {/* Step arrows sit outside the panel on the orbit */}
        {hasPrev && (
          <button
            onClick={() => go(-1)}
            className="hidden md:grid place-items-center absolute -left-16 top-1/2 -translate-y-1/2 z-20
                       w-10 h-10 rounded-full border border-steel-200 dark:border-white/10
                       bg-white/80 dark:bg-steel-800/70 backdrop-blur text-steel-500
                       hover:text-brand-500 hover:border-brand-500/50 transition-colors"
            title="Previous turn (←)"
          >
            <ChevronLeft size={18} />
          </button>
        )}
        {hasNext && (
          <button
            onClick={() => go(1)}
            className="hidden md:grid place-items-center absolute -right-16 top-1/2 -translate-y-1/2 z-20
                       w-10 h-10 rounded-full border border-steel-200 dark:border-white/10
                       bg-white/80 dark:bg-steel-800/70 backdrop-blur text-steel-500
                       hover:text-brand-500 hover:border-brand-500/50 transition-colors"
            title="Next turn (→)"
          >
            <ChevronRight size={18} />
          </button>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.article
            key={current.id}
            initial={{ opacity: 0, x: direction * 60, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction * -60, scale: 0.97 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="focus-panel px-5 py-5 md:px-9 md:py-7"
          >
            {/* Panel header — turn position and who is speaking */}
            <div className="flex items-center justify-between gap-3 mb-4">
              <span className="meta-label">
                Turn {index + 1} of {turns.length}
              </span>
              <span className="flex items-center gap-2">
                {streamingHere && (
                  <span className="flex items-center gap-1.5 meta-label !text-brand-500">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" />
                    Responding
                  </span>
                )}
              </span>
            </div>

            {/* The question, set as a quoted lead-in rather than a bubble */}
            {current.question && (
              <div className="flex items-start gap-3 mb-5">
                {avatar ? (
                  <img src={avatar} alt={user.name} className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5" />
                ) : (
                  <span className="grid place-items-center w-7 h-7 rounded-full shrink-0 mt-0.5
                                   bg-steel-200 dark:bg-steel-700 text-[10px] font-bold">
                    {initials}
                  </span>
                )}
                <p className="turn-question whitespace-pre-wrap break-words flex-1 min-w-0">
                  {current.question.content}
                </p>
              </div>
            )}

            {/* Hairline rule with the ACPL mark riding it */}
            <div className="relative flex items-center gap-3 mb-5">
              <span className="h-px flex-1 bg-gradient-to-r from-brand-500/40 to-transparent" />
              <img src={acplLogo} alt="" className="w-4 h-4 opacity-60 shrink-0" draggable={false} />
              <span className="h-px flex-1 bg-gradient-to-l from-steel-300/60 dark:from-white/10 to-transparent" />
            </div>

            {/* The answer */}
            {/* On phones the whole surface scrolls; only on larger screens does
                the answer scroll inside a fixed panel. */}
            <div
              ref={bodyRef}
              className="md:max-h-[42vh] md:overflow-y-auto pr-1 text-[15px]"
            >
              {isTyping ? (
                <span className="flex gap-1.5 py-2">
                  <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
                </span>
              ) : (
                <div className="prose-chat break-words [&>*:first-child]:mt-0">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {current.answer?.content || ''}
                  </ReactMarkdown>
                </div>
              )}
            </div>

            {current.answer?.content && !isTyping && (
              <div className="flex items-center justify-end pt-4 mt-1 border-t border-steel-200/70 dark:border-white/5">
                <CopyButton text={current.answer.content} />
              </div>
            )}
          </motion.article>
        </AnimatePresence>

        {/* Segment rail — position in the conversation, and a jump target */}
        {turns.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 mt-4 flex-wrap px-4">
            {turns.map((turn, i) => (
              <button
                key={turn.id}
                onClick={() => { setDirection(i > index ? 1 : -1); setIndex(i) }}
                className={`turn-seg ${i === index ? 'turn-seg-active' : 'hover:bg-steel-400/60'}`}
                title={turn.question?.content?.slice(0, 60) || `Turn ${i + 1}`}
              />
            ))}
          </div>
        )}

        {turns.length > 1 && (
          <p className="md:hidden text-center text-[11px] text-steel-400 mt-2">
            Swipe to move between turns
          </p>
        )}
      </div>
      </div>
    </div>
  )
}
