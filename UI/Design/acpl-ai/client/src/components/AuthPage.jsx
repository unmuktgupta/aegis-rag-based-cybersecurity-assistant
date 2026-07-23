import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Mail, Lock, User, Loader2 } from 'lucide-react'
import { signIn, signUp, signInWithGoogle } from '../lib/auth.js'
import { supabaseEnabled } from '../lib/supabase.js'
import aegisLogo from '../assets/aegis_logo-removebg-preview.png'
import LoginSlides from './LoginSlides.jsx'

// Slow-drifting glow orbs (NetLog Analyzer style) — all run simultaneously.
const ORBS = [
  { className: 'absolute -top-32 -left-24 w-[440px] h-[440px]', color: 'rgba(225,29,46,0.22)', drift: { x: [0, 40, 0], y: [0, -30, 0] }, duration: 18 },
  { className: 'absolute -right-20 -bottom-28 w-[380px] h-[380px]', color: 'rgba(156,163,175,0.18)', drift: { x: [0, -35, 0], y: [0, 25, 0] }, duration: 22 },
  { className: 'absolute top-[40%] left-[55%] w-[280px] h-[280px]', color: 'rgba(240,74,88,0.16)', drift: { x: [0, 30, 0], y: [0, 35, 0] }, duration: 26 },
  { className: 'absolute top-[10%] left-[30%] w-[220px] h-[220px]', color: 'rgba(156,163,175,0.10)', drift: { x: [0, -25, 0], y: [0, 30, 0] }, duration: 20 },
]

// Floating particles — random but stable across re-renders (module-level).
const PARTICLES = Array.from({ length: 28 }, () => ({
  left: Math.random() * 100,
  top: Math.random() * 100,
  size: 2 + Math.random() * 3,
  duration: 6 + Math.random() * 10,
  delay: Math.random() * 8,
}))

// Sweeping light beams: [top%, duration s, delay s]
const BEAMS = [
  [18, 7, 0],
  [46, 9, 2.5],
  [72, 8, 5],
]

// Official Google "G" in brand colors.
function GoogleG({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

// ACPL logo badge: crisp logo in a white disc, wrapped in radar rings,
// a rotating sweep, an orbiting dot and a soft glow (CyberCare style).
function LogoBadge() {
  return (
    <motion.div
      className="relative w-28 h-28"
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 4, ease: 'easeInOut', repeat: Infinity }}
    >
      <span className="radar-ring" />
      <span className="radar-ring" style={{ animationDelay: '0.8s' }} />
      <span className="radar-ring" style={{ animationDelay: '1.6s' }} />
      <span className="radar-sweep" />
      <span className="orbit-dot" />
      <div
        className="absolute inset-2 rounded-full bg-white grid place-items-center overflow-hidden"
        style={{
          boxShadow:
            '0 0 30px 6px rgba(225,29,46,0.45), 0 0 60px 12px rgba(156,163,175,0.2), inset 0 -8px 16px rgba(0,0,0,0.12)',
        }}
      >
        <img src={aegisLogo} alt="Aegis" className="w-16 h-16 object-contain" draggable={false} />
      </div>
    </motion.div>
  )
}

