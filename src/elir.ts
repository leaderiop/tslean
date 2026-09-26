/**
 * ELIR — the Effect Lean intermediate representation, version elir/0.
 *
 * Scope is deliberately tiny: the MOD-EL-001 v0 dialect is exactly what the
 * corpus fixtures use, plus nothing. Every node has ONE Lean rendering
 * (emitLean.ts). Anything the extractor cannot represent is a located
 * diagnostic, never a silently-wrong lowering (PRD §48 posture).
 *
 * Effect semantics note (MOD-EL-001): gen wrappers with immediate yields
 * lower as identity — suspension and fibers are v1. Services enter as the
 * svc-0 dialect (CCR-EL-043, EL-COUNCIL-07-SVC): a Context.GenericTag
 * declaration is a port; `yield* Tag` binds the port value; `yield* port.op(x)`
 * is a named port call. Requirements lower to one module-level `Ports`
 * structure passed explicitly — structures, never classes; no reification.
 */
export type ElirType =
  | { k: "name"; name: string } // String | Nat | Bool | user interface
  | { k: "opt"; t: ElirType } // T | undefined
  | { k: "arr"; t: ElirType } // ReadonlyArray<T>
  // Effect.Effect<A, E> — the E channel kept as a value (Lean: Except E A).
  | { k: "result"; ok: ElirType; err: ElirType }
  // svc-0 port-op signature (CCR-EL-043): params as emitted, ret = the OK
  // type — the structure field lowers to `params → Except E ret` (the op's
  // errors are values of the consuming program's E channel).
  | { k: "fn"; params: ReadonlyArray<ElirType>; ret: ElirType }
  // CCR-EL-086 (SUB-R-202): `ReadonlyMap<string, V>` — String-keyed only,
  // the same "the dialect's only recognized key domain" posture SUB-R-135's
  // `new Set(...)` already takes for its own element type. Lean: an
  // insertion-ordered association list, `List (String × V)` — never a real
  // hash map, since core Lean has none and this dialect never needs O(1)
  // lookup, only the observable grouping/ordering behavior.
  | { k: "strMap"; v: ElirType }
export type Binop = "===" | "!==" | "<=" | ">=" | "<" | ">" | "+" | "-" | "&&" | "||"

/** A `Json` value's variant tag (SUB-R-159/160) — mirrors the Lean
 * `inductive Json` the emitter generates once per module, only when used. */
export type JsonTag = "null" | "bool" | "num" | "str" | "arr" | "obj"

