import fs from 'node:fs';
import path from 'node:path';

/**
 * Tiny JSON-file persistence for the local dev backend. Mirrors the shape of
 * the Supabase tables it stands in for:
 *   profiles:  { [userId]: { userId, displayName, coinBalance, updatedAt } }
 *   progress:  { [userId]: { ["puzzleId:difficulty"]: { completed, bestStars, bestTimeSeconds } } }
 */
export class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { profiles: {}, progress: {} };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        this.data = {
          profiles: parsed.profiles ?? {},
          progress: parsed.progress ?? {},
        };
      }
    } catch (err) {
      console.warn(`[store] could not read ${this.filePath} (starting fresh): ${err.message}`);
    }
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = this.filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.filePath);
  }

  getProfile(userId, fallbackName = 'Player') {
    let profile = this.data.profiles[userId];
    if (!profile) {
      profile = {
        userId,
        displayName: fallbackName,
        coinBalance: 0,
        updatedAt: new Date().toISOString(),
      };
      this.data.profiles[userId] = profile;
      this.save();
    }
    return profile;
  }

  updateProfile(userId, patch) {
    const profile = this.getProfile(userId);
    if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
      profile.displayName = patch.displayName.trim().slice(0, 40);
    }
    if (Number.isFinite(patch.coinBalance)) {
      profile.coinBalance = Math.max(0, Math.round(patch.coinBalance));
    }
    profile.updatedAt = new Date().toISOString();
    this.save();
    return profile;
  }

  getProgressRows(userId) {
    const byKey = this.data.progress[userId] ?? {};
    return Object.entries(byKey).map(([key, value]) => {
      const sep = key.lastIndexOf(':');
      return {
        puzzleId: key.slice(0, sep),
        difficulty: key.slice(sep + 1),
        completed: !!value.completed,
        bestStars: value.bestStars ?? 0,
        bestTimeSeconds: value.bestTimeSeconds ?? null,
        bestMoves: value.bestMoves ?? null,
      };
    });
  }

  /** Global ranking for one (puzzle, difficulty) across all local users. */
  getLeaderboard(puzzleId, difficulty, limit = 50) {
    const key = `${puzzleId}:${difficulty}`;
    const entries = [];
    for (const [userId, byKey] of Object.entries(this.data.progress)) {
      const row = byKey[key];
      if (!row?.completed || row.bestTimeSeconds == null) continue;
      entries.push({
        displayName: this.data.profiles[userId]?.displayName ?? 'Player',
        bestTimeSeconds: row.bestTimeSeconds,
        bestStars: row.bestStars ?? 0,
        bestMoves: row.bestMoves ?? null,
        userId,
      });
    }
    entries.sort((a, b) => a.bestTimeSeconds - b.bestTimeSeconds);
    return entries.slice(0, Math.min(Math.max(limit, 1), 100)).map((e, i) => ({
      rank: i + 1,
      displayName: e.displayName,
      bestTimeSeconds: e.bestTimeSeconds,
      bestStars: e.bestStars,
      bestMoves: e.bestMoves,
      userId: e.userId,
    }));
  }

  /**
   * Merge incoming rows using the same reconciliation rule as the client
   * (CLAUDE.md §5, highest-star-wins per field): completed is OR'd, bestStars
   * is the max, bestTimeSeconds is the min of non-null values. Replay only
   * ever improves a record.
   */
  mergeProgressRows(userId, rows) {
    const byKey = (this.data.progress[userId] ??= {});
    for (const row of rows) {
      if (!row || typeof row.puzzleId !== 'string' || typeof row.difficulty !== 'string') continue;
      const key = `${row.puzzleId}:${row.difficulty}`;
      const prev = byKey[key];
      const incoming = {
        completed: !!row.completed,
        bestStars: clampInt(row.bestStars, 0, 3),
        bestTimeSeconds: Number.isFinite(row.bestTimeSeconds) && row.bestTimeSeconds >= 0
          ? Math.round(row.bestTimeSeconds)
          : null,
        bestMoves: Number.isFinite(row.bestMoves) && row.bestMoves >= 1 ? Math.round(row.bestMoves) : null,
      };
      if (!prev) {
        byKey[key] = incoming;
        continue;
      }
      const times = [prev.bestTimeSeconds, incoming.bestTimeSeconds].filter((t) => t != null);
      const moves = [prev.bestMoves, incoming.bestMoves].filter((m) => m != null);
      byKey[key] = {
        completed: prev.completed || incoming.completed,
        bestStars: Math.max(prev.bestStars ?? 0, incoming.bestStars),
        bestTimeSeconds: times.length ? Math.min(...times) : null,
        bestMoves: moves.length ? Math.min(...moves) : null,
      };
    }
    this.save();
    return this.getProgressRows(userId);
  }
}

function clampInt(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
