# EL-COMP-016 — Construct coverage (TSL-C4)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-016 |
> | Revision | 1.32 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.32 (2026-12-26): CCR-EL-422 — T-P6-324 states what is refused of a `switch`: a body that continues into another body. The last clause without `break` and labels grouped with `default` are modelled. |
> | Change History | 1.31 (2026-12-25): CCR-EL-394 — T-P6-178 (EL-COMP-018 revision 1.10): the `BinaryExpression` row names the `in` that is modelled over records with no tag. |
> | Change History | 1.30 (2026-12-25): CCR-EL-390 — T-P6-186 (EL-COMP-015 revision 1.10): the `NewExpression` row no longer lists a Map keyed by a string enum or a literal union as a deliberate limit; it is modelled. |
> | Change History | 1.29 (2026-12-25): CCR-EL-386 — T-P6-166 (EL-COMP-008 revision 1.114): the `TupleType` row no longer lists the widening of a tuple member by member as a limit; it is converted. A tuple at an array type stays `TSL-E512`. |
> | Change History | 1.28 (2026-12-24): CCR-EL-381 — T-P6-109 (EL-COMP-018 revision 1.8): the `UnionType` row names literals beside one record and `string & {}`; the `IntersectionType` row names the two intersections with `string` that are `str` |
> | Change History | 1.27 (2026-12-24): CCR-EL-376 — T-P6-108 (EL-COMP-005 §3 and §6, EL-COMP-007 §6): the `UnionType` row names the union of primitive members and one record, and the `BinaryExpression` row `x instanceof Date` over one that has a `Date` member |
> | Change History | 1.26 (2026-12-23): CCR-EL-369 — T-P6-93 (T-P6-85; EL-COMP-005 §2) states overload sets in the `FunctionDeclaration` row: lowered from the implementation, defaulted and destructuring parameters and an inferred result included, or refused `TSL-E230` |
> | Change History | 1.25 (2026-12-23): CCR-EL-362 — T-P6-81 states what the code does since T-P6-57 (CCR-EL-360; EL-COMP-005 §3 and §6, EL-COMP-007 §10): the `BinaryExpression` row names `instanceof`, modelled as `x instanceof Date` over a value typed `Date` or a union of primitive members and `Date` and refused `TSL-E213` otherwise, and the `UnionType` row names that union. No code changes. |
> | Change History | 1.24 (2026-12-22): CCR-EL-361 — T-P6-60 (H-18, D-17; EL-COMP-006 §4, EL-COMP-007 §10 *Clock reads*): `Date.now()` (`CallExpression`) and `new Date()` (`NewExpression`) are modelled, the call forms `Date.now` / `Date.new:now`, each a fresh input of the run; in a loop, a function value, an Effect computation or a module constant they stay `TSL-E214`. |
> | Change History | 1.23 (2026-12-21): CCR-EL-351 — T-P6-55 (D-17; EL-COMP-006 §4, EL-COMP-007 §10): `NewExpression` of `Date` with a string is modelled, the call form `Date.new:parse` over the Date Time String Format (ECMA-262 §21.4.1.32; a date-time string without an offset is local time, realm.8); `Date.parse(s)` of a string is the form `Date.parse`. A string outside the format fails `unsupported` at run time. |
> | Change History | 1.22 (2026-12-19): CCR-EL-314 — T-P6-54 (realm.8, EL-COMP-007 §10) models local time: on a `Date` receiver the local getters (`getFullYear` … `getMilliseconds`, `getDay`) and `getTimezoneOffset` are the `Date.getLocal` form and the local setters `setFullYear` … `setMilliseconds` over plain numbers the `Date.setLocal` form (`CallExpression`), translated over the parametric zone `TsLean.JsDate.Zone`; `getYear`/`setYear` (Annex B) stay TSL-E214. |
> | Change History | 1.21 (2026-12-18): CCR-EL-346 — T-P6-56 (ADR-EL-001; EL-COMP-005 revision 1.34, EL-COMP-008 revision 1.95) updates the `UnionType` row: a union holding both `null` and `undefined` with a non-nullish member (`x?: T \| null`, `T \| null \| undefined`) is modelled, the option whose `none` is `both` (Lean `TsLean.Nilable`); `TSL-E123` stays for an optional field that also admits `null` and for a nil beneath the option's nils. |
> | Change History | 1.20 (2026-12-18): CCR-EL-344 — T-P6-74 (H-14; ADR-EL-001; EL-COMP-008 revision 1.93) updates the `UnknownKeyword` row: `Object.entries` / `Object.fromEntries` of a `Record<string, unknown>` and `Array#map` / `Array#filter` over passthrough shapes move `unknown` values without inspecting them; a tuple literal of a passthrough tuple type (or a list literal of them) stores an `unknown` value or a `Record<string, unknown>` widened to the carrier (`TsLean.Unknown.obj`); `Object.fromEntries([])` in an `unknown` slot is the empty plain object; a value narrowed to `Record<string, unknown>` by a user predicate is read at the plain object where such a slot takes it (`TsLean.Unknown.asObj`). A list literal of bare `unknown` values and every other library call over an `unknown` value stay `TSL-E101`. |
> | Change History | 1.19 (2026-12-18): CCR-EL-342 — T-P6-46 (ADR-EL-001, ADR-EL-009; EL-COMP-015 revision 1.7 §5) updates the `CallExpression` row: `Object.entries(o)` of a string-keyed plain object is the `libCall` form `Object.entries:record` (it was refused `TSL-E305`), `Object.fromEntries(xs)` of an array of `[string, V]` pairs into one is `Object.fromEntries:record` (it was an opaque external), and the empty literal of `Object.fromEntries([])` is typed from the call's result (it was refused `TSL-E116`). |
> | Change History | 1.18 (2026-12-18): CCR-EL-312 — T-P6-52 (realm.7, EL-COMP-007 §10; EL-COMP-006 revision 1.6 §4, EL-COMP-008 revision 1.90) models `Date` objects: `new Date(t)` of a number and `new Date(d)` of a `Date` (`NewExpression`), `getTime`/`valueOf`, the UTC getters, `setTime` and the `setUTC*` setters on a fresh receiver (`CallExpression`), and the number-hint coercion of a `Date` (`+d`, `-d`, `<`/`<=`/`>`/`>=`, arithmetic other than binary `+`: `PrefixUnaryExpression`, `BinaryExpression`) as the `Date.timeValue` form; any other `Date` call is TSL-E214. |
> | Change History | 1.17 (2026-12-17): CCR-EL-329 — T-P6-68 (TSL-C3; ADR-EL-001; EL-COMP-008 revision 1.88) updates the `BinaryExpression` row: `a == b` / `a != b` whose operands' mapped checker types are one primitive type (`number`, `string`, `boolean`, a literal of one, a literal union of strings or a string enum; the mapper inlines an alias of one) lowers exactly as `a === b` / `a !== b` (ECMA-262 §7.2.14 step 1: no coercion runs); every other loose equality stays `TSL-E200`. tempo's `diffRound` (`r == 0 ? 0 : r`) extracts. Tests: `packages/front/test/loose-equality-same-type.test.ts`, `packages/translate/test/loose-equality-same-type.test.ts` (Node against the real Lean compiler over NaN, ±0, ±Infinity, strings, booleans and every rounding key of `diffRound`). |
> | Change History | 1.16 (2026-12-16): CCR-EL-324 — T-P6-58 (TSL-C3; ADR-EL-005, ADR-EL-008) updates the `CallExpression` row: `Math[k](a…)`, where `Math` is the library's own global by symbol and `k`'s checker type is a union of string literals each naming a `Math` function whose catalogue row has a form admitting the call (tempo's `diffRound`: `Math[method](value)`, `method: "trunc" | "round" | "floor" | "ceil"`), lowers to a match on `k` (`packages/front/src/lower/expr.ts#lowerMathKeyedCall`): one strict-equality arm per member, each the row's `libCall` chosen by the resolved origin `es/Math#m` (never the callee's spelling), the arguments evaluated in the arm that runs, and a fallback that fails the model under a recorded TSL-S4 `cast` assumption (the key's type is trusted, not checked; as T-P6-23's literal-union-keyed read). No new TSIR form and no new code: every other computed `Math` member call (a `string` key, a member without a modelled row or whose forms do not admit the call, an optional chain, a constant key, a key expression that is not a plain read) stays `TSL-E213`, now located and named. Tests: `packages/front/test/math-computed-member.test.ts`, `packages/translate/test/math-computed-member.test.ts` (Node against the real Lean compiler over negative, half-way, NaN, ±0 and ±Infinity values; a half-way value is the model's `frac`, a model failure). |
> | Change History | 1.15 (2026-12-16): CCR-EL-319 — T-P0-77 (H-14; ADR-EL-005, ADR-EL-001; TSL-S2; EL-COMP-008 revision 1.83) lowers `k in v` over the `unknown` carrier: where `v` is a local read as the carrier `TsLean.Unknown` that the checker narrowed to an object (`typeof v === "object" && v !== null && "a" in v`) and `k` is a string, the `in` is an inspection, the call form `Reflect.has:unknown` on the `Reflect.has` catalogue row (ECMA-262 §13.10.1 and §28.1.9: HasProperty of the object at the key; a source `Reflect.has` call stays realm-refused `TSL-E310`), emitted as `TsLean.Unknown.hasProperty` (an own key or a key of `Object.prototype`), a model failure where the carrier erased the answer (an array, an `other` object: a `Date`, a class instance). The branch the `in` narrows reads `v` as the carrier. Every other `in` stays `TSL-E201`: an object that is no local read as the carrier (a record, a value narrowed to an array, a holder record's field), a number or symbol key. Tests: `packages/front/test/unknown-inspection.test.ts`; Node-vs-Lean rows over every carrier constructor: `packages/translate/test/unknown-inspection.test.ts`. The `BinaryExpression` and `UnknownKeyword` rows name it. |
> | Change History | 1.14 (2026-12-15): CCR-EL-315 — T-P0-46 (H-14; EL-COMP-008 revision 1.81) updates the `UnknownKeyword` row: the PASSTHROUGH of an `unknown` value is modelled. A field typed `unknown` of a plain record of the program (an interface, an alias, an object type), required or optional (`Option TsLean.Unknown`, `none` for an absent key), maps to the carrier; a value whose type holds `unknown` only in a passthrough shape (the carrier, a list, an option or a tuple of such shapes, a function type over them, such a record, a union of such records, a string-keyed map of them) is bound, passed, returned, built by a record literal or a spread copy and read field by field. The read of an optional `unknown` field, a field typed `unknown` the ES library declares or no declaration spells or of a generic instance or a class, a set, a library type or a module constant holding `unknown`, a read or update of a map of it, and an array literal of bare `unknown` values stay `TSL-E101`. |
> | Change History | 1.13 (2026-12-15): CCR-EL-311 — T-P6-32 (ADR-EL-001, ADR-EL-008; EL-COMP-008 revision 1.79) updates the `CallExpression` row: `Date.UTC(year, month?, date?, hours?, minutes?, seconds?, ms?)` over plain numbers is the `libCall` form `Date.UTC` (ECMA-262 §21.4.3.4; `TsLean.JsDate.utc`, the UTC time-value model of `lean/TsLean/Lib/Date.lean` with Node grids), where it was an opaque external; `Date.now()` and `Date.parse(s)` read host state and are `TSL-E214`. Every `Date` object member and `Intl` stay refused (owner gate H-17). |
> | Change History | 1.12 (2026-12-12): CCR-EL-301 — T-P0-79 (EL-COMP-008 revision 1.74, EL-COMP-007 revision 1.22) updates the `UnknownKeyword` row: a required field typed exactly `unknown` of an ANONYMOUS record type (a holder record, the explicit stack's frame `{ readonly value: unknown; readonly depth: number }`) maps to the carrier and is admitted while the record stays in the function's locals; a record field typed `unknown` of an interface or an alias, an optional one, a record holding a holder record, and a holder that leaves the function (a parameter, a result, a module constant, a call argument, inside a tuple, a function type, an option, a map, a set or a library type at the boundary) stay `TSL-E101`. |
> | Change History | 1.11 (2026-12-12): CCR-EL-295 — T-P0-74 (EL-COMP-008 revision 1.72) changes the `TemplateLiteralType` row from refused `TSL-E110` to modelled: a template literal type maps to `str` at every position (its values are string primitives and the type is erased at runtime; the pattern is a dropped refinement); a union of it with another string-kind member stays `TSL-E103`. A string-mapped type (`Uppercase<string>`) stays `TSL-E110`. |
> | Change History | 1.10 (2026-12-11): CCR-EL-294 — T-P0-45 (H-14) adds the `UnknownKeyword` row: a value typed `unknown` is the carrier `opaque lib unknown` (`TsLean.Unknown`), modelled where every use inspects it (EL-COMP-008 `TSL-E101`); a record field, a module constant or a caught value typed `unknown`, and every other use, stay `TSL-E101`. The `CallExpression` row names the `Object.hasOwn` / `keys` / `values` and `Array#includes` forms over the carrier. |
> | Change History | 1.9 (2026-11-30): CCR-EL-256 — T-CHK-EXIT (D-09; the CHK exit amendment of 2026-10-05) states the tuple limits in the `TupleType` row. A tuple is a product, not a list: an array method or external on a tuple receiver (`map`, `filter`, `flatMap`) is `TSL-E500` and a mutating one (`reverse`, `sort`) is the front's `TSL-E313`; a tuple widened member by member into another tuple type (`[number, Circle]` into `[number, Shape]`) or into an array type is `TSL-E512`, since no tuple-to-tuple conversion exists. Measured on `main` with throwaway probes through `extractTypeValid` and `translate`; EL-COMP-008 revision 1.34 already lists both refusals. No behaviour, key or code changes. |
> | Change History | 1.8 (2026-11-29): CCR-EL-245 — T-FLOW-24 (C01.18): the `AsExpression` row states the semantics of a union-arm cast. `s as Circle` with `s` a tagged union and `Circle` one of its arms is a projection with the total semantics of `x!`: the arm's record where the value is that variant, a model failure (`ModelError.unsupported`) where it is another, the cast's recorded `cast` assumption (ASSUMED) being violated. Node continues with the other variant's value there (`.r` of a `Square` reads `undefined`); the divergence is the documented class "assumed cast violated", never a proven claim. A union cast to another union stays refused (`TSL-E512`). |
> | Change History | 1.7 (2026-11-29): CCR-EL-243 — T-BLT-33 (C03.40): the `NonNullExpression` row and a note below the expressions table state what `x!` does in each position. On a plain operand it is the assumed unwrap (`getDM`, a model failure on `undefined`); inside an optional chain the same `nonNull` assumption is absorbed by the chain's single `Option`, so a present chain whose member returns `undefined` is `undefined` in Lean where Node throws a `TypeError`: the assumption being false, recorded, not a model failure. Making it a model failure is rejected (the absent chain would fail too). No code change; `packages/translate/test/nonnull-in-chain.test.ts` pins both emissions. |
> | Change History | 1.6 (2026-11-29): CCR-EL-242 — T-BLT-25 (C03.25, C03.24): the `NewExpression` row states that `new Map()` carries the Lean type of its result (`JsMap.empty` names no value type; a receiver position or the copy constructor gave Lean none to synthesize), and records enum and literal-union Map keys as a deliberate limit refused by kind (TSL-E113 for the Map type, TSL-E205 for the entries constructor whose result is one); a Set of a literal union stays modelled. |
> | Change History | 1.5 (2026-10-08): CCR-EL-225 — T-FLOW-16 (C01.12): the `AsExpression` row states the semantics of a cast from an option to its payload. `x as T` with `x: T \| undefined` is the same assumed unwrap as `x!`: the payload where the value is defined, and a model failure (`ModelError.unsupported`) where it is `undefined`, the cast's recorded `cast` assumption (ASSUMED) being violated. Node continues with `undefined` there; the divergence is the documented class "assumed cast violated", never a proven claim. |
> | Change History | 1.4 (2026-10-06): CCR-EL-211 — T-BLT-08: the `NewExpression` row names the modelled constructor forms (`Map.new`, `Map.new:copy`, `Map.new:entries`, `Set.new`, `Set.new:array`, `Set.new:copy`); the `ForOfStatement` row states what the translator emits (arrays and sets; a string head is refused TSL-E500, `emitForOf`), the code-unit vs code-point decision being EL-COMP-012's. |
> | Change History | 1.3 (2026-09-30): CCR-EL-176 — T-P2-56 adds the module-level statements section: a top-level statement that is not a declaration, a namespace with values, `export default <expr>` and a decorator are refused `TSL-E242`, an ambient value `TSL-E243`, and the state their code can write `TSL-E244` (EL-COMP-005 §2.1). |
> | Change History | 1.2 (2026-09-29): CCR-EL-148 — T-P0-37: the `UnionType` row states that a union holding both `null` and `undefined` with a non-nullish member is refused (`TSL-E123`); `null` and `undefined` are different values and the option carries one. |
> | Change History | 1.1 (2026-09-29): CCR-EL-146 — T-P0-30: `ArrowFunction`/`FunctionExpression` lower with an expression body or a block body; a block-bodied lambda lowers through the statement lowering in its own scope and refuses a write through a capture (`TSL-E302`) or through its own parameter (`TSL-E230`). |
> | Change History | 1.0 (2026-09-27): CCR-EL-124 — T-P0-21 establishes the construct coverage table: every TypeScript statement, expression and type construct the lowering can meet, with its v0 status (modelled to a TSIR node, refused with a TSL-E code, or not applicable). The table replaces the idiom-level subset rules with one row per construct (09 G-C); the coverage test pins every listed SyntaxKind to the runtime enumeration and every lowering-dispatched kind to a row. |

This document lists every TypeScript syntax construct the lowering can meet
with its v0 status. Statuses: **modelled** — lowers to a TSIR node (the
lowering column names the node or the mapping rule); **refused** — rejected
with the registered `TSL-E` code; **n/a** — the construct never appears in
lowered user code (synthetic or internal enumeration members). This is a
table of language constructs, never of project idioms (ADR-EL-001).

## Statements (`SyntaxKind` statement kinds)

| Construct | Status | v0 lowering |
| --- | --- | --- |
| `EmptyStatement` | n/a | no-op; nothing to lower |
| `VariableStatement` | modelled | `let` with initializer; compound assignment desugars to assign + arithmetic |
| `ExpressionStatement` | modelled | `expr` statement; assignment forms desugar |
| `IfStatement` | modelled | `if` with then/else statement lists |
| `DoStatement` | modelled | `loop` (doWhile) |
| `WhileStatement` | modelled | `loop` (while) |
| `ForStatement` | modelled | `loop` (for): init/cond/update unrolled per iteration |
| `ForInStatement` | refused (TSL-E233) | TSL-E233 — property-name enumeration |
| `ForOfStatement` | modelled | `forOf` over arrays and sets; the front extracts a string head too, and the translator refuses it TSL-E500 ("`for…of` over a `str` value has no emission": code units vs code points is EL-COMP-012's decision, as for `new Set("ab")`) |
| `ContinueStatement` | modelled | `continue`, single-level |
| `BreakStatement` | modelled | `break`, single-level |
| `ReturnStatement` | modelled | `return` with or without value |
| `WithStatement` | refused (TSL-E234) | TSL-E234 — `with` statements |
| `SwitchStatement` | modelled | `switch` with literal case matches; clauses without a body share the next one's, `default` included; a body that continues into another body refused |
| `LabeledStatement` | modelled | labels carried on break/continue/loop |
| `ThrowStatement` | modelled | `throw` |
| `TryStatement` | modelled | `try`/catch/finally |
| `DebuggerStatement` | refused (TSL-E214) | TSL-E214 — debugger statements are outside the verified subset |
| `NotEmittedStatement` | n/a | synthetic; never appears in user code |
| `FirstStatement` | n/a | internal sentinels of the SyntaxKind enumeration |
| `LastStatement` | n/a | internal sentinels of the SyntaxKind enumeration |

## Expressions (`SyntaxKind` expression kinds)

| Construct | Status | v0 lowering |
| --- | --- | --- |
| `NumericLiteral` | modelled | `lit` (number) |
| `BigIntLiteral` | modelled | `lit` ({bigint: string}) |
| `StringLiteral` | modelled | `lit` (string) |
| `RegularExpressionLiteral` | refused (TSL-E208) | TSL-E208 — regex literals |
| `TemplateHead` | modelled | strConcat part |
| `TemplateMiddle` | modelled | strConcat part |
| `TemplateTail` | modelled | strConcat part |
| `TemplateExpression` | modelled | strConcat; numeric parts convert via the JsNum String() rules |
| `Identifier` | modelled | `var` (LocalId via scope, DeclId via collected names) |
| `FalseKeyword` | modelled | `lit` (false) |
| `NullKeyword` | modelled | `lit` (null) |
| `TrueKeyword` | modelled | `lit` (true) |
| `ThisKeyword` | refused (TSL-E211) | TSL-E211 — `this` outside methods |
| `SuperKeyword` | refused (TSL-E211) | TSL-E211 — `super` outside methods |
| `ArrayLiteralExpression` | modelled | `array` with item/spread items |
| `ObjectLiteralExpression` | modelled | `object` (mapper record decl), `spreadUpdate` (one spread) or `spreadMerge` (several spreads, CCR-EL-142) |
| `PropertyAccessExpression` | modelled | `field` with optionalChain; library constants → libConst |
| `ElementAccessExpression` | modelled | `index` |
| `CallExpression` | modelled | `call`/`libCall`/`extCall` via origin + registry; Array.isArray → typeTest; `Object.hasOwn` / `keys` / `values` of an `unknown` value narrowed to an object and `xs.includes(v)` over `unknown` values → the `:unknown` forms (T-P0-45); `Object.entries(o)` of a string-keyed plain object and `Object.fromEntries(xs)` of `[string, V]` pairs into one → `Object.entries:record` / `Object.fromEntries:record`, an empty `[]` argument of the latter typed from the call's result (T-P6-46, EL-COMP-015 §5); `Date.UTC(…)` over one to seven plain numbers → the `Date.UTC` form (an argument that may be `undefined` keeps the opaque external), `Date.now()` → the `Date.now` form (a read of the host clock, a fresh input of the run; TSL-E214 in a loop, a function value, an Effect computation or a module constant, EL-COMP-007 §10; T-P6-60), `Date.parse(s)` of a string → the `Date.parse` form (the Date Time String Format, a local date-time over the parametric zone, realm.8; T-P6-55; of any other argument TSL-E214); a `Date` receiver (realm.7, T-P6-52): `getTime()`/`valueOf()` → `Date.timeValue`, the UTC getters → `Date.getUTC`, `setTime`/`setUTC*` over plain numbers → `Date.setUTC` (on a fresh `new Date(…)` only: TSL-E313 elsewhere, EL-COMP-007 §4a), the local getters and `getTimezoneOffset` → `Date.getLocal` and the local setters over plain numbers → `Date.setLocal` (realm.8, T-P6-54: over the parametric zone, the setters under the same §4a rule), `getYear`/`setYear` or a string conversion → TSL-E214; `Math[k](a…)` with `k` a union of string literals naming `Math` functions whose rows admit the call → a `cond` match on `k` over those rows' `libCall`s, the fallback a TSL-S4 `cast` assumption (T-P6-58), every other computed `Math` member call → TSL-E213 |
| `NewExpression` | modelled (Map/Set) or refused | `libCall` of the ES `Map`/`Set` constructor row with its form: `new Map()` (`Map.new`), `new Map(m)` over a Map of the same types (`Map.new:copy`), `new Map(entries)` over an array of `[K, V]` tuples (`Map.new:entries`), `new Set()` (`Set.new`), `new Set(xs)` over an array (`Set.new:array`), `new Set(s)` over a Set (`Set.new:copy`); `new Date(t)` of a plain number (`Date.new:time`) and `new Date(d)` of a `Date` (`Date.new:copy`; realm.7, T-P6-52); `new Date(s)` of a string (`Date.new:parse`, the Date Time String Format of ECMA-262 §21.4.1.32, a local date-time over the parametric zone, realm.8; T-P6-55); `new Date()` (`Date.new:now`, a clock read under the rule of `Date.now()` above; T-P6-60), while `new Date(year, month, …)` and `new Date(v)` of a `string \| number` are TSL-E214 (the host time zone, no form); any other constructor or argument (a string, an iterator, a non-array iterable, a mismatched element type) is TSL-E205 with the argument's kind (EL-COMP-015 §2, §3). The translator gives `new Map()` the Lean type of its result (`(TsLean.JsMap.empty : (TsLean.JsMap V))`), so it elaborates as a receiver and under the copy constructor. A Map keyed by, or a Set of, a string enum or a union of string literals is modelled (its keys or elements are strings; T-P6-186) |
| `TaggedTemplateExpression` | refused (TSL-E206) | TSL-E206 — tagged templates |
| `NoSubstitutionTemplateLiteral` | modelled | `lit` (string) |
| `ArrowFunction` | modelled (lambda) or refused | `lambda` with captures, an expression body or a block body (statement body, own scope, `return` returns from the lambda); a write through a capture is TSL-E302, through the lambda's own parameter TSL-E230; generators refuse TSL-E251 outside registered block owners |
| `FunctionDeclaration` | modelled | module-level function declaration; the body lowers with the statement lowering. Declared with overload signatures it is one function, its implementation, at the signature the implementation writes itself (parameters with default values or binding patterns and an inferred result included, EL-COMP-005 §2; T-P6-85, T-P6-93); a set with an overload that signature does not account for, a generic set, one with a rest parameter, a type predicate or an assertion is TSL-E230 (EL-COMP-008) |
| `ClassDeclaration` | refused (TSL-E107) | class declarations |
| `EnumDeclaration` | modelled | string enums lower to enum decls; non-string enums refuse TSL-E114 |
| `InterfaceDeclaration` | modelled | collected as a record decl |
| `TypeAliasDeclaration` | modelled | collected as an alias decl (transparent) |
| `TypeAssertionExpression` | modelled | `assumeCast` (cast assumption recorded) |
| `ParenthesizedExpression` | modelled | transparent; lowers the inner expression |
| `FunctionExpression` | modelled (lambda) or refused | as `ArrowFunction` |
| `DeleteExpression` | refused (TSL-E202) | TSL-E202 — `delete` |
| `TypeOfExpression` | modelled | `typeTest` (typeof) |
| `VoidExpression` | refused (TSL-E203) | TSL-E203 — `void` |
| `AwaitExpression` | refused (TSL-E214) | TSL-E214 — await is outside the v0 subset |
| `PrefixUnaryExpression` | modelled or refused | `-` → num neg, `!` → not; `+d` / `-d` of a `Date` read its time value (`Date.timeValue`, T-P6-52); `++`/`--` desugar at statement level; others refuse |
| `PostfixUnaryExpression` | refused (TSL-E215) | TSL-E215 — `++`/`--` desugar at statement level |
| `BinaryExpression` | modelled or refused | type-directed: numeric ops (a `Date` operand of a relational or an arithmetic operator other than `+` is its time value, `Date.timeValue`, T-P6-52), eq/ne, logic and/or/nullish, strConcat; loose equality E200 (except two operands of one primitive type, lowered as strict equality, T-P6-68), `in` E201 (except `k in v` over the `unknown` carrier narrowed to an object: the `Reflect.has:unknown` form, T-P0-77, and `"f" in x` over records with no tag, the presence of a field that some members require and the others leave out, T-P6-178), `instanceof` E213 (except `x instanceof Date`, the ES-lib `Date` by origin, over a value typed `Date` or a union of primitive members and `Date`, with or without a record (T-P6-108), absent or not: the `typeTest` `instanceof`, realm.7, T-P6-57), comma E204, invalid `+` mix E212, assignment E215 |
| `ConditionalExpression` | modelled | `cond` |
| `YieldExpression` | refused (TSL-E252) | TSL-E252 bare yield inside owned blocks; TSL-E238 outside |
| `ClassExpression` | refused (TSL-E214) | TSL-E214 — class expressions |
| `OmittedExpression` | n/a | sparse array holes are outside the verified subset |
| `AsExpression` | modelled | `assumeCast` with a recorded cast assumption; over an option cast to its payload (`xs[i] as number`, `m.get(k) as V`, `r as Rule` for `r: Rule \| undefined`) the value is the payload and `undefined` is a model failure, as for `x!` (CCR-EL-225); a tagged union cast to one of its arms (`s as Circle`, `(u as Circle).r` for `u: Shape \| undefined`) is the arm's projection, the arm record where the value is that variant and a model failure where it is another (CCR-EL-245); a union cast to another union is refused `TSL-E512` |
| `NonNullExpression` | modelled | `assumeCast` with a recorded nonNull assumption; on a plain operand the value is the payload and `undefined` is a model failure (EL-COMP-008, `TSL-E512` conversion paragraph); inside an optional chain (`o?.a.find(f)!.toFixed()`) the same assumption is absorbed by the chain, and a present chain whose member returns `undefined` is `undefined` in Lean where Node throws a `TypeError` (see the note below the table, CCR-EL-243) |
| `SyntheticExpression` | n/a | synthetic; never appears in user code |
| `SatisfiesExpression` | modelled | erased: satisfies only checks, never converts |
| `TemplateSpan` | modelled | strConcat part |
| `JsxExpression` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxElement` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxSelfClosingElement` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxAttribute` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |

**The non-null assertion in two positions (CCR-EL-243).** `x!` lowers to
`assumeCast` with a `nonNull` assumption wherever it is written, and the
assumption is the author's: it is recorded in the assumption register
(`a:nonNull.N` in the report) and the claim that rests on it is ASSUMED. On a
plain operand (`xs.find(f)!.toFixed()`) the Lean model unwraps the option with
`getDM` and **fails** on `none` (`TsLean.failModel TsLean.ModelError.unsupported`),
the conversion EL-COMP-008 describes under `TSL-E512`. Inside an optional
chain (`o?.a.find(f)!.toFixed()`) it is the same recorded assumption, but the
chain's plumbing absorbs it: the chain carries one `Option`, which holds both
"the chain was absent" (`o` is `undefined`, so the whole expression is
`undefined`, ECMA-262 §13.3.9) and "the member returned `undefined`" (the
assertion is false). The rest of the chain runs in the `some` branch of that
`Option`, so a present chain whose member returns `undefined` yields `none` in
Lean, the value `undefined`, where Node throws a `TypeError` on the next member
access. The divergence is exactly the `nonNull` assumption being false; it is
not a model failure and not a defect. A model failure on `none` there would
also fail the absent chain, which is wrong, and telling the two apart would
need a nested option, which the model never has (`TSL-E500`, one absent value
per type).

## Types (`SyntaxKind` type kinds)

| Construct | Status | v0 mapping |
| --- | --- | --- |
| `FunctionType` | modelled | `fn` type |
| `ConstructorType` | refused (TSL-E107) | TSL-E107 — constructor types |
| `ArrayType` | modelled | `array` |
| `TupleType` | modelled | `tuple`; rest/optional members refuse TSL-E115. **Deliberate limits** (EL-COMP-008 revision 1.34, `TSL-E500` and `TSL-E512`): a tuple is a product, not a list, so an array method or external called on a tuple receiver (`t.map(f)`, `t.filter(p)`, `t.flatMap(f)`) is refused `TSL-E500`, and a mutating one (`t.reverse()`, `t.sort()`) is refused `TSL-E313` by the front; a tuple flowing into an array type is refused `TSL-E512`. A tuple flowing into a tuple type of the same length and other member types is converted member by member (`[number, Circle]` into `[number, Shape]`, `[number, string]` into `[number, string \| undefined]`), and refused `TSL-E512` when a member has no conversion (CCR-EL-386) |
| `OptionalType` | modelled | option wrapping |
| `RestType` | refused (TSL-E115) | TSL-E115 — rest members in tuples |
| `UnionType` | modelled | string-literal unions → enum; one-sided undefined/null → option; both null and undefined with another member → the option whose `none` is `both` (T-P6-56; an optional field that also admits null, or a nil beneath the option's nils → TSL-E123); discriminated unions; primitive members and the ES-lib `Date` (`string \| Date`) → a `typeofUnion` with a `Date` member (T-P6-57, EL-COMP-005 §3); one record beside primitive members, a `Date` or both (`string \| Options`) → a `typeofUnion` with a record member (T-P6-108), string and number literals included (T-P6-109); string literals beside `string & {}` → `str`; otherwise TSL-E103 |
| `IntersectionType` | modelled or refused | object merges → record; a brand on `string` (T-P6-71) and `string & {}` (T-P6-109) → `str`; other non-object members refuse TSL-E108 |
| `ConditionalType` | refused (TSL-E105) | TSL-E105 — unresolved conditional types |
| `InferType` | refused (TSL-E105) | TSL-E105 — infer types |
| `ParenthesizedType` | modelled | transparent |
| `ThisType` | refused (TSL-E214) | TSL-E214 — this types |
| `IndexedAccessType` | refused (TSL-E116) | TSL-E116 — unresolved indexed access |
| `MappedType` | refused (TSL-E106) | TSL-E106 — unresolved mapped types |
| `LiteralType` | modelled | `lit` |
| `UnknownKeyword` | modelled (inspected or passed through) or refused (TSL-E101) | the carrier `opaque` `lib` `unknown` (Lean `TsLean.Unknown`, T-P0-45): admitted where every use inspects it (`typeof`, `Array.isArray`, `=== null` / `=== undefined`, `Object.hasOwn` / `keys` / `values`, `k in v` (T-P0-77), a read at the narrowed kind, `includes`) or passes it through (T-P0-46): a field typed `unknown` of a plain record of the program, required or optional (`Option TsLean.Unknown`), and a value of a passthrough shape (the carrier, a list, an option, a tuple, a callback, such a record or a union of them, a string-keyed map of them) bound, passed, returned, built by a record literal or a spread and read field by field; a holder record (T-P0-79) is kept in a local list and taken out of it (EL-COMP-008 `TSL-E101`); the read of an optional `unknown` field, a field typed `unknown` of the ES library, of a mapped type, of a generic instance or of a class, a set, a library type or a module constant holding it, a read or update of a map of it, an array literal of bare `unknown` values, a caught value and every other use are TSL-E101; `Object.entries` / `Object.fromEntries` of a `Record<string, unknown>`, `Array#map` / `Array#filter` over passthrough shapes, a tuple literal storing an `unknown` value (a `Record<string, unknown>` widened to the carrier) and `Object.fromEntries([])` in an `unknown` slot are passthroughs (T-P6-74) |
| `TemplateLiteralType` | modelled | `str` (T-P0-74): every value is a string primitive and the type is erased at runtime, so the pattern is a refinement the model drops, at every position; a union of it with another string-kind member is TSL-E103; a string-mapped type (`Uppercase<string>`) is TSL-E110 |
| `ImportType` | refused (TSL-E214) | TSL-E214 — import types |
| `JSDocAllType` | n/a | JSDoc syntax only |
| `JSDocNullableType` | n/a | JSDoc syntax only |
| `JSDocNonNullableType` | n/a | JSDoc syntax only |
| `JSDocOptionalType` | n/a | JSDoc syntax only |
| `JSDocVariadicType` | n/a | JSDoc syntax only |

## Module-level statements (EL-COMP-005 §2.1)

At the top level of a module a statement is either a declaration or code that
runs when the module loads. The rows above describe statements inside a
function body; at module level every statement kind that is not listed here —
an expression statement, `if`, a loop, a block, `try`, `switch`, `throw`, a
labeled statement — is refused `TSL-E242` (the model does not run it), and what
its code can write is refused `TSL-E244`. A declaration under `declare` (or in
`declare module "m"` / `declare global`) is ambient: a value it declares is
refused `TSL-E243`, its types stay types.

| Construct | Status | v0 lowering |
| --- | --- | --- |
| `ImportDeclaration` | modelled | bindings resolved by symbol; no code of its own |
| `ImportEqualsDeclaration` | modelled | an alias; no code of its own |
| `ExportDeclaration` | modelled | a re-export outcome |
| `ExportAssignment` | modelled or refused (TSL-E242) | `export default name` re-exports; any other expression is refused TSL-E242 |
| `ModuleDeclaration` | modelled or refused (TSL-E242) | a namespace of types only (or an ambient one) declares types; one with values runs its body at load: TSL-E242 |
| `ClassStaticBlockDeclaration` | refused (TSL-E121) | the class is refused TSL-E121; the block is unmodelled code (TSL-E244 on what it writes) |
| `Decorator` | refused (TSL-E242) | runs at load and may replace the class or member: the class is refused TSL-E242 |

## Coverage test

`packages/front/test/construct-coverage.test.ts` pins this table to the
runtime `SyntaxKind` enumeration: every SyntaxKind name in the table must
exist, and every statement/expression kind the lowering dispatches on must
have a row. New constructs land here in the same change that models or
refuses them.
