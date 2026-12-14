import type { SupabaseClient } from '@supabase/supabase-js';
import type { Round, Settings } from '../domain/types';
import type { CloudRound, CloudSettings, PullResult, Remote } from './engine';

const PAGE = 1000;
const PUSH_CHUNK = 200;
/** Re-read a little before the last cursor so a row written during the previous pull is never missed. */
const OVERLAP_MS = 60_000;

interface RoundRow {
  id: string;
  data: Round | null;
  deleted: boolean;
  client_updated_at: number;
  updated_at: string;
}

/** Tables are created by supabase/schema.sql. Row-level security keeps each user to their own rows. */
export function supabaseRemote(client: SupabaseClient, userId: string): Remote {
  return {
    async pull(cursor): Promise<PullResult> {
      const since = cursor ? new Date(new Date(cursor).getTime() - OVERLAP_MS).toISOString() : null;
      const rounds: CloudRound[] = [];
      let latest = cursor;
      for (let from = 0; ; from += PAGE) {
        let query = client
          .from('rounds')
          .select('id, data, deleted, client_updated_at, updated_at')
          .order('updated_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + PAGE - 1);
        if (since) query = query.gt('updated_at', since);
        const { data, error } = await query;
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as RoundRow[];
        for (const row of rows) {
          rounds.push({ id: row.id, data: row.data, deleted: row.deleted, version: Number(row.client_updated_at) });
          if (!latest || new Date(row.updated_at) > new Date(latest)) latest = row.updated_at;
        }
        if (rows.length < PAGE) break;
      }

      const { data: s, error } = await client
        .from('user_settings')
        .select('data, client_updated_at')
        .maybeSingle<{ data: Settings; client_updated_at: number }>();
      if (error) throw new Error(error.message);
      const settings: CloudSettings | null = s ? { data: s.data, version: Number(s.client_updated_at) } : null;
      return { rounds, settings, cursor: latest };
    },

    async push(rounds, settings) {
      for (let i = 0; i < rounds.length; i += PUSH_CHUNK) {
        const rows = rounds.slice(i, i + PUSH_CHUNK).map((r) => ({
          user_id: userId,
          id: r.id,
          data: r.data,
          deleted: r.deleted,
          client_updated_at: r.version,
        }));
        const { error } = await client.from('rounds').upsert(rows, { onConflict: 'user_id,id' });
        if (error) throw new Error(error.message);
      }
      if (settings) {
        const { error } = await client
          .from('user_settings')
          .upsert({ user_id: userId, data: settings.data, client_updated_at: settings.version }, { onConflict: 'user_id' });
        if (error) throw new Error(error.message);
      }
    },
  };
}
