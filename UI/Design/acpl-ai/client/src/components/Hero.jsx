import { useState } from 'react'
import { motion } from 'framer-motion'
import { pickGreeting } from '../lib/greetings.js'
import aegisFullLogo from '../assets/aegis_full_logo-removebg-preview.png'

export default function Hero({ user, lang, t }) {
  const [greeting] = useState(() => pickGreeting(lang))
  const firstName = (user.name || 'there').split(' ')[0]

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="w-full max-w-3xl px-6 py-8 md:px-12 flex flex-col items-center text-center"
    >
      {/* The mark drifts gently rather than pulsing, over a soft brand halo.
          The negative margin closes the transparent padding baked into the PNG
          so the greeting sits right beneath the logo. */}
      <div className="relative flex items-center justify-center -mb-5 md:-mb-9">
        <span
          aria-hidden
          className="absolute w-48 h-48 md:w-64 md:h-64 rounded-full bg-brand-500/15 blur-3xl"
        />
        <motion.img
          src={aegisFullLogo}
          alt="Aegis"
          draggable={false}
          animate={{ y: [0, -7, 0] }}
          transition={{ duration: 5, ease: 'easeInOut', repeat: Infinity }}
          className="relative block w-60 md:w-80 object-contain
                     drop-shadow-[0_10px_30px_rgba(225,29,46,0.28)]"
        />
      </div>

      <h1 className="text-[2rem] md:text-[2.75rem] font-bold tracking-tight leading-[1.1] text-steel-900 dark:text-steel-50">
        {t('hello')}{' '}
        <span className="bg-gradient-to-r from-brand-500 to-brand-400 bg-clip-text text-transparent">
          {firstName}
        </span>
      </h1>

      <p className="mt-3.5 text-base md:text-lg text-steel-500 dark:text-steel-400 max-w-md leading-relaxed">
        {greeting}
      </p>

      <div className="flex items-center gap-3 mt-8">
        <span className="h-px w-12 bg-gradient-to-r from-transparent to-brand-500/45" />
        <span className="meta-label">Ask below to begin</span>
        <span className="h-px w-12 bg-gradient-to-l from-transparent to-brand-500/45" />
      </div>
    </motion.div>
  )
}
