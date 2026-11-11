interface AttemptWindow {
  attempts: number;
  expiresAt: number;
}

interface LoginGuardOptions {
  now?: () => number;
  windowMs?: number;
  accountLimit?: number;
  clientLimit?: number;
  maxKeys?: number;
  concurrency?: number;
  queueSize?: number;
}

type LoginResult<T> =
  | { limited: true; retryAfter: number }
  | { limited: false; value: T | undefined };

/** Per-process limits. Never evict live counters to admit attacker-chosen keys. */
export const createLoginGuard = (options: LoginGuardOptions = {}) => {
  const {
    now = Date.now,
    windowMs = 15 * 60 * 1000,
    accountLimit = 10,
    clientLimit = 60,
    maxKeys = 10_000,
    concurrency = 2,
    queueSize = 8,
  } = options;
  const accounts = new Map<string, AttemptWindow>();
  const clients = new Map<string, AttemptWindow>();
  const queue: (() => void)[] = [];
  let active = 0;

  const consume = (
    windows: Map<string, AttemptWindow>,
    key: string,
    limit: number,
  ): number => {
    const time = now();
    let window = windows.get(key);
    if (window && window.expiresAt <= time) {
      windows.delete(key);
      window = undefined;
    }
    if (!window) {
      if (windows.size >= maxKeys) {
        for (const [key, entry] of windows) {
          if (entry.expiresAt <= time) windows.delete(key);
        }
        if (windows.size >= maxKeys) return Math.ceil(windowMs / 1000);
      }
      window = { attempts: 0, expiresAt: time + windowMs };
      windows.set(key, window);
    }
    if (window.attempts >= limit) {
      return Math.max(1, Math.ceil((window.expiresAt - time) / 1000));
    }
    window.attempts++;
    return 0;
  };

  return {
    async run<T>(
      username: string,
      client: string,
      verify: () => Promise<T | undefined>,
    ): Promise<LoginResult<T>> {
      // Match SQLite's ASCII-only NOCASE collation for usernames.
      const account = username.replace(/[A-Z]/g, (letter) =>
        letter.toLowerCase(),
      );
      const retryAfter =
        consume(clients, client, clientLimit) ||
        consume(accounts, account, accountLimit);
      if (retryAfter) return { limited: true, retryAfter };

      if (active >= concurrency) {
        if (queue.length >= queueSize) return { limited: true, retryAfter: 1 };
        await new Promise<void>((resolve) => queue.push(resolve));
      } else {
        active++;
      }

      try {
        const value = await verify();
        // A successful login resets the account's failures, but not the
        // client's budget. Queued attempts have already consumed both budgets.
        if (value !== undefined) accounts.delete(account);
        return { limited: false, value };
      } finally {
        const next = queue.shift();
        if (next) next();
        else active--;
      }
    },
  };
};
