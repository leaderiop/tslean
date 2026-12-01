/**
 * Fixtures for the exactness analysis (T-P3-04, spec 007 §6 R-Exact): the
 * reflective operations (`Object.keys/values/entries`, object spread,
 * `JSON.stringify`) are accepted only on values whose runtime key set
 * provably equals the static type — literal-built in verified code, or
 * carried through a declared exact boundary (`//@ exact <param>`, scanned
 * since T-P3-11). A first-position spread of a declared record is admitted
 * under realm assumption 6 (T-P3-11, the last section).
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
 * refusal (the `//@ exact p` annotation). */
//@ exact p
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

/** T-P3-08's refused spread, kept refused under realm assumption 6: the call
 * result is spread AFTER an explicit field, so an excess own key of it could
 * override that field. The finding names the value (the call). */
export const spreadNotFirstOfPassThrough = (p: Point): Point => ({ x: 3, ...passThrough(p) })

// --- T-P3-11: realm assumption 6, "declared properties are own, enumerable
// data properties" (H-12 option b, spec 007 §6/§10) ---------------------------

export interface Rule {
  readonly condition: string
  readonly effect: string
}

export interface TaggedRule {
  readonly tag: string
  readonly condition: string
  readonly effect: string
}

export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}

// Admitted, each with a located reliance on a:realm.6:

/** The payment-service shape: a first-position spread of a parameter. */
export const a6Update = (r: Rule): Rule => ({ ...r, condition: "c" })
/** The simplify shape: inside a callback, over the element. */
export const a6InCallback = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.map((r) => ({ ...r, condition: "c" }))
/** Into a wider record whose extra field is set after the spread. */
export const a6Widened = (r: Rule): TaggedRule => ({ ...r, tag: "t" })
/** A spreadMerge: the non-exact spread first, then a conditional of literals. */
export const a6Merge = (r: Rule, c: boolean): Rule => ({ ...r, ...(c ? {} : { effect: "Deny" }) })
/** A module constant's spread. */
const BASE_RULE: Rule = { condition: "base", effect: "Allow" }
export const A6_CONSTANT: Rule = { ...BASE_RULE, effect: "Deny" }
/** Relies through its callee. */
export const a6Through = (r: Rule): Rule => a6Update(r)

// Refused with TSL-E305 (realm assumption 6 does not admit them):

/** An explicit field BEFORE the spread (the lowering keeps spreadUpdate: the
 * declared Rule has no `tag`, but an excess own `tag` of r would override it). */
export const a6NotFirst = (r: Rule): TaggedRule => ({ tag: "t", ...r })
/** The same with a field the spread's type declares (spreadMerge). */
export const a6NotFirstMerge = (r: Rule): Rule => ({ condition: "c", ...r })
/** The second spread of a non-exact value. */
export const a6SecondSpread = (r: Rule, q: Rule): Rule => ({ ...r, ...q })
/** Spread into a shape with a field the source does not declare and no later
 * explicit field always sets (only one branch sets `note`). */
export const a6Uncovered = (r: Rule, c: boolean): NotedRule => ({ ...r, ...(c ? { note: "n" } : {}) })
/** The admitted spread's result flowing into a wider declared shape. */
export const a6WidenedLater = (r: Rule): string => {
  const n: NotedRule = { ...r }
  return n.note ?? "none"
}
/** A record declaring `message` (review of T-P3-11): an instance of an
 * Error-derived data class (`Schema.TaggedError`, `Data.TaggedError`) flows
 * into it structurally and holds `message` as an own NON-enumerable property,
 * so the spread drops it while the model copies it. */
export interface ErrorView {
  readonly _tag: string
  readonly message: string
}
export const a6ErrorView = (e: ErrorView): ErrorView => ({ ...e })
/** Admitted: `message` is set after the spread (only `_tag` is copied). */
export const a6ErrorViewOverridden = (e: ErrorView): ErrorView => ({ ...e, message: "m" })
/** The same widening without a spread (structural typing: `r` may carry an
 * own `note`; the translation rebuilt it with `note := none`). */
export const widenedParam = (r: Rule): string => {
  const n: NotedRule = r
  return n.note ?? "none"
}
/** The same widening through an `as` cast (T-P3-14): the translation converts
 * the cast's operand to the cast's type, rebuilding it with `note := none`. */
