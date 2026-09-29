/**
 * Fixtures for the exactness analysis (T-P3-04, spec 007 §6 R-Exact): the
 * reflective operations (`Object.keys/values/entries`, object spread,
 * `JSON.stringify`) are accepted only on values whose runtime key set
 * provably equals the static type — literal-built in verified code, or
 * carried through a declared exact boundary (`//@ exact <param>`, wired as
 * an analysis option until the annotation scanner lands with T-P3-08).
 */

export interface Point {
  readonly x: number
  readonly y: number
}

/** Literal-built: Object.keys is exact. */
export const keysOfLiteral = (): ReadonlyArray<string> => {
  const p: Point = { x: 1, y: 2 };
  return Object.keys(p);
};

/** Spread construction over a literal-built base stays exact. */
export const keysOfSpread = (): ReadonlyArray<string> => {
  const p: Point = { x: 1, y: 2 };
  const shifted = { ...p, x: 3 };
  return Object.keys(shifted);
};

/** Reflective over a parameter: refused (structural subtypes can carry
 * runtime excess). */
export const keysOfParam = (p: Point): ReadonlyArray<string> => {
  return Object.keys(p);
};

/** The pitfall: spread construction reflects over the base's runtime keys. */
export const spreadOfParam = (p: Point): Point => {
  return { ...p, x: 3 };
};

/** Several spread sources (T-P0-25): exact when every source is. */
export const keysOfMerge = (): ReadonlyArray<string> => {
  const a: Point = { x: 1, y: 2 };
  const b: Point = { x: 3, y: 4 };
  const merged = { ...a, ...b };
  return Object.keys(merged);
};

/** ... and refused when any source is a parameter. */
export const mergeOfParams = (p: Point, q: Point): Point => {
  return { ...p, ...q };
};

/** JSON.stringify is reflective too: refused on a parameter. */
export const stringifyParam = (p: Point): string => {
  return JSON.stringify(p);
};

/** Exact through a declared boundary: an ASSUMED exactness boundary, not a
 * refusal (the `//@ exact p` annotation, passed via the analysis options). */
export const keysOfExactParam = (p: Point): ReadonlyArray<string> => {
  return Object.keys(p);
};

/** An alias of an exact value is exact; a rebinding to an unknown origin
 * (a call result) loses exactness. */
export const keysOfAlias = (): ReadonlyArray<string> => {
  const p: Point = { x: 1, y: 2 };
  const alias = p;
  return Object.keys(alias);
};

export const keysOfCallResult = (): ReadonlyArray<string> => {
  const p: Point = { x: 1, y: 2 };
  const copy = makePoint(p);
  return Object.keys(copy);
};

const makePoint = (p: Point): Point => {
  return { x: p.x, y: p.y };
};

// --- T-P0-38: the same reflective read in every position ---------------------
// Each takes a non-exact parameter and reflects over it; the position of the
// `Object.keys(x)` call is the only difference. The analysis must refuse ALL of
// them (a walk that only looks at `return`/`let`/`expr` statements and skips
// `{ name, value }` field records and condition positions accepts all but the
// first).

export interface Rec {
  readonly a: number
}

export const posPlain = (x: Rec): ReadonlyArray<string> => Object.keys(x);
export const posInField = (x: Rec) => ({ ks: Object.keys(x) });
export const posInIf = (x: Rec): number => {
  if (Object.keys(x).length > 0) return 1;
  return 0;
};
export const posInWhileCond = (x: Rec): number => {
  let n = 0;
  while (Object.keys(x).length > n) {
    n = n + 1;
  }
  return n;
};
export const posInForCond = (x: Rec): number => {
  let n = 0;
  for (let i = 0; i < Object.keys(x).length; i = i + 1) {
    n = n + 1;
  }
  return n;
};
export const posInSpreadField = (x: Rec) => {
  const base = { a: 1 };
  return { ...base, ks: Object.keys(x) };
};
export const posInArray = (x: Rec) => [Object.keys(x)];
export const posInCond = (x: Rec, c: boolean) => (c ? Object.keys(x) : ["z"]);
export const posInLambda = (x: Rec) => () => Object.keys(x);
export const posInSwitch = (x: Rec): number => {
  switch (Object.keys(x).length) {
    case 0:
      return 0;
    default:
      return 1;
  }
};
export const posInForOf = (x: Rec): number => {
  let n = 0;
  for (const k of Object.keys(x)) {
    n = n + k.length;
  }
  return n;
};
/** Control: literal-built, must stay accepted in every position. */
export const posExactInField = () => {
  const p = { a: 1 };
  return { ks: Object.keys(p) };
};
export const posExactInIf = (): number => {
  const p = { a: 1 };
  if (Object.keys(p).length > 0) return 1;
  return 0;
};

