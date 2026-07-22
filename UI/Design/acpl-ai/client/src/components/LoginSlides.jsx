import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FileSearch, Cpu, MessageSquare, Shield, Sparkles } from 'lucide-react'

const FRAME_MS = 4500

/* ── Slide 1: unique ACPL AI wordmark artwork ─────────────── */
function WordmarkSlide() {
  return (
    <div className="relative h-56 grid place-items-center">
      {/* circuit lines */}
      <svg className="absolute inset-0 w-full h-full opacity-40" viewBox="0 0 360 220" fill="none">
        {[
          'M0 40 H90 L120 70 H360', 'M0 180 H140 L170 150 H360', 'M40 0 V60 L70 90 V220',
        ].map((d, i) => (
          <motion.path
            key={i} d={d} stroke="url(#lg)" strokeWidth="1"
            initial={{ pathLength: 0 }} animate={{ pathLength: [0, 1, 0] }}
            transition={{ duration: 5, repeat: Infinity, delay: i * 0.8 }}
          />
        ))}
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#e11d2e" /><stop offset="1" stopColor="#9ca3af" />
          </linearGradient>
        </defs>
      </svg>

      <div className="text-center">
        <motion.h2
          className="text-5xl font-black tracking-tight bg-gradient-to-r from-brand-400 via-brand-400 to-steel-300 bg-clip-text text-transparent"
          animate={{ filter: ['drop-shadow(0 0 8px rgba(225,29,46,0.6))', 'drop-shadow(0 0 22px rgba(156,163,175,0.8))', 'drop-shadow(0 0 8px rgba(225,29,46,0.6))'] }}
          transition={{ duration: 3, repeat: Infinity }}
        >
          ACPL AI
        </motion.h2>
        <motion.div
          className="h-0.5 mt-3 mx-auto bg-gradient-to-r from-transparent via-steel-400 to-transparent"
          animate={{ width: ['20%', '100%', '20%'] }}
          transition={{ duration: 3, repeat: Infinity }}
        />
        <motion.p
          className="mt-3 text-xs tracking-[0.35em] uppercase text-steel-400"
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 3, repeat: Infinity }}
        >
          Intelligence · By ACPL Systems
        </motion.p>
      </div>

      {[...Array(6)].map((_, i) => (
        <motion.span
          key={i}
          className="absolute w-1 h-1 rounded-full bg-steel-300"
          style={{ left: `${12 + i * 15}%`, top: `${20 + (i % 3) * 25}%` }}
          animate={{ y: [0, -14, 0], opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 2.5 + i * 0.4, repeat: Infinity, delay: i * 0.3 }}
        />
      ))}
    </div>
  )
}