export const castWidened = (r: Rule): string => (r as NotedRule).note ?? "none"
/** And through a non-null assertion over an optional value, converted
 * element-wise under the option. */
export const castWidenedOption = (r: Rule | undefined): string => {
  const n = r as NotedRule | undefined
  return n?.note ?? "none"
}
/** A cast of a fresh literal keeps its key set: accepted. */
export const castOfLiteral = (): string => ({ condition: "c", effect: "e" } as NotedRule).note ?? "none"
/** A spread copies EVERY own key of its source, and TypeScript does not check
 * the keys a spread contributes for excess: a spread of an exact `NotedRule`
 * narrowed to `Rule` holds `note` as an excess own key (review of T-P3-14).
 * Its widening back to `NotedRule` read `none` in the model, `"x"` in Node. */
export const spreadNarrowedWidened = (): string => {
  const big: NotedRule = { condition: "c", effect: "e", note: "x" }
  const r: Rule = { ...big }
  const n: NotedRule = r
  return n.note ?? "none"
}
export interface RuleHolder {
  readonly r: Rule
}
export interface NotedHolder {
  readonly r: NotedRule
}
/** The same one level down: a nested field of a literal. */
export const spreadNarrowedNested = (): string => {
  const big: NotedRule = { condition: "c", effect: "e", note: "x" }
  const h: RuleHolder = { r: { ...big } }
  const w: NotedHolder = h
  return w.r.note ?? "none"
}
/** And as an array element. */
export const spreadNarrowedArray = (): string => {
  const big: NotedRule = { condition: "c", effect: "e", note: "x" }
  const xs: ReadonlyArray<Rule> = [{ ...big }]
  const ys: ReadonlyArray<NotedRule> = xs
  return ys[0]?.note ?? "none"
}
/** A function returning such a spread at the narrower type is no exact origin. */
const spreadNarrowedResult = (): Rule => {
  const big: NotedRule = { condition: "c", effect: "e", note: "x" }
  return { ...big }
}
export const spreadNarrowedKeys = (): number => Object.keys(spreadNarrowedResult()).length
/** At its own type the spread of an exact value stays exact: accepted. */
export const spreadSameType = (): number => {
  const big: NotedRule = { condition: "c", effect: "e", note: "x" }
  const r: NotedRule = { ...big, effect: "f" }
  return Object.keys(r).length
}

// Reflection over an admitted spread's result: refused with TSL-E305.

export const a6KeysOfResult = (r: Rule): ReadonlyArray<string> => Object.keys({ ...r, condition: "c" })
export const a6KeysOfLocal = (r: Rule): number => {
  const s = { ...r, condition: "c" }
  return Object.keys(s).length
}
export const a6ValuesOfResult = (r: Rule): ReadonlyArray<string> => Object.values({ ...r, condition: "c" })
export const a6EntriesOfResult = (r: Rule): number => Object.entries({ ...r, condition: "c" }).length
export const a6OwnNamesOfResult = (r: Rule): ReadonlyArray<string> => Object.getOwnPropertyNames({ ...r, condition: "c" })
export const a6StringifyResult = (r: Rule): string => JSON.stringify({ ...r, condition: "c" })
export const a6AssignFromResult = (r: Rule): Rule => Object.assign({ condition: "", effect: "" }, { ...r, condition: "c" })
/** A second spread of the result into a literal (not first: an excess own
 * key of the result would override `tag`). */
export const a6SpreadResultAgain = (r: Rule): TaggedRule => {
  const s = { ...r, condition: "c" }
  return { tag: "t", ...s }
}

// Refused earlier, at the lowering (the reflective forms v0 never admits):

/** `for…in` enumerates keys: TSL-E233. */
export const a6ForIn = (r: Rule): number => {
  let n = 0
  for (const k in { ...r, condition: "c" }) n = n + k.length
  return n
}
/** The `in` operator: TSL-E201. */
export const a6In = (r: Rule): boolean => "note" in { ...r, condition: "c" }

// T-P3-15: a value whose runtime kind is not an object record (an array, a
// string, a Map, a Set, a function, a number) flows structurally into a
// declared record type naming only properties it has (`length`, `size`,
// `name`, `toFixed`). JavaScript's spread copies none of them (`length` and
// `name` are own but NON-enumerable, `size` and `toFixed` are inherited), and
// the translation has no conversion to the record: refused with TSL-E305.

