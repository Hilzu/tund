type LoginResult<T> =
  | { limited: true; retryAfter: number }
  | { limited: false; value: T | undefined };

/** Bound concurrent Argon2 work without queuing more password requests. */
export const createLoginGuard = () => {
  let active = 0;

  return {
    async run<T>(
      verify: () => Promise<T | undefined>,
    ): Promise<LoginResult<T>> {
      if (active >= 2) return { limited: true, retryAfter: 1 };
      active++;
      try {
        return { limited: false, value: await verify() };
      } finally {
        active--;
      }
    },
  };
};

export const passwordWorkGuard = createLoginGuard();
