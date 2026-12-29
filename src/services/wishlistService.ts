import { WishlistDraft, WishlistItem, WishlistStatus } from '../types/finance';
import { toAppError } from '../utils/errors';
import { generateId } from './localStore';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const WISHLIST_LOCAL_KEY = 'finplan_wishlist_v1';

export interface WishlistLoadResult {
  items: WishlistItem[];
  storageMode: 'supabase' | 'local';
}

function readLocalWishlist(): WishlistItem[] {
  try {
    const raw = window.localStorage.getItem(WISHLIST_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WishlistItem[]) : [];
  } catch {
    return [];
  }
}

function writeLocalWishlist(items: WishlistItem[]): void {
  try {
    window.localStorage.setItem(WISHLIST_LOCAL_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === '42P01' || code === 'PGRST205';
}

function sortWishlist(items: WishlistItem[]): WishlistItem[] {
  const rank: Record<WishlistStatus, number> = {
    saved: 0,
    bought: 1,
    gave_up: 2,
  };
  return [...items].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r !== 0) return r;
    return b.saved_date.localeCompare(a.saved_date);
  });
}

async function getCurrentUserId(): Promise<string> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Sessão expirada. Entre novamente.');
  }
  return data.user.id;
}

export const wishlistService = {
  async load(): Promise<WishlistLoadResult> {
    if (!isSupabaseConfigured || !supabase) {
      return { items: sortWishlist(readLocalWishlist()), storageMode: 'local' };
    }

    const { data, error } = await supabase
      .from('wishlist_items')
      .select('*')
      .order('saved_date', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) {
        return {
          items: sortWishlist(readLocalWishlist()),
          storageMode: 'local',
        };
      }
      throw toAppError(error, 'Não foi possível carregar a lista de desejos.');
    }

    return {
      items: sortWishlist((data ?? []) as WishlistItem[]),
      storageMode: 'supabase',
    };
  },

  async create(
    draft: WishlistDraft,
    useLocalFallback: boolean
  ): Promise<{ item: WishlistItem; storageMode: 'supabase' | 'local' }> {
    const ts = new Date().toISOString();
    const cleanUrl = draft.url?.trim() ? draft.url.trim() : null;
    const cleanNotes = draft.notes?.trim() ? draft.notes.trim() : null;

    if (!isSupabaseConfigured || !supabase || useLocalFallback) {
      const next: WishlistItem = {
        id: generateId(),
        name: draft.name.trim(),
        url: cleanUrl,
        price_cents: Math.round(draft.price_cents),
        saved_date: draft.saved_date,
        status: 'saved',
        notes: cleanNotes,
        linked_transaction_id: null,
        resolved_at: null,
        created_at: ts,
        updated_at: ts,
      };
      const all = sortWishlist([next, ...readLocalWishlist()]);
      writeLocalWishlist(all);
      return { item: next, storageMode: 'local' };
    }

    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('wishlist_items')
      .insert({
        user_id: userId,
        name: draft.name.trim(),
        url: cleanUrl,
        price_cents: Math.round(draft.price_cents),
        saved_date: draft.saved_date,
        status: 'saved',
        notes: cleanNotes,
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return this.create(draft, true);
      }
      throw toAppError(error, 'Não foi possível salvar o desejo.');
    }

    return { item: data as WishlistItem, storageMode: 'supabase' };
  },

  async update(
    id: string,
    patch: Partial<
      Pick<
        WishlistItem,
        | 'name'
        | 'url'
        | 'price_cents'
        | 'saved_date'
        | 'status'
        | 'notes'
        | 'linked_transaction_id'
        | 'resolved_at'
      >
    >,
    useLocalFallback: boolean
  ): Promise<void> {
    const ts = new Date().toISOString();

    if (!isSupabaseConfigured || !supabase || useLocalFallback) {
      const next = readLocalWishlist().map((item) =>
        item.id === id ? { ...item, ...patch, updated_at: ts } : item
      );
      writeLocalWishlist(sortWishlist(next));
      return;
    }

    const { error } = await supabase
      .from('wishlist_items')
      .update({ ...patch, updated_at: ts })
      .eq('id', id);

    if (error) {
      if (isMissingTableError(error)) {
        await this.update(id, patch, true);
        return;
      }
      throw toAppError(error, 'Não foi possível atualizar o desejo.');
    }
  },

  async remove(id: string, useLocalFallback: boolean): Promise<void> {
    if (!isSupabaseConfigured || !supabase || useLocalFallback) {
      writeLocalWishlist(readLocalWishlist().filter((item) => item.id !== id));
      return;
    }

    const { error } = await supabase.from('wishlist_items').delete().eq('id', id);
    if (error) {
      if (isMissingTableError(error)) {
        await this.remove(id, true);
        return;
      }
      throw toAppError(error, 'Não foi possível excluir o desejo.');
    }
  },
};