export type ElirExpr =
  | { k: "str"; v: string }
  | { k: "num"; v: number }
  | { k: "bool"; v: boolean }
  | { k: "bool"; v: boolean }
  | { k: "none" }
  | { k: "var"; name: string }
  | { k: "prop"; obj: ElirExpr; name: string }
  | { k: "call"; fn: string; args: ElirExpr[] }
  | { k: "find"; list: ElirExpr; param: string; pred: ElirExpr }
  | { k: "map"; list: ElirExpr; param: string; body: ElirExpr }
  /** CCR-EL-088 (SUB-R-205): emitter-internal, never produced from ordinary
   * syntax — `emitUnionRecursiveDef`'s own rewrite pass (src/emitLean.ts)
   * substitutes this for a `map` node ONLY when the node's own body
   * recurses back into the enclosing self-recursive union function, real
   * qadi's own `Simplify.ts` idiom (a curated reformulation, CCR-EL-088's
   * `simplify` fixture): `list.map((p) => body)` -> `list.attach.map (fun p
   * => body[p -> p.1])`, carrying a membership proof `p.2` the decreasing-
   * by proof needs INLINE, the same "why `.attach`" reasoning CCR-EL-059's
   * `everyAttach`/`someAttach` already document for `.every()`/`.some()`
   * (list.attach's proof travels WITH the bound element regardless of how
   * deep the recursion site sits inside a union's own tag-dispatch chain;
   * asking Lean to reconstruct it after the fact does not reliably work at
   * that depth — verified by hand against the real compiler). */
  | { k: "mapAttach"; list: ElirExpr; param: string; body: ElirExpr }
  /** SUB-R-206 (CCR-EL-089): a self-recursive interface-list-recursion
   * function's own `self.<recField>.reduce((acc, p) => …, init)`, where the
   * reducer body recurses back into the enclosing function — real qadi's
   * own `Role.ts` `permissionProvenance` DFS-with-backtrack idiom (a
   * curated reformulation, CCR-EL-089's `permission-provenance` fixture).
   * Sibling to `mapAttach`, but threading an ACCUMULATOR sequentially
   * left-to-right through the list (visit element 1, fold its own result
   * into the state BEFORE visiting element 2) rather than each element
   * processed independently and merged after the fact — real qadi's own
   * `seen`/`grants` state, order- and dedup-sensitive, cannot be dropped
   * or reordered the way `mapAttach`'s per-element recursion can. `body` is
   * a statement LIST (not a single expression) because the reducer needs
   * its own intermediate `let` (binding the recursive call's own result
   * before folding it into the accumulator) — unlike every other
   * higher-order-function ElirExpr in this file, which are all single
   * expressions. Emitter-internal only for the SAME reason `mapAttach` is:
   * `emitListRecursiveDef`'s own rewrite pass substitutes this for a
   * `.reduce()` call only once the reducer is confirmed to recurse back
   * into the enclosing function — never produced by the extractor's own
   * `.reduce()` recognizer directly (see `foldAttachCheck`'s doc comment,
   * src/extract.ts, for the narrow structural gate that recognizes the
   * call site at all; self-recursion detection is deferred to emit time,
   * mirroring `mapAttach`). Lowers to `list.attach.foldl (fun acc p =>
   * body[elemParam -> p.1]) init` — carrying `.attach`'s membership proof
   * `p.2` inline, the same reason `mapAttach`/`everyAttach`/`someAttach`
   * need it (verified by hand against the real compiler, CCR-EL-089). */
  | { k: "foldAttach"; list: ElirExpr; accParam: string; elemParam: string; init: ElirExpr; body: ElirStmt[] }
  | { k: "filter"; list: ElirExpr; param: string; pred: ElirExpr }
  | { k: "arr"; items: ElirExpr[] }
  | { k: "spreadConcat"; head: ElirExpr; tail: ElirExpr[]; spread2?: ElirExpr }
  | { k: "obj"; fields: Array<{ name: string; value: ElirExpr }> }
  | { k: "objupd"; base: ElirExpr; fields: Array<{ name: string; value: ElirExpr }> }
  | { k: "binop"; op: Binop; l: ElirExpr; r: ElirExpr }
  | { k: "ternary"; cond: ElirExpr; then: ElirExpr; else: ElirExpr }
  // svc-0 (CCR-EL-043): `yield* Tag` binds a port value.
  | { k: "getService"; service: string }
  // svc-0: `yield* port.op(args)` — a named port call (qadi BEH-QD-227:
  // named and structured). Lower: `ports.<svc>.<op> args`.
  | { k: "portCall"; service: string; op: string; args: ElirExpr[] }
  | { k: "len"; list: ElirExpr }
  | { k: "isSome"; opt: ElirExpr }
  | { k: "isNone"; opt: ElirExpr }
  /** Narrowed read of an Option inside an isSome branch (Lean: opt.get!). */
  | { k: "unwrap"; opt: ElirExpr }
  /** `x?.name` where `x` is Option-typed (SUB-R-129): `flatten` is true when
   * the accessed field is itself Option-typed (Lean: opt.bind, flattening
   * the two Option layers TS's `?.` also flattens), false when the field is
   * plain (Lean: opt.map, wrapping a present field in `some`). */
  | { k: "optProp"; opt: ElirExpr; name: string; flatten: boolean }
  /** `a ?? b` where `a` is Option-typed (SUB-R-131; only ever an `optProp`
   * today) — Lean: `a.getD b`. */
  | { k: "getD"; opt: ElirExpr; fallback: ElirExpr }
  /** `v !== undefined ? body : undefined` on an Option (Lean: opt.map). */
  | { k: "optmap"; opt: ElirExpr; param: string; body: ElirExpr }
  | { k: "concatStr"; parts: ElirExpr[] }
  /** `return yield* Effect.fail(e)` inside a gen body (Lean: Except.error e). */
  | { k: "fail"; err: ElirExpr }
  /** `new Set(xs)` (SUB-R-135) — the dialect's only recognized `new`
   * expression. `xs` is a `List T`-valued expr; Lean lowers to a
   * membership-preserving dedup, never a silent identity (a real Set
   * construction changes observable content, e.g. `join`'s compartments). */
  | { k: "setNew"; items: ElirExpr }
  /** `s.has(x)` where `s` is a const initialized by `new Set(...)`
   * (SUB-R-136). Lean: `List.contains` (Bool, via the element's `BEq`). */
  | { k: "setHas"; set: ElirExpr; elem: ElirExpr }
  /** `xs.every((x) => pred)` (SUB-R-137) — Lean: `List.all` (vacuously true
   * on `[]`, matching `Array.prototype.every`). */
  | { k: "every"; list: ElirExpr; param: string; pred: ElirExpr }
  /** `xs.some((x) => pred)` (SUB-R-148) — Lean: `List.any` (vacuously false
   * on `[]`, matching `Array.prototype.some`). `pred` may itself contain a
   * self-recursive call (qadi's own Matcher.ts SomeMatch/EveryMatch idiom) —
   * the emitter's recursion machinery treats a call site inside this
   * predicate the same as one in ordinary tail position. */
  | { k: "some"; list: ElirExpr; param: string; pred: ElirExpr }
  /** Emitter-internal only (CCR-EL-059) — never produced by the extractor
   * directly. `emitListRecursiveDef` rewrites an `every`/`some` node into
   * this shape when `pred` is exactly a direct recursive call on the node's
   * own bound param over the enclosing function's recursive list field
   * (qadi's own `dispatchPredicate` And/Or idiom, Predicate.ts:
   * `p.predicates.every((inner) => evaluatePredicate(inner, row))` — no
   * intermediate `.map()`). Lean's WF-recursion elaborator generates NO
   * membership hypothesis for a bare `List.all`/`List.any` recursive call
   * (verified: `sizeOf c < sizeOf self` with nothing relating `c` to
   * `self.field` in context) — `List.attach` fixes this by carrying the
   * membership proof inside the element's own subtype (`{x // x ∈ l}`), so
   * `everyAttach`/`someAttach` lower to `l.attach.all/any (fun p => ...)`
   * with the bound param substituted for `p.1` in `pred`. */
  | { k: "everyAttach"; list: ElirExpr; param: string; pred: ElirExpr }
  | { k: "someAttach"; list: ElirExpr; param: string; pred: ElirExpr }
  /** `xs.flat()` (SUB-R-149) — Lean: `List.flatten`. Qadi's own Role.ts
   * `flattenPermissions`/`roleNames` list-recursion idiom:
   * `self.inherits.map(f).flat()` combines each parent's own recursive
   * result into one flat list, the unbounded-fan-out sibling of the
   * fixed-arity Option-nested recursion CCR-EL-041 introduced. */
  | { k: "flatten"; list: ElirExpr }
  /** `xs.sort()` (SUB-R-156, no comparator — qadi's own idiom is always the
   * JS default lexicographic string sort). Lean: `List.mergeSort xs (· ≤
   * ·)`, matching JS's default string ordering. */
  | { k: "sortStrings"; list: ElirExpr }
  /** CCR-EL-086 (SUB-R-202): a narrow, EMITTER-INTERNAL primitive, never
   * produced from ordinary expression syntax — a whole-function-body
   * structural recognizer (`groupByHeadWalk`, `src/extract.ts`) resynthesizes
   * qadi's own `groupByHead` idiom (`FieldPath.ts`: an explicit `new Map`,
   * filled by a for-of loop's own get-or-insert-then-push accumulation,
   * grouping each `List String` element `list` by its OWN head, mapping to
   * its own tail) directly into this node, the same posture CCR-EL-059's
   * `everyAttach`/`someAttach` already take for an emitter-internal rewrite.
   * `list` is a `List (List String)`-valued expr; Lean: `groupByFirst`, a
   * per-module helper emitted only when used (mirrors `dedupStrings`'s own
   * "emit once, only if used" convention). A tail that is itself `[]`
   * (empty — no head to group by) is DROPPED, never grouped under some
   * placeholder key — `groupByHead`'s own real behavior. */
  | { k: "groupByFirst"; list: ElirExpr }
  /** CCR-EL-088 (SUB-R-204): `arr.length === 1 ? arr[0] : fallback` —
   * qadi's own `Simplify.ts` collapse-a-single-child idiom (`AllOf`/`AnyOf`
   * rebuild, curated reformulation), recognized as ONE whole ternary shape
   * (structurally verifying `arr` is the SAME identifier on both sides),
   * never freestanding `arr[0]` or `arr.length === 1` alone — the same
   * "recognize the combo, not either half" posture SUB-R-142/143's
   * `a.length === b.length && a.every(...)` idiom already takes. Generic in
   * `arr`'s own element type (unlike `lastD`, which is String-only because
   * its Lean lowering needs a monoid-like default): a one-element LIST
   * PATTERN MATCH needs no default at all, so this works for ANY element
   * type, including a same-module recursive union like `Policy`. Lean:
   * `match arr with | [only] => only | _ => fallback`. */
  | { k: "soleOr"; list: ElirExpr; fallback: ElirExpr }
  /** `Math.max(l, r)` / `Math.min(l, r)`, exactly two args (SUB-R-138) —
   * Lean: the polymorphic `max`/`min` (Nat's `Max`/`Min` instances, core). */
  | { k: "mathMax"; l: ElirExpr; r: ElirExpr }
  | { k: "mathMin"; l: ElirExpr; r: ElirExpr }
  /** `Number.POSITIVE_INFINITY` (SUB-R-141) — only meaningful on a field the
   * reachFields pre-pass has overridden to `Option Nat`. Lean: `none`. */
  | { k: "posInf" }
  /** `a.reach < b.reach` on a reachFields-overridden field (SUB-R-141) —
   * `Option Nat` has no core-Lean `<` instance; lowers to a dedicated total
   * per-module helper (`none` = unbounded = never less than anything). */
  | { k: "reachLt"; l: ElirExpr; r: ElirExpr }
  /** `shorter.length < longer.length && shorter.every((x,i) => x===longer[i])`
   * (SUB-R-143) — qadi's own `isStrictPrefix` idiom. Lean: `shorter.length <
   * longer.length && shorter.isPrefixOf longer` (core `List.isPrefixOf`). */
  | { k: "strictPrefix"; shorter: ElirExpr; longer: ElirExpr }
  /** `str.split(sep)` (SUB-R-144) — Lean: `String.splitOn` (core, always
   * non-empty — `"".splitOn sep = [""]`, same as JS). */
  | { k: "strSplit"; str: ElirExpr; sep: ElirExpr }
  /** `arr[arr.length - 1]` (SUB-R-145) — Lean: `List.getLastD arr ""`. A
   * default, not a panic: `arr` is provably non-empty in every real caller
   * (a `String.split` result), but the dialect makes no such assumption
   * itself, so this stays total rather than trusting an unstated invariant. */
  | { k: "lastD"; list: ElirExpr }
  /** `arr.slice(0, -1)` (SUB-R-146) — Lean: `List.dropLast` (total, no
   * partiality question at all). */
  | { k: "dropLast"; list: ElirExpr }
  /** A numeric literal assigned to a reachFields-overridden `Option Nat`
   * field (SUB-R-147) — Lean: `some v`. Narrow: fires only when the target
   * field's type is already known (by the same structural reachFields
   * pre-pass SUB-R-141 uses) to be `Option Nat`, never a general Nat→Option
   * synthesis. */
  | { k: "someLit"; v: ElirExpr }
  /** SUB-R-159: structural recognition of a `typeof`/`Array.isArray`/`===
   * null` boolean check (or an `&&`/`!` combination of them over the SAME
   * subject) on an `unknown`-typed value — qadi's own `isPlainObject`/
   * `isObject` idiom (`typeof v === "object" && v !== null &&
   * !Array.isArray(v)`). `tags` is the SET of `Json` variant tags the check
   * selects for; `&&` composes as set intersection, `!` as complement —
   * `typeof v === "object"` alone means {null,arr,obj} (JS's own typeof
   * quirk: true for all three), narrowed further by whatever else is
   * ANDed with it. Lowers to an exhaustive 6-arm match against `Json`. */
  | { k: "jsonTagIs"; v: ElirExpr; tags: ReadonlyArray<JsonTag> }
  /** SUB-R-162: a guard-narrowed identifier's underlying variant payload —
   * `Array.isArray(v)`'s then-branch treats `v` as the `List Json` inside
   * its `arr` constructor, `typeof v === "string"`'s treats it as the
   * `String` inside `str`, etc. Total by construction: a per-tag safe
   * default ([] / "" / 0.0 / false / []) on tag mismatch, never reached at
   * runtime since the caller already proved the tag via the guard, but
   * still a real match arm rather than a partial extraction. */
  | { k: "jsonUnwrap"; v: ElirExpr; tag: JsonTag }
  /** SUB-R-163: `arr.includes(x)` on a guard-narrowed `arr`-tag identifier
   * — qadi's own `containsValue` idiom (Matcher.ts). Lean: `List.contains`
   * (needs `BEq Json`, `deriving`'d alongside `Inhabited`). */
  | { k: "jsonListContains"; list: ElirExpr; elem: ElirExpr }
  /** `str.includes(needle)` on a guard-narrowed `str`-tag identifier —
   * substring containment (JS semantics: the empty string is a substring
   * of everything), not the `List.contains` membership check above. Core
   * Lean has no built-in substring-contains; lowers to `needle = "" ||
   * (str.splitOn needle).length > 1`. */
  | { k: "strContains"; str: ElirExpr; needle: ElirExpr }
  /** SUB-R-165: `Object.values(x)` on a guard-narrowed `obj`-tag identifier
   * — qadi's own `exceedsJsonDepth` curated reformulation idiom
   * (DecodeDepthGuard.ts). `fields` is already the `jsonUnwrap`'d `List
   * (String × Json)` payload; this drops the keys, keeping only the
   * values — depth-checking never needs them. */
  | { k: "jsonObjValues"; fields: ElirExpr }
  /** CCR-EL-064: emitter-internal rewrite of a direct-recursive `.some()`
   * over `Object.values(x)` on an `obj`-narrowed `x` (no `everyAttach`
   * sibling — real qadi's `exceedsJsonDepth` idiom only ever uses `.some()`
   * here) — see `someAttach`'s own doc comment for why `.attach` is needed
   * at all; `.2` on top of `.1` since the attached element is a `(String ×
   * Json)` pair (the map that dropped the keys is bypassed entirely — the
   * membership proof is taken against `fields` directly, before any key is
   * dropped, so it stays available to the termination proof). */
  | { k: "jsonObjSomeAttach"; fields: ElirExpr; param: string; pred: ElirExpr }
  /** SUB-R-169: `x[key]` on a guard-narrowed `obj`-tag identifier — qadi's
   * own `getByPath` curated-reformulation idiom. `fields` is already the
   * `jsonUnwrap`'d `List (String × Json)` payload; a dynamic key lookup,
   * defaulting to `Json.null` on a miss (never reached at runtime given
   * the caller's own `Object.hasOwn` guard, but still total). */
  | { k: "jsonObjGet"; fields: ElirExpr; key: ElirExpr }
  /** SUB-R-168: `Object.hasOwn(x, key)` on a guard-narrowed `obj`-tag
   * identifier — the same idiom's existence check. */
  | { k: "jsonObjHasOwn"; fields: ElirExpr; key: ElirExpr }
  /** CCR-EL-090: a plain `(a, b)` tuple literal — real qadi's own
   * `FieldPath.ts` `project` curated reformulation, needing to build one
   * `(key, value)` entry at a time before reconstructing a `Json.obj`.
   * Trivial: Lean's own anonymous-constructor syntax. Only ever produced
   * by `filterMap`'s own return-value post-processing (see that kind's
   * doc comment) — never by ordinary array-literal extraction, which
   * keeps lowering `[a, b]` to `arr` (a LIST) everywhere else. */
  | { k: "pair"; l: ElirExpr; r: ElirExpr }
  /** CCR-EL-090 (SUB-R-208): `deeper.get(key)` on a `strMap`-typed local
   * (SUB-R-202's `ReadonlyMap<string, V>`, CCR-EL-086) — real qadi's own
   * `FieldPath.ts` `frame.deeper.get(key)` idiom, a curated
   * reformulation. Sibling to `jsonObjGet`, but returning the genuine
   * `Option V` rather than defaulting away the miss case: real qadi's own
   * control flow branches explicitly on `childTails === undefined`, so
   * (unlike `jsonObjGet`, where a miss never happens at runtime given the
   * caller's own guard) the miss case IS observable here and must stay an
   * `Option`, composing with the dialect's existing `isSome`/`isNone`/
   * `unwrap`/`optProp`/`getD` machinery. */
  | { k: "strMapGet"; map: ElirExpr; key: ElirExpr }
  /** CCR-EL-090 (SUB-R-209): `Object.fromEntries(<list>)` — real qadi's
   * own `FieldPath.ts` `project` curated reformulation's final
   * reconstruction step, wrapping a computed `List (String × Json)` as a
   * `Json.obj` value. The `Json`-inductive analog of the existing
   * `unionCons` (which does the same for a per-module union tag) —
   * `Json`'s `obj` tag is fixed (never module-specific), so this needs no
   * tag/arity fields of its own. */
  | { k: "jsonObjCons"; fields: ElirExpr }
  /** CCR-EL-090 (SUB-R-209): `Object.entries(x).map(([a, b]) => body)` on
   * a guard-narrowed `obj`-tag identifier `x` — the WHOLE combined shape,
   * structurally recognized as ONE idiom (never freestanding
   * `Object.entries(x)` alone, mirroring SUB-R-142/143's/`soleOr`'s own
   * "whole combo" precedent) — real qadi's own `FieldPath.ts` `project`
   * curated reformulation's own fields-first reconstruction. `list` is
   * `x`'s own `jsonUnwrap`'d `List (String × Json)` payload (`Object.
   * entries` never becomes a standalone primitive: `Json.obj`'s own
   * payload representation already IS exactly this, so recognizing the
   * combo directly onto it needs no new intermediate machinery). `body`
   * is a statement LIST (the callback's own `let`+multi-branch-`return`
   * chain, extracted through the same generic `stmts()` every function
   * body and `foldAttach`'s own reducer already use) whose own RETURN
   * expressions have ALREADY been post-processed (by the extractor's own
   * recognizer, not a separate rewrite pass) into `Option (String ×
   * Json)`-shaped values — `undefined` stays `none`; anything else is
   * wrapped `someLit`-style, needed because Lean's own `α → Option α`
   * coercion (confirmed empirically: a plain top-level function body's
   * own `if`/`match` branches DO get this for free) does NOT reach inside
   * a `.filterMap()` callback's own lambda body, verified by hand against
   * the real compiler before this template was written. Emitter-internal
   * self-recursion detection mirrors `foldAttach`'s own (see
   * `jsonObjFilterMapAttach`'s doc comment, `src/emitLean.ts`) — extracted
   * unconditionally as `filterMap` here; rewritten to the `.attach` form
   * ONLY once a recursive call is confirmed at emit time. */
  | { k: "filterMap"; list: ElirExpr; keyParam: string; valParam: string; body: ElirStmt[] }
  /** CCR-EL-090 (SUB-R-209): emitter-internal rewrite of `filterMap`,
   * never produced from source directly — `emitJsonRecursiveDef`'s own
   * rewrite pass (alongside its existing `someAttach`/`jsonObjSomeAttach`
   * detection) substitutes this for a `filterMap` node ONLY when its own
   * body recurses back into the enclosing self-recursive `Json` function
   * (real qadi's own `FieldPath.ts` `project`'s fields-first
   * reconstruction, CCR-EL-090's `field-path-project` fixture). Lowers to
   * `fields.attach.filterMap (fun p => body[a -> p.1.1, b -> p.1.2])` —
   * `.attach` carries the membership proof `p.2` the decreasing goal
   * needs, the exact same recipe `jsonObjSomeAttach`'s own doc comment
   * documents, spiked and verified by hand against the real compiler
   * (the existing `emitJsonRecursiveDef` decreasing_by tactic needed NO
   * changes at all — this is the SAME `.attach`-membership-proof shape,
   * just fed through `List.filterMap` instead of `List.any`). */
  | { k: "jsonObjFilterMapAttach"; list: ElirExpr; keyParam: string; valParam: string; body: ElirStmt[] }
  /** SUB-R-167: `arr[i]` — general (non-`arr.length-1`) indexing, a `""`
   * default (never reached at runtime given the caller's own bounds
   * guard) — the same String-only default convention `lastD` (SUB-R-145)
   * already established. */
  | { k: "listGetD"; list: ElirExpr; idx: ElirExpr }
  /** General `!x` on a Bool-valued `x` that isn't an undefined-narrowing
   * negation or a `jsonTagCheck`-recognized negation (both handled first,
   * more specifically) — qadi's own `!Object.hasOwn(...)` idiom
   * (CCR-EL-065, `getByPath`'s curated reformulation). Lean's own `!`. */
  | { k: "boolNot"; v: ElirExpr }
  /** SUB-R-176 (CCR-EL-068, E012 generic-type-machinery / Schema.Union
   * slice): `x._tag === "Tag"` on a known-union-typed identifier — the
   * union's sibling to `jsonTagIs`, but over a per-MODULE union instead of
   * the fixed 6-variant `Json` type. `arity` is the target variant's OWN
   * field count, carried on the node so the emitter needs no external
   * module context to write the match arm's wildcard pattern
   * (`Union.Tag _ _ … => true | _ => false`) — every ElirExpr node stays
   * self-contained (MOD-EL-001), the same reason `jsonTagIs` carries its
   * own tag set rather than looking `Json`'s shape up elsewhere. */
  | { k: "unionTagIs"; v: ElirExpr; union: string; tag: string; arity: number }
  /** SUB-R-177: a guard-narrowed identifier's own variant FIELD — the
   * union's sibling to `jsonUnwrap`. `fieldNames` is the target variant's
   * OWN field list in DECLARATION order (so the emitter's positional Lean
   * pattern binds the right slot); `fieldType` is the projected field's own
   * type, used only to pick the total per-type default for the match's
   * non-matching `_ => …` arm (never reached at runtime given the caller's
   * own tag guard, but still a real, total arm). */
  | { k: "unionUnwrap"; v: ElirExpr; union: string; tag: string; field: string; fieldNames: ReadonlyArray<string>; fieldType: ElirType }
  /** SUB-R-178: `{ _tag: "Tag", ...fields }` — a tagged variant
   * CONSTRUCTOR literal, qadi's own `subject`/`resource`/`literal` idiom
   * (Matcher.ts). `fields` are already reordered to the variant's
   * DECLARATION order by the extractor. Lowers to `Union.Tag field1
   * field2 …`. */
  | { k: "unionCons"; union: string; tag: string; fields: ElirExpr[] }

