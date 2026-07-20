import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import AuthPage from './components/AuthPage.jsx'
import Sidebar from './components/Sidebar.jsx'
import TopBar from './components/TopBar.jsx'
import Hero from './components/Hero.jsx'
import ChatArea from './components/ChatArea.jsx'
import InputBar from './components/InputBar.jsx'
import QuickActions from './components/QuickActions.jsx'
import HelpWidget from './components/HelpWidget.jsx'
import ViewPanel from './components/ViewPanel.jsx'
import Ambient from './components/Ambient.jsx'
import { getUser, onAuthChange, signOut } from './lib/auth.js'
import * as store from './lib/store.js'
import { streamChat, generateTitle } from './lib/api.js'
import { makeT } from './lib/i18n.js'
import { loadAvatar, saveAvatar, clearAvatar, fileToAvatar } from './lib/avatar.js'
import acplLogo from './assets/acpl-logo.svg'

export default function App() {
  const [user, setUser] = useState(undefined) // undefined = loading
  const [theme, setTheme] = useState(() => localStorage.getItem('acpl_theme') || 'dark')
  const [lang, setLang] = useState(() => localStorage.getItem('acpl_lang') || 'en')
  const [autoRun, setAutoRun] = useState(() => localStorage.getItem('acpl_autorun') === '1')
  // Desktop navigation is a permanent icon rail that reveals the full panel
  // on hover, so there is no open/closed state to track here.
  const [mobileSidebar, setMobileSidebar] = useState(false)
  const [chats, setChats] = useState([])
  const [activeChatId, setActiveChatId] = useState(null)
  const [messages, setMessages] = useState([])
  const [streaming, setStreaming] = useState(false)
  const [view, setView] = useState('chat') // chat | explore | library | files | quiz
  const [draft, setDraft] = useState('')
  const [avatar, setAvatar] = useState(null)
  const abortRef = useRef(null)

  const t = makeT(lang)

  // Theme / persistence
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('acpl_theme', theme)
  }, [theme])
  useEffect(() => localStorage.setItem('acpl_lang', lang), [lang])
  useEffect(() => localStorage.setItem('acpl_autorun', autoRun ? '1' : '0'), [autoRun])

  // Auth bootstrap
  useEffect(() => {
    getUser().then(setUser)
    return onAuthChange(setUser)
  }, [])

  // Load chats + avatar when user changes
  useEffect(() => {
    if (!user) { setChats([]); setActiveChatId(null); setMessages([]); setAvatar(null); return }
    setAvatar(loadAvatar(user.id))
    store.listChats(user.id).then(setChats).catch(console.error)
  }, [user])

  const changeAvatar = useCallback(async (file) => {
    try {
      const dataUrl = await fileToAvatar(file)
      saveAvatar(user.id, dataUrl)
      setAvatar(dataUrl)
    } catch (err) {
      alert(err.message)
    }
  }, [user])

  const removeAvatar = useCallback(() => {
    clearAvatar(user.id)
    setAvatar(null)
  }, [user])

  const openChat = useCallback(async (chatId) => {
    setView('chat')
    setActiveChatId(chatId)
    setMobileSidebar(false)
    setMessages(chatId ? await store.listMessages(chatId) : [])
  }, [])

  const newChat = useCallback(() => {
    abortRef.current?.abort()
    setView('chat')
    setActiveChatId(null)
    setMessages([])
    setMobileSidebar(false)
  }, [])

  const sendMessage = useCallback(async (text, attachments = []) => {
    if (!text.trim() && attachments.length === 0) return
    setView('chat')
    setStreaming(true)

    let chatId = activeChatId
    let isNewChat = false
    try {
      if (!chatId) {
        const chat = await store.createChat(user.id)
        chatId = chat.id
        isNewChat = true
        setActiveChatId(chatId)
        setChats((cs) => [chat, ...cs])
      }

      const shownText = attachments.length
        ? `${text}\n\n${attachments.map((a) => `📎 ${a.name}`).join('  ')}`
        : text
      const userMsg = { id: crypto.randomUUID(), role: 'user', content: shownText, attachments }
      const history = [...messages, userMsg]
      setMessages([...history, { id: 'streaming', role: 'assistant', content: '' }])
      await store.addMessage(chatId, { role: 'user', content: shownText })

      const controller = new AbortController()
      abortRef.current = controller
      const apiMessages = history.map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments || [],
      }))
      const full = await streamChat({
        messages: apiMessages,
        mode: localStorage.getItem('acpl_mode') || 'medium',
        signal: controller.signal,
        onDelta: (_d, sofar) =>
          setMessages([...history, { id: 'streaming', role: 'assistant', content: sofar }]),
      })

      const assistantMsg = await store.addMessage(chatId, { role: 'assistant', content: full })
      setMessages([...history, assistantMsg])
      await store.updateChat(user.id, chatId, {})

      if (isNewChat) {
        const title = await generateTitle(text)
        await store.updateChat(user.id, chatId, { title })
      }
      setChats(await store.listChats(user.id))
    } catch (err) {
      if (err.name !== 'AbortError') {
        setMessages((ms) => [
          ...ms.filter((m) => m.id !== 'streaming'),
          { id: crypto.randomUUID(), role: 'assistant', content: `⚠️ ${err.message}` },
        ])
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }, [activeChatId, messages, user])

  const stopStreaming = useCallback(() => abortRef.current?.abort(), [])

  const handleDeleteChat = useCallback(async (chatId) => {
    await store.deleteChat(user.id, chatId)
    setChats((cs) => cs.filter((c) => c.id !== chatId))
    if (chatId === activeChatId) newChat()
  }, [user, activeChatId, newChat])

  const handleToggleSaved = useCallback(async (chat) => {
    await store.updateChat(user.id, chat.id, { saved: !chat.saved })
    setChats(await store.listChats(user.id))
  }, [user])

  const handleLogout = useCallback(async () => {
    await signOut()
    setUser(null)
  }, [])

  const prefillAndFocus = useCallback((text) => {
    setView('chat')
    setDraft(text)
  }, [])

  if (user === undefined) {
    return (
      <div className="h-full grid place-items-center bg-steel-50 dark:bg-steel-950">
        <div className="orb"><div className="orb-core" /><div className="orb-ring" /><div className="orb-logo"><img src={acplLogo} alt="ACPL" /></div></div>
      </div>
    )
  }
  if (!user) return <AuthPage t={t} />

  const activeChat = chats.find((c) => c.id === activeChatId)
  const showHero = view === 'chat' && messages.length === 0

  return (
    <div className="h-full flex bg-steel-50 dark:bg-steel-950 text-steel-900 dark:text-steel-100">
      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {mobileSidebar && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/50 md:hidden"
            onClick={() => setMobileSidebar(false)}
          />
        )}
      </AnimatePresence>

      <Sidebar
        t={t}
        user={user}
        avatar={avatar}
        onChangeAvatar={changeAvatar}
        chats={chats}
        activeChatId={activeChatId}
        messages={messages}
        activeChat={activeChat}
        mobileOpen={mobileSidebar}
        view={view}
        onNewChat={newChat}
        onOpenChat={openChat}
        onDeleteChat={handleDeleteChat}
        onToggleSaved={handleToggleSaved}
        onLogout={handleLogout}
        onCloseMobile={() => setMobileSidebar(false)}
        onView={(v) => { setView(v); setMobileSidebar(false) }}
      />

      <div className="flex-1 flex flex-col min-w-0 relative">
        <TopBar
          t={t}
          user={user}
          avatar={avatar}
          onRemoveAvatar={removeAvatar}
          theme={theme}
          autoRun={autoRun}
          chats={chats}
          activeChat={activeChat}
          onToggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
          onToggleAutoRun={() => setAutoRun((a) => !a)}
          onOpenMobileSidebar={() => setMobileSidebar(true)}
        />

        <main className="flex-1 flex flex-col min-h-0 relative">
          <Ambient intense={showHero || view !== 'chat'} />

          <div className="relative z-10 flex-1 flex flex-col min-h-0">
          {view !== 'chat' ? (
            <ViewPanel view={view} t={t} chats={chats} onOpenChat={openChat} onPrefill={prefillAndFocus} />
          ) : showHero ? (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="min-h-full flex items-center justify-center px-3 md:px-6 py-3">
                <Hero user={user} lang={lang} t={t} />
              </div>
            </div>
          ) : (
            <ChatArea messages={messages} streaming={streaming} user={user} avatar={avatar} />
          )}

          {(view === 'chat' || view === 'quiz' || view === 'explore') && (
            <div className="relative z-20 shrink-0 px-3 pb-2 md:px-6 w-full max-w-3xl mx-auto">
              {showHero && <QuickActions onPick={prefillAndFocus} />}
              <InputBar
                t={t}
                streaming={streaming}
                autoRun={autoRun}
                draft={draft}
                onDraftUsed={() => setDraft('')}
                onSend={sendMessage}
                onStop={stopStreaming}
                activeChat={activeChat}
                messages={messages}
                onToggleSaved={handleToggleSaved}
                onShowSaved={() => setView('library')}
              />
              <p className="text-center text-[11px] text-steel-400 dark:text-steel-500 mt-2 pb-1">
                {t('disclaimer')}{' '}
                <a href="https://www.acpl.com" target="_blank" rel="noreferrer" className="underline decoration-steel-300 hover:text-brand-500 hover:decoration-brand-500">
                  www.acpl.com
                </a>
              </p>
            </div>
          )}
          </div>
        </main>

        <HelpWidget lang={lang} onLang={setLang} />
      </div>
    </div>
  )
}