export interface Len { readonly length: number }
export interface Sized { readonly size: number }
export interface Named { readonly name: string }
export interface LenBox { readonly v: Len }
export interface OptLenBox { readonly v?: Len }
export interface ArrBox { readonly v: ReadonlyArray<number> }
export interface Fixable { readonly toFixed: (digits: number) => string }

/** The four probes of the T-P3-11 review (e01–e04): viewed as a record, then spread. */
export const nrArraySpread = (xs: ReadonlyArray<number>): Len => {
  const v: Len = xs
  return { ...v }
}
export const nrStringSpread = (s: string): Len => {
  const v: Len = s
  return { ...v }
}
export const nrMapSpread = (m: ReadonlyMap<string, number>): Sized => {
  const v: Sized = m
  return { ...v }
}
export const nrFunctionSpread = (f: (x: number) => number): Named => {
  const v: Named = f
  return { ...v }
}
export const nrSetSpread = (s: ReadonlySet<number>): Sized => {
  const v: Sized = s
  return { ...v }
}
export const nrNumberSpread = (n: number): Fixable => {
  const v: Fixable = n
  return { ...v }
}
export const nrStringLiteral = (): Len => {
  const v: Len = "ab"
  return { ...v }
}
export const nrArrayLiteral = (): Len => {
  const v: Len = [1, 2]
  return { ...v }
}
/** The other flow positions, without a spread. */
export const lenOf = (l: Len): number => l.length
export const nrReadField = (xs: ReadonlyArray<number>): number => {
  const v: Len = xs
  return v.length
}
export const nrReturn = (xs: ReadonlyArray<number>): Len => xs
export const nrArgument = (xs: ReadonlyArray<number>): number => lenOf(xs)
export const nrAssign = (xs: ReadonlyArray<number>, l: Len): number => {
  let v: Len = l
  v = xs
  return v.length
}
export const nrCond = (c: boolean, xs: ReadonlyArray<number>, l: Len): Len => (c ? xs : l)
export const nrField = (xs: ReadonlyArray<number>): LenBox => ({ v: xs })
export const nrOptionalField = (xs: ReadonlyArray<number>): OptLenBox => ({ v: xs })
export const nrSpreadField = (b: LenBox, xs: ReadonlyArray<number>): LenBox => ({ ...b, v: xs })
export const nrArrayItem = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => [xs]
export const nrCast = (xs: ReadonlyArray<number>): number => (xs as Len).length
export const nrOption = (xs: ReadonlyArray<number>): Len | undefined => xs
export const nrLambdaReturn = (xss: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<Len> => xss.map((xs): Len => xs)
export const nrCallback = (xss: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<number> => xss.map((l: Len) => l.length)
export const nrReduce = (xss: ReadonlyArray<ReadonlyArray<number>>, l0: Len): Len => xss.reduce<Len>((acc, xs) => xs, l0)
export const nrLocalCall = (xs: ReadonlyArray<number>): number => {
  const h = (l: Len): number => l.length
  return h(xs)
}
export const nrFunctionValue = (): ((xs: ReadonlyArray<number>) => number) => {
  const h = (l: Len): number => l.length
  return h
}
export const nrNested = (a: ArrBox): LenBox => {
  const b: LenBox = a
  return { v: { ...b.v } }
}
export const NR_CONSTANT: Len = [1, 2, 3]
/** A record flowing into a record: unchanged (a realm-6 reliance for the spread). */
export const nrRecordToRecord = (l: Len): Len => {
  const v: Len = l
  return { ...v }
}

// T-P3-15 review: a non-record value handed to a library, external or
// adapter call whose resolved signature expects a record. The external's Lean
// signature follows the call site, so these compiled; refused at the call
// (TSL-E305, located at the argument). The Effect adapter's calls: effect/input.ts.
export const nrExtArrayFrom = (xss: ReadonlyArray<ReadonlyArray<number>>): number => {
  const ls = Array.from(xss, (l: Len) => ({ ...l }))
  return ls.length
}
export const nrExtArrayOf = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Array.of<Len>(xs)
export const nrExtFill = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => [{ length: 1 }].fill(xs)
export const nrExtMapSet = (xs: ReadonlyArray<number>): ReadonlyMap<string, Len> => new Map<string, Len>().set("a", xs)
export const nrExtPromise = (xs: ReadonlyArray<number>): Promise<Len> => Promise.resolve<Len>(xs)
export const nrExtArrayFromElements = (xss: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<Len> => Array.from<Len>(xss)
export const nrExtSetConstructor = (xs: ReadonlyArray<number>): ReadonlySet<Len> => new Set<Len>([xs])
export const nrExtStringOf = (s: string): ReadonlyArray<Len> => Array.of<Len>(s)
/** Refused earlier by other rules (a tuple entry, an ambient callee). */
export const nrExtFromEntries = (xs: ReadonlyArray<number>): { readonly [k: string]: Len } => Object.fromEntries<Len>([["a", xs]])
export const nrExtStructuredClone = (xs: ReadonlyArray<number>): Len => structuredClone<Len>(xs)
/** Records through the same calls: unchanged. */
export const extRecordsFrom = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => Array.from(rs, (r: Rule) => ({ ...r }))
export const extRecordMapSet = (r: Rule): ReadonlyMap<string, Rule> => new Map<string, Rule>().set("a", r)
export const extNumberSet = (xs: ReadonlyArray<number>): ReadonlySet<number> => new Set(xs)
// T-P3-15 second review: the elements a string, a Map or an array-like record
// supplies to an iterable-like parameter, and an index-signature parameter.
export interface LenArrayLike { readonly length: number; readonly 0: ReadonlyArray<number> }
export const nrExtFromString = (s: string): ReadonlyArray<Len> => Array.from<Len>(s)
export const nrExtFromStringCallback = (s: string): ReadonlyArray<Len> => Array.from(s, (l: Len) => l)
export const nrExtFromMap = (m: ReadonlyMap<string, number>): ReadonlyArray<Len> => Array.from<Len>(m)
export const nrExtFromMapCallback = (m: ReadonlyMap<string, number>): ReadonlyArray<Len> => Array.from(m, (l: Len) => l)
export const nrExtMapFromMap = (m: ReadonlyMap<string, ReadonlyArray<number>>): ReadonlyMap<string, Len> => new Map<string, Len>(m)
export const nrExtFromArrayLike = (a: LenArrayLike): ReadonlyArray<Len> => Array.from<Len>(a)
export const nrExtValues = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Object.values<Len>({ nrValuesField: xs })
/** Records and strings through the same shapes: unchanged. */
export const extStringFrom = (s: string): ReadonlyArray<string> => Array.from<string>(s)
export const extRecordValues = (r: Rule): ReadonlyArray<Rule> => Object.values<Rule>({ extValuesField: r })
export const extRecordMapFromMap = (m: ReadonlyMap<string, Rule>): ReadonlyMap<string, Rule> => new Map<string, Rule>(m)
/** A function parameter type the mapper does not take whole (`any` rest). */
export const nrExtReplaceCallback = (s: string): string => s.replace("a", (m: Len) => `${({ ...m }).length}`)
export const extStringReplace = (s: string): string => s.replace("a", (m: string) => `${m}!`)

// --- T-FLOW-04: R-Exact at EVERY flow site (`programFlows`, spec 005 §6.1) ----
// The places the three hand-kept lists skipped: a field or index place of an
// assignment (C01.9), a logic operand, an array item, an optional literal slot,
// a `spreadMerge` props field, a whole-local assignment and a variant injection.
// Each probe has an exact-value control that stays accepted.

export interface MutLen { f: Len }
export interface MutNoted { n: NotedRule }
export interface OptNotedHolder { readonly inner?: NotedRule }
export interface KeyedNoted { readonly k: number; readonly m: NotedRule }
export interface RA { readonly _tag: "A" }
export type Tag = { readonly _tag: "A"; readonly note?: string } | { readonly _tag: "B" }

/** C01.9: a non-record value assigned to a field place typed at a record. */
export const fpFieldNonRecord = (xs: ReadonlyArray<number>): Len => {
  const box: MutLen = { f: { length: 0 } }
  box.f = xs
  return { ...box.f }
}
/** And to an element place. */
export const fpIndexNonRecord = (xs: ReadonlyArray<number>): number => {
  const a: Len[] = [{ length: 0 }]
  a[0] = xs
  return a.length
}
/** And to a field below an element place. */
export const fpNestedNonRecord = (xs: ReadonlyArray<number>): number => {
  const a: MutLen[] = [{ f: { length: 0 } }]
  const first = a[0]
  if (first !== undefined) first.f = xs
  return a.length
}
/** Controls: a fresh literal at the same places is exact and a record. */
export const fpFieldLiteralControl = (): Len => {
  const box: MutLen = { f: { length: 0 } }
  box.f = { length: 1 }
  return { ...box.f }
}
export const fpIndexLiteralControl = (): number => {
  const a: Len[] = [{ length: 0 }]
  a[0] = { length: 1 }
  return a.length
}

/** A widening into a field place: the model rebuilds `r` with `note := none`. */
export const fpFieldWiden = (r: Rule): string => {
  const box: MutNoted = { n: { condition: "c", effect: "e" } }
  box.n = r
  return box.n.note ?? "none"
}
export const fpIndexWiden = (r: Rule): string => {
  const a: NotedRule[] = [{ condition: "c", effect: "e" }]
  a[0] = r
  return a[0]?.note ?? "none"
}
export const fpFieldWidenControl = (): string => {
  const box: MutNoted = { n: { condition: "c", effect: "e" } }
  box.n = { condition: "d", effect: "f" }
  return box.n.note ?? "none"
}
/** A whole-local assignment. */
export const fpAssignWiden = (seed: NotedRule, r: Rule): string => {
  let n: NotedRule = seed
  n = r
  return n.note ?? "none"
}
export const fpAssignExactControl = (seed: NotedRule): string => {
  const lit: NotedRule = { condition: "c", effect: "e" }
  let n: NotedRule = seed
  n = lit
  return n.note ?? "none"
}
/** A logic operand. */
export const fpLogicWiden = (r: Rule, fallback: NotedRule): string => {
  const n: NotedRule = fallback || r
  return n.note ?? "none"
}
/** An array item. */
export const fpItemWiden = (r: Rule): string => {
  const xs: NotedRule[] = [r]
  return xs[0]?.note ?? "none"
}
/** An optional literal slot. */
export const fpOptionalSlotWiden = (r: Rule): string => {
  const h: OptNotedHolder = { inner: r }
  return h.inner?.note ?? "none"
}
/** A `spreadMerge` props field. */
export const fpMergePropsWiden = (r: Rule, c: boolean): string => {
  const h: KeyedNoted = { ...(c ? { k: 1 } : { k: 2 }), m: r }
  return h.m.note ?? "none"
}
/** A variant injection from a separately declared record (T-P2-57 `qTag`). */
export const fpVariantInject = (r: RA): string => {
  const u: Tag = r
  return u._tag === "A" ? (u.note ?? "none") : "b"
}
export const fpVariantControl = (): string => {
  const ra: RA = { _tag: "A" }
  const u: Tag = ra
  return u._tag === "A" ? (u.note ?? "none") : "b"
}

/** A place below a narrowed option: the base `o.opt` is an option in TSIR, the value there its payload. */
export interface OptPlaceInner { n: Len }
export interface OptPlaceHolder { opt?: OptPlaceInner }
export const fpOptionPlaceNonRecord = (o: OptPlaceHolder, xs: ReadonlyArray<number>): number => {
  if (o.opt !== undefined) o.opt.n = xs
  return 0
}
export const fpOptionPlaceControl = (o: OptPlaceHolder): number => {
  if (o.opt !== undefined) o.opt.n = { length: 1 }
  return 0
}

// --- T-FLOW-21: a flatMap callback result is `U | readonly U[]`, flattened one level: each arm lands in the call's
// result element `U`, here the explicit `NotedRule` (a `Rule` carries no `note`) -------------------------------------

export const fmArray = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => [r])
export const fmOthers = (rs: ReadonlyArray<Rule>, others: Rule[]): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => others)
export const fmElement = (rs: Rule[]): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => r)
export const fmReadonly = (rs: ReadonlyArray<Rule>, others: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => others)
export const fmTuple = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => [r, r] as const)
export const fmUnion = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => (c ? r : [r]))
export const fmBlock = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> =>
  rs.flatMap<NotedRule>((r) => {
    return [r]
  })
