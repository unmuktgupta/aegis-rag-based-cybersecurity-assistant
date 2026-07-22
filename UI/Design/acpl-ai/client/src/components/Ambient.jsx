import { motion } from 'framer-motion'

// Ambient field behind the orbital surface.
// The rings are the visual "orbit" the satellite chips ride on; the halo
// pushes light behind the focus panel so it reads as the lit centre.
// intense=true on the hero / non-chat views; dimmer while reading an answer.

const ORBS = [
  { className: 'absolute -top-28 -left-20 w-[420px] h-[420px]', color: 'rgba(225,29,46,0.13)', drift: { x: [0, 34, 0], y: [0, -24, 0] }, duration: 22, calm: true },
  { className: 'absolute -right-20 -bottom-28 w-[380px] h-[380px]', color: 'rgba(107,114,128,0.16)', drift: { x: [0, -30, 0], y: [0, 22, 0] }, duration: 26, calm: true },
  { className: 'absolute top-[30%] left-[52%] w-[280px] h-[280px]', color: 'rgba(240,74,88,0.11)', drift: { x: [0, 26, 0], y: [0, 30, 0] }, duration: 28, calm: false },
  { className: 'absolute top-[6%] left-[26%] w-[220px] h-[220px]', color: 'rgba(156,163,175,0.14)', drift: { x: [0, -22, 0], y: [0, 26, 0] }, duration: 24, calm: false },
]

const RINGS = [
  { size: 620, dashed: true,  duration: 90 },
  { size: 860, dashed: false, duration: 130 },
  { size: 1120, dashed: true, duration: 170 },
]

const PARTICLES = Array.from({ length: 14 }, () => ({
  left: Math.random() * 100,
  top: Math.random() * 100,
  size: 2 + Math.random() * 3,
  duration: 6 + Math.random() * 10,
  delay: Math.random() * 8,
}))

export default function Ambient({ intense }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {ORBS.filter((o) => intense || o.calm).map((orb, i) => (
        <motion.div
          key={i}
          className={`${orb.className} rounded-full blur-[110px]`}
          style={{ backgroundColor: orb.color, opacity: intense ? 1 : 0.5 }}
          animate={orb.drift}
          transition={{ duration: orb.duration, ease: 'easeInOut', repeat: Infinity }}
        />
      ))}

      {/* Orbit rings — the structural motif of the whole surface */}
      <div className="focus-halo" style={{ opacity: intense ? 1 : 0.6 }} />
      {RINGS.map((ring, i) => (
        <motion.div
          key={i}
          className={`orbit-path ${ring.dashed ? '' : 'orbit-path-solid'}`}
          style={{ width: ring.size, height: ring.size, opacity: intense ? 1 : 0.55 }}
          animate={{ rotate: 360 }}
          transition={{ duration: ring.duration, ease: 'linear', repeat: Infinity }}
        />
      ))}

      {intense && (
        <>
          <div className="login-grid" style={{ opacity: 0.25 }} />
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
        </>
      )}
    </div>
  )
}
