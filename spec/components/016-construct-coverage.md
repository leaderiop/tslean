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
with its v0 status. Statuses: **modelled** — every sample of
it is extracted and has a Lean definition (the lowering column names the node or
the mapping rule); **refused** — every sample is rejected, with the `TSL-E` codes
that are named; **partial** — some of its forms are modelled and others rejected
with these codes; **n/a** — the construct never appears in lowered user code
(synthetic or internal enumeration members). The column **Opaque** names the
functions of a library that a sample calls without a model: the declaration is
accepted, and a proof about it knows the type of that function and nothing else.
This is a table of language constructs, never of project idioms (ADR-EL-001).

Nobody writes a status by hand (T-P6-329). The samples are the programs of
`packages/front/test/fixtures/construct-coverage/`; the comment above each says
which construct it shows and what becomes of it (*Coverage test*, below). A code
that no sample gives is not in the status: the lowering column may name it.

## Statements (`SyntaxKind` statement kinds)

| Construct | Status | Opaque | v0 lowering |
| --- | --- | --- | --- |
| `EmptyStatement` | modelled | — | no-op; nothing to lower |
| `VariableStatement` | partial (TSL-E230, TSL-E231, TSL-E245) | — | `let` with initializer; a compound assignment desugars to assign + arithmetic; `var` is TSL-E231, and so is a module-level `let` that something writes; `using` TSL-E245, a rest element of an object pattern TSL-E230 |
| `ExpressionStatement` | partial (TSL-E215) | — | `expr` statement; assignment forms desugar; a destructuring assignment (`[x, y] = [y, x]`) is TSL-E215 |
| `IfStatement` | partial (TSL-E242) | — | `if` with then/else statement lists; at module level it is code that runs at load, TSL-E242 |
| `DoStatement` | modelled | — | `loop` (doWhile) |
| `WhileStatement` | modelled | — | `loop` (while) |
| `ForStatement` | modelled | — | `loop` (for): init/cond/update unrolled per iteration |
| `ForInStatement` | refused (TSL-E233) | — | property-name enumeration |
| `ForOfStatement` | partial (TSL-E102, TSL-E230, TSL-E406) | — | `forOf` over arrays, sets, maps and strings (by code point); a binding pattern in its head is TSL-E230, `for await` TSL-E406, an `Iterable` TSL-E102 |
| `ContinueStatement` | modelled | — | `continue`, single-level |
| `BreakStatement` | partial (TSL-E506) | — | `break`, single-level; one inside a `try` in a `switch` case, with statements after the `try`, is TSL-E506 |
| `ReturnStatement` | modelled | — | `return` with or without value |
| `WithStatement` | refused (TSL-E234) | — | `with` statements |
| `SwitchStatement` | partial (TSL-E235, TSL-E506) | — | `switch` with literal case matches; clauses without a body share the next one's, `default` included; a body that continues into another body, `switch (true)` and a case that is no literal are TSL-E235; for TSL-E506 see `BreakStatement` |
| `LabeledStatement` | partial (TSL-E236) | — | labels carried on break/continue/loop; a label on anything but a loop is TSL-E236 |
| `ThrowStatement` | partial (TSL-E240) | — | `throw`; two thrown types in one function are TSL-E240 |
| `TryStatement` | partial (TSL-E504) | — | `try`/catch/finally; `return`, `break` or `continue` in a `finally` block is TSL-E504 |
| `DebuggerStatement` | refused (TSL-E230) | — | outside the verified subset |
| `NotEmittedStatement` | n/a | — | synthetic; never appears in user code |
| `FirstStatement` | n/a | — | internal sentinels of the SyntaxKind enumeration |
| `LastStatement` | n/a | — | internal sentinels of the SyntaxKind enumeration |

## Expressions (`SyntaxKind` expression kinds)

