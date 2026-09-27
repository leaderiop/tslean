/**
 * §93 pilot (CCR-EL-090) — a curated recursive reformulation of real
 * qadi's OWN `makeFrame`/`projectAt`/`project` (`FieldPath.ts`) — the
 * LAST open member of the while-loop/mutable-state subsystem this pilot
 * has been closing since CCR-EL-082 (see `permission-provenance.ts`,
 * CCR-EL-089, for the previous member).
 *
 * The mutable-stack walk itself is not the hard part — it is structurally
 * close to `exceedsJsonDepth`'s own frame stack, already reformulated
 * into pure recursion by CCR-EL-064 (`json-depth-guard.ts`), and nothing
 * here is memoized or deduped by identity (a wholly separate concern from
 * `permission-provenance.ts`'s own). The two real gaps were: (a)
 * `Frame.deeper: ReadonlyMap<...>` as a STRUCT FIELD — avoided entirely
 * by never building a persistent `Frame` at all, recursing directly on
 * `(value, tails)` instead; and (b) `project` CONSTRUCTS new
 * `unknown`-shaped output, conflicting with this dialect's existing
 * "`Unknown` is opaque, read-only, never constructed" axiom (SUB-R-184).
 * Resolved by narrowing this curated fixture's own domain onto the
 * already-modeled, already-constructible `Json` ADT (the CCR-EL-064
 * lineage) — validated against every real call site of `project`
 * (`Qadi.ts`/`hooks.ts` via `Decision.ts`, always a `Resource =
 * Record<string, unknown>`) and qadi's own test suite
 * (`FieldPath.test.ts`): every real input is JSON-representable, so this
 * is a faithful narrowing, not a silent misrepresentation. General
 * "constructible arbitrary Unknown" was explicitly rejected as
 * unnecessary and unsound — not attempted.
 *
 * ONE property must be honestly NOT claimed: real qadi's `projectAt` is
 * DELIBERATELY stack-recursion-free, regression-tested to 20,000 levels
 * of nesting ("issue #66") specifically because its own authors
 * eliminated call-stack recursion. `projectRec` below reintroduces a
 * bounded-depth limitation real qadi's own authors specifically
 * eliminated — the differential test's own grid stays well under any
 * practical stack limit and documents this explicitly, rather than
 * silently dropping the deep-nesting regression cases.
 *
 * `groupByHead` and `grantsWhole` are copied byte-faithful from real
 * qadi's own `FieldPath.ts` (the former already proven, CCR-EL-086's
 * `group-by-head.ts`) — `grantsWhole`'s own `tail[0]` rephrased via the
 * already-supported `soleOr` ternary idiom (`(tail.length === 1 ?
 * tail[0] : "")`, CCR-EL-088/SUB-R-204) rather than widening literal-
 * index support, keeping this round's own surface area minimal.
 *
 * `projectRec` restructures the walk to iterate DIRECTLY over `value`'s
 * own `Json.obj` field list (`Object.entries(value)`) rather than a
 * derived key list — reproducing real `projectAt`'s exact branch order
 * (`childTails === undefined` -> `grantsWhole` -> `!isPlainObject` ->
 * recurse) losslessly. `Object.entries(x).map(([key, child]) => body)`
 * on a guard-narrowed `obj`-tag `x` is SUB-R-209's own target idiom — a
 * self-recursive `filterMap` over an object's own fields, genuinely new:
 * this dialect has never once CONSTRUCTED a `Json` value before this
 * round (every prior `jsonObj*` primitive was read-only). `pair`/
 * `jsonObjCons`/`filterMap`/`jsonObjFilterMapAttach` are the new pieces;
 * the LAST one is `mapAttach`'s own (CCR-EL-088) direct analogue, reusing
 * the EXISTING `emitJsonRecursiveDef` decreasing_by tactic UNCHANGED
 * (spiked and verified by hand against the real compiler: the `.attach`-
 * membership-proof recipe `jsonObjSomeAttach` already established needed
 * no modification at all for `.filterMap()`).
 *
 * `deeper.get(key)` is SUB-R-208: the `strMap` sibling to `jsonObjGet`,
 * but returning the genuine `Option V` (real qadi's own control flow
 * branches explicitly on `childTails === undefined`, so — unlike
 * `jsonObjGet` — the miss case is observable here and must stay an
 * `Option`).
 */

/** Groups path tails by their first remaining segment, consuming it. */
const groupByHead = (
  tails: ReadonlyArray<ReadonlyArray<string>>,
): ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>> => {
  const groups = new Map<string, Array<ReadonlyArray<string>>>();
  for (const tail of tails) {
    const head = tail[0];
    if (head === undefined) continue;
    const rest = tail.slice(1);
    const existing = groups.get(head);
    if (existing === undefined) groups.set(head, [rest]);
    else existing.push(rest);
  }
  return groups;
};

/** Whether ANY of `tails` grants the whole subtree at this level — an
 * empty tail (the spec ended exactly here) or a bare `"**"` (recursive
 * wildcard). */
const grantsWhole = (tails: ReadonlyArray<ReadonlyArray<string>>): boolean =>
  tails.some((tail) => tail.length === 0) || tails.some((tail) => (tail.length === 1 ? tail[0] : "") === "**");

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const projectRec = (
  value: Record<string, unknown>,
  tails: ReadonlyArray<ReadonlyArray<string>>,
): Record<string, unknown> | undefined => {
  if (grantsWhole(tails)) {
    return value;
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const deeper = groupByHead(tails.filter((t) => (t.length === 1 ? t[0] : "") !== "*" && (t.length === 1 ? t[0] : "") !== "**"));
    const starOne = tails.some((t) => (t.length === 1 ? t[0] : "") === "*");
    const entries = Object.entries(value).map(([key, child]): readonly [string, unknown] | undefined => {
      const childTails = deeper.get(key);
      if (childTails === undefined) {
        return starOne
          ? [key, typeof child === "object" && child !== null && !Array.isArray(child) ? Object.fromEntries([]) : child]
          : undefined;
      }
      if (grantsWhole(childTails)) {
        return [key, child];
      }
      if (!(typeof child === "object" && child !== null && !Array.isArray(child))) {
        return starOne ? [key, child] : undefined;
      }
      if (isPlainObject(child)) {
        const projected = projectRec(child, childTails);
        if (projected === undefined) {
          return starOne ? [key, Object.fromEntries([])] : undefined;
        }
        return [key, projected];
      }
      return starOne ? [key, child] : undefined;
    }).filter((entry): entry is readonly [string, unknown] => entry !== undefined);
    return entries.length === 0 ? undefined : Object.fromEntries(entries);
  }
  return undefined;
};

export const project = (data: Record<string, unknown>, specs: ReadonlyArray<string>): Record<string, unknown> => {
  const result = projectRec(data, specs.map((s) => s.split(".")));
  if (result === undefined) {
    return Object.fromEntries([]);
  }
  return result;
};
