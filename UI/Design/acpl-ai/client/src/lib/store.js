import { supabase } from './supabase.js'

// Chat + message persistence. Supabase tables when configured,
// localStorage otherwise. Shapes:
//   chat:    { id, user_id, title, saved, created_at, updated_at }
//   message: { id, chat_id, role, content, created_at }

const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()

const chatsKey = (userId) => `acpl_chats_${userId}`
const msgsKey = (chatId) => `acpl_msgs_${chatId}`

function readLS(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback } catch { return fallback }
}
const writeLS = (key, value) => localStorage.setItem(key, JSON.stringify(value))

export async function listChats(userId) {
  if (supabase) {
    const { data, error } = await supabase
      .from('chats')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return data
  }
  return readLS(chatsKey(userId), []).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export async function createChat(userId, title = 'New chat') {
  const chat = { id: uid(), user_id: userId, title, saved: false, created_at: now(), updated_at: now() }
  if (supabase) {
    const { error } = await supabase.from('chats').insert(chat)
    if (error) throw new Error(error.message)
    return chat
  }
  writeLS(chatsKey(userId), [chat, ...readLS(chatsKey(userId), [])])
  return chat
}

export async function updateChat(userId, chatId, patch) {
  const changes = { ...patch, updated_at: now() }
  if (supabase) {
    const { error } = await supabase.from('chats').update(changes).eq('id', chatId)
    if (error) throw new Error(error.message)
    return
  }
  const chats = readLS(chatsKey(userId), []).map((c) => (c.id === chatId ? { ...c, ...changes } : c))
  writeLS(chatsKey(userId), chats)
}

export async function deleteChat(userId, chatId) {
  if (supabase) {
    await supabase.from('messages').delete().eq('chat_id', chatId)
    const { error } = await supabase.from('chats').delete().eq('id', chatId)
    if (error) throw new Error(error.message)
    return
  }
  writeLS(chatsKey(userId), readLS(chatsKey(userId), []).filter((c) => c.id !== chatId))
  localStorage.removeItem(msgsKey(chatId))
}

export async function listMessages(chatId) {
  if (supabase) {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })
    if (error) throw new Error(error.message)
    return data
  }
  return readLS(msgsKey(chatId), [])
}

export async function addMessage(chatId, { role, content }) {
  const msg = { id: uid(), chat_id: chatId, role, content, created_at: now() }
  if (supabase) {
    const { error } = await supabase.from('messages').insert(msg)
    if (error) throw new Error(error.message)
    return msg
  }
  writeLS(msgsKey(chatId), [...readLS(msgsKey(chatId), []), msg])
  return msg
}

// Group chats into Today / Yesterday / Previous 2 days / Previous week / Older
export function groupChats(chats) {
  const groups = [
    { label: 'today', chats: [] },
    { label: 'yesterday', chats: [] },
    { label: 'prev2days', chats: [] },
    { label: 'prevweek', chats: [] },
    { label: 'older', chats: [] },
  ]
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const today = startOfDay(new Date())
  for (const chat of chats) {
    const days = Math.floor((today - startOfDay(new Date(chat.updated_at))) / 86400000)
    if (days <= 0) groups[0].chats.push(chat)
    else if (days === 1) groups[1].chats.push(chat)
    else if (days <= 3) groups[2].chats.push(chat)
    else if (days <= 7) groups[3].chats.push(chat)
    else groups[4].chats.push(chat)
  }
  return groups.filter((g) => g.chats.length > 0)
}