| Construct | Status | Opaque | v0 lowering |
| --- | --- | --- | --- |
| `NumericLiteral` | partial (TSL-E218) | — | `lit` (number); one past the double range (`1e999`) is TSL-E218 |
| `BigIntLiteral` | partial (TSL-E212) | — | a literal can be returned, passed on and compared by `===`; arithmetic and an order comparison on a `bigint` are refused |
| `StringLiteral` | modelled | — | `lit` (string) |
| `RegularExpressionLiteral` | partial (TSL-E247) | — | the modelled regular expression (EL-COMP-012 §6.1); a pattern or a flag outside its subset is TSL-E247 |
| `TemplateHead` | modelled | — | strConcat part |
| `TemplateMiddle` | modelled | — | strConcat part |
| `TemplateTail` | modelled | — | strConcat part |
| `TemplateExpression` | partial (TSL-E219) | — | strConcat; numeric parts convert via the JsNum String() rules; an object part is TSL-E219 |
| `Identifier` | partial (TSL-E210, TSL-E217) | — | `var` (LocalId via scope, DeclId via collected names); `arguments` is TSL-E210, a name whose declaration is refused TSL-E217 |
| `FalseKeyword` | modelled | — | `lit` (false) |
| `NullKeyword` | modelled | — | `lit` (null) |
| `TrueKeyword` | modelled | — | `lit` (true) |
| `ThisKeyword` | partial (TSL-E211) | — | the receiver, in a method of a class; outside of one it is TSL-E211 |
| `SuperKeyword` | refused (TSL-E211, TSL-E213) | — | the call `super.m()` is TSL-E213, `super` in any other place TSL-E211 |
| `ArrayLiteralExpression` | partial (TSL-E214) | — | `array` with item/spread items; a hole is TSL-E214 |
| `ObjectLiteralExpression` | partial (TSL-E214, TSL-E305) | — | `object` (mapper record decl), `spreadUpdate` (one spread) or `spreadMerge` (several spreads, CCR-EL-142); at a tagged union, where a conditional spread decides which member it is, a `cond` with one literal in each arm where the sources around it are plain reads (T-P6-462), else one `spreadMerge` at the union (T-P6-346), and `TSL-E214` beyond 64 literals or ways or where a side does not fix the member; `...(a && b)` is `...(a ? b : {})` where the type of the literal leaves a key of `b` optional, and `TSL-E500` where it requires one that a falsy `a` leaves out, as TypeScript types it for an `a` of a type parameter that can be falsy (T-P6-790); the record or the union is the one its position demands where the checker makes a union of the sides (T-P6-287); what a type predicate claims of a field of a spread record is checked where that field is read, and not where a later source always replaces it (T-P6-438) |
| `PropertyAccessExpression` | partial (TSL-E213) | — | `field` with optionalChain; library constants → libConst, one without a row in the registry (`Math.LN2`) TSL-E213 |
| `ElementAccessExpression` | modelled | — | `index` |
| `CallExpression` | partial (TSL-E103, TSL-E207, TSL-E209, TSL-E213, TSL-E214, TSL-E305, TSL-E313, TSL-E407) | `es_Math_hypot`, `es_String_prototype_toLocaleLowerCase`, `es_String_prototype_toLocaleUpperCase`, `es_String_prototype_toUpperCase` | `call`/`libCall`/`extCall` via origin + registry; Array.isArray → typeTest; `Object.hasOwn` / `keys` / `values` of an `unknown` value narrowed to an object and `xs.includes(v)` over `unknown` values → the `:unknown` forms (T-P0-45); `Object.entries(o)` of a string-keyed plain object and `Object.fromEntries(xs)` of `[string, V]` pairs into one → `Object.entries:record` / `Object.fromEntries:record`, an empty `[]` argument of the latter typed from the call's result (T-P6-46, EL-COMP-015 §5), `Object.keys(o)`, `Object.values(o)` and `Object.hasOwn(o, k)` of such an object → `Object.keys:record` / `Object.values:record` / `Object.hasOwn:record`, the last where the program made the object and only reads it (T-P6-786); `Date.UTC(…)` over one to seven plain numbers → the `Date.UTC` form (an argument that may be `undefined` keeps the opaque external), `Date.now()` → the `Date.now` form (a read of the host clock, a fresh input of the run; TSL-E214 in a loop, a function value, an Effect computation or a module constant, EL-COMP-007 §10; T-P6-60), `Date.parse(s)` of a string → the `Date.parse` form (the Date Time String Format, a local date-time over the parametric zone, realm.8; T-P6-55; of any other argument TSL-E214); a `Date` receiver (realm.7, T-P6-52): `getTime()`/`valueOf()` → `Date.timeValue`, the UTC getters → `Date.getUTC`, `setTime`/`setUTC*` over plain numbers → `Date.setUTC` (on a fresh `new Date(…)` only: TSL-E313 elsewhere, EL-COMP-007 §4a), the local getters and `getTimezoneOffset` → `Date.getLocal` and the local setters over plain numbers → `Date.setLocal` (realm.8, T-P6-54: over the parametric zone, the setters under the same §4a rule), `getYear`/`setYear` or a string conversion → TSL-E214; `Math[k](a…)` with `k` a union of string literals naming `Math` functions whose rows admit the call → a `cond` match on `k` over those rows' `libCall`s, the fallback a TSL-S4 `cast` assumption (T-P6-58), every other computed `Math` member call → TSL-E213 |
| `NewExpression` | partial (TSL-E205, TSL-E213, TSL-E214, TSL-E310) | — | `libCall` of the ES `Map`/`Set` constructor row with its form: `new Map()` (`Map.new`), `new Map(m)` over a Map of the same types (`Map.new:copy`), `new Map(entries)` over an array of `[K, V]` tuples (`Map.new:entries`), `new Set()` (`Set.new`), `new Set(xs)` over an array (`Set.new:array`), `new Set(s)` over a Set (`Set.new:copy`); `new Date(t)` of a plain number (`Date.new:time`) and `new Date(d)` of a `Date` (`Date.new:copy`; realm.7, T-P6-52); `new Date(s)` of a string (`Date.new:parse`, the Date Time String Format of ECMA-262 §21.4.1.32, a local date-time over the parametric zone, realm.8; T-P6-55); `new Date()` (`Date.new:now`, a clock read under the rule of `Date.now()` above; T-P6-60), while `new Date(year, month, …)` and `new Date(v)` of a `string \| number` are TSL-E214 (the host time zone, no form); `new C(…)` of a class of the program calls its construction; any other constructor of the library, a generic class, or another argument (a string, an iterator, a non-array iterable, a mismatched element type) is TSL-E205 with the argument's kind (EL-COMP-015 §2, §3). The translator gives `new Map()` the Lean type of its result (`(TsLean.JsMap.empty : (TsLean.JsMap V))`), so it elaborates as a receiver and under the copy constructor. A Map keyed by, or a Set of, a string enum or a union of string literals is modelled (its keys or elements are strings; T-P6-186) |
| `TaggedTemplateExpression` | refused (TSL-E206) | — | tagged templates |
| `NoSubstitutionTemplateLiteral` | modelled | — | `lit` (string) |
| `ArrowFunction` | partial (TSL-E302) | — | `lambda` with captures, an expression body or a block body (statement body, own scope, `return` returns from the lambda); a write through a capture is TSL-E302, through the lambda's own parameter TSL-E230; generators refuse TSL-E251 outside registered block owners |
| `FunctionDeclaration` | partial (TSL-E230, TSL-E232) | — | module-level function declaration; the body lowers with the statement lowering. Declared with overload signatures it is one function, its implementation, at the signature the implementation writes itself (parameters with default values or binding patterns and an inferred result included, EL-COMP-005 §2; T-P6-85, T-P6-93); a set with an overload that signature does not account for, a generic set, one with a rest parameter, a type predicate or an assertion is TSL-E230 (EL-COMP-008) |
| `ClassDeclaration` | partial (TSL-E121, TSL-E122, TSL-E213, TSL-E230) | — | a record of its fields and one function for each method, getter and static method; a mutable, private or static field, a parameter property and a static block are TSL-E121, a generic class TSL-E122 and an abstract method TSL-E230; `extends` is accepted; a call of a method is refused, `this.m()`, `super.m()` and `x.m()` from outside of the class alike (TSL-E213), and only a static method can be called |
| `EnumDeclaration` | partial (TSL-E114, TSL-E213) | — | string enums lower to enum decls; a non-string enum is TSL-E114, and the read of a member (`E.a`) as a value TSL-E213 |
| `InterfaceDeclaration` | modelled | — | collected as a record decl; declared in a body it has no effect there, and a use has its type (T-P6-325) |
| `TypeAliasDeclaration` | modelled | — | no declaration of its own, in a module or in a body: each use has the type that the alias stands for |
| `TypeAssertionExpression` | modelled | — | `assumeCast` (cast assumption recorded) |
| `ParenthesizedExpression` | modelled | — | transparent; lowers the inner expression |
| `FunctionExpression` | modelled | — | as `ArrowFunction`; the generator that `Effect.gen` takes is its body |
| `DeleteExpression` | refused (TSL-E214) | — | outside the verified subset |
| `TypeOfExpression` | modelled | — | `typeTest` (typeof) |
| `VoidExpression` | refused (TSL-E203) | — | `void` |
| `AwaitExpression` | partial (TSL-E100, TSL-E406, TSL-E407) | — | a call of an async function of the program, where it is created; the `await` of a promise from elsewhere is TSL-E100, of one that the function held first TSL-E406, and of `Promise.resolve(n)` TSL-E407 |
| `PrefixUnaryExpression` | partial (TSL-E214, TSL-E215) | — | `-` → num neg, `!` → not; `+d` / `-d` of a `Date` read its time value (`Date.timeValue`, T-P6-52), `+s` / `-s` of a string is `Number(s)` and its negation, `+b` / `-b` of a boolean 0 or 1 and its negation (EL-COMP-006 §7), and `+n` is `n`; `++`/`--` desugar at statement level, and where their value is used they are TSL-E215; `~` is TSL-E214 |
| `PostfixUnaryExpression` | partial (TSL-E215) | — | `++`/`--` as a statement, a `for` update or an initializer desugar; as any other value TSL-E215 |
| `BinaryExpression` | partial (TSL-E101, TSL-E200, TSL-E201, TSL-E204, TSL-E212, TSL-E213, TSL-E214, TSL-E215, TSL-E219, TSL-E303, TSL-E314) | — | type-directed: numeric ops (a `Date` operand of a relational or an arithmetic operator other than `+` is its time value, `Date.timeValue`, T-P6-52), eq/ne, logic and/or/nullish, strConcat; loose equality E200 (except two operands of one primitive type, lowered as strict equality, T-P6-68, and `x == null` where the type of `x` has a nil, T-P6-766), `in` E201 (except `k in v` over the `unknown` carrier narrowed to an object: the `Reflect.has:unknown` form, T-P0-77, and `"f" in x` over records with no tag, the presence of a field that some members require and the others leave out, T-P6-178), `instanceof` E213 (except `x instanceof Date`, the ES-lib `Date` by origin, over a value typed `Date` or a union of primitive members and `Date`, with or without a record (T-P6-108), absent or not: the `typeTest` `instanceof`, realm.7, T-P6-57), comma E204, an operator over `bigint` operands E212, a bitwise operator E214, `+` with a record E219, an identity test of two records E303, an assignment that is used as a value E215, one into a place inside a value E314 |
| `ConditionalExpression` | modelled | — | `cond` |
| `YieldExpression` | partial (TSL-E213, TSL-E238, TSL-E252) | — | `yield*` of an Effect value inside an owned block (`Effect.gen`) is its bind; a bare `yield` there is TSL-E252; a generator function is TSL-E238, one that is called where it stands TSL-E213 |
| `ClassExpression` | refused (TSL-E205) | — | `new (class { … })()` is a constructor call outside the registry |
| `OmittedExpression` | refused (TSL-E214) | — | a hole of an array literal |
| `AsExpression` | partial (TSL-E101) | — | `assumeCast` with a recorded cast assumption; over an option cast to its payload (`xs[i] as number`, `m.get(k) as V`, `r as Rule` for `r: Rule \| undefined`) the value is the payload and `undefined` is a model failure, as for `x!` (CCR-EL-225); a tagged union cast to one of its arms (`s as Circle`, `(u as Circle).r` for `u: Shape \| undefined`) is the arm's projection, the arm record where the value is that variant and a model failure where it is another (CCR-EL-245); a union cast to one with fewer arms is the value where it is one of them, and a model failure where it is not; a value reached through `as unknown` is TSL-E101 |
| `NonNullExpression` | modelled | `es_Number_prototype_toString` | `assumeCast` with a recorded nonNull assumption; on a plain operand the value is the payload and `undefined` is a model failure (EL-COMP-008, `TSL-E512` conversion paragraph); inside an optional chain (`o?.a.find(f)!.toFixed()`) it is the same, for a receiver that is there; an absent receiver skips it (see the note below the table, CCR-EL-441) |
| `SyntheticExpression` | n/a | — | synthetic; never appears in user code |
| `SatisfiesExpression` | modelled | — | erased: satisfies only checks, never converts |
| `MetaProperty` | refused (TSL-E214) | — | `import.meta` and `new.target` |
| `ImportKeyword` | refused (TSL-E100) | — | `import(x)` of a text that is computed: its type is `any` |
| `TemplateSpan` | partial (TSL-E219) | — | strConcat part; an object part is TSL-E219 |
| `JsxExpression` | refused (TSL-E214) | — | JSX is outside the verified subset |
| `JsxElement` | refused (TSL-E214) | — | JSX is outside the verified subset |
| `JsxSelfClosingElement` | refused (TSL-E214) | — | JSX is outside the verified subset |
| `JsxAttribute` | refused (TSL-E214) | — | JSX is outside the verified subset |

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

