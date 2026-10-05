/** Reflective reads D-03 lists (TSL-E305, T-BUG-05): each refuses a
 * non-exact operand, the way `Object.keys` already does. */
interface P {
  readonly a: number;
}

export const hasX = (p: P): boolean => {
  return Object.hasOwn(p, "x");
};

export const ownHas = (p: P): boolean => {
  return p.hasOwnProperty("x");
};

export const enumerable = (p: P): boolean => {
  return p.propertyIsEnumerable("x");
};

/** `Object.getOwnPropertyDescriptor`'s v0 signature takes `o: any` (lib.es5),
 * so the call refuses with `TSL-E100` before extraction ever reaches the
 * reflective-read check — independent of this task, probed on `main`
 * (handoff). The catalogue row `facts.reflects` of `es/Object#getOwnPropertyDescriptor` stays, for when that gate lifts. */
export const descriptor = (p: P): boolean => {
  return Object.getOwnPropertyDescriptor(p, "x") !== undefined;
};

/** `symbol` is outside the verified subset (`TSL-E102`) whatever reflects
 * over it, so this stays refused by that code, not `TSL-E305` — probed on
 * `main`, independent of this task (handoff). */
export const symbols = (p: P): number => {
  return Object.getOwnPropertySymbols(p).length;
};

export const keysOf = (p: P): ReadonlyArray<string> => {
  return Object.keys(p);
};

//@ exact p
export const hasExact = (p: P): boolean => {
  return Object.hasOwn(p, "x");
};

export const hasFresh = (): boolean => {
  return Object.hasOwn({ a: 1 }, "a");
};
