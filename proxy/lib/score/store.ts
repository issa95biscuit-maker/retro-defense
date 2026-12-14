import { Clock } from './verify';

/**
 * Storage the score handler needs. Redis (Upstash) in production, memory in tests.
 *  - nonce uniqueness:  setIfAbsent(rd:nonce:{nonce}, '1', 2 days)   (SET NX EX)
 *  - daily counter:     incr(rd:subs:{date}:{wallet}) + expire
 *  - best score:        zaddGt(rd:lb:{date}, score, wallet)           (ZADD GT: only if higher)
 */
export interface ScoreStore {
  /** SET key value NX EX ttl. Resolves true if the key was set, false if it already existed. */
  setIfAbsent(key: string, value: string, ttlSec: number): Promise<boolean>;
  /** INCR. Resolves the new value. */
  incr(key: string): Promise<number>;
  expire(key: string, ttlSec: number): Promise<void>;
  /** ZADD key GT score member: adds, or raises the score if higher (never lowers it). */
  zaddGt(key: string, score: number, member: string): Promise<void>;
  zscore(key: string, member: string): Promise<number | null>;
  /** Highest scores first (ZRANGE rev withScores). */
  zrevrangeWithScores(key: string, start: number, stop: number): Promise<{ member: string; score: number }[]>;
}

// ------------------------------------------------------------------ in-memory (tests / local)

export interface MemoryScoreStore extends ScoreStore {
  /** Inspection helpers for tests. */
  readonly ttlSec: Map<string, number>;
  readonly commands: string[];
}

export function createMemoryStore(clock: Clock = Date.now): MemoryScoreStore {
  const strings = new Map<string, string>();
  const counters = new Map<string, number>();
  const zsets = new Map<string, Map<string, number>>();
  const expireAt = new Map<string, number>();
  const ttlSec = new Map<string, number>();
  const commands: string[] = [];

  const purge = (key: string) => {
    const at = expireAt.get(key);
    if (at !== undefined && clock() >= at) {
      strings.delete(key);
      counters.delete(key);
      zsets.delete(key);
      expireAt.delete(key);
    }
  };
  const setTtl = (key: string, sec: number) => {
    expireAt.set(key, clock() + sec * 1000);
    ttlSec.set(key, sec);
  };

  return {
    ttlSec,
    commands,
    async setIfAbsent(key, value, ttl) {
      commands.push('SET NX EX ' + key);
      purge(key);
      if (strings.has(key)) return false;
      strings.set(key, value);
      setTtl(key, ttl);
      return true;
    },
    async incr(key) {
      commands.push('INCR ' + key);
      purge(key);
      const v = (counters.get(key) ?? 0) + 1;
      counters.set(key, v);
      return v;
    },
    async expire(key, ttl) {
      commands.push('EXPIRE ' + key);
      if (counters.has(key) || strings.has(key) || zsets.has(key)) setTtl(key, ttl);
    },
    async zaddGt(key, score, member) {
      commands.push('ZADD GT ' + key);
      purge(key);
      const z = zsets.get(key) ?? new Map<string, number>();
      const prev = z.get(member);
      if (prev === undefined || score > prev) z.set(member, score);
      zsets.set(key, z);
    },
    async zscore(key, member) {
      purge(key);
      return zsets.get(key)?.get(member) ?? null;
    },
    async zrevrangeWithScores(key, start, stop) {
      purge(key);
      const all = [...(zsets.get(key) ?? new Map<string, number>()).entries()]
        .map(([member, score]) => ({ member, score }))
        .sort((a, b) => b.score - a.score || (a.member < b.member ? -1 : 1));
      return all.slice(start, stop < 0 ? undefined : stop + 1);
    },
  };
}

// ------------------------------------------------------------------ Upstash adapter

/**
 * The subset of the @upstash/redis client the adapter uses (same method names / argument shapes).
 * `new Redis({ url, token })` or `Redis.fromEnv()` from '@upstash/redis' fits. NOTHING here reads
 * credentials or touches the network: the proxy passes its own client in.
 */
export interface UpstashLike {
  /** set(key, value, { nx: true, ex: seconds }) resolves 'OK', or null when NX failed. */
  set(key: string, value: string, opts: { nx: true; ex: number }): Promise<unknown>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<unknown>;
  /** zadd(key, { gt: true }, { score, member }) */
  zadd(key: string, opts: { gt: true }, scoreMember: { score: number; member: string }): Promise<unknown>;
  zscore(key: string, member: string): Promise<number | null>;
  /** zrange(key, start, stop, { rev: true, withScores: true }) resolves [member, score, member, score, ...] */
  zrange(key: string, start: number, stop: number, opts: { rev: true; withScores: true }): Promise<unknown[]>;
}

export function createUpstashStore(redis: UpstashLike): ScoreStore {
  return {
    async setIfAbsent(key, value, ttlSec) {
      const res = await redis.set(key, value, { nx: true, ex: ttlSec });
      return res === 'OK';
    },
    async incr(key) {
      return redis.incr(key);
    },
    async expire(key, ttlSec) {
      await redis.expire(key, ttlSec);
    },
    async zaddGt(key, score, member) {
      await redis.zadd(key, { gt: true }, { score, member });
    },
    async zscore(key, member) {
      const v = await redis.zscore(key, member);
      return v === null || v === undefined ? null : Number(v);
    },
    async zrevrangeWithScores(key, start, stop) {
      const flat = await redis.zrange(key, start, stop, { rev: true, withScores: true });
      const out: { member: string; score: number }[] = [];
      for (let i = 0; i + 1 < flat.length; i += 2) out.push({ member: String(flat[i]), score: Number(flat[i + 1]) });
      return out;
    },
  };
}
