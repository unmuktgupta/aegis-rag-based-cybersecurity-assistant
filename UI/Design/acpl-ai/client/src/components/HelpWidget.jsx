import { useEffect, useRef, useState } from 'react'
import { HelpCircle, Globe, Keyboard, Info, Mail } from 'lucide-react'

export default function HelpWidget({ lang, onLang }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div ref={ref} className="fixed bottom-4 right-4 z-30">
      {open && (
        <div className="absolute bottom-12 right-0 w-72 rounded-2xl border border-steel-200 dark:border-white/10 bg-white dark:bg-steel-900 shadow-xl p-3 text-sm space-y-1">
          <p className="px-2 py-1 font-semibold flex items-center gap-2"><Info size={15} className="text-brand-500" /> About ACPL AI</p>
          <p className="px-2 text-xs text-steel-500 dark:text-steel-400 leading-relaxed">
            ACPL AI is an intelligent assistant by ACPL Systems. Ask questions, upload images and PDFs,
            use voice input, and pick a research mode that fits your task.
          </p>

          <div className="border-t border-steel-200 dark:border-white/10 my-2" />

          <p className="px-2 py-1 font-medium flex items-center gap-2 text-xs"><Keyboard size={14} className="text-steel-400" /> Shortcuts</p>
          <p className="px-2 text-xs text-steel-400">Enter — send · Shift+Enter — new line</p>

          <p className="px-2 py-1 font-medium flex items-center gap-2 text-xs"><Mail size={14} className="text-steel-400" /> Contact</p>
          <p className="px-2 text-xs text-steel-400">support@acpl.com · www.acpl.com</p>

          <div className="border-t border-steel-200 dark:border-white/10 my-2" />

          <div className="px-2 flex items-center gap-2">
            <Globe size={14} className="text-steel-400" />
            <select
              value={lang}
              onChange={(e) => onLang(e.target.value)}
              className="flex-1 bg-steel-100 dark:bg-steel-800 rounded-lg px-2 py-1.5 text-xs outline-none"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-9 h-9 grid place-items-center rounded-full bg-white dark:bg-steel-800 border border-steel-200 dark:border-white/10 text-steel-500 hover:text-brand-500 shadow-md"
        title="Help"
      >
        <HelpCircle size={18} />
      </button>
    </div>
  )
}
