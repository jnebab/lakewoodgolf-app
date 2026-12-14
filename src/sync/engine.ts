/**
 * Cloud sync, independent of the backend so it can be tested with a fake one.
 *
 * The app is local-first: every change is saved on the device straight away and
 * the cloud is brought up to date in the background. Each round carries the time
 * of its last change; when the same round was changed on two devices, the newest
 * change wins. Deleted rounds are remembered (with the time) so deletions reach
 * the other devices too.
 */
import type { AppData, Round, Settings } from '../domain/types';
import { normalizeRound, normalizeSettings } from '../state/store';

/** A round as stored in the cloud. `version` is the round's change time. */
export interface CloudRound {
  id: string;
  data: Round | null;
  deleted: boolean;
  version: number;
}

export interface CloudSettings {
  data: Settings;
  version: number;
}

export interface PullResult {
  rounds: CloudRound[];
  settings: CloudSettings | null;
  /** Pass back to the next pull to fetch only what changed since. */
  cursor: string | null;
}

export interface Remote {
  pull(cursor: string | null): Promise<PullResult>;
  push(rounds: CloudRound[], settings: CloudSettings | null): Promise<void>;
}

/** What this device knows the cloud already has. */
export interface SyncMeta {
  userId: string;
  cursor: string | null;
  /** Round id → version the cloud has. */
  synced: Record<string, number>;
  settingsSynced: number;
}

export function freshMeta(userId: string): SyncMeta {
  return { userId, cursor: null, synced: {}, settingsSynced: 0 };
}

const localVersion = (data: AppData, id: string): number =>
  data.rounds.find((r) => r.id === id)?.updatedAt ?? data.deletedRounds[id] ?? -1;

/** Applies cloud rows that are newer than what this device has. */
export function mergeCloud(local: AppData, rounds: readonly CloudRound[], settings: CloudSettings | null): AppData {
  let next = local;
  for (const row of rounds) {
    if (row.version <= localVersion(next, row.id)) continue;
    const others = next.rounds.filter((r) => r.id !== row.id);
    const deletedRounds = { ...next.deletedRounds };
    if (row.deleted || !row.data) {
      deletedRounds[row.id] = row.version;
      next = { ...next, rounds: others, deletedRounds };
    } else {
      delete deletedRounds[row.id];
      const round = normalizeRound({ ...row.data, id: row.id, updatedAt: row.version });
      next = { ...next, rounds: [...others, round], deletedRounds };
    }
  }
  if (settings && settings.version > next.settings.updatedAt) {
    next = { ...next, settings: normalizeSettings({ ...settings.data, updatedAt: settings.version }) };
  }
  return next;
}

/** Changes on this device that the cloud doesn't have yet. */
export function pendingPush(local: AppData, meta: SyncMeta): { rounds: CloudRound[]; settings: CloudSettings | null } {
  const rounds: CloudRound[] = [];
  for (const r of local.rounds) {
    if (meta.synced[r.id] !== r.updatedAt) rounds.push({ id: r.id, data: r, deleted: false, version: r.updatedAt });
  }
  for (const [id, at] of Object.entries(local.deletedRounds)) {
    if (meta.synced[id] !== at) rounds.push({ id, data: null, deleted: true, version: at });
  }
  const s = local.settings;
  const settings = s.updatedAt > 0 && s.updatedAt !== meta.settingsSynced ? { data: s, version: s.updatedAt } : null;
  return { rounds, settings };
}

function record(meta: SyncMeta, rounds: readonly CloudRound[], settings: CloudSettings | null): SyncMeta {
  const synced = { ...meta.synced };
  for (const r of rounds) synced[r.id] = Math.max(synced[r.id] ?? -1, r.version);
  return { ...meta, synced, settingsSynced: settings ? Math.max(meta.settingsSynced, settings.version) : meta.settingsSynced };
}

export interface LocalStore {
  get(): AppData;
  apply(update: (prev: AppData) => AppData): void;
}

/** One full sync: fetch what changed in the cloud, merge it, then upload local changes. */
export async function syncOnce(remote: Remote, store: LocalStore, meta: SyncMeta): Promise<SyncMeta> {
  const pulled = await remote.pull(meta.cursor);
  store.apply((prev) => mergeCloud(prev, pulled.rounds, pulled.settings));
  let next = { ...record(meta, pulled.rounds, pulled.settings), cursor: pulled.cursor ?? meta.cursor };

  const push = pendingPush(store.get(), next);
  if (push.rounds.length > 0 || push.settings) {
    await remote.push(push.rounds, push.settings);
    next = record(next, push.rounds, push.settings);
  }
  return next;
}