| Construct | Status | Opaque | v0 mapping |
| --- | --- | --- | --- |
| `FunctionType` | modelled | — | `fn` type |
| `ConstructorType` | refused (TSL-E107) | — | constructor types |
| `ArrayType` | modelled | — | `array` |
| `TupleType` | partial (TSL-E115, TSL-E313, TSL-E500, TSL-E512) | — | `tuple`; rest/optional members refuse TSL-E115. **Deliberate limits** (EL-COMP-008 revision 1.34, `TSL-E500` and `TSL-E512`): a tuple is a product (a structure of two fields above 589,823 parts, EL-COMP-008, CCR-EL-833), not a list, so an array method or external called on a tuple receiver (`t.map(f)`, `t.filter(p)`, `t.flatMap(f)`) is refused `TSL-E500`, and a mutating one (`t.reverse()`, `t.sort()`) is refused `TSL-E313` by the front; a tuple flowing into an array type is refused `TSL-E512`. A tuple flowing into a tuple type of the same length and other member types is converted member by member (`[number, Circle]` into `[number, Shape]`, `[number, string]` into `[number, string \| undefined]`), and refused `TSL-E512` when a member has no conversion (CCR-EL-386) |
| `OptionalType` | refused (TSL-E115) | — | optional members of a tuple |
| `RestType` | refused (TSL-E115) | — | rest members in tuples |
| `UnionType` | partial (TSL-E103, TSL-E123, TSL-E303) | — | string-literal unions → enum; one-sided undefined/null → option; both null and undefined with another member → the option whose `none` is `both` (T-P6-56), an optional field that also admits null too (T-P6-766); a nil beneath the option's nils → TSL-E123; discriminated unions; primitive members and the ES-lib `Date` (`string \| Date`) → a `typeofUnion` with a `Date` member (T-P6-57, EL-COMP-005 §3); one record beside primitive members, a `Date` or both (`string \| Options`) → a `typeofUnion` with a record member (T-P6-108), string and number literals included (T-P6-109); string literals beside `string & {}` → `str`; otherwise TSL-E103 |
| `IntersectionType` | partial (TSL-E108) | — | object merges → record, where a field that the members type differently has the narrowest type, and is optional or holds `undefined` only where every member allows it, whatever their order, or where the checker reads it as `undefined` (under `exactOptionalPropertyTypes` it does so in some orders though a member allows none, and the field has the type of its read); where no member has the narrowest type, TSL-E108 (T-P6-438, T-P6-492); a brand on `string` (T-P6-71) and `string & {}` (T-P6-109) → `str`; other non-object members refuse TSL-E108 |
| `ConditionalType` | partial (TSL-E105, TSL-E122) | — | the type that the checker resolves it to; one over an open type parameter is TSL-E122, inside the type of a parameter TSL-E105 |
| `InferType` | modelled | — | the type that the checker resolves it to |
| `ParenthesizedType` | modelled | — | transparent |
| `ThisType` | partial (TSL-E109) | — | in a field of an interface, the interface; the result of a method that a value holds is TSL-E109 |
| `IndexedAccessType` | modelled | — | the type that the checker resolves it to |
| `MappedType` | partial (TSL-E106) | — | the type that the checker resolves it to, `Partial` included; one over an open type parameter is TSL-E106 |
| `LiteralType` | modelled | — | `lit` |
| `UnknownKeyword` | partial (TSL-E101) | — | the carrier `opaque` `lib` `unknown` (Lean `TsLean.Unknown`, T-P0-45): admitted where every use inspects it (`typeof`, `Array.isArray`, `=== null` / `=== undefined`, `Object.hasOwn` / `keys` / `values`, `k in v` (T-P0-77), a read at the narrowed kind, `includes`) or passes it through (T-P0-46): a field typed `unknown` of a plain record of the program, required or optional (`Option TsLean.Unknown`), and a value of a passthrough shape (the carrier, a list, an option, a tuple, a callback, such a record or a union of them, a string-keyed map of them) bound, passed, returned, built by a record literal or a spread and read field by field; a holder record (T-P0-79) is kept in a local list and taken out of it (EL-COMP-008 `TSL-E101`); the read of an optional `unknown` field, a field typed `unknown` of the ES library, of a mapped type, of a generic instance or of a class, a set, a library type or a module constant holding it, a read or update of a map of it, an array literal of bare `unknown` values, a caught value and every other use are TSL-E101; `Object.entries` / `Object.fromEntries` of a `Record<string, unknown>`, `Array#map` / `Array#filter` over passthrough shapes, a tuple literal storing an `unknown` value (a `Record<string, unknown>` widened to the carrier) and `Object.fromEntries([])` in an `unknown` slot are passthroughs (T-P6-74) |
| `TemplateLiteralType` | modelled | — | `str` (T-P0-74): every value is a string primitive and the type is erased at runtime, so the pattern is a refinement the model drops, at every position; a union of it with another string-kind member is TSL-E103; a string-mapped type (`Uppercase<string>`) is TSL-E110 |
| `TypeReference` | partial (TSL-E110, TSL-E113, TSL-E118) | — | the declaration, or the ES library type: arrays, maps and sets (with keys that are strings or numbers, TSL-E113 otherwise), records and `Partial`, `Readonly`, `Pick`, `Omit`; a string-mapped type is TSL-E110, a `WeakMap` or a type that recurses through its own alias only TSL-E118 |
| `IndexSignature` | partial (TSL-E104) | — | a `string` key → the string-keyed map; a `number` key is TSL-E104 |
| `TypeParameter` | partial (TSL-E122) | — | one instance for each use at concrete types (monomorphization); a function that no use instantiates is TSL-E122 |
| `TypePredicate` | modelled | — | a boolean result; what it claims is an assumption |
| `TypeQuery` | modelled | — | the type that the checker resolves it to |
| `TypeOperator` | modelled | — | `keyof` and `readonly`: the type that the checker resolves it to |
| `ObjectKeyword` | modelled | — | as a carrier that is only passed on |
| `AnyKeyword` | refused (TSL-E100) | — | an `any` has no type to verify |
| `NeverKeyword` | refused (TSL-E116) | — | as the type of a result |
| `SymbolKeyword` | refused (TSL-E102) | — | symbols, and records keyed by them |
| `ImportType` | modelled | — | the declaration that it names |
| `JSDocAllType` | n/a | — | JSDoc syntax only |
| `JSDocNullableType` | n/a | — | JSDoc syntax only |
| `JSDocNonNullableType` | n/a | — | JSDoc syntax only |
| `JSDocOptionalType` | n/a | — | JSDoc syntax only |
| `JSDocVariadicType` | n/a | — | JSDoc syntax only |