/* ── Slide 2: pipeline scene (NetLog Analyzer style) ───────── */
function PipelineSlide() {
  const NODES = [
    { icon: FileSearch, label: 'Ask' },
    { icon: Cpu, label: 'Analyze' },
    { icon: MessageSquare, label: 'Answer' },
  ]
  return (
    <div className="relative h-56 flex items-center justify-center gap-2">
      {NODES.map(({ icon: Icon, label }, i) => (
        <div key={label} className="flex items-center">
          <motion.div
            className="flex flex-col items-center gap-2"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.5 }}
          >
            <span className="grid place-items-center w-14 h-14 rounded-2xl border border-brand-400/40 bg-brand-500/10 text-brand-300 shadow-lg shadow-brand-500/20">
              <Icon size={24} />
            </span>
            <span className="text-xs font-semibold text-steel-400">{label}</span>
          </motion.div>
          {i < NODES.length - 1 && (
            <div className="relative w-16 h-0.5 mx-1 mb-6 bg-steel-700 overflow-visible rounded">
              {[0, 1].map((k) => (
                <motion.span
                  key={k}
                  className="absolute -top-[3px] w-2 h-2 rounded-full bg-steel-400 shadow-[0_0_8px_2px_rgba(156,163,175,0.7)]"
                  animate={{ left: ['-4%', '96%'], opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.4 + k * 0.7, ease: 'easeInOut' }}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

/* ── Slide 3: shield radar scene (CyberCare style) ─────────── */
function ShieldSlide() {
  const THREATS = [30, 150, 265] // approach angles (deg)
  return (
    <div className="relative h-56 grid place-items-center">
      <div className="relative w-32 h-32 grid place-items-center">
        <span className="radar-ring" />
        <span className="radar-ring" style={{ animationDelay: '0.8s' }} />
        <span className="radar-ring" style={{ animationDelay: '1.6s' }} />
        <span className="radar-sweep" />
        <motion.span
          className="grid place-items-center w-20 h-20 rounded-full bg-gradient-to-br from-brand-500 to-steel-500 text-white shadow-2xl shadow-steel-500/40"
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <Shield size={34} />
        </motion.span>
        {THREATS.map((deg, i) => {
          const rad = (deg * Math.PI) / 180
          const from = { x: Math.cos(rad) * 130, y: Math.sin(rad) * 100 }
          const to = { x: Math.cos(rad) * 52, y: Math.sin(rad) * 52 }
          return (
            <motion.span
              key={deg}
              className="absolute w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_10px_3px_rgba(239,68,68,0.6)]"
              animate={{
                x: [from.x, to.x, to.x],
                y: [from.y, to.y, to.y],
                opacity: [0, 1, 0],
                scale: [1, 1, 2.4],
              }}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.6, delay: i * 0.55, ease: 'easeIn' }}
            />
          )
        })}
      </div>
    </div>
  )
}

/* ── Slide 4: live chat preview ────────────────────────────── */
function ChatSlide() {
  return (
    <div className="relative h-56 flex flex-col justify-center gap-3 px-6">
      <motion.div
        className="self-end max-w-[75%] rounded-2xl rounded-tr-md bg-brand-600 text-white text-xs px-3.5 py-2.5"
        initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.3 }}
      >
        Summarize this report and check the facts
      </motion.div>
      <motion.div
        className="self-start max-w-[80%] rounded-2xl rounded-tl-md border border-steel-700 bg-steel-800/80 text-steel-200 text-xs px-3.5 py-2.5 flex items-start gap-2"
        initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 1.1 }}
      >
        <Sparkles size={13} className="text-steel-400 mt-0.5 shrink-0" />
        <span>
          Done — 3 key findings, 2 verified sources
          <motion.span animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1, repeat: Infinity, delay: 1.8 }}>▍</motion.span>
        </span>
      </motion.div>
      <motion.div
        className="self-start flex gap-1.5 ml-2"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}
      >
        {['📄 PDF', '🖼️ Images', '🎙️ Voice'].map((chip) => (
          <span key={chip} className="text-[10px] px-2 py-1 rounded-full border border-steel-700 text-steel-400">{chip}</span>
        ))}
      </motion.div>
    </div>
  )
}

const SLIDES = [
  { id: 'brand', node: <WordmarkSlide />, title: 'Meet ACPL AI', caption: 'Your intelligent assistant, built by ACPL Systems.' },
  { id: 'pipeline', node: <PipelineSlide />, title: 'Ask. Analyze. Answer.', caption: 'Responses stream live, word by word, with full context.' },
  { id: 'shield', node: <ShieldSlide />, title: 'Private by design', caption: 'Your account and chats are protected — threats stay outside.' },
  { id: 'chat', node: <ChatSlide />, title: 'More than text', caption: 'Chat with documents, images and your voice in one place.' },
]

/** Auto-cycling animated slideshow for the login page (desktop only). */
export default function LoginSlides() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), FRAME_MS)
    return () => clearInterval(timer)
  }, [])

  const slide = SLIDES[index]

  return (
    <div aria-hidden className="w-[380px] select-none">
      <div className="relative h-72 rounded-3xl border border-steel-200/60 dark:border-steel-800 bg-white/40 dark:bg-steel-900/40 backdrop-blur-xl overflow-hidden shadow-2xl shadow-brand-500/10">
        <AnimatePresence mode="wait">
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="absolute inset-0 flex flex-col justify-center"
          >
            {slide.node}
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={slide.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.35 }}
          className="mt-4 text-center"
        >
          <h3 className="font-bold text-lg">{slide.title}</h3>
          <p className="text-sm text-steel-500 dark:text-steel-400 mt-0.5">{slide.caption}</p>
        </motion.div>
      </AnimatePresence>

      <div className="flex justify-center gap-2 mt-4">
        {SLIDES.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setIndex(i)}
            className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-6 bg-brand-500' : 'w-1.5 bg-steel-300 dark:bg-steel-700 hover:bg-steel-400'}`}
          />
        ))}
      </div>
    </div>
  )
}
