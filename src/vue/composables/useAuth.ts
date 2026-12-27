import { readonly, ref } from 'vue';
import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabaseBrowser } from '../supabase';

export interface ReaderProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  provider: 'email' | 'google';
  emailConfirmed: boolean;
}

interface ProfileRow {
  id: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
}

const currentUser = ref<ReaderProfile | null>(null);
const initialized = ref(false);
let initialization: Promise<void> | null = null;

function browserClient() {
  const client = supabaseBrowser();
  if (!client) throw new Error('Authentication is only available in the browser.');
  return client;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function toReader(authUser: SupabaseUser, profile?: ProfileRow | null): ReaderProfile {
  const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const email = authUser.email || profile?.email || '';
  const fallbackName = text(metadata.full_name) || text(metadata.name) || profile?.name || email.split('@')[0] || 'পাঠক';
  const provider = authUser.app_metadata?.provider === 'google' || authUser.identities?.some((identity) => identity.provider === 'google')
    ? 'google'
    : 'email';
  return {
    id: authUser.id,
    name: profile?.name?.trim() || fallbackName,
    email,
    avatarUrl: profile?.avatar_url || text(metadata.avatar_url) || text(metadata.picture) || '',
    provider,
    emailConfirmed: Boolean(authUser.email_confirmed_at),
  };
}

function applySession(session: Session | null): void {
  currentUser.value = session?.user ? toReader(session.user) : null;
  initialized.value = true;
}

/** Restore the reader session after hydration, never during SSR. */
export function initializeAuth(): Promise<void> {
  if (import.meta.env.SSR || typeof window === 'undefined') return Promise.resolve();
  if (initialization) return initialization;
  const client = supabaseBrowser();
  if (!client) {
    initialized.value = true;
    return Promise.resolve();
  }

  initialization = (async () => {
    client.auth.onAuthStateChange((_event, session) => applySession(session));
    const { data, error } = await client.auth.getSession();
    if (error) {
      initialized.value = true;
      return;
    }
    applySession(data.session);
  })().catch(() => {
    initialized.value = true;
  });
  return initialization;
}

/** Create or fill the reader's own profile row using their user JWT and RLS. */
async function ensureProfile(authUser: SupabaseUser): Promise<ReaderProfile> {
  const client = browserClient();
  const { data: existing, error: readError } = await client
    .from('profiles')
    .select('id,name,email,avatar_url')
    .eq('id', authUser.id)
    .maybeSingle();
  if (readError) throw readError;

  const reader = toReader(authUser, existing as ProfileRow | null);
  const { data: saved, error } = await client
    .from('profiles')
    .upsert(
      {
        id: authUser.id,
        name: reader.name,
        email: reader.email,
        avatar_url: reader.avatarUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    )
    .select('id,name,email,avatar_url')
    .single();
  if (error) throw error;

  const savedReader = toReader(authUser, saved as ProfileRow);
  currentUser.value = savedReader;
  return savedReader;
}

export async function signInReader(email: string, password: string): Promise<ReaderProfile> {
  const client = browserClient();
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  if (!data.user) throw new Error('No reader session was returned.');
  applySession(data.session);
  return ensureProfile(data.user);
}

export async function registerReader(input: { name: string; email: string; password: string }): Promise<{ needsConfirmation: boolean }> {
  const client = browserClient();
  const name = input.name.trim();
  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: { data: { full_name: name, name } },
  });
  if (error) throw error;
  if (data.session && data.user) {
    applySession(data.session);
    await ensureProfile(data.user);
  }
  return { needsConfirmation: !data.session };
}

