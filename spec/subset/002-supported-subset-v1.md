# MOD-EL-002 — Supported TypeScript Subset v1 (normative checkable rules)

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-SUBSET-002 |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-23 |
> | Status         | Planning — non-normative (MOD series) |
> | Author         | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-23): DP-M01 — normative checkable-rules form; supersedes the v0 corpus record (EL-SUBSET-001) as the subset's normative surface; rule↔diagnostic bidirectional consistency is gate-enforced (DoD 10, CCR-EL-013). |

**Normativity** (per [../process/requirement-id-scheme.md](../process/requirement-id-scheme.md) §MOD): this record asserts no verified behaviour by itself; it becomes normative surface by the `BEH`/`INV`/`REQ` identifiers that already cite it (REQ-EL-001..003 scenarios extract under these rules). "Checkable" means: the rejection rules below are keyed 1:1 to diagnostics the extractor actually raises, and DoD 10 fails the merge if the two drift apart in either direction.

Enforcement truth: `src/extract.ts`. Every `fail(ctx, …, "E0xx", …)` in that file is a rule; every rule below with an `E0xx` must exist there, and every `E0xx` there must appear here.

## R-1 Accepted forms (each lowers; § lowering is `src/emitLean.ts`, MOD-EL-001 v0 + CCR-EL-008)