export type ElirStmt =
  | { k: "let"; name: string; init: ElirExpr }
  | { k: "if"; branches: Array<{ cond: ElirExpr; stmts: ElirStmt[] }>; elseStmts: ElirStmt[] }
  | { k: "return"; expr: ElirExpr }

export interface ElirParam {
  readonly name: string
  readonly type: ElirType
}

export interface ElirFn {
  readonly name: string
  readonly params: ReadonlyArray<ElirParam>
  readonly ret: ElirType
  /** True when the TS body was an Effect.gen block (erased at emit, MOD-EL-001). */
  readonly effect: boolean
  readonly body: ReadonlyArray<ElirStmt>
}

export interface ElirIface {
  readonly name: string
  readonly fields: ReadonlyArray<ElirParam>
}

/** CCR-EL-068 (E012, generic-type-machinery / Schema.Union slice): one
 * variant of a discriminated union — qadi's own `Schema.TaggedStruct("Tag",
 * {…})` idiom (Matcher.ts's `SubjectRef`/`SubjectIdRef`/…). `fields` are in
 * DECLARATION order — both the constructor's positional Lean args and
 * `unionUnwrap`'s pattern-binding position depend on that order. */
export interface ElirUnionVariant {
  readonly tag: string
  readonly fields: ReadonlyArray<ElirParam>
}

