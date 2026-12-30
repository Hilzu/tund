// A small property-based testing helper: each property is checked against
// many generated inputs. The seed is random unless PROPERTY_SEED is set, and a
// failure reports the seed and input so it can be reproduced.

export interface Random {
  /** An integer from `min` to `max`, both included. */
  int(min: number, max: number): number;
  pick<T>(values: readonly T[]): T;
  /** A date from 1900-01-01 to 2099-12-31. */
  date(): Temporal.PlainDate;
  month(): Temporal.PlainYearMonth;
}

// mulberry32: a fast seeded generator, plenty for picking test inputs.
const createRandom = (seed: number): Random => {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  const firstDay = Temporal.PlainDate.from("1900-01-01");
  const dayCount = firstDay.until("2099-12-31").days;
  return {
    int,
    pick: (values) => {
      const value = values[int(0, values.length - 1)];
      if (value === undefined) throw new Error("Cannot pick from no values");
      return value;
    },
    date: () => firstDay.add({ days: int(0, dayCount) }),
    month: () =>
      Temporal.PlainYearMonth.from({
        year: int(1900, 2099),
        month: int(1, 12),
      }),
  };
};

const initialSeed = (): number => {
  const fromEnv = process.env.PROPERTY_SEED;
  if (fromEnv !== undefined && fromEnv !== "") return Number(fromEnv);
  return Math.floor(Math.random() * 2 ** 32);
};

const describeInput = (input: unknown): string =>
  JSON.stringify(input, (_key, value: unknown) =>
    (
      value instanceof Temporal.PlainDate ||
      value instanceof Temporal.PlainYearMonth
    ) ?
      value.toString()
    : value,
  );

/**
 * Checks `property` for `runs` inputs made by `generate`. The property fails
 * by throwing, typically from an assertion.
 */
export const forAll = <T>(
  generate: (random: Random) => T,
  property: (input: T) => void,
  runs = 200,
): void => {
  const seed = initialSeed();
  const random = createRandom(seed);
  for (let run = 0; run < runs; run++) {
    const input = generate(random);
    try {
      property(input);
    } catch (error) {
      throw new Error(
        `Property failed on run ${String(run + 1)} with PROPERTY_SEED=${String(seed)} for input ${describeInput(input)}`,
        { cause: error },
      );
    }
  }
};
