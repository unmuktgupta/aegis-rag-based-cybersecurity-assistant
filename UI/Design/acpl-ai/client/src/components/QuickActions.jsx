import { FlaskConical, PenLine, FileSearch, Lightbulb } from 'lucide-react'

const ACTIONS = [
  { icon: FlaskConical, label: 'Synthesize data', prompt: 'Synthesize the following data into key insights:\n\n' },
  { icon: PenLine, label: 'Humanize text', prompt: 'Rewrite the following text so it sounds natural and human:\n\n' },
  { icon: FileSearch, label: 'Summarize doc', prompt: 'Summarize the attached/pasted document in bullet points:\n\n' },
  { icon: Lightbulb, label: 'Brainstorm ideas', prompt: 'Brainstorm 10 creative ideas for: ' },
]

export default function QuickActions({ onPick }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5 mb-3">
      {ACTIONS.map(({ icon: Icon, label, prompt }) => (
        <button
          key={label}
          onClick={() => onPick(prompt)}
          className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium
                     border border-steel-200/90 dark:border-white/8
                     bg-white/60 dark:bg-steel-800/40 backdrop-blur
                     text-steel-500 dark:text-steel-400
                     hover:border-brand-500/50 hover:text-brand-600 dark:hover:text-brand-300
                     hover:bg-white/90 dark:hover:bg-steel-800/70
                     hover:-translate-y-0.5 transition-all duration-200"
        >
          <Icon size={12} className="text-steel-400 group-hover:text-brand-500 transition-colors" />
          {label}
        </button>
      ))}
    </div>
  )
}