## Module-level statements (EL-COMP-005 §2.1)

At the top level of a module a statement is either a declaration or code that
runs when the module loads. The rows above describe statements inside a
function body; at module level every statement kind that is not listed here —
an expression statement, `if`, a loop, a block, `try`, `switch`, `throw`, a
labeled statement — is refused `TSL-E242` (the model does not run it), and what
its code can write is refused `TSL-E244`. A declaration under `declare` (or in
`declare module "m"` / `declare global`) is ambient: a value it declares is
refused `TSL-E243`, its types stay types.

| Construct | Status | Opaque | v0 lowering |
| --- | --- | --- | --- |
| `ImportDeclaration` | partial (TSL-E213) | — | bindings resolved by symbol; no code of its own; a member of a namespace import, or an anonymous default that is no function declaration, used as a value is TSL-E213 |
| `ImportEqualsDeclaration` | modelled | — | an alias; no code of its own |
| `ExportDeclaration` | modelled | — | a re-export outcome |
| `ExportAssignment` | partial (TSL-E242) | — | `export default name` re-exports; any other expression is refused TSL-E242 |
| `ModuleDeclaration` | partial (TSL-E213, TSL-E242) | — | a namespace of types only (or an ambient one) declares types; one with values runs its body at load: TSL-E242, and the use of such a value is TSL-E213 |
| `ClassStaticBlockDeclaration` | refused (TSL-E121) | — | the class is refused TSL-E121; the block is unmodelled code (TSL-E244 on what it writes) |
| `Decorator` | refused (TSL-E242) | — | runs at load and may replace the class or member: the class is refused TSL-E242 |

