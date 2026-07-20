import { supabase } from './supabase.js'

// Unified auth API. Uses Supabase when configured; otherwise a local
// browser-only fallback (accounts stored in localStorage) so the full
// login/signup/logout flow still works before Supabase keys are added.

const LOCAL_USERS = 'acpl_users'
const LOCAL_SESSION = 'acpl_session'

function localUsers() {
  try { return JSON.parse(localStorage.getItem(LOCAL_USERS)) || {} } catch { return {} }
}

function toUser(sbUser) {
  if (!sbUser) return null
  return {
    id: sbUser.id,
    email: sbUser.email,
    name: sbUser.user_metadata?.name || sbUser.email?.split('@')[0] || 'User',
  }
}

export async function getUser() {
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    return toUser(data.session?.user)
  }
  try { return JSON.parse(localStorage.getItem(LOCAL_SESSION)) } catch { return null }
}

export function onAuthChange(cb) {
  if (supabase) {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)))
    return () => data.subscription.unsubscribe()
  }
  return () => {}
}

export async function signUp({ name, email, password }) {
  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    })
    if (error) throw new Error(error.message)
    return toUser(data.user)
  }
  const users = localUsers()
  if (users[email]) throw new Error('An account with this email already exists.')
  users[email] = { name, password }
  localStorage.setItem(LOCAL_USERS, JSON.stringify(users))
  const user = { id: 'local-' + btoa(email).replace(/=/g, ''), email, name }
  localStorage.setItem(LOCAL_SESSION, JSON.stringify(user))
  return user
}

export async function signIn({ email, password }) {
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
    return toUser(data.user)
  }
  const rec = localUsers()[email]
  if (!rec || rec.password !== password) throw new Error('Invalid email or password.')
  const user = { id: 'local-' + btoa(email).replace(/=/g, ''), email, name: rec.name }
  localStorage.setItem(LOCAL_SESSION, JSON.stringify(user))
  return user
}

export async function signInWithGoogle() {
  if (!supabase) throw new Error('Google sign-in is coming soon — use email login for now.')
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  if (error) throw new Error(error.message)
}

export async function signOut() {
  if (supabase) {
    await supabase.auth.signOut()
  } else {
    localStorage.removeItem(LOCAL_SESSION)
  }
}
