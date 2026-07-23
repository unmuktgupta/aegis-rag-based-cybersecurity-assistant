import { LibraryBig, Bookmark, History, MessageSquare } from 'lucide-react'
import FilesWorkspace from './FilesWorkspace.jsx'
import QuizWorkspace from './QuizWorkspace.jsx'
import { groupChats } from '../lib/store.js'

export default function ViewPanel({ view, t, chats, onOpenChat }) {
  const saved = chats.filter((c) => c.saved)

  if (view === 'history') {
    const groups = groupChats(chats)
    return (
      <Panel icon={History} title={t('history')} subtitle="Every chat you've had with Aegis">
        {chats.length === 0 ? (
          <Empty text="No chats yet — start one and it'll show up here." />
        ) : (
          <div className="space-y-6 max-w-xl">
            {groups.map((g) => (
              <div key={g.label}>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-steel-400 mb-2">
                  {t(g.label)}
                </p>
                <div className="space-y-2">
                  {g.chats.map((chat) => (
                    <button
                      key={chat.id}
                      onClick={() => onOpenChat(chat.id)}
                      className="w-full flex items-center gap-3 p-3 rounded-xl border border-steel-200 dark:border-steel-800 bg-white dark:bg-steel-900 hover:border-brand-400 text-left transition-colors"
                    >
                      <MessageSquare size={16} className="text-steel-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{chat.title}</p>
                        <p className="text-xs text-steel-400">
                          {new Date(chat.updated_at).toLocaleString()}
                        </p>
                      </div>
                      {chat.saved && (
                        <Bookmark size={14} className="text-amber-500 shrink-0" fill="currentColor" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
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
    return <FilesWorkspace />
  }

  if (view === 'quiz') {
    return <QuizWorkspace />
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