export type RuleList = ReadonlyArray<Rule>
export const fmAlias = (rs: ReadonlyArray<Rule>, others: RuleList): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => others)
// Controls: accepted and unchanged.
export const fmInferred = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap((r) => [r])
export const fmSame = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap<Rule>((r) => [r, r])
export const fmSameElement = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap<Rule>((r) => r)
export const fmNumbers = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.flatMap((x) => [x, x + 1])
export const fmNumberElement = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.flatMap((x) => x)
export const fmReadonlyControl = (rs: ReadonlyArray<Rule>, others: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap((r) => others)
export const fmExactNoted = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => [{ condition: r.condition, effect: r.effect }])
export const fmTupleWiden = (t: readonly [Rule, Rule]): readonly [NotedRule, NotedRule] => t
export const fmTupleToArray = (t: readonly [Rule, Rule]): ReadonlyArray<NotedRule> => t
export const fmMapExact = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))
export const fmMapWiden = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r) => r)
export const fmOptionElement = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule | undefined> => rs.flatMap<NotedRule | undefined>((r) => (c ? r : undefined))
export const fmOptionArray = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule | undefined> => rs.flatMap<NotedRule | undefined>((r) => (c ? [r] : undefined))
export const fmNested = (rs: ReadonlyArray<Rule>, others: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => others.flatMap<NotedRule>((o) => [o]))
export const fmEmpty = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => [])
export const fmTupleReceiver = (t: readonly [Rule, Rule]): ReadonlyArray<NotedRule> => t.flatMap<NotedRule>((r) => [r])
export const fmEmptyControl = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap((r) => [])
export const fmOptionControl = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<Rule | undefined> => rs.flatMap((r) => (c ? r : undefined))
export const fmNestedControl = (rs: ReadonlyArray<Rule>, others: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap((r) => others.flatMap((o) => [o]))

// --- T-FLOW-30: a lambda landing at a widening function site is judged by the values it RETURNS, each at the lambda's
// OWN result type (the place the conversion to the calling type's result reads from; for a flatMap array arm, every
// item of that array): a fresh literal holds no excess own key -------------------------------------------------------

export const lrMapBlock = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule> =>
  rs.map<NotedRule>((r) => {
    if (c) return { condition: r.effect, effect: r.condition }
    return { condition: r.condition, effect: r.effect }
  })
export const lrMapChoice = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule> =>
  rs.map<NotedRule>((r) => (c ? { condition: r.effect, effect: r.condition } : { condition: r.condition, effect: r.effect }))
export const lrFlatBlock = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> =>
  rs.flatMap<NotedRule>((r) => {
    return [{ condition: r.condition, effect: r.effect }]
  })
export const lrFlatElement = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))
// The same arm under an option: the option's payload is a declared reference, classified with the type table (T-FLOW-31).
export const lrFlatOptionElement = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule | undefined> =>
  rs.flatMap<NotedRule | undefined>((r): Rule | undefined => ({ condition: r.condition, effect: r.effect }))
