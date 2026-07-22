import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Plus, Search, Compass, LibraryBig, FolderOpen, ListTodo, History,
  LogOut, PanelLeftClose, PanelLeftOpen, Trash2, Bookmark, Camera,
  Link2, Check, Download, ChevronUp, ChevronDown,
} from 'lucide-react'
import { groupChats } from '../lib/store.js'

const NAV = [
  { id: 'explore', icon: Compass, key: 'explore' },
  { id: 'library', icon: LibraryBig, key: 'library' },
  { id: 'files', icon: FolderOpen, key: 'files' },
  { id: 'quiz', icon: ListTodo, key: 'quiz' },
  { id: 'history', icon: History, key: 'history' },
]

const RAIL_W = 68
const PANEL_W = 288

// One continuous surface morphs between the two widths, so the icons never
// move — only the space to their right opens up.
const MORPH = { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 }

// Labels trail the width slightly on the way out and lead on the way in,
// which is what stops the text from looking like it is being squeezed.
const label = (open) => ({
  animate: { opacity: open ? 1 : 0, x: open ? 0 : -6 },
  transition: { duration: 0.16, delay: open ? 0.07 : 0, ease: 'easeOut' },
})

function Label({ open, className = '', children }) {
  return (
    <motion.span
      initial={false}
      {...label(open)}
      className={`whitespace-nowrap text-sm font-medium pr-3 ${className}`}
    >
      {children}
    </motion.span>
  )
}

function Row({ open, icon: Icon, iconSize = 18, text, active, onClick, title, tone = '' }) {
  return (
    <button
      onClick={onClick}
      title={title || text}
      className={`flex items-center h-10 rounded-xl w-full transition-colors overflow-hidden
        ${tone || (active
          ? 'bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-400'
          : 'text-steel-500 dark:text-steel-400 hover:bg-steel-100 dark:hover:bg-steel-800 hover:text-brand-500')}`}
    >
      <span className="w-10 h-10 grid place-items-center shrink-0">
        <Icon size={iconSize} />
      </span>
      <Label open={open}>{text}</Label>
    </button>
  )
}