## Refused for good (T-P6-329)

`eval` (`TSL-E209`), `new Proxy` (`TSL-E310`), `new WeakRef` (`TSL-E205`), `with`
(`TSL-E234`, after the checker's own `TSL-E001`) and `import(x)` of a computed text
(`TSL-E100`) are not modelled later either: they run code that is not in the
program, or show what the model has no notion of. The refusal is that of the
declaration that has one. The other declarations of its file and those that use
them stay accepted. A refused function is still code that can write: what holds
module state that it can reach is refused too (`TSL-E244`, `TSL-E249`), as beside
any other refused function. A method of a class counts as such state.

**A class beside a `Proxy`** (T-P6-631). The traps of a proxy decide which members it shows, so it can show the built-in Function,
which makes code out of a text, and such code can write any class. A class of the program stays accepted beside one only where the source
excludes that: `new Proxy(target, { … })` with the handler written in place, each trap a function written there under its name, and

- only the traps `get`, `set`, `has`, `deleteProperty`, `apply` and `construct`: `ownKeys` and `getOwnPropertyDescriptor` decide which members
  there are, and the other five are left out with them;
- no `this` and no `super` in a trap: they are the handler, which could get more traps.

A target or a trap that names the class, an instance or the namespace object of its module, and a trap that makes code, refuse the class as they do in
any other function, and so does the class given to a trap by a call or a read. `Reflect.get(t, k, receiver)` in a trap refuses every class,
as it does without a proxy. So does everything else that has to do with `Proxy`: a handler in a variable or with a spread, `Proxy.revocable`,
`Proxy` under another name.

`new WeakRef` leaves the classes alone: it gives its target back and runs nothing. `import(x)` of a computed text and `eval` cannot be
narrowed: they run code that nobody has read.

## Coverage test

`packages/front/test/construct-coverage.test.ts` holds the table against what the
pipeline does. It extracts and translates the samples and compares the outcome of
each with its comment, and the status and the *Opaque* column of each row with the
outcomes of its samples: a row that is changed by hand turns it red, and so does a
change of the front end or the translator that moves one of them. Every
SyntaxKind name in the table must exist, every statement and expression kind that
the lowering dispatches on must have a row and a sample, and every `TSL-E` code
named in the sources a program that is refused with it, or a reason in
`packages/front/test/support/refusal-projects.ts` why there is none. New
constructs land here in the same change that models or refuses them.
`node scripts/run-check.mjs --step 73-construct-coverage` runs it alone.

`docs/unsupported-features.md` is written from the same samples by
`scripts/gen-unsupported-features.mjs`, and the test compares it.