// A top-level gap (`(result).note`) over a literal holding a nested field READ of the same type on both sides: only
// the literal's own keys matter (the shallow reading), the nested `Rule` lands at `Rule` unconverted.
export interface NotedRuleBox {
  readonly r: Rule
  readonly note?: string
}
export const lrMapNestedRead = (hs: ReadonlyArray<RuleHolder>): ReadonlyArray<NotedRuleBox> => hs.map<NotedRuleBox>((h) => ({ r: h.r }))
// Stay refused (TSL-E305): a returned value that is not exact at the lambda's own result type.
export const lrMapSpread = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r) => ({ ...r }))
export const lrMapBlockMixed = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule> =>
  rs.map<NotedRule>((r) => {
    if (c) return { condition: r.condition, effect: r.effect }
    return r
  })
export const lrMapChoiceMixed = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule> =>
  rs.map<NotedRule>((r) => (c ? { condition: r.condition, effect: r.effect } : r))
export const lrMapCaptured = (rs: ReadonlyArray<Rule>, others: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r, i) => others[i] ?? r)
export const lrMapLibrary = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r) => Object.assign({ condition: r.condition, effect: r.effect }, r))
export const lrFlatMixed = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => [{ condition: r.condition, effect: r.effect }, r])
export const lrMapNarrowed = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> =>
  rs.map<NotedRule>((r): Rule => {
    const n: NotedRule = { condition: r.condition, effect: r.effect, note: "kept by Node, dropped by the narrowing" }
    return n
  })
export const lrMapBlockMixedFirst = (rs: ReadonlyArray<Rule>, c: boolean): ReadonlyArray<NotedRule> =>
  rs.map<NotedRule>((r) => {
    if (c) return r
    return { condition: r.condition, effect: r.effect }
  })
export const lrMapParamWiden = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r: NotedRule) => ({ condition: r.condition, effect: r.effect }))
