import { useEffect, useRef, useState } from 'react'
import {
  MoreVertical, Menu, Sun, Moon,
  BarChart3, User, CreditCard, Zap,
} from 'lucide-react'
import acplLogo from '../assets/acpl-logo.svg'

export default function TopBar({
  t, user, avatar, onRemoveAvatar, theme, autoRun, chats, activeChat,
  onToggleTheme, onToggleAutoRun, onOpenMobileSidebar,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const iconBtn = 'p-2 rounded-xl text-steel-400 hover:text-brand-500 hover:bg-white/70 dark:hover:bg-white/5 transition-colors'

  return (
    /* Floating chrome — no full-width bar, so the orbit reads as the frame */
    <header className="relative z-30 flex items-start justify-between gap-2 px-3 md:px-6 pt-3 pb-1">
      <div className="flex items-center gap-2 min-w-0">
        <button onClick={onOpenMobileSidebar} className={`md:hidden ${iconBtn}`} title={t('history')}>
          <Menu size={19} />
        </button>
        <span className="flex items-center gap-2 min-w-0">
          <img src={acplLogo} alt="" className="w-5 h-5 shrink-0" draggable={false} />
          <span className="font-bold tracking-tight text-[15px] shrink-0">
            ACPL <span className="text-brand-500">AI</span>
          </span>
          {activeChat?.title && (
            <>
              <span className="hidden md:inline text-steel-300 dark:text-steel-700">/</span>
              <span className="hidden md:inline text-sm text-steel-400 truncate">{activeChat.title}</span>
            </>
          )}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenuOpen((o) => !o)} className={iconBtn} title={t('settings')}>
            <MoreVertical size={17} />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-steel-200 dark:border-white/10 bg-white dark:bg-steel-900 shadow-2xl p-2 z-50 text-sm">
              <p className="meta-label px-3 py-2">{t('settings')}</p>

              <div className="px-3 py-2 flex items-center gap-3">
                {avatar ? (
                  <img src={avatar} alt={user.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                ) : (
                  <User size={16} className="text-steel-400 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{user.name}</p>
                  <p className="text-xs text-steel-400 truncate">{user.email}</p>
                </div>
                {avatar && (
                  <button
                    onClick={onRemoveAvatar}
                    className="text-[11px] text-steel-400 hover:text-brand-500 shrink-0"
                    title="Remove profile photo"
                  >
                    Remove photo
                  </button>
                )}
              </div>

              <div className="px-3 py-2 flex items-center gap-3">
                <BarChart3 size={16} className="text-steel-400" />
                <div>
                  <p className="font-medium">Usage</p>
                  <p className="text-xs text-steel-400">{chats.length} chats · Free plan</p>
                </div>
              </div>

              <div className="px-3 py-2 flex items-center gap-3">
                <CreditCard size={16} className="text-steel-400" />
                <div>
                  <p className="font-medium">Payment</p>
                  <p className="text-xs text-steel-400">No payment method — Free plan</p>
                </div>
              </div>

              <div className="my-1 border-t border-steel-200 dark:border-white/10" />

              <button onClick={onToggleTheme} className="w-full px-3 py-2 flex items-center justify-between rounded-xl hover:bg-brand-50 dark:hover:bg-brand-500/10">
                <span className="flex items-center gap-3">
                  {theme === 'dark' ? <Moon size={16} className="text-steel-400" /> : <Sun size={16} className="text-steel-400" />}
                  Appearance
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-steel-100 dark:bg-steel-800 capitalize">{theme}</span>
              </button>

              <button onClick={onToggleAutoRun} className="w-full px-3 py-2 flex items-center justify-between rounded-xl hover:bg-brand-50 dark:hover:bg-brand-500/10">
                <span className="flex items-center gap-3">
                  <Zap size={16} className="text-steel-400" /> Auto-run voice input
                </span>
                <span className={`w-9 h-5 rounded-full transition-colors relative ${autoRun ? 'bg-brand-500' : 'bg-steel-300 dark:bg-steel-700'}`}>
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${autoRun ? 'left-[18px]' : 'left-0.5'}`} />
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