// --- T-P3-08 (1): sound precision — the spread VALUE decides, not the locals
// mentioned inside its base expression.

export interface Opts {
  readonly fields?: ReadonlyArray<string>
}

/** Every return is an object literal: its result is exact. */
const fieldsKey = (fields: ReadonlyArray<string> | undefined): Opts => (fields === undefined ? {} : { fields })

export interface RolePolicy {
  readonly _tag: string
  readonly role: string
  readonly fields?: ReadonlyArray<string>
}

/** The qadi `hasRole` shape: a spread of a same-program call that returns only
 * fresh literals. Accepted (the old analysis blamed `options`). */
export const spreadOfFreshHelper = (role: string, options: Opts | undefined): RolePolicy => ({
  _tag: "HasRole",
  role,
  ...fieldsKey(options?.fields),
})

/** Both arms of the conditional are literals: accepted. */
export const spreadOfCondLiterals = (role: string, signer: string | undefined) => ({
  role,
  ...(signer === undefined ? {} : { signer }),
})

/** A spread base that is a conditional of two literals: exact. */
export const spreadOfCondBase = (c: boolean): Point => ({ ...(c ? { x: 1, y: 2 } : { x: 3, y: 4 }), x: 0 })

/** A helper that returns its parameter is not exact: refused, and the finding
 * names the spread value (the call), not the local inside it. */
const passThrough = (p: Point): Point => p

export const spreadOfPassThrough = (p: Point): Point => ({ ...passThrough(p), x: 3 })

// --- T-P3-08 (2): holes the old analysis let through silently.

const SHARED: Point = { x: 1, y: 2 }
const HOLDER = { inner: SHARED }
const pickShared = (): Point => SHARED

/** A spread over a value of unknown origin that mentions no local. */
export const spreadOfModuleConst = (): Point => ({ ...SHARED, x: 3 })

/** `Object.keys` over a call result that mentions no local. */
export const keysOfUnknownCall = (): ReadonlyArray<string> => Object.keys(pickShared())

/** `Object.keys` over a field read that mentions no local. */
export const keysOfConstField = (): ReadonlyArray<string> => Object.keys(HOLDER.inner)

/** `JSON.stringify` is deep: a literal local holding a parameter is refused. */
export const stringifyHolder = (p: Point): string => {
  const h = { inner: p }
  return JSON.stringify(h)
}

/** Control: a deeply literal value stringifies. */
export const stringifyDeepLiteral = (): string => {
  const h = { a: 1, inner: { b: [1, 2] } }
  return JSON.stringify(h)
}

/** A rebinding later in a loop reaches an earlier reflective read on the next
 * iteration: flow order inside the body does not make it exact. */
export const keysBeforeLoopRebind = (p: Point, n: number): number => {
  let a: Point = { x: 1, y: 2 }
  let total = 0
  let i = 0
  while (i < n) {
    total = total + Object.keys(a).length
    a = p
    i = i + 1
  }
  return total
}

/** A local whose declared type is wider than its value's: the runtime keys
 * include `z`, the static type does not. */
export const keysOfWidenedAlias = (): ReadonlyArray<string> => {
  const wide = { x: 1, y: 2, z: 3 }
  const narrow: Point = wide
  return Object.keys(narrow)
}

/** `Object.getOwnPropertyNames` reflects like `Object.keys`. */
export const ownNamesOfParam = (p: Point): ReadonlyArray<string> => Object.getOwnPropertyNames(p)

/** An alias taken before the rebinding, re-taken on the next iteration: the
 * alias is not exact either (the classification is a fixpoint, not one pass). */
export const keysOfAliasBeforeLoopRebind = (p: Point, n: number): number => {
  let a: Point = { x: 1, y: 2 }
  let b: Point = { x: 1, y: 2 }
  let total = 0
  let i = 0
  while (i < n) {
    b = a
    total = total + Object.keys(b).length
    a = p
    i = i + 1
  }
  return total
}

/** `Object.assign(target, source)` copies the source's own enumerable keys: a
 * reflective read of the source (the target is a fresh literal, TSL-E313
 * admits it). */
export const assignFromParam = (p: Point): Point => Object.assign({ x: 0, y: 0 }, p)
