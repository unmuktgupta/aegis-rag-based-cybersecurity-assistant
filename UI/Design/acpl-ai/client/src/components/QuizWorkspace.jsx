import { useRef, useState } from 'react'
import { ListTodo, UploadCloud, Loader2, FileText, RotateCcw, AlertTriangle, X } from 'lucide-react'
import { uploadDoc, quizDoc } from '../lib/api.js'
import { Quiz } from './FilesWorkspace.jsx'

// Quiz view: add a PDF, and Aegis builds a quiz from it. Uploading a PDF
// indexes it (same per-upload store as the Files view) and then generates a
// multiple-choice quiz grounded in that document.
export default function QuizWorkspace() {
  const [doc, setDoc] = useState(null)         // { doc_id, name }
  const [quiz, setQuiz] = useState(null)       // { questions: [...] }
  const [phase, setPhase] = useState('idle')   // idle | uploading | generating | ready
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  const reset = () => {
    setDoc(null); setQuiz(null); setPhase('idle'); setError('')
  }

  const handleFiles = async (fileList) => {
    const file = Array.from(fileList).find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
    if (!file) { setError('Please choose a PDF file.'); return }
    setError(''); setQuiz(null)
    setPhase('uploading')
    try {
      const uploaded = await uploadDoc(file)
      setDoc(uploaded)
      setPhase('generating')
      const result = await quizDoc(uploaded.doc_id, 5)
      setQuiz(result)
      setPhase('ready')
    } catch (err) {
      setError(err.message)
      setPhase('idle')
    }
  }

  const regenerate = async () => {
    if (!doc) return
    setError(''); setQuiz(null); setPhase('generating')
    try {
      const result = await quizDoc(doc.doc_id, 5)
      setQuiz(result)
      setPhase('ready')
    } catch (err) {
      setError(err.message); setPhase('ready')
    }
  }

  const busy = phase === 'uploading' || phase === 'generating'

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
        <div className="flex items-center gap-3 mb-1">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-500/10 text-brand-500">
            <ListTodo size={20} />
          </span>
          <h2 className="text-2xl font-bold">Quiz</h2>
        </div>
        <p className="text-sm text-steel-400 mb-6 ml-13">
          Add a PDF and Aegis builds a multiple-choice quiz from it.
        </p>

        {/* Upload zone */}
        <div
          onClick={() => !busy && fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); if (!busy) handleFiles(e.dataTransfer.files) }}
          className={`mb-5 p-6 rounded-2xl border-2 border-dashed border-steel-300 dark:border-steel-700
                     flex flex-col items-center justify-center text-center gap-2 transition-colors
                     ${busy ? 'opacity-70' : 'cursor-pointer hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-brand-500/5'}`}
        >
          {phase === 'uploading' ? (
            <><Loader2 size={22} className="text-brand-500 animate-spin" /><p className="text-sm font-medium">Uploading & indexing…</p></>
          ) : phase === 'generating' ? (
            <><Loader2 size={22} className="text-brand-500 animate-spin" /><p className="text-sm font-medium">Building your quiz…</p></>
          ) : doc ? (
            <><FileText size={22} className="text-brand-500" /><p className="text-sm font-medium">{doc.name}</p><p className="text-xs text-steel-400">Click to pick a different PDF.</p></>
          ) : (
            <><UploadCloud size={22} className="text-steel-400" /><p className="text-sm font-medium">Click or drop a PDF to build a quiz</p><p className="text-xs text-steel-400">Scanned PDFs are OCR-read automatically.</p></>
          )}
        </div>
        <input ref={fileRef} type="file" accept="application/pdf" hidden
               onChange={(e) => { handleFiles(e.target.files); e.target.value = '' }} />

        {error && (
          <div className="mb-5 flex items-start gap-2 p-3 rounded-xl border border-red-300/60 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span className="whitespace-pre-wrap min-w-0">{error}</span>
            <button onClick={() => setError('')} className="ml-auto shrink-0 p-0.5 rounded hover:bg-red-500/20"><X size={13} /></button>
          </div>
        )}

        {phase === 'ready' && quiz && (
          <div className="rounded-2xl border border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 p-5 md:p-6">
            <div className="flex justify-end mb-3">
              <button onClick={regenerate} className="flex items-center gap-1.5 text-xs font-medium text-steel-400 hover:text-brand-500 transition-colors">
                <RotateCcw size={13} /> New questions
              </button>
            </div>
            <Quiz questions={quiz.questions || []} />
          </div>
        )}
      </div>
    </div>
  )
}
