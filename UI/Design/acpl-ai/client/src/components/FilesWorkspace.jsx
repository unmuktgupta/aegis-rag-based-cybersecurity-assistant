import { useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  FolderOpen, UploadCloud, FileText, Loader2, FileSearch, ListTodo, ShieldCheck,
  CheckCircle2, AlertTriangle, Lightbulb, X,
} from 'lucide-react'
import { uploadDoc, summarizeDoc, quizDoc, hardenDoc } from '../lib/api.js'

// Document workspace: upload a PDF, then run Summarize / Quiz / Harden on it.
// Uploaded docs are indexed server-side into their own store (kept out of the
// reference knowledge base); the doc_id returned here is how each action refers
// back to that specific document.
export default function FilesWorkspace() {
  const [docs, setDocs] = useState([])        // [{ doc_id, name, chunks }]
  const [activeId, setActiveId] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [tab, setTab] = useState('summary')   // summary | quiz | harden
  const [results, setResults] = useState({})  // { [doc_id]: { summary, quiz, harden } }
  const [busy, setBusy] = useState(null)       // which action is running
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  const active = docs.find((d) => d.doc_id === activeId) || null
  const activeResults = (activeId && results[activeId]) || {}

  const handleFiles = async (fileList) => {
    const file = Array.from(fileList).find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
    if (!file) { setError('Please choose a PDF file.'); return }
    setError('')
    setUploading(true)
    try {
      const doc = await uploadDoc(file)
      setDocs((ds) => [doc, ...ds.filter((d) => d.doc_id !== doc.doc_id)])
      setActiveId(doc.doc_id)
      setTab('summary')
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  const runAction = async (action) => {
    if (!active) return
    setError('')
    setTab(action)
    if (activeResults[action]) return  // cached — just switch to it
    setBusy(action)
    try {
      let data
      if (action === 'summary') data = await summarizeDoc(active.doc_id)
      else if (action === 'quiz') data = await quizDoc(active.doc_id, 5)
      else data = await hardenDoc(active.doc_id, localStorage.getItem('acpl_mode') || 'medium')
      setResults((r) => ({ ...r, [active.doc_id]: { ...(r[active.doc_id] || {}), [action]: data } }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
        <div className="flex items-center gap-3 mb-1">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-500/10 text-brand-500">
            <FolderOpen size={20} />
          </span>
          <h2 className="text-2xl font-bold">Files</h2>
        </div>
        <p className="text-sm text-steel-400 mb-6 ml-13">
          Upload a PDF, then summarize it, generate a quiz, or check it for missing security requirements.
        </p>

        {/* Upload zone */}
        <div
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files) }}
          className="cursor-pointer mb-5 p-6 rounded-2xl border-2 border-dashed border-steel-300 dark:border-steel-700
                     hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-brand-500/5 transition-colors
                     flex flex-col items-center justify-center text-center gap-2"
        >
          {uploading ? (
            <Loader2 size={22} className="text-brand-500 animate-spin" />
          ) : (
            <UploadCloud size={22} className="text-steel-400" />
          )}
          <p className="text-sm font-medium">{uploading ? 'Uploading & indexing…' : 'Click or drop a PDF to upload'}</p>
          <p className="text-xs text-steel-400">Scanned PDFs are OCR-read automatically.</p>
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

        {/* Uploaded docs */}
        {docs.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-5">
            {docs.map((d) => (
              <button
                key={d.doc_id}
                onClick={() => { setActiveId(d.doc_id); setError('') }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition-colors ${
                  d.doc_id === activeId
                    ? 'border-brand-500/60 bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-300'
                    : 'border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 hover:border-brand-400'
                }`}
              >
                <FileText size={15} className="shrink-0" />
                <span className="max-w-52 truncate">{d.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Actions + results for the active doc */}
        {active && (
          <>
            <div className="flex flex-wrap gap-2 mb-5">
              <ActionButton icon={FileSearch} label="Summarize" active={tab === 'summary'} loading={busy === 'summary'} onClick={() => runAction('summary')} />
              <ActionButton icon={ListTodo} label="Quiz" active={tab === 'quiz'} loading={busy === 'quiz'} onClick={() => runAction('quiz')} />
              <ActionButton icon={ShieldCheck} label="Harden" active={tab === 'harden'} loading={busy === 'harden'} onClick={() => runAction('harden')} />
            </div>

            <div className="rounded-2xl border border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 p-5 md:p-6">
              {busy ? (
                <Working label={busy === 'harden' ? 'Analyzing against your reference documents…' : busy === 'quiz' ? 'Writing quiz questions…' : 'Summarizing…'} />
              ) : tab === 'summary' ? (
                activeResults.summary
                  ? <div className="prose-chat break-words [&>*:first-child]:mt-0"><ReactMarkdown remarkPlugins={[remarkGfm]}>{activeResults.summary.summary || ''}</ReactMarkdown></div>
                  : <Hint text="Click Summarize to get a concise overview of this document." />
              ) : tab === 'quiz' ? (
                activeResults.quiz
                  ? <Quiz questions={activeResults.quiz.questions || []} />
                  : <Hint text="Click Quiz to generate multiple-choice questions from this document." />
              ) : (
                activeResults.harden
                  ? <Hardening report={activeResults.harden} />
                  : <Hint text="Click Harden to see which security requirements this document is missing." />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ActionButton({ icon: Icon, label, active, loading, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium transition-colors disabled:opacity-60 ${
        active
          ? 'border-brand-500/60 bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-300'
          : 'border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 hover:border-brand-400 hover:text-brand-500'
      }`}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
      {label}
    </button>
  )
}

function Working({ label }) {
  return (
    <div className="flex items-center gap-3 text-sm text-steel-400 py-6 justify-center">
      <Loader2 size={18} className="animate-spin text-brand-500" />
      {label}
    </div>
  )
}

function Hint({ text }) {
  return <p className="text-sm text-steel-400">{text}</p>
}

// Interactive quiz: pick an option and the correct/incorrect answer is revealed.
// Exported so the Quiz view (QuizWorkspace) can reuse the same renderer.
export function Quiz({ questions }) {
  const [picked, setPicked] = useState({})  // { [qIndex]: 'A'|'B'|'C'|'D' }

  if (!questions.length) {
    return <Hint text="No quiz questions could be generated from this document." />
  }

  const answered = Object.keys(picked).length
  const correct = questions.reduce((n, q, i) => (picked[i] === q.answer ? n + 1 : n), 0)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{questions.length}-question quiz</p>
        {answered > 0 && (
          <span className="text-xs font-medium text-steel-400">Score: {correct} / {answered} answered</span>
        )}
      </div>
      {questions.map((q, i) => {
        const choice = picked[i]
        const done = choice != null
        return (
          <div key={i} className="pb-4 border-b border-steel-200/70 dark:border-white/5 last:border-0 last:pb-0">
            <p className="text-sm font-medium mb-3">{i + 1}. {q.question}</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {['A', 'B', 'C', 'D'].map((key) => {
                const isAnswer = key === q.answer
                const isPicked = key === choice
                let cls = 'border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 hover:border-brand-400'
                if (done && isAnswer) cls = 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                else if (done && isPicked) cls = 'border-red-400/60 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'
                else if (done) cls = 'border-steel-200 dark:border-steel-800 opacity-70'
                return (
                  <button
                    key={key}
                    disabled={done}
                    onClick={() => setPicked((p) => ({ ...p, [i]: key }))}
                    className={`flex items-start gap-2 text-left px-3 py-2 rounded-xl border text-sm transition-colors disabled:cursor-default ${cls}`}
                  >
                    <span className="font-bold shrink-0">{key}.</span>
                    <span className="min-w-0">{q.options[key]}</span>
                    {done && isAnswer && <CheckCircle2 size={15} className="ml-auto shrink-0 text-emerald-500" />}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Hardening results: two visibly separate levels — grounded (cites reference
// docs) and general best practice (labelled as general knowledge).
function Hardening({ report }) {
  const grounded = report.grounded || []
  const general = report.general || []

  if (report.error) return <Hint text={report.error} />
  if (!grounded.length && !general.length) {
    return <Hint text="No gaps found — or there was nothing to compare against." />
  }

  return (
    <div className="space-y-6">
      {/* Level 1 — grounded in the reference documents */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck size={16} className="text-brand-500" />
          <h3 className="text-sm font-bold">Grounded in your reference documents</h3>
        </div>
        {grounded.length === 0 ? (
          <Hint text="No overlapping topics found in the reference documents." />
        ) : (
          <div className="space-y-2">
            {grounded.map((g, i) => (
              <div key={i} className={`p-3 rounded-xl border ${
                g.covered
                  ? 'border-emerald-500/40 bg-emerald-50/60 dark:bg-emerald-500/5'
                  : 'border-amber-500/50 bg-amber-50/70 dark:bg-amber-500/10'
              }`}>
                <div className="flex items-center gap-2 mb-1">
                  {g.covered
                    ? <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    : <AlertTriangle size={15} className="text-amber-500 shrink-0" />}
                  <span className="text-sm font-semibold">{g.topic}</span>
                  <span className={`ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    g.covered ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  }`}>{g.covered ? 'Covered' : 'Gap'}</span>
                </div>
                <p className="text-sm text-steel-600 dark:text-steel-300">{g.detail}</p>
                {g.sources?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {g.sources.map((s, j) => (
                      <span key={j} className="text-[11px] px-2 py-0.5 rounded-full bg-steel-100 dark:bg-steel-800 text-steel-500 dark:text-steel-400">
                        {s.name} · p{s.page}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Level 2 — general knowledge, clearly labelled */}
      {general.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-1">
            <Lightbulb size={16} className="text-steel-400" />
            <h3 className="text-sm font-bold">General best-practice suggestions</h3>
          </div>
          <p className="text-xs text-steel-400 mb-3 italic">
            General security knowledge — not grounded in your reference documents.
          </p>
          <ul className="space-y-2">
            {general.map((s, i) => (
              <li key={i} className="flex items-start gap-2 p-3 rounded-xl border border-dashed border-steel-300 dark:border-steel-700 text-sm text-steel-600 dark:text-steel-300">
                <Lightbulb size={14} className="shrink-0 mt-0.5 text-steel-400" />
                <span className="min-w-0">{s.suggestion}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