export default function AuthPage() {
  const [mode, setMode] = useState('login') // login | signup
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const cardRef = useRef(null)

  // 3D tilt: card leans toward the cursor.
  const onCardMove = (e) => {
    const rect = cardRef.current?.getBoundingClientRect()
    if (!rect) return
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    setTilt({ x: -(py - 0.5) * 10, y: (px - 0.5) * 12 })
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (mode === 'signup') {
        const user = await signUp({ name, email, password })
        if (supabaseEnabled && !user) {
          setNotice('Check your email to confirm your account, then log in.')
          setMode('login')
        } else if (supabaseEnabled) {
          setNotice('Account created! If you are not signed in automatically, confirm your email and log in.')
        }
        if (!supabaseEnabled) window.location.reload()
      } else {
        await signIn({ email, password })
        if (!supabaseEnabled) window.location.reload()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    setError('')
    try { await signInWithGoogle() } catch (err) { setError(err.message) }
  }

  const input = 'w-full pl-10 pr-3 py-2.5 rounded-xl bg-steel-100/80 dark:bg-steel-800/80 outline-none text-sm border border-transparent focus:border-brand-400 placeholder:text-steel-400'

  return (
    <div className="relative min-h-full grid place-items-center overflow-hidden bg-steel-50 dark:bg-steel-950 px-4 py-8">
      {/* ── Animated background: everything runs simultaneously ── */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {ORBS.map((orb, i) => (
          <motion.div
            key={i}
            className={`${orb.className} rounded-full blur-[100px]`}
            style={{ backgroundColor: orb.color }}
            animate={orb.drift}
            transition={{ duration: orb.duration, ease: 'easeInOut', repeat: Infinity }}
          />
        ))}
        <div className="login-grid" />
        {BEAMS.map(([top, duration, delay], i) => (
          <span key={i} className="beam" style={{ top: `${top}%`, animationDuration: `${duration}s`, animationDelay: `${delay}s` }} />
        ))}
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className="particle"
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              width: p.size,
              height: p.size,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>

      <div className="relative w-full max-w-5xl flex items-center justify-center lg:justify-between gap-10">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative w-full max-w-sm lg:ml-6"
      >
        <div className="flex flex-col items-center mb-6">
          <LogoBadge />
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight bg-gradient-to-r from-brand-500 via-brand-500 to-steel-400 bg-clip-text text-transparent">
            Aegis
          </h1>
          <p className="text-sm text-steel-500 dark:text-steel-400">
            {mode === 'login' ? 'Welcome back — log in to continue' : 'Create your account'}
          </p>
        </div>

        {/* 3D tilting card with glowing gradient border */}
        <div
          ref={cardRef}
          onMouseMove={onCardMove}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          style={{
            transform: `perspective(1100px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            transition: 'transform 0.18s ease-out',
            transformStyle: 'preserve-3d',
          }}
        >
          <div className="rounded-3xl p-[1.5px] bg-gradient-to-br from-brand-500/60 via-transparent to-steel-400/60 shadow-2xl shadow-brand-500/20">
            <form
              onSubmit={submit}
              className="space-y-3 p-5 rounded-3xl bg-white/85 dark:bg-steel-900/85 backdrop-blur-xl"
            >
              {mode === 'signup' && (
                <div className="relative">
                  <User size={16} className="absolute left-3 top-3 text-steel-400" />
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className={input} />
                </div>
              )}
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-3 text-steel-400" />
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className={input} />
              </div>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-3 text-steel-400" />
                <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 characters)" className={input} />
              </div>

              {error && <p className="text-xs text-red-500 px-1">{error}</p>}
              {notice && <p className="text-xs text-green-600 dark:text-green-400 px-1">{notice}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-500 hover:to-brand-400 text-white font-semibold text-sm disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-brand-500/30"
              >
                {busy && <Loader2 size={15} className="animate-spin" />}
                {mode === 'login' ? 'Log in' : 'Sign up'}
              </button>

              <div className="flex items-center gap-3 text-xs text-steel-400">
                <span className="h-px flex-1 bg-steel-200 dark:bg-steel-700" />
                or
                <span className="h-px flex-1 bg-steel-200 dark:bg-steel-700" />
              </div>

              <button
                type="button"
                onClick={google}
                className="w-full py-2.5 rounded-xl border border-steel-200 dark:border-steel-700 text-sm font-medium hover:bg-steel-50 dark:hover:bg-steel-800 flex items-center justify-center gap-2.5"
              >
                <GoogleG /> Continue with Google
              </button>

              <p className="text-center text-xs text-steel-400 pt-1">
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError('') }} className="text-brand-500 font-semibold hover:underline">
                  {mode === 'login' ? 'Sign up' : 'Log in'}
                </button>
              </p>
            </form>
          </div>
        </div>

        {!supabaseEnabled && (
          <p className="text-center text-[11px] text-steel-400 mt-4">
            Accounts are stored locally in this browser until Supabase is configured (see README).
          </p>
        )}
      </motion.div>

      {/* Animated slideshow fills the right half (desktop only) */}
      <div className="hidden lg:block shrink-0">
        <LoginSlides />
      </div>
      </div>
    </div>
  )
}
