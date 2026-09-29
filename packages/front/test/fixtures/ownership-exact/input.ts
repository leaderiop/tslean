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
