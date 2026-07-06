import type { Profile } from '../types';
import { getSupabase } from './supabase';

/**
 * Anonymous-first auth (CLAUDE.md §7): the app is playable with zero friction
 * on first open. Account linking to email/social is a stub for this build —
 * the UI hook exists in Settings, the flow is TODO.
 */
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

export async function fetchOrCreateProfile(userId: string, fallback: Profile): Promise<Profile | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle();
    if (error) {
      console.warn('auth: profile fetch failed', error);
      return null;
    }
    if (data) {
      return {
        userId,
        displayName: data.display_name ?? fallback.displayName,
        coinBalance: data.coin_balance ?? 0,
        isAnonymous: true,
      };
    }
    // Normally created by the DB trigger on signup; insert as a fallback.
    const { error: insertError } = await supabase.from('profiles').insert({
      user_id: userId,
      display_name: fallback.displayName,
      coin_balance: fallback.coinBalance,
    });
    if (insertError) console.warn('auth: profile insert failed', insertError);
    return { ...fallback, userId, isAnonymous: true };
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

/**
 * STUB — account linking (anonymous -> email/social) for cross-device sync.
 * Wire to supabase.auth.updateUser / linkIdentity when building the account
 * screen for real. Deliberately unimplemented in this build.
 */
export async function linkAccountStub(): Promise<'not_implemented'> {
  return 'not_implemented';
}
