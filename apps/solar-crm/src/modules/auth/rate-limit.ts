/**
 * In-memory sliding-window rate limiter for login attempts (FR-1).
 *
 * Keyed by identifier (email) + client IP so neither a single account nor a
 * single source IP can be brute-forced. This is process-local and resets on
 * restart — adequate for a single-instance MVP deployment; a shared store
 * (Redis) would be needed if the app is horizontally scaled.
 */

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

interface Attempt {
  timestamps: number[];
}

const store = new Map<string, Attempt>();

function prune(timestamps: number[], now: number): number[] {
  const cutoff = now - WINDOW_MS;
  return timestamps.filter((t) => t > cutoff);
}

export interface RateLimitResult {
  limited: boolean;
  /** Seconds until the window frees up, when limited. */
  retryAfterSeconds: number;
}

/**
 * Check whether the given identifier/IP pair is currently rate-limited.
 * Does not record an attempt — call {@link recordFailedAttempt} for that.
 */
export function checkRateLimit(identifier: string, ip: string): RateLimitResult {
  const key = `${identifier.toLowerCase()}|${ip}`;
  const now = Date.now();
  const entry = store.get(key);
  const recent = entry ? prune(entry.timestamps, now) : [];

  if (recent.length >= MAX_ATTEMPTS) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.ceil((oldest + WINDOW_MS - now) / 1000);
    return { limited: true, retryAfterSeconds: Math.max(retryAfterSeconds, 1) };
  }

  return { limited: false, retryAfterSeconds: 0 };
}

/** Record a failed login attempt against the identifier/IP pair. */
export function recordFailedAttempt(identifier: string, ip: string): void {
  const key = `${identifier.toLowerCase()}|${ip}`;
  const now = Date.now();
  const entry = store.get(key);
  const recent = entry ? prune(entry.timestamps, now) : [];
  recent.push(now);
  store.set(key, { timestamps: recent });
}

/** Clear the record for an identifier/IP pair after a successful login. */
export function clearAttempts(identifier: string, ip: string): void {
  store.delete(`${identifier.toLowerCase()}|${ip}`);
}
