// In-memory sessions. Tokens exist only here and are never written to disk or sent to the browser.
import { randomToken } from './security.js';

export function createSessionStore({ now, idleTtlMs, maxAgeMs, maxSessions }) {
  const sessions = new Map();

  /** Wipe secrets and data, and abort upstream work so nothing can repopulate the session. */
  function clear(session) {
    session.abort.abort();
    session.abort = new AbortController();
    session.generation++;
    session.mode = null;
    session.username = null;
    session.tokens = null;
    session.refreshPromise = null;
    session.cache = null;
    session.pending = null;
    session.backoff = null;
    session.scenario = null;
  }

  function destroy(session) {
    if (session.destroyed) return;
    session.destroyed = true;
    session.oauthState = null;
    clear(session);
    sessions.delete(session.id);
  }

  const expired = (s) => now() - s.lastSeen > idleTtlMs || now() - s.createdAt > maxAgeMs;

  function sweep() {
    for (const s of sessions.values()) {
      if (expired(s)) destroy(s);
      // Workout data is not kept beyond the cache lifetime, even if nobody asks again.
      else if (s.cache && now() >= s.cache.expiresAt) s.cache = null;
    }
  }

  /** Eviction order when full: anonymous, then demo, then pending OAuth, then real connections; least recently used first. */
  function victim() {
    const rank = (s) => (s.mode === 'demo' ? 1 : s.mode ? 3 : s.oauthState ? 2 : 0);
    let worst = null;
    for (const s of sessions.values()) {
      if (!worst || rank(s) - rank(worst) < 0 || (rank(s) === rank(worst) && s.lastSeen < worst.lastSeen)) worst = s;
    }
    return worst;
  }

  function create(csrf = randomToken()) {
    if (sessions.size >= maxSessions) sweep();
    if (sessions.size >= maxSessions) destroy(victim());
    const session = {
      id: randomToken(), csrf, createdAt: now(), lastSeen: now(), destroyed: false, generation: 0,
      abort: new AbortController(), oauthState: null, needsReauth: false,
      mode: null, username: null, tokens: null, refreshPromise: null, cache: null, pending: null, backoff: null, scenario: null,
    };
    sessions.set(session.id, session);
    return session;
  }

  return {
    create,
    clear,
    destroy,
    sweep,
    get(id) {
      const session = id ? sessions.get(id) : undefined;
      if (!session) return null;
      if (expired(session)) {
        destroy(session);
        return null;
      }
      session.lastSeen = now();
      return session;
    },
    close() {
      for (const s of sessions.values()) destroy(s);
    },
    get size() {
      return sessions.size;
    },
  };
}