| Rule | Form | Lowering (Lean 4 core only) |
| --- | --- | --- |
| SUB-R-001 | `const` bindings, `if` / `else if` / `else` (block branches), early `return` | `let` / `ite` chains |
| SUB-R-002 | `Effect.gen(function* () { … })` with immediate returns | wrapper erased — identity (suspension is v1) |
| SUB-R-003 | `return yield* Effect.fail(expr)` inside a gen body | `Except.error expr` — the E channel (CCR-EL-008) |
| SUB-R-004 | `Effect.Effect<A>` return annotation | wrapper erased — plain `A` |
| SUB-R-005 | `Effect.Effect<A, E>` return annotation (E a string-literal-union alias) | `Except E A` |
| SUB-R-006 | success `return` in an `Effect.Effect<A, E>` function | `Except.ok`-wrapped value |
| SUB-R-007 | `arr.find((x) => pred)` (single-parameter arrow) | `List.find?` + guard-`match` |
| SUB-R-008 | `arr.map((a) => expr)` (single-parameter arrow) | `List.map` |
| SUB-R-009 | local arrow-function calls `f(x, …)` | direct application |
| SUB-R-010 | `[...xs, ...ys, a, b]` (spread(s) first, rest plain; max 2 spreads — CCR-EL-037) | `xs ++ ys ++ [a, b]` |
| SUB-R-011 | object literals: `name: value` and `{ shorthand }` | record constructors |
| SUB-R-012 | object spread update `{ ...base, field: value }` (spread first) | `{ base with field := value }` |
| SUB-R-127 | trailing object-literal spread `{ field: value, ...helper(arg) }` where `helper` is a same-module one-parameter arrow of the exact shape `(p) => p === undefined ? {} : { field: p }` (the field passed through under its own optionality, verbatim) | `arg` itself, as the extra field's value — a passthrough, not a re-synthesized Option |
| SUB-R-129 | `x?.field` where `x` is a parameter typed `Iface \| undefined` (`Iface` a same-module interface) | `x.bind (fun v => v.field)` when `Iface.field` is itself optional (TS flattens two Option layers into one); `x.map (fun v => v.field)` otherwise |
| SUB-R-131 | `interface X extends Base { … }`, `Base` a same-module interface declared earlier in the file | `Base`'s fields prepended to `X`'s own — never silently dropped |
| SUB-R-132 | `x?.field ?? fallback` | `x?.field`'s own bind/map lowering above, then `.getD fallback` — only when the left-hand side is exactly `x?.field`; the dialect has no general type inference to tell a plain value from an optional one otherwise |
| SUB-R-134 | `if (cond) return expr;` — a bare single return, no braces, no else (qadi's own `compareLabels` idiom, SecurityLabel.ts) | same `ite`-chain lowering as the block form; any other non-block `if` form is still rejected |
| SUB-R-135 | `new Set(arr)` spread back into an array literal: `[...new Set(arr)]` (qadi's own `join`/`meet` idiom) | a real, membership-preserving dedup (never a silent identity) — core Lean has no `List.dedup`, so the emitter generates one `dedupStrings` helper per module, once, only when used |
| SUB-R-136 | `s.has(x)` where `s` is a const initialized by `new Set(...)` in the same function | `List.contains` (Bool, via the element's `BEq`) |
| SUB-R-137 | `arr.every((x) => pred)` (single-parameter arrow) | `List.all` (vacuously true on `[]`, matching `Array.prototype.every`) |
| SUB-R-138 | `Math.max(l, r)` / `Math.min(l, r)`, exactly two arguments | the polymorphic `max`/`min` (Nat's core `Max`/`Min` instances) |
| SUB-R-141 | a `number` field compared anywhere in the module against `Number.POSITIVE_INFINITY` (a whole-file pre-pass, not a name hardcode — qadi's own FieldPath.ts `SpecShape.reach` idiom, "only ever holds one of two values, 1 or Infinity") | the field lowers to `Option Nat` (`none` = unbounded) instead of the default `Nat`; `Number.POSITIVE_INFINITY` itself lowers to `none`; `<` between two such fields lowers to a dedicated total per-module helper (`Option Nat` has no core-Lean `<` instance) |
| SUB-R-142 | `a.length === b.length && a.every((x, i) => x === b[i])` (qadi's own FieldPath.ts `samePath` idiom) | ordinary list equality (`a = b`) |
| SUB-R-143 | `shorter.length < longer.length && shorter.every((x, i) => x === longer[i])` (qadi's own FieldPath.ts `isStrictPrefix` idiom) | `shorter.length < longer.length ∧ shorter.isPrefixOf longer` (core `List.isPrefixOf`) |
| SUB-R-144 | `str.split(sep)` (qadi's own FieldPath.ts `parseFieldPath` idiom) | `String.splitOn` |
| SUB-R-145 | `arr[arr.length - 1]` — the only recognized array-indexing shape (qadi's own FieldPath.ts `shapeOf` idiom) | `List.getLastD arr ""` — a default, not a panic; the dialect makes no non-emptiness assumption of its own |
| SUB-R-146 | `arr.slice(0, -1)` (qadi's own FieldPath.ts `shapeOf` idiom) | `List.dropLast` |
| SUB-R-147 | a numeric literal assigned to a field the reachFields pre-pass (accepted separately above) has already overridden to `Option Nat` | `some v` — narrow: fires only when the target field's type is already known structurally, never a general Nat→Option synthesis |
| SUB-R-148 | `arr.some((x) => pred)` (single-parameter arrow) | `List.any` — a self-recursive call inside `pred` is accepted exactly as one in tail position is (qadi's own Matcher.ts `referencesRef`/`evaluateMatcher` `SomeMatch`/`EveryMatch` idiom); the decreasing-measure proof discharges identically since Lean's well-founded recursion elaborator generates the same per-call-site goal regardless of whether the call sits inside a higher-order-function argument |
| SUB-R-149 | `xs.flat()` (zero arguments) | `List.flatten` — combined with `.map(f)` over a same-interface `ReadonlyArray<Self>` field, accepted as a NEW recursion shape: unbounded fan-out per node (qadi's own Role.ts `inherits: ReadonlyArray<Role>` idiom), not the fixed 1-2 Option-nested field SUB-R rules above cover. Termination is `sizeOf self` directly (no leading guard — the top-level parameter is never `Option`-wrapped), discharged by `List.sizeOf_lt_of_mem` plus a `simp`-closed link from the list field's `sizeOf` to the whole structure's |
| SUB-R-150 | `class X extends Context.Service<X, Shape>()("tag") { … }` (CCR-EL-057) | svc-0's SECOND syntactic front door: registers exactly as the const form (`const X = Context.Service<Shape>("tag")`) does — `X` (the class name) is the tag, `Shape` (the second type argument) is the service interface. Real qadi's actual shape — the const form is not qadi's own syntax |
| SUB-R-151 | `readonly op: (a: A) => Effect.Effect<R, E>` — an arrow-typed interface property, not a `MethodSignature` (CCR-EL-057) | the same svc-0 port-op lowering `op(a: A): Effect.Effect<R, E>` (`MethodSignature`) gets — real qadi's Shape interfaces declare ops this way |
| SUB-R-152 | `static readonly name = (params) => X.use((r) => r.op(args))`, `X` a class-form service (CCR-EL-057) | the one-step-accessor idiom qadi writes on every class-form service — lowers to `portCall` in return position (EL-COMP-002: "return-position: verbatim application"), identical to `return yield* port.op(args)`. The accessor's own return type is never annotated in real qadi (TypeScript infers it) — derived instead from the port's own declared op signature, a narrow structural rule, not general inference |
| SUB-R-153 | `string \| NamedType` — a union of exactly two members, `string` and a bare type reference (CCR-EL-058, qadi's own `hasSignature(meaning: string \| SignatureMeaning)` idiom, Policy.ts) | plain `String` — the same widening an all-string-literal union already gets; gated to a `TypeReference` partner only, never another primitive keyword (`number`/`boolean`), so a genuinely different-shaped union is never silently erased |
| SUB-R-154 | `SomeIface & { field?: T; … }` — an intersection of a same-module interface and an inline object-literal type (CCR-EL-058, qadi's own `FieldOptions & { readonly depth?: number }` idiom, Policy.ts's `hasRelationship`) | a fresh interface synthesized from the merged fields (named deterministically from the sorted, capitalized field names — the same shape always yields the same synthesized name), registered exactly like a real `interface` declaration; a duplicate field name across members, or a member that is neither a same-module interface nor an inline object type, refuses (E012) rather than guessing |
| SUB-R-155 | trailing object-literal spread written INLINE instead of via a helper call: `{ field: value, ...(x === undefined ? {} : { field: x }) }` (CCR-EL-058, qadi's own `hasSignature`/`signerRole` idiom, Policy.ts) | the same passthrough the helper-call form above gets (E048's accepted shape) — the condition's own subject expression, evaluated directly (matched against the `else` branch's value by source text with `?.` normalized to `.`; any mismatch refuses E048 rather than guessing) |
| SUB-R-156 | `xs.sort()` — no comparator argument (CCR-EL-060, qadi's own `[...xs].sort()` string-canonicalization idiom, e.g. Decision.ts's `unionFields`) | `List.mergeSort xs (· ≤ ·)` — matches JS's default lexicographic string ordering; a `.sort(comparator)` call still refuses (E020) rather than guessing which ordering was meant |
| SUB-R-158 | `unknown`-typed parameters/fields (CCR-EL-061, qadi's own `hasCustom(params?: unknown)` idiom, Policy.ts) | a bare, uninterpreted Lean type (`axiom Unknown : Type`, emitted once per module, only when used) — sound because nothing is ever claimed about its structure, only that a value flows through unchanged; any use beyond pure passthrough (`typeof`, `Array.isArray`, property access) still refuses elsewhere exactly as before |
| SUB-R-159 | `typeof v === "object"/"string"/"number"/"boolean"`, `v === null`/`v !== null`, `Array.isArray(v)`, or an `&&`/`!` combination of these over the SAME subject (CCR-EL-062, qadi's own `isPlainObject`/`isObject` idiom: `typeof v === "object" && v !== null && !Array.isArray(v)`) | a `Json` tag-membership check — `&&` composes as set intersection, `!` as complement; `typeof v === "object"` alone means `{null,arr,obj}` (JS's own typeof quirk) |
| SUB-R-160 | which of a function's OWN `unknown`-typed parameters its body directly narrows via the tag-check rule above (CCR-EL-062) | that parameter (only) upgrades from the default opaque `Unknown` to the real `Json` domain (`inductive Json`, emitted once per module, only when used) — a pure passthrough param never matches this and stays `Unknown` |
| SUB-R-162 | a read of an identifier inside the `then`-branch of an `if` whose (single-subject, or `&&`-combined multi-subject) condition is the tag-check rule above (CCR-EL-063, qadi's own `lengthOf`/`containsValue` idiom, Matcher.ts) | that read lowers to the checked variant's own Lean payload (`List Json` for `arr`, `String` for `str`, …) via a total 6-arm match with a never-reached-at-runtime default arm, rather than the bare `Json`-typed identifier; scoped strictly to that one `if`'s then-branch — qadi's own guards are sequential siblings, never nested, so no narrowing survives past the branch that introduced it |
| SUB-R-163 | `x.includes(y)` where `x` is guard-narrowed per the rule above (CCR-EL-063, qadi's own `lengthOf`/`containsValue` idiom, Matcher.ts) | `List.contains` (needs `Json`'s `deriving BEq`) when `x` narrows to `arr`; `y = "" \|\| (x.splitOn y).length > 1` when `x` narrows to `str` (`splitOn` alone disagrees with JS's `"x".includes("")` on an empty needle); an `.includes()` call on an identifier not guard-narrowed this way still refuses (E020) rather than guessing |
| SUB-R-164 | a same-module function whose FIRST parameter is `Json`-typed (per the rule above), self-recursing directly through a guard-narrowed `arr`'s or `obj`'s fan-out via `.some()` (CCR-EL-064, a curated recursive reformulation of qadi's own `exceedsJsonDepth`, DecodeDepthGuard.ts) | `termination_by` the `Json` param itself, `decreasing_by` a single shared tactic covering both fan-out sites (`.attach`'s membership proof plus a `cases` split on the original scrutinee, since the tag-check and the payload-unwrap are two independent match expressions over it, not one unified structural match) — a genuinely different recursion shape from CCR-EL-055/059's (those key off a user `interface`'s own self-referential field; `Json` is never registered as one) |
| SUB-R-165 | `Object.values(x)` where `x` is guard-narrowed to `obj` per the rule above (CCR-EL-064, qadi's own `exceedsJsonDepth` curated-reformulation idiom) | the `obj`'s own `List (String × Json)` payload with the keys dropped — depth-checking (the only real qadi caller of this shape) never needs them; an un-narrowed receiver still refuses (E020) rather than guessing |
| SUB-R-166 | a function's OWN `unknown`-typed parameter that the direct-narrowing rule above doesn't itself narrow, but that the body passes VERBATIM (a bare-identifier argument, not a derived expression), by exact position, to an already-extracted same-module function whose own parameter there is already `Json`-typed (CCR-EL-064, qadi's own `exceedsJsonDepth` idiom: the thin, non-narrowing wrapper calling `exceedsJsonDepthRec(root, …)`) | that parameter ALSO upgrades to `Json` — a real Lean type-soundness necessity (the callee's signature requires it), not a heuristic; deliberately narrower than the "propagate through helper calls" approach CCR-EL-062 tried and reverted (that one INFERRED narrowing from what a callee's body DOES; this one only ever matches a verbatim passthrough into a position ALREADY independently proven `Json`) |
| SUB-R-013 | `===`, `!==`, `<`, `<=`, `>`, `>=`, `+`, `-`, `&&` | `=`, `≠`, `<`, `<=`, `>`, `>=`, `+`, `-`, `∧` — EXCEPT when either `&&`/`\|\|` operand is itself a tag-check/unwrap (CCR-EL-063): Lean's `∧`/`∨` there force a `Decidable` search over an inline `match` that fails to resolve, so those cases fall back to Lean's own Bool-level `&&`/`\|\|` instead, which needs no such resolution |
| SUB-R-167 | `arr[i]` where `i` is a bare identifier — never a numeric literal, so `xs[0]` still refuses (E026) exactly as before — not just the `arr[arr.length-1]` shape above (CCR-EL-065, qadi's own `getByPath` curated-reformulation idiom, `parts[i]` over a `ReadonlyArray<string>`) | `List.getD` with a `""` default, matching that rule's own established String-only default — a non-`String` list here is caught by the real Lean compiler at check time, the same gate that rule already relies on |
| SUB-R-168 | `Object.hasOwn(x, key)` where `x` is guard-narrowed to `obj` per the tag-check rule above (CCR-EL-065, qadi's own `getByPath` curated-reformulation idiom) | `(fields.lookup key).isSome` — an un-narrowed receiver still refuses (E020) rather than guessing |
| SUB-R-169 | `x[key]` where `x` is guard-narrowed to `obj` per the tag-check rule above, `key` any expression (CCR-EL-065, qadi's own `getByPath` curated-reformulation idiom) | `(fields.lookup key).getD Json.null` — a dynamic key lookup, total by a never-reached-at-runtime default (the caller has already guarded with `Object.hasOwn`) |
| SUB-R-170 | a self-recursive function fanning out via a Nat parameter `i` that a recursive call increments by exactly 1, base-cased by `if (i >= x.length) return …` for some OTHER parameter `x` (CCR-EL-065, qadi's own `getByPath` curated-reformulation idiom — `current`/`Json` itself CHANGES to an unrelated child value each call, never shrinks, so CCR-EL-064's `arr`/`obj` fan-out termination doesn't apply) | `termination_by x.length - i`, `decreasing_by` plain Nat arithmetic (`simp_wf; omega`) — no `List`/`sizeOf`/`.attach` reasoning at all, since neither the recursion target nor `x` itself needs to structurally shrink |
| SUB-R-171 | a self-recursive function's OWN return type (`Unknown`/`Option Unknown`), when its first parameter is already `Json`-typed (CCR-EL-065); or a non-recursive function's return type, when its body calls an already-extracted same-module `Json`/`Option Json`-returning function (`getByPath`'s own thin wrapper around `getByPathAt`) | that return type ALSO upgrades to `Json`/`Option Json` — the same verbatim-passthrough soundness reasoning the parameter-upgrade rule above already applies (CCR-EL-064), extended to return position; gated narrowly (self-recursion, or a direct call to an already-`Json`-returning function) so a plain, unrelated `Unknown`-returning helper is never touched |
| SUB-R-172 | `type Y = typeof X.Type` where `X` is a same-module top-level `const` (CCR-EL-066, qadi's own Effect Schema idiom — `export const RuleEffect = Schema.Literals(["Permit", "Deny"]); export type RuleEffect = typeof RuleEffect.Type;`) | `Y` widens to `String` when `X` is DEMONSTRABLY a string-shaped `Schema` — `Schema.Literals([...string literals...])` directly, a `Schema.String`-rooted builder chain directly, or one hop through a same-module helper call whose own body is one of those two shapes (qadi's own `segmentBrand` idiom); any other shape (`Schema.Struct`, `Schema.Union`, …) still refuses (E012) — a narrow widening, not general schema-type inference |
| SUB-R-173 | `type Y = string & Brand.Brand<Tag>` (CCR-EL-066, qadi's own nominal-typing idiom, Identity.ts's `SubjectId`/`ResourceId`) | `Y` widens to `String` — a brand is TypeScript-only nominal typing (`Brand.nominal`'s own "decode" does no runtime validation at all; where a REAL pattern check exists, `Schema.brand`'s decode-boundary constraint, that's the same thing the string-schema rule above already erases — this isn't a new gap, it's the same thing every other extracted `String` field already accepts) |
| SUB-R-174 | a top-level `const` that exists ONLY to build a string-shaped OR `Schema.Struct`-shaped `Schema` — directly, or as a curried builder helper (CCR-EL-066/067, qadi's own `segmentBrand`/`Obligation`/`Signature` idiom) | skipped SILENTLY, like a re-export barrel (CCR-EL-049) — this dialect has no `Schema` value domain and none of the accepted method-call surface can invoke one, so the declaration carries no runtime behavior to refuse OR model; sound regardless of whether a `typeof X.Type` alias elsewhere actually consumes it — any OTHER attempt to use it as a real runtime value still fails, honestly, at whatever site tries |
| SUB-R-175 | `type Y = typeof X.Type` where `X = Schema.Struct({…})` (CCR-EL-067, qadi's own `Obligation`/`Signature` idiom) | `Y` registers as a real interface — every field's own schema mapped structurally (`Schema.String`/`Boolean`/`Number` to the obvious scalar, `Schema.optional` to `Option`, a `Schema.String`-rooted chain to `String`, `Schema.Unknown`/`Schema.Record(Schema.String, Schema.Unknown)` to the CCR-EL-061 opaque `Unknown` axiom); a bare (non-`Option`) `Unknown` field also gets a `Unknown.witness` axiom + a manual `noncomputable instance : Inhabited` in place of `deriving Inhabited` (which only ever generates a computable default); ANY field whose schema doesn't resolve this way (a nested `Schema.Struct`/`Schema.Union`/array schema) refuses the WHOLE alias (E012) rather than registering a partial, silently-wrong interface |
| SUB-R-014 | unary `!` on undefined-narrowing conditions | isSome/isNone negation |
| SUB-R-015 | ternary `c ? a : b` | `ite` |
| SUB-R-016 | `x.length`, template strings with interpolants | `.length` / `++` with `toString` |
| SUB-R-017 | `if (v === undefined) { return … }` narrowing; subsequent reads of `v` | total guard-`match` (or `ite`), Some-narrowed continuation, never `Option.get!` without a guard |
| SUB-R-019 | expression-bodied arrows \`=> expr\` | the body IS the returned expression — validated against R-1/R-2 like any expression |
| SUB-R-020 | `arr.filter((x) => pred)` (single-parameter arrow) | `List.filter` (CCR-EL-037 — demanded by INV-QD-023's meet/intersection) |
| SUB-R-021 | top-level `const x = <literal-or-array>` (string/number/boolean literals, array of records) | `def x : String / Nat / Bool / List T := …` (CCR-EL-038 — INV-QD-014's unwired-default value and INV-QD-010's code table) |
| SUB-R-018 | types: `string`→`String`, `number`→`Nat`, `boolean`→`Bool`; interface → `structure`; `ReadonlyArray<T>`/`T[]` → `List T`; `T \| undefined` → `Option T`; string-literal unions and single string-literal aliases → `String` | as stated |

## R-2 Rejected forms (each = a typed source-level diagnostic; fail-closed, never a silent model)

Diagnostic taxonomy: `E01x` types · `E02x` expressions · `E03x` statements/bodies · `E04x` module level.

| Rule | Diagnostic | Rejects |
| --- | --- | --- |
| SUB-R-101 | E011 | unions other than `T \| undefined` and string-literal unions |
| SUB-R-102 | E012 | unresolvable or unsupported generic type references |
| SUB-R-103 | E013 | non-string literal types |
| SUB-R-104 | E014 | unrecognised type nodes |
| SUB-R-105 | E019 | property access without a name |
| SUB-R-106 | E020 | any method call except `.find`/`.map`/`.filter`/`.every` with a single-parameter arrow (or `.has` on a tracked Set const, accepted separately above); malformed arrow callbacks |
| SUB-R-107 | E021 | calls to anything but local function names |
| SUB-R-108 | E022 | more than one spread in one array literal; non-initial spreads |
| SUB-R-109 | E023 | object literals with unsupported member forms |
| SUB-R-110 | E024 | operators outside R-013 (assignment, arithmetic shortcuts, bitwise, `\|\|`, …) |
| SUB-R-111 | E025 | unary `!` outside undefined-narrowing conditions |
| SUB-R-112 | E026 | any expression kind not in R-1 (Promise, await, class instantiation, regex, …) |
| SUB-R-113 | E030 | declarations other than `const name = initializer` |
| SUB-R-114 | E031 | non-block `if` branches, except the bare-single-`return` form accepted above — any other non-block form (a bare non-return statement, a non-block `else`, …) stays rejected |
| SUB-R-115 | E033 | statement kinds outside R-1 (`for`, `while`, `throw`, expression statements) |
| SUB-R-116 | E034 | function bodies other than blocks / parenthesized object literals / `Effect.gen` |
| SUB-R-117 | E035 | yield forms outside `return yield* Effect.fail(expr)` and the svc-0 service forms `yield* Tag` / `yield* port.op(x)` (CCR-EL-043) |
| SUB-R-118 | E040 | interface without a name or with untyped members |
| SUB-R-119 | E041 | malformed type aliases |
| SUB-R-120 | E042 | parameters without explicit type annotations |
| SUB-R-121 | E043 | top-level values that are not object literals or arrow functions |
| SUB-R-122 | E044 | top-level statement kinds outside the dialect (classes, enums, generator functions); plain `export function f(x: T): R { … }` block declarations are SUPPORTED (CCR-EL-049) — same body dialect as arrow consts |
| SUB-R-124 | E045 | undefined-narrowing on a non-identifier subject (property subjects — deferred, R-3; would fail late in Lean otherwise) |
| SUB-R-125 | E046 | svc-0 tag declaration without the interface type argument: `Context.Service` requires `Context.Service<Iface>("Tag")` (CCR-EL-043) |
| SUB-R-126 | E047 | ports-consuming function whose return type carries no error channel — the `Ports` parameter is typed by the function's own E (CCR-EL-043) |
| SUB-R-128 | E048 | trailing object-literal spread whose callee does not resolve to a same-module one-parameter optional-field helper of the accepted shape above |
| SUB-R-130 | E049 | `x?.field` where `x` is not a parameter this function tracks as `Iface \| undefined` (an untracked receiver, a non-parameter expression, or an interface not declared in this module) |
| SUB-R-133 | E051 | `??` whose left-hand side is not exactly `x?.field` |
| SUB-R-123 | E050 | installed `effect` major outside the adapter matrix (DP-M02 version gate — project-level, no source span) |
| SUB-R-139 | E052 | `new X(...)` for any `X` other than `Set`, or `new Set(...)` with an argument count other than one |
| SUB-R-140 | E053 | `Math.<name>` other than `Math.max`/`Math.min`, or called with an argument count other than two |

## R-3 Deferred constructs (not rules yet — each lands with its own corpus app + invariant, per P2)

`Promise`/async beyond the erased gen · `Map`, and `Set` beyond the narrow `new Set(arr)` construction + `.has()` accepted above (the full Set API, `Map` entirely, and iteration/`size`/`delete`/etc. remain deferred) · closures capturing mutable state · user generics · suspension/fibers/`Layer`-composition/scoped provide/memoized services (svc-0 covers the flat port subset — CCR-EL-043; the rest is v1 per EL-COUNCIL-07-SVC) · side effects (I/O) · non-Nat arithmetic (`Int`, `Float`) · classes with state, and any class NOT matching the stateless class-form service shape accepted separately above (CCR-EL-057) · loops (expressible via recursion only when a corpus invariant demands them). A deferred construct is REJECTED by the R-2 catch-alls (E026/E033/E044) until it earns its own rule — the diagnostic is the contract in the meantime.

## R-4 Checkability obligation

`spec/scripts/check-subset-rules.mjs` (DoD 10) verifies, bidirectionally:
1. every `E0xx` raised in `src/extract.ts` appears in the R-2 table;
2. every `E0xx` named in this document is raised in `src/extract.ts`;
3. rule IDs are unique.

A subset change without a matching rule row and diagnostic is a merge failure — Heitmeyer discipline: the rules and the mechanism cannot drift.
