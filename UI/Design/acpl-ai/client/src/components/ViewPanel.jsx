import { Compass, LibraryBig, FolderOpen, ListTodo, Bookmark, ArrowRight } from 'lucide-react'

const EXPLORE_TOPICS = [
  { title: 'Technology trends', prompt: 'What are the biggest technology trends right now?' },
  { title: 'Explain a concept', prompt: 'Explain quantum computing in simple terms.' },
  { title: 'Career advice', prompt: 'How do I prepare for a software engineering interview?' },
  { title: 'Health & wellness', prompt: 'Give me a simple 20-minute daily workout plan.' },
  { title: 'Learn something new', prompt: 'Teach me the basics of personal finance.' },
  { title: 'Creative writing', prompt: 'Write a short story about a robot who learns to paint.' },
]

const QUIZ_TOPICS = ['General knowledge', 'Science', 'History', 'Computers', 'Mathematics', 'Current affairs']

export default function ViewPanel({ view, t, chats, onOpenChat, onPrefill }) {
  const saved = chats.filter((c) => c.saved)

  if (view === 'explore') {
    return (
      <Panel icon={Compass} title={t('explore')} subtitle="Discover things to ask ACPL AI">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {EXPLORE_TOPICS.map((topic) => (
            <button
              key={topic.title}
              onClick={() => onPrefill(topic.prompt)}
              className="group text-left p-4 rounded-2xl border border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 hover:border-brand-400 transition-colors"
            >
              <p className="font-semibold text-sm mb-1">{topic.title}</p>
              <p className="text-xs text-steel-400 line-clamp-2">{topic.prompt}</p>
              <ArrowRight size={14} className="mt-2 text-steel-300 group-hover:text-brand-500 transition-colors" />
            </button>
          ))}
        </div>
      </Panel>
    )
  }

  if (view === 'library') {
    return (
      <Panel icon={LibraryBig} title={t('library')} subtitle="Your saved chats">
        {saved.length === 0 ? (
          <Empty text="No saved chats yet. Hover a chat in the sidebar and tap the bookmark icon to save it." />
        ) : (
          <div className="space-y-2 max-w-xl">
            {saved.map((chat) => (
              <button
                key={chat.id}
                onClick={() => onOpenChat(chat.id)}
                className="w-full flex items-center gap-3 p-3 rounded-xl border border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 hover:border-brand-400 text-left"
              >
                <Bookmark size={16} className="text-amber-500 shrink-0" fill="currentColor" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{chat.title}</p>
                  <p className="text-xs text-steel-400">{new Date(chat.updated_at).toLocaleDateString()}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </Panel>
    )
  }

  if (view === 'files') {
    return (
      <Panel icon={FolderOpen} title={t('files')} subtitle="Files you share with ACPL AI">
        <Empty text="Upload images or PDFs from the chat input (📎) — ACPL AI will read and answer questions about them. Uploaded files stay inside their chat." />
      </Panel>
    )
  }

  if (view === 'quiz') {
    return (
      <Panel icon={ListTodo} title={t('quiz')} subtitle="Test yourself — ACPL AI builds a quiz for you">
        <div className="flex flex-wrap gap-2 max-w-2xl">
          {QUIZ_TOPICS.map((topic) => (
            <button
              key={topic}
              onClick={() => onPrefill(`Create a 5-question multiple-choice quiz about ${topic}. Ask one question at a time and wait for my answer before revealing the correct one.`)}
              className="px-4 py-2 rounded-full border border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 text-sm hover:border-brand-400 hover:text-brand-500 transition-colors"
            >
              {topic}
            </button>
          ))}
        </div>
        <p className="text-xs text-steel-400 mt-4">Pick a topic or type your own quiz request below.</p>
      </Panel>
    )
  }

  return null
}

function Panel({ icon: Icon, title, subtitle, children }) {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
        <div className="flex items-center gap-3 mb-1">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-500/10 text-brand-500">
            <Icon size={20} />
          </span>
          <h2 className="text-2xl font-bold">{title}</h2>
        </div>
        <p className="text-sm text-steel-400 mb-6 ml-13">{subtitle}</p>
        {children}
      </div>
    </div>
  )
}

function Empty({ text }) {
  return (
    <div className="max-w-md p-6 rounded-2xl border border-dashed border-steel-300 dark:border-steel-700 text-sm text-steel-400">
      {text}
    </div>
  )
}