export async function signInWithGoogle(): Promise<void> {
  const client = browserClient();
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/auth/callback` },
  });
  if (error) throw error;
}

export async function signOutReader(): Promise<void> {
  const client = browserClient();
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) throw error;
  applySession(null);
}

/** Validate the current token with Supabase and refresh the editable profile. */
export async function refreshReaderProfile(): Promise<ReaderProfile | null> {
  const client = browserClient();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) {
    applySession(null);
    return null;
  }
  return ensureProfile(data.user);
}

export async function updateReaderProfile(input: { name: string; avatarUrl?: string }): Promise<ReaderProfile> {
  const client = browserClient();
  const { data: current, error: currentError } = await client.auth.getUser();
  if (currentError) throw currentError;
  if (!current.user) throw new Error('Your session has expired. Please sign in again.');

  const name = input.name.trim();
  const metadata = (current.user.user_metadata ?? {}) as Record<string, unknown>;
  const avatarUrl = input.avatarUrl ?? (currentUser.value?.avatarUrl || text(metadata.avatar_url) || text(metadata.picture) || '');
  const { data, error } = await client.auth.updateUser({ data: { full_name: name, name, avatar_url: avatarUrl } });
  if (error) throw error;
  const authUser = data.user || current.user;

  const { data: saved, error: profileError } = await client
    .from('profiles')
    .upsert(
      {
        id: authUser.id,
        name,
        email: authUser.email || currentUser.value?.email || '',
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    )
    .select('id,name,email,avatar_url')
    .single();
  if (profileError) throw profileError;

  const reader = toReader(authUser, saved as ProfileRow);
  currentUser.value = reader;
  return reader;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const client = browserClient();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw error;
}

export async function updateReaderPassword(password: string): Promise<void> {
  const client = browserClient();
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
}

/** Finish either PKCE or implicit OAuth redirects and create the reader profile. */
export async function completeOAuthCallback(): Promise<ReaderProfile | null> {
  const client = browserClient();
  const params = new URLSearchParams(window.location.search);
  if (params.get('error')) throw new Error('Google sign-in could not be completed.');
  await initializeAuth();

  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  let session = data.session;
  const code = params.get('code');
  // detectSessionInUrl normally handles this first. This fallback covers a
  // callback loaded before the client finished its initialization.
  if (!session && code) {
    const exchanged = await client.auth.exchangeCodeForSession(code);
    if (exchanged.error) throw exchanged.error;
    session = exchanged.data.session;
    applySession(session);
  }
  if (!session?.user) return null;
  return ensureProfile(session.user);
}

export function safeNextPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/profile';
  // A browser can treat backslashes and encoded slashes as URL separators.
  // Keep post-login navigation on the site's own router, never on another host.
  if (value.includes('\\') || /[\u0000-\u001f\u007f]|%2f|%5c/i.test(value)) return '/profile';
  try {
    const parsed = new URL(value, 'https://reader.local');
    if (parsed.origin !== 'https://reader.local' || !parsed.pathname.startsWith('/')) return '/profile';
  } catch {
    return '/profile';
  }
  return value;
}

export function authErrorMessage(error: unknown): string {
  const candidate = error as { code?: string; message?: string };
  const code = candidate?.code || '';
  const message = candidate?.message || '';
  if (/invalid_credentials|invalid login credentials/i.test(`${code} ${message}`)) return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।';
  if (/email_not_confirmed|email not confirmed/i.test(`${code} ${message}`)) return 'ইমেইল যাচাই করা হয়নি। ইমেইলের লিংকটি খুলুন।';
  if (/user_already_exists|already registered/i.test(`${code} ${message}`)) return 'এই ইমেইলে ইতিমধ্যে একটি অ্যাকাউন্ট আছে। লগইন করুন।';
  if (/weak_password|password/i.test(code) && /weak|short/i.test(message)) return 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';
  if (/oauth_provider_not_enabled|provider_not_enabled|redirect_to_not_allowed/i.test(code)) return 'Google লগইন বা রিডাইরেক্ট এখনো কনফিগার করা হয়নি।';
  if (/network|fetch|failed to fetch/i.test(message)) return 'সার্ভারের সঙ্গে সংযোগ করা যায়নি। আবার চেষ্টা করুন।';
  return 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।';
}

export function useAuth() {
  return { user: readonly(currentUser), ready: readonly(initialized) };
}
