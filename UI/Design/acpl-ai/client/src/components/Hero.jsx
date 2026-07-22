import { useState } from 'react'
import { motion } from 'framer-motion'
import { pickGreeting } from '../lib/greetings.js'
import acplLogo from '../assets/acpl-logo.svg'

export default function Hero({ user, lang, t }) {
  const [greeting] = useState(() => pickGreeting(lang))
  const firstName = (user.name || 'there').split(' ')[0]

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="w-full max-w-3xl px-6 py-9 md:px-12 md:py-12
                 flex flex-col items-center text-center gap-6"
    >
      <div className="orb">
        <div className="orb-core" />
        <div className="orb-ring" />
        <div className="orb-ring2" />
        <div className="orb-logo"><img src={acplLogo} alt="ACPL" draggable={false} /></div>
      </div>

      <div>
        <p className="meta-label mb-3">ACPL Intelligence</p>
        <h1 className="text-3xl md:text-[2.6rem] font-bold tracking-tight leading-tight text-steel-900 dark:text-steel-50">
          {t('hello')}{' '}
          <span className="text-brand-500">{firstName}</span>
        </h1>
        <p className="mt-3 text-base md:text-lg text-steel-500 dark:text-steel-400 max-w-md mx-auto">
          {greeting}
        </p>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <span className="h-px w-10 bg-gradient-to-r from-transparent to-brand-500/50" />
        <span className="meta-label">Ask below to begin</span>
        <span className="h-px w-10 bg-gradient-to-l from-transparent to-brand-500/50" />
      </div>
    </motion.div>
  )
}