function ScrollNudge({ edge, onClick }) {
  const up = edge === 'up'
  return (
    <motion.button
      initial={{ opacity: 0, y: up ? 4 : -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: up ? 4 : -4 }}
      transition={{ duration: 0.15 }}
      onClick={onClick}
      title={up ? 'Scroll up' : 'Scroll down'}
      className={`absolute left-1/2 -translate-x-1/2 z-10 grid place-items-center
                  w-8 h-5 rounded-full border border-steel-200/80 dark:border-white/10
                  bg-white/90 dark:bg-steel-800/90 backdrop-blur
                  text-steel-400 hover:text-brand-500 shadow-sm transition-colors
                  ${up ? 'top-0.5' : 'bottom-0.5'}`}
    >
      {up ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
    </motion.button>
  )
}

export default function Sidebar({
  t, user, avatar, onChangeAvatar, chats, activeChatId, mobileOpen, view,
  messages, activeChat,
  onNewChat, onOpenChat, onDeleteChat, onToggleSaved, onLogout,
  onCloseMobile, onView,
}) {
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(() => localStorage.getItem('acpl_pinned') === '1')
  const avatarInputRef = useRef(null)
  const hoverTimer = useRef(null)
  const scrollRef = useRef(null)
  const scrollBodyRef = useRef(null)
  // Collapsed, there is no scrollbar to hint that icons are cut off, so a
  // chevron appears at whichever edge still has content behind it.
  const [nudge, setNudge] = useState({ up: false, down: false })

  const open = pinned || hovered

  useEffect(() => localStorage.setItem('acpl_pinned', pinned ? '1' : '0'), [pinned])

  // Hover intent: brushing past on the way to the chat shouldn't open it,
  // and slipping a few pixels off the edge shouldn't snap it shut mid-click.
  const intend = (next) => {
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => setHovered(next), next ? 120 : 250)
  }
  useEffect(() => () => clearTimeout(hoverTimer.current), [])

  const syncNudge = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setNudge({
      up: el.scrollTop > 4,
      down: el.scrollTop + el.clientHeight < el.scrollHeight - 4,
    })
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    const body = scrollBodyRef.current
    if (!el || !body) return
    syncNudge()
    // Watch the viewport and the content: either changing can flip whether
    // there is anything left to scroll to.
    const ro = new ResizeObserver(syncNudge)
    ro.observe(el)
    ro.observe(body)
    return () => ro.disconnect()
  }, [syncNudge])

  const scrollRail = (dir) => {
    const el = scrollRef.current
    el?.scrollBy({ top: dir * el.clientHeight * 0.7, behavior: 'smooth' })
  }

  const filtered = useMemo(
    () => chats.filter((c) => c.title.toLowerCase().includes(query.toLowerCase())),
    [chats, query]
  )
  const groups = useMemo(() => groupChats(filtered), [filtered])

  // A fresh reveal always starts from an unfiltered list.
  useEffect(() => { if (!open) setQuery('') }, [open])

  const initials = (user.name || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

  const exportChat = () => {
    if (!messages?.length) return
    const md = [
      `# ${activeChat?.title || 'ACPL AI chat'}`,
      `_Exported ${new Date().toLocaleString()}_`,
      '',
      ...messages.map((m) => `**${m.role === 'user' ? user.name : 'ACPL AI'}:**\n\n${m.content}\n`),
    ].join('\n')
    const blob = new Blob([md], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${(activeChat?.title || 'acpl-chat').replace(/[^\w -]/g, '')}.md`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const copyLink = async () => {
    const url = activeChat ? `${location.origin}/?chat=${activeChat.id}` : location.origin
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const divider = <div className="mx-3.5 my-2 border-t border-steel-200 dark:border-steel-800" />

  // `isOpen` is a parameter rather than the closure value so the mobile
  // drawer can render the same surface permanently expanded. `tracked` marks
  // the one instance whose scroll position drives the chevrons.
  const surface = ({ isOpen, onPinClick, pinIcon, pinTitle, tracked }) => (
    <div className="h-full flex flex-col overflow-hidden
                    bg-white/90 dark:bg-steel-900/85 backdrop-blur-xl
                    border-r border-steel-200/70 dark:border-steel-800/70">
      {/* Brand + pin */}
      <div className="px-3.5 pt-3.5 pb-1">
        <Row
          open={isOpen}
          icon={pinIcon}
          text="ACPL AI"
          onClick={onPinClick}
          title={pinTitle}
          tone="text-steel-600 dark:text-steel-300 hover:bg-steel-100 dark:hover:bg-steel-800"
        />
      </div>

      {/* New chat */}
      <div className="px-3.5">
        <button
          onClick={onNewChat}
          title={t('newChat')}
          className="flex items-center h-10 w-full rounded-xl overflow-hidden text-white shadow-sm
                     bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-500 hover:to-brand-400 transition-colors"
        >
          <span className="w-10 h-10 grid place-items-center shrink-0"><Plus size={18} /></span>
          <Label open={isOpen}>{t('newChat')}</Label>
        </button>
      </div>

      {/* Search */}
      <div className="px-3.5 pt-2">
        <div className="flex items-center h-10 w-full rounded-xl overflow-hidden
                        bg-steel-100 dark:bg-steel-800/70 border border-transparent focus-within:border-brand-400">
          <span className="w-10 h-10 grid place-items-center shrink-0 text-steel-400">
            <Search size={17} />
          </span>
          <motion.input
            initial={false}
            {...label(isOpen)}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchChats')}
            tabIndex={isOpen ? 0 : -1}
            className="bg-transparent outline-none text-sm w-full pr-3 placeholder:text-steel-400"
          />
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <div
          ref={tracked ? scrollRef : null}
          onScroll={tracked ? syncNudge : undefined}
          className={`h-full overflow-y-auto overflow-x-hidden
            ${isOpen ? '' : '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'}`}
        >
        <div ref={tracked ? scrollBodyRef : null}>
      {divider}

      <nav className="px-3.5 space-y-0.5">
        {NAV.map(({ id, icon: Icon, key }) => (
          <Row
            key={id}
            open={isOpen}
            icon={Icon}
            text={t(key)}
            active={view === id}
            onClick={() => onView(id === 'history' ? 'chat' : id)}
          />
        ))}
      </nav>

      {divider}

      <div className="px-3.5 space-y-0.5">
        <Row
          open={isOpen}
          icon={copied ? Check : Link2}
          iconSize={17}
          text={copied ? 'Copied!' : t('copyLink')}
          onClick={copyLink}
          title={t('copyLink')}
          tone={copied ? 'text-brand-500' : ''}
        />
        <Row open={isOpen} icon={Download} iconSize={17} text={t('exportChat')} onClick={exportChat} />
      </div>

      {/* History — fades in behind the width, and is inert while collapsed */}
      <motion.div
        initial={false}
        animate={{ opacity: isOpen ? 1 : 0 }}
        transition={{ duration: 0.18, delay: isOpen ? 0.08 : 0 }}
        className={`px-3.5 pt-3 pb-2 space-y-4 ${isOpen ? '' : 'hidden'}`}
      >
        {groups.length === 0 && (
          <p className="text-xs text-steel-400 px-2 whitespace-nowrap">No chats yet — start one!</p>
        )}
        {groups.map((g) => (
          <div key={g.label} className="w-[260px]">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-steel-400 px-2 mb-1">
              {t(g.label)}
            </p>
            {g.chats.map((chat) => (
              <div
                key={chat.id}
                className={`group flex items-center rounded-lg text-sm
                  ${chat.id === activeChatId ? 'bg-steel-100 dark:bg-steel-800' : 'hover:bg-steel-100 dark:hover:bg-steel-800/60'}`}
              >
                <button
                  onClick={() => onOpenChat(chat.id)}
                  className="flex-1 min-w-0 text-left px-2 py-2 truncate text-steel-700 dark:text-steel-300"
                  title={chat.title}
                >
                  {chat.title}
                </button>
                <button
                  onClick={() => onToggleSaved(chat)}
                  className={`p-1.5 rounded-md opacity-0 group-hover:opacity-100 hover:bg-steel-200 dark:hover:bg-steel-700
                    ${chat.saved ? 'text-amber-500 opacity-100' : 'text-steel-400'}`}
                  title={chat.saved ? 'Unsave' : 'Save'}
                >
                  <Bookmark size={14} fill={chat.saved ? 'currentColor' : 'none'} />
                </button>
                <button
                  onClick={() => onDeleteChat(chat.id)}
                  className="p-1.5 mr-1 rounded-md opacity-0 group-hover:opacity-100 text-steel-400 hover:text-red-500 hover:bg-steel-200 dark:hover:bg-steel-700"
                  title="Delete"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ))}
      </motion.div>
        </div>
        </div>

        {/* Collapsed there is no scrollbar, so surface a nudge at whichever
            edge still has icons behind it */}
        <AnimatePresence>
          {tracked && !isOpen && nudge.up && (
            <ScrollNudge key="up" edge="up" onClick={() => scrollRail(-1)} />
          )}
          {tracked && !isOpen && nudge.down && (
            <ScrollNudge key="down" edge="down" onClick={() => scrollRail(1)} />
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <div className="border-t border-steel-200 dark:border-steel-800 px-3.5 py-2 space-y-0.5">
        <div className="flex items-center h-10 w-full rounded-xl overflow-hidden">
          <span className="w-10 h-10 grid place-items-center shrink-0">
            <button
              onClick={() => avatarInputRef.current?.click()}
              className="group relative w-9 h-9 rounded-full overflow-hidden"
              title={avatar ? 'Change profile photo' : 'Add profile photo'}
            >
              {avatar ? (
                <img src={avatar} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <span className="grid place-items-center w-full h-full bg-gradient-to-br from-brand-500 to-steel-400 text-white text-sm font-bold">
                  {initials}
                </span>
              )}
              <span className="absolute inset-0 grid place-items-center bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera size={14} />
              </span>
            </button>
          </span>
          <motion.div initial={false} {...label(isOpen)} className="min-w-0 w-[220px] pr-3">
            <p className="text-sm font-semibold truncate">{user.name}</p>
            <p className="text-xs text-steel-400 truncate">{user.email}</p>
          </motion.div>
        </div>
        <Row
          open={isOpen}
          icon={LogOut}
          iconSize={17}
          text={t('logout')}
          onClick={onLogout}
          tone="text-steel-400 hover:text-red-500 hover:bg-steel-100 dark:hover:bg-steel-800"
        />
      </div>
    </div>
  )

  return (
    <>
      {/* One picker for every avatar button on the page */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) onChangeAvatar(e.target.files[0])
          e.target.value = ''
        }}
      />

      {/* Desktop. The outer element holds the layout slot: it only grows when
          pinned, so a hover reveal floats over the chat and shifts nothing. */}
      <motion.div
        initial={false}
        animate={{ width: pinned ? PANEL_W : RAIL_W }}
        transition={MORPH}
        onMouseEnter={() => intend(true)}
        onMouseLeave={() => intend(false)}
        className="hidden md:block relative shrink-0 z-50"
      >
        <motion.div
          initial={false}
          animate={{
            width: open ? PANEL_W : RAIL_W,
            boxShadow: open && !pinned
              ? '0 24px 60px -20px rgb(0 0 0 / 0.35)'
              : '0 0px 0px 0px rgb(0 0 0 / 0)',
          }}
          transition={MORPH}
          className="absolute inset-y-0 left-0"
        >
          {surface({
            isOpen: open,
            onPinClick: () => setPinned((p) => !p),
            pinIcon: pinned ? PanelLeftClose : PanelLeftOpen,
            pinTitle: pinned ? 'Unpin sidebar' : 'Keep sidebar open',
            tracked: true,
          })}
        </motion.div>
      </motion.div>

      {/* Mobile: off-canvas drawer, always expanded */}
      <aside
        className={`md:hidden fixed z-50 inset-y-0 left-0 w-72 shrink-0 shadow-2xl transition-transform duration-200
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {surface({
          isOpen: true,
          onPinClick: onCloseMobile,
          pinIcon: PanelLeftClose,
          pinTitle: 'Close',
        })}
      </aside>
    </>
  )
}
