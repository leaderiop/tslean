# EL-COMP-016 — Construct coverage (TSL-C4)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-016 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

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
| `ObjectLiteralExpression` | modelled | `object` (mapper record decl), `spreadUpdate` (one spread) or `spreadMerge` (several spreads, CCR-EL-142); at a tagged union, where a conditional spread decides which member it is, a `cond` with one literal in each arm (64 at most in all), or `TSL-E214` where a source around that conditional calls something (T-P6-462); what a type predicate claims of a field of a spread record is checked where that field is read, and not where a later source always replaces it (T-P6-438) |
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
| `NonNullExpression` | modelled | `assumeCast` with a recorded nonNull assumption; on a plain operand the value is the payload and `undefined` is a model failure (EL-COMP-008, `TSL-E512` conversion paragraph); inside an optional chain (`o?.a.find(f)!.toFixed()`) it is the same, for a receiver that is there; an absent receiver skips it (see the note below the table, CCR-EL-441) |
| `SyntheticExpression` | n/a | synthetic; never appears in user code |
| `SatisfiesExpression` | modelled | erased: satisfies only checks, never converts |
| `TemplateSpan` | modelled | strConcat part |
| `JsxExpression` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxElement` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxSelfClosingElement` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxAttribute` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |

**The non-null assertion in two positions (CCR-EL-243, CCR-EL-441).** `x!` lowers to
`assumeCast` with a `nonNull` assumption wherever it is written, and the
assumption is the author's: it is recorded in the assumption register
(`a:nonNull.N` in the report) and the claim that rests on it is ASSUMED. Two in
a row (`x!!`) are one, with one entry. On a
plain operand (`xs.find(f)!.toFixed()`) the Lean model unwraps the option with
`getDM` and **fails** on `none` (`TsLean.failModel TsLean.ModelError.unsupported`),
the conversion EL-COMP-008 describes under `TSL-E512`. Inside an optional
chain (`o?.a.find(f)!.toFixed()`) it is the same recorded assumption and the
same unwrap. The value of a chain is one `Option`, which cannot say whether "the
chain was skipped" (`o` is nil, so the whole expression is `undefined`, ECMA-262
§13.3.9) or "the member returned `undefined`" (the assertion is false). So the two
are told apart where the last link under the `!` reads its receiver: with a nil
there the chain is skipped, and with any other value a nil of the link is a model
failure, where Node throws a `TypeError` on the next member access. A chain with
no `!` is one `Option` throughout. `f?.(x)!` asserts the result of the call, which
is made only where there is a function, and `TABLE?.[k]!` that of each member the key may
name. `(o?.a)!` ends the chain: it is a plain
operand, and an absent `o` fails too.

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
| `IntersectionType` | modelled or refused | object merges → record, where a field that the members type differently has the narrower type, and none refuses TSL-E108 (T-P6-438); a brand on `string` (T-P6-71) and `string & {}` (T-P6-109) → `str`; other non-object members refuse TSL-E108 |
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
