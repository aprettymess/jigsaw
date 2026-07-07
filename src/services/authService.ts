import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import type { Profile } from '../types';
import { getSupabase } from './supabase';

/**
 * Anonymous-first auth (CLAUDE.md §7): the app is playable with zero friction
 * on first open (anonymous session), upgradeable to email/password or Google
 * for cross-device sync. Upgrading an anonymous user KEEPS the user id where
 * the platform allows it (email via updateUser, Google via linkIdentity), so
 * user_progress rows never need rewriting.
 */

export interface AuthResult {
  ok: boolean;
  /** User-facing message: the error, or a follow-up instruction on success. */
  message?: string;
  /** True when the signed-in user kept the same id (anonymous upgrade). */
  preservedId?: boolean;
}

const noBackend: AuthResult = {
  ok: false,
  message: 'Cloud accounts need Supabase configured — see README “Accounts & cloud sync”.',
};

export async function ensureSignedIn(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user) return sessionData.session.user.id;

    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      console.warn('auth: anonymous sign-in failed', error);
      return null;
    }
    return data.user?.id ?? null;
  } catch (err) {
    console.warn('auth: ensureSignedIn threw', err);
    return null;
  }
}

async function sessionUser() {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

// ---------------------------------------------------------------------------
// Email + password
// ---------------------------------------------------------------------------

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return noBackend;
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, message: friendlyAuthError(error.message) };
    return { ok: true };
  } catch (err) {
    return { ok: false, message: `Sign-in failed: ${String(err)}` };
  }
}

/**
 * Create an account. When the current session is anonymous this UPGRADES it
 * in place (same user id — progress and coins carry over); otherwise it is a
 * plain sign-up.
 */
export async function signUpWithEmail(email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return noBackend;
  try {
    const user = await sessionUser();
    if (user?.is_anonymous) {
      const { error } = await supabase.auth.updateUser({ email, password });
      if (error) {
        if (/already|registered|exists/i.test(error.message)) {
          return {
            ok: false,
            message: 'That email already has an account — use Sign In instead.',
          };
        }
        return { ok: false, message: friendlyAuthError(error.message) };
      }
      return {
        ok: true,
        preservedId: true,
        message:
          'Account created. If your project requires email confirmation, tap the link in your inbox to finish.',
      };
    }

    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { ok: false, message: friendlyAuthError(error.message) };
    if (!data.session) {
      return {
        ok: true,
        message: 'Check your inbox: confirm your email, then use Sign In.',
      };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: `Sign-up failed: ${String(err)}` };
  }
}

// ---------------------------------------------------------------------------
// Google (OAuth via the system browser, PKCE)
// ---------------------------------------------------------------------------

/**
 * Google flow: Supabase gives us its hosted authorize URL, we open it in the
 * system browser, Google redirects to Supabase's callback, Supabase redirects
 * to our deep link with an auth code, and we exchange the code for a session.
 * Works in Expo Go (exp:// deep link) and in standalone builds (app scheme).
 *
 * For an anonymous session we first try linkIdentity (keeps the user id);
 * that needs "manual linking" enabled in the Supabase dashboard, so we fall
 * back to a plain OAuth sign-in when it is not.
 */
export async function signInWithGoogle(): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return noBackend;
  const redirectTo = Linking.createURL('auth-callback');

  try {
    const user = await sessionUser();
    if (user?.is_anonymous) {
      const { data, error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (!error && data?.url) {
        const result = await completeOAuthInBrowser(data.url, redirectTo);
        return result.ok ? { ...result, preservedId: true } : result;
      }
      // Manual linking disabled (or linking failed) — fall through to a
      // normal Google sign-in, which creates/uses the Google-keyed account.
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data?.url) {
      return { ok: false, message: friendlyAuthError(error?.message ?? 'Could not start Google sign-in.') };
    }
    return completeOAuthInBrowser(data.url, redirectTo);
  } catch (err) {
    return { ok: false, message: `Google sign-in failed: ${String(err)}` };
  }
}

async function completeOAuthInBrowser(authUrl: string, redirectTo: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return noBackend;

  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);
  if (result.type !== 'success' || !('url' in result)) {
    return { ok: false, message: 'Sign-in was cancelled.' };
  }

  const url = new URL(result.url);
  const errorDescription = url.searchParams.get('error_description');
  const code = url.searchParams.get('code');
  if (!code) {
    return { ok: false, message: errorDescription ?? 'Google did not return an auth code.' };
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return { ok: false, message: friendlyAuthError(error.message) };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sign out / profile
// ---------------------------------------------------------------------------

/** Local-scope sign-out: this device only; other devices stay signed in. */
export async function signOutUser(): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return noBackend;
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) return { ok: false, message: friendlyAuthError(error.message) };
    return { ok: true };
  } catch (err) {
    return { ok: false, message: `Sign-out failed: ${String(err)}` };
  }
}

export async function fetchOrCreateProfile(userId: string, fallback: Profile): Promise<Profile | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const user = await sessionUser();
    const isAnonymous = user?.is_anonymous ?? false;
    const email = user?.email ?? null;

    const { data, error } = await supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle();
    if (error) {
      console.warn('auth: profile fetch failed', error);
      return null;
    }
    if (data) {
      // Default display name upgrades to the email prefix once one exists.
      const displayName =
        data.display_name && data.display_name !== 'Player'
          ? data.display_name
          : email
            ? email.split('@')[0]
            : (data.display_name ?? fallback.displayName);
      return {
        userId,
        displayName,
        coinBalance: data.coin_balance ?? 0,
        isAnonymous,
        email,
        isAdmin: !!data.is_admin,
      };
    }
    // Normally created by the DB trigger on signup; insert as a fallback.
    const { error: insertError } = await supabase.from('profiles').insert({
      user_id: userId,
      display_name: fallback.displayName,
      coin_balance: fallback.coinBalance,
    });
    if (insertError) console.warn('auth: profile insert failed', insertError);
    return { ...fallback, userId, isAnonymous, email, isAdmin: false };
  } catch (err) {
    console.warn('auth: fetchOrCreateProfile threw', err);
    return null;
  }
}

export async function updateCoinBalance(userId: string, coinBalance: number): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ coin_balance: coinBalance, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
    if (error) console.warn('auth: coin update failed', error);
  } catch (err) {
    console.warn('auth: coin update threw', err);
  }
}

function friendlyAuthError(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(message)) return 'Email not confirmed yet — check your inbox.';
  if (/rate limit/i.test(message)) return 'Too many attempts — wait a minute and try again.';
  if (/anonymous sign-ins are disabled/i.test(message))
    return 'Enable anonymous sign-ins in the Supabase dashboard (Auth → Providers).';
  return message;
}