/** A genuine discriminated union / sum type — qadi's own `ValueRef` idiom
 * (`Schema.Union([SubjectRef, SubjectIdRef, …])`). Lowers to a Lean
 * `inductive`, one constructor per variant, named after its own `tag`. */
export interface ElirUnion {
  readonly name: string
  readonly variants: ReadonlyArray<ElirUnionVariant>
}

export interface ElirVal {
  readonly name: string
  readonly type: ElirType
  readonly init: ElirExpr
}
export interface ElirModule {
  readonly irVersion: "elir/0"
  readonly source: string
  readonly ifaces: ReadonlyArray<ElirIface>
  readonly unions: ReadonlyArray<ElirUnion>
  readonly aliases: ReadonlyArray<ElirAlias>
  readonly vals: ReadonlyArray<ElirVal>
  readonly fns: ReadonlyArray<ElirFn>
  /** svc-0 port registry (CCR-EL-043): Context.GenericTag declarations in
   * source order — the Lean emitter lowers these to one `Ports` structure. */
  readonly services: ReadonlyArray<ElirService>
}

export interface ElirService {
  /** The tag identifier (`const Database = Context.GenericTag<…>()`). */
  readonly tag: string
  /** The service interface naming the port's operations. */
  readonly iface: string
}

export interface ElirAlias {
  readonly name: string
  readonly target: ElirType
}


/** Located extraction diagnostic — the v0 predecessor of artifact 03's EL3xxx catalog. */
export class ExtractError extends Error {
  readonly code: string
  readonly line: number
  readonly column: number

  constructor(code: string, line: number, column: number, message: string) {
    super(`${code} ${line}:${column} ${message}`)
    this.name = "ExtractError"
    this.code = code
    this.line = line
    this.column = column
  }
}
