import { FileSearch } from 'lucide-react'

// A single pill above the chat bar. It opens the Files workspace, where a PDF
// can actually be uploaded and summarized (chat itself can't read attachments).
export default function QuickActions({ onSummarizeDoc }) {
  return (
    <div className="flex justify-center mb-3">
      <button
        onClick={onSummarizeDoc}
        className="group flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-medium
                   border border-steel-200/90 dark:border-white/10
                   bg-white/60 dark:bg-steel-800/40 backdrop-blur
                   text-steel-500 dark:text-steel-400
                   hover:border-brand-500/50 hover:text-brand-600 dark:hover:text-brand-300
                   hover:bg-white/90 dark:hover:bg-steel-800/70
                   hover:-translate-y-0.5 transition-all duration-200"
      >
        <FileSearch size={12} className="text-steel-400 group-hover:text-brand-500 transition-colors" />
        Summarize doc
      </button>
    </div>
  )
}
