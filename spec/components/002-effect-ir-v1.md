# EL-COMP-002 — Effect IR v1 format specification (`elir/0`)

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-COMP-002 |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-23 |
> | Status         | Planning — non-normative (component record; normative surface via REQ citations) |
> | Author         | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-23): DP-M04 — the `elir/0` format written down: node inventory, determinism contract, versioning policy, golden corpus (CCR-EL-017). |

The Effect IR (ELIR) is the serialized intermediate representation between the
extractor (`src/extract.ts`) and the Lean emitter (`src/emitLean.ts`). This
document is the format specification for `elir/0`; the type unions in
`src/elir.ts` are the mechanism, and DoD 12 verifies the two cannot drift
(bidirectional node-kind coverage, same discipline as MOD-EL-002 R-4).

## 1. Serialization contract

- Encoding: JSON, one module object per file; `irVersion: "elir/0"`.
- **Determinism**: the module is a pure function of the source file — no
  timestamps, no environment echoes, no map iteration-order dependence. Field
  order follows the declaration order in `src/elir.ts`; re-extraction of an
  unchanged source MUST be byte-identical (verified per commit by the
  evidence pack and DoD 11's corpus run).
- Downstream: `effect-lean emit` renders a module to core-Lean; the emission
  is likewise a pure function of the ELIR (every node kind has exactly one
  rendering, MOD-EL-001).

## 2. Module shape (`ElirModule`)

| Field | Type | Content |
| --- | --- | --- |
| `irVersion` | `"elir/0"` | format tag |
| `source` | basename of the fixture | provenance for the emitted namespace (`PaymentService`…) |
| `ifaces` | `ElirIface[]` | named records → Lean `structure` |
| `unions` | `ElirUnion[]` | discriminated unions (`Schema.Union` of `Schema.TaggedStruct` variants, CCR-EL-068) → Lean `inductive`, one constructor per variant |
| `aliases` | `ElirAlias[]` | type aliases → `abbrev` (arrays, string unions, option unions) |
| `vals` | `ElirVal[]` | top-level object-literal constants |
| `fns` | `ElirFn[]` | arrow functions: params (typed), return type, body statements, `effect` flag (gen wrapper, erased at emit) |
| `services` | `ElirService[]` | svc-0 port registry (CCR-EL-043): `Context.Service<Iface>("Tag")` declarations in source order → one `Ports` structure; service ifaces lower to port structures, not plain records |

## 3. Node inventory

### 3.1 Types (`ElirType`)

| Kind | Shape | TS form | Lean rendering |
| --- | --- | --- | --- |
| `name` | `{ name }` | `string`/`number`/`boolean`, interfaces, string-literal unions | `String` / `Nat` / `Bool` / structure name |
| `opt` | `{ t }` | `T \| undefined` | `Option T` |
| `arr` | `{ t }` | `ReadonlyArray<T>`, `T[]` | `List T` |
| `result` | `{ ok, err }` | `Effect.Effect<A, E>` | `Except E A` (CCR-EL-008) |
| `fn` | `{ params, ret }` | svc-0 port-op signature: `op(a: A): Effect.Effect<R>` | structure field `A → Except E R` (CCR-EL-043) |
| `strMap` | `{ v }` | `ReadonlyMap<string, V>` (SUB-R-202, CCR-EL-086) — String-keyed only, the same key-domain restriction `new Set(...)` already takes | `List (String × V)`, an insertion-ordered association list (core Lean has no hash map) |

### 3.2 Expressions (`ElirExpr`)

| Kind | TS source | Lean rendering |
| --- | --- | --- |
| `str` / `num` / `bool` | literals | `"…"` / digits / `true` `false` |
| `none` | `undefined` | `none` |
| `var` | identifier | name (keyword-suffixed if Lean-reserved) |
| `prop` | `x.f` | `x.f` (records) / `.length` → `len` |
| `call` | local `f(args)`, `toString(x)` | application |
| `find` | `xs.find(p => pred)` | `List.find?` |
| `map` | `xs.map(a => body)` | `List.map` |
| `filter` | `xs.filter(p => pred)` | `List.filter` |
| `arr` | `[a, b]` | list literal |
| `spreadConcat` | `[...xs, a]` | `xs ++ [a]` |
| `obj` | `{ f: v, shorthand }` | record literal |
| `objupd` | `{ ...base, f: v }` | `{ base with f := v }` |
| `binop` | `===` `!==` `<` `<=` `>` `>=` `+` `-` `&&` | `=` `≠` `<` `<=` `>` `>=` `+` `-` `∧` |
| `ternary` | `c ? a : b` | `ite` |
| `len` | `xs.length` | `.length` |
| `isSome` / `isNone` | narrowing conditions | `.isSome` / `.isNone` |
| `unwrap` | narrowed read | guard-bound name, else `.get!` |
| `optProp` | `x?.field` (SUB-R-129) | `.bind (fun v => v.field)` (field itself optional) / `.map (fun v => v.field)` (field plain) |
| `getD` | `x?.field ?? fallback` (SUB-R-132) | `.getD fallback` |
| `setNew` | `new Set(arr)` (SUB-R-135) | `dedupStrings arr` (a real, membership-preserving dedup; core Lean has no `List.dedup`) |
| `setHas` | `s.has(x)`, `s` a tracked Set const (SUB-R-136) | `s.contains x` |
| `every` | `xs.every(p => pred)` (SUB-R-137) | `List.all` |
| `some` | `xs.some(p => pred)` (SUB-R-148) | `List.any` — `pred` may itself contain a self-recursive call (CCR-EL-054) |
| `flatten` | `xs.flat()` (SUB-R-149) | `List.flatten` — combined with `.map` over a same-interface list field, the unbounded-fan-out recursion shape (CCR-EL-055) |
| `everyAttach` / `someAttach` | emitter-internal rewrite of `every`/`some`, never produced from source directly (CCR-EL-059) | `xs.attach.all/any (fun p => …)` — `List.attach` carries the membership proof inside the element's own subtype, closing the direct-recursion-inside-`.every()`/`.some()` termination gap CCR-EL-056 left open (real qadi's own `dispatchPredicate` And/Or idiom, Predicate.ts) |
| `sortStrings` | `xs.sort()` (SUB-R-156) | `List.mergeSort xs (· ≤ ·)` — JS's default lexicographic string sort |
| `groupByFirst` | emitter-internal rewrite of a whole-function-body `new Map` + for-of get-or-insert-then-push grouping idiom, never produced from source directly (SUB-R-202, CCR-EL-086, real qadi's own `groupByHead` idiom, `FieldPath.ts`) | `groupByFirst xs` — a dedicated per-module helper (`groupByFirst`/`groupByFirstGo`/`mapUpsertAppend`), threading a single accumulator LEFT TO RIGHT so a new key is appended at the end and a repeated key's own values accumulate in first-encountered order, matching a real `Map`'s own insertion-ordered iteration; monomorphic to `List (List String)`-valued groups, the one instantiation this recognizer produces |
| `soleOr` | `arr.length === 1 ? arr[0] : fallback` (SUB-R-204, CCR-EL-088, real qadi's own `Simplify.ts` collapse-a-single-child idiom) — recognized as ONE whole ternary shape, never freestanding `arr[0]`/`arr.length === 1` alone | `match arr with \| [only] => only \| _ => fallback` — a total one-element-list pattern match, generic in `arr`'s own element type (needs no default value, unlike `lastD`) |
| `mapAttach` | emitter-internal rewrite of `map`, never produced from source directly — `emitUnionRecursiveDef`'s own rewrite pass substitutes this for a `map` node ONLY when its body recurses back into the enclosing self-recursive union function (SUB-R-205, CCR-EL-088, real qadi's own `Simplify.ts` `simplify` idiom, a curated reformulation) | `xs.attach.map (fun p => …)` — `List.attach` carries the membership proof INLINE, the same "why `.attach`" reasoning `everyAttach`/`someAttach` already document, needed here because `simp_wf` does not reliably surface an automatic membership hypothesis at the depth a union's own tag-dispatch chain reaches |
| `foldAttach` | `self.<recField>.reduce((acc, elem) => { …recurses into the enclosing function… }, init)` over a self-referential interface's own list field, `init` an object literal carrying an accumulator shape (SUB-R-206, CCR-EL-089, real qadi's own `Role.ts` `permissionProvenance` sequential-fold-with-backtrack idiom, a curated reformulation) — `body` is a statement LIST, not a single expression, the only HOF node in this file that is | `xs.attach.foldl (fun acc p => …) init` — the SEQUENTIAL sibling to `mapAttach`: each element's own recursive call sees the PREVIOUS element's updated accumulator, rather than each processed independently and merged afterward. Reuses `emitListRecursiveDef`'s existing `.attach`-membership-proof `decreasing_by` recipe verbatim (no new tactic engineering) |
| `jsonTagIs` | `typeof v === "..."` / `Array.isArray(v)` / `v === null`, or an `&&`/`!` combination of them (CCR-EL-062) | an exhaustive 6-arm match against `Json`'s variant tags — the intersection/complement of what each operand selects for |
| `jsonUnwrap` | a read of a `jsonTagCheck`-guarded identifier inside its single-tag `if`-then branch (SUB-R-162, CCR-EL-063) | a total 6-arm match extracting that variant's own payload (`List Json`, `String`, …), with a never-reached-at-runtime default arm kept for totality |
| `jsonListContains` | `arr.includes(x)` on an identifier guard-narrowed to `arr` (SUB-R-163, CCR-EL-063) | `List.contains` (needs `deriving BEq` on `Json`) |
| `strContains` | `str.includes(x)` on an identifier guard-narrowed to `str` (SUB-R-163, CCR-EL-063) | `needle = "" \|\| (str.splitOn needle).length > 1` — `splitOn` alone disagrees with JS's `"x".includes("")` on the empty-needle case |
| `jsonObjValues` | `Object.values(x)` on an identifier guard-narrowed to `obj` (SUB-R-165, CCR-EL-064) | the `obj`'s own `List (String × Json)` payload with the keys dropped (`.map (fun p => p.2)`) |
| `jsonObjSomeAttach` | emitter-internal rewrite of a direct-recursive `.some()` over `jsonObjValues` (CCR-EL-064), never produced from source directly | `fields.attach.any (fun p => …)` — the `.2`-values map is bypassed so the membership proof survives from `fields` itself into the termination proof, mirroring `someAttach`'s own rationale (CCR-EL-059) one level deeper (`p.1.2`, not `p.1`) |
| `jsonObjGet` | `x[key]` on an identifier guard-narrowed to `obj` (SUB-R-169, CCR-EL-065) | `(fields.lookup key).getD Json.null` — a dynamic key lookup, never-reached default on a miss (the caller already guarded with `Object.hasOwn`) |
| `jsonObjHasOwn` | `Object.hasOwn(x, key)` on an identifier guard-narrowed to `obj` (SUB-R-168, CCR-EL-065) | `(fields.lookup key).isSome` |
| `pair` | a plain `(a, b)` tuple literal — only ever produced by `filterMap`'s own return-value post-processing (SUB-R-209, CCR-EL-090), never by ordinary array-literal extraction | Lean's own anonymous-constructor `(a, b)` syntax |
| `strMapGet` | `.get(key)` on a `strMap`-typed local (SUB-R-208, CCR-EL-090, real qadi's own `FieldPath.ts` `deeper.get(key)` idiom) | `map.lookup key` — a genuine `Option V`, never defaulted away (unlike `jsonObjGet`, the miss case is observable here) |
| `jsonObjCons` | `Object.fromEntries(<list>)` (SUB-R-209, CCR-EL-090, real qadi's own `FieldPath.ts` `project` curated-reformulation idiom) | `Json.obj <list>` — the `Json`-inductive analogue of `unionCons` |
| `filterMap` | `Object.entries(x).map(([a, b]) => body).filter((e) => e !== undefined)` on an identifier guard-narrowed to `obj` — the WHOLE combined shape (SUB-R-209, CCR-EL-090, real qadi's own `FieldPath.ts` `project` curated-reformulation's fields-first reconstruction) | `fields.filterMap (fun p => body[a -> p.1, b -> p.2])` |
| `jsonObjFilterMapAttach` | emitter-internal rewrite of `filterMap`, never produced from source directly — `emitJsonRecursiveDef`'s own rewrite pass substitutes this for a `filterMap` node ONLY when its body recurses back into the enclosing self-recursive `Json` function (SUB-R-209, CCR-EL-090) | `fields.attach.filterMap (fun p => …)` — reuses the EXISTING `.attach`-membership-proof `decreasing_by` recipe `jsonObjSomeAttach` already established, unchanged |
| `listGetD` | `arr[i]` — general indexing, any index expression (SUB-R-167, CCR-EL-065) | `List.getD arr i ""` — the same String-only default convention `lastD` (SUB-R-145) already established |
| `unionTagIs` | `x._tag === "Tag"` on a known-union-typed identifier (SUB-R-176, CCR-EL-068) | a two-arm match (target constructor vs. `_`) returning `true`/`false` — the union's sibling to `jsonTagIs`, but over a per-module union shape instead of `Json`'s fixed 6 variants |
| `unionUnwrap` | a read of a `_tag`-narrowed identifier's OWN field (SUB-R-177, CCR-EL-068) | a total per-field projection — a two-arm match binding the target constructor's field positionally, per-type default (`none`/`Unknown.witness`/`default`) on the non-matching arm |
| `unionCons` | `{ _tag: "Tag", ...fields }` naming a known union variant (SUB-R-178, CCR-EL-068) | `Union.Tag field1 field2 …` — the literal's own fields reordered to the variant's declaration order |
| `boolNot` | a general `!x` on a Bool `x` that isn't an undefined-narrowing or `jsonTagCheck` negation (CCR-EL-065, qadi's own `!Object.hasOwn(...)` idiom) | Lean's own `!` |
| `mathMax` / `mathMin` | `Math.max(l, r)` / `Math.min(l, r)` (SUB-R-138) | `max l r` / `min l r` |
| `posInf` | `Number.POSITIVE_INFINITY` (SUB-R-141) | `none` (on a reachFields-overridden `Option Nat` field) |
| `reachLt` | `a.reach < b.reach` on a reachFields-overridden field (SUB-R-141) | `reachLt a b` (a dedicated total per-module helper; `Option Nat` has no core-Lean `<`) |
| `strictPrefix` | `shorter.length < longer.length && shorter.every((x,i) => x===longer[i])` (SUB-R-143) | `shorter.length < longer.length ∧ shorter.isPrefixOf longer` |
| `strSplit` | `str.split(sep)` (SUB-R-144) | `String.splitOn` |
| `lastD` | `arr[arr.length - 1]` (SUB-R-145) | `List.getLastD arr ""` |
| `dropLast` | `arr.slice(0, -1)` (SUB-R-146) | `List.dropLast` |
| `someLit` | a numeric literal on a reachFields-overridden field (SUB-R-147) | `some v` |
| `optmap` | `v !== undefined ? body : undefined` | `Option.map` |
| `concatStr` | template literals | `++` over `toString` |
| `fail` | `return yield* Effect.fail(e)` | `Except.error e` (CCR-EL-008) |
| `getService` | `const x = yield* Tag` | `ports.<tag-lower>` (CCR-EL-043) |
| `portCall` | `const x = yield* port.op(args)` / `return yield* port.op(args)` | let-bound: match on `Except`, ok-payload narrowed (`x'`), error aborts; return-position: verbatim application (CCR-EL-043) |

### 3.2.1 Port contracts (svc-0, CCR-EL-043/044)

Port contracts are hand-authored in the proof layer, never emitted. A
contract clause that needs call history (PRD §27's counted-once) is stated
as an explicit **ghost parameter** in the spec module — e.g. `chargedOnce`
over a `List` — and consumed only by handler-instantiation lemmas; program
obligations never mention the ghost device. Program theorems quantify over
`ports` plus the named contract hypotheses (the reliance footprint); an
error-carrying op's declared channel folds into the consuming function's E
(`Effect.Effect<A, E, R>` accepted with R ignored — requirements are carried
structurally by the `portCall` nodes). CCR-EL-044 fixes this form; its
demonstration corpus is fixtures/apps/payment-port.ts. CCR-EL-045 makes
non-vacuity a gate: a declared contract without a proven witness theorem
blocks `effect-lean check`.

### 3.3 Statements (`ElirStmt`)

| Kind | TS source | Lean rendering |
| --- | --- | --- |
| `let` | `const name = init` | `let name := …; rest` |
| `if` | `if`/`else if`/`else`, undefined-narrowing guards | `ite` chains / total guard-`match` (SUB-R-017) |
| `return` | `return expr`, incl. the `fail` form | branch result (`Except.ok`-wrapped in result functions) |

## 4. Versioning policy

1. `elir/0` is frozen for Phase 0/1 except for ADDITIONS that keep existing
   goldens byte-identical (the E-channel `result`/`fail` addition, CCR-EL-008,
   is the precedent).
2. Any change that alters existing serialization (field, shape, ordering) is
   `elir/1` — requires: a CCR, regenerating and re-registering every golden,
   and an emitter migration. `irVersion` gates it: an emitter refuses a
   module whose version it does not implement.
3. The golden corpus is the drift detector: re-extraction byte-identity is
   checked per commit (evidence pack) — a silent format change cannot land.

## 5. Golden corpus inventory

| Golden | Covers |
| --- | --- |
| `fixtures/golden/payment-service.elir.json` (+ `.lean`) | vals, gen-erased fns, assoc-array idiom, receipt workflow (REQ-EL-001) |
| `fixtures/golden/ledger-service.elir.json` (+ `.lean`) | records, find/map/guard idioms, outcome records (REQ-EL-002) |
| `fixtures/golden/authorization-service.elir.json` (+ `.lean`) | the E channel: `result` type + `fail` (REQ-EL-003) |

Deliberately NOT golden-ed: the 15 rule-samples under `fixtures/corpus/positive/`
— they are dashboard-covered (DoD 11), not pipeline-shape references; golden
them would double maintenance for zero drift detection (the app goldens carry
the determinism guarantee).
