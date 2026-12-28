# EL-COMP-005 — TypeScript Intermediate Representation v0 (`tsir/0`)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-005 |
> | Revision | 1.52 |
> | Effective Date | 2026-09-26 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.52 (2026-12-28): CCR-EL-482 — T-P6-455 (soundness; TSL-S2; ADR-EL-005): in §2.1 a name is known by what the source writes and never by its type; any other can be every name, `__proto__` and `constructor` too, in a read, a pattern and `Reflect.get`. `h[k][c].make = two` replaced a method of a class whose reads stayed proven. No change of the format |
> | Change History | 1.51 (2026-12-28): CCR-EL-483 — T-P6-457 (TSL-S2, TSL-C3) lists in §2.1 the forms in which `Object`, `Reflect` and the global object do nothing, and takes every other appearance of them for any code; before, the dangerous forms were listed, and each review found another one. A local name whose one value is a member of `Object` or `Reflect` (`const { keys } = Object`) is that built-in, so a constant handed to it is accepted again. No change of the format |
> | Change History | 1.50 (2026-12-28): CCR-EL-476 — T-P6-449 (soundness; TSL-S2): in §2.1 a pattern that takes a member uses it as a value, in an assignment too. `({ assign: p } = Object); p(K, { x: 2 })` changed `K`, and the read of `K` stayed proven at the value of its initializer; so did a member read under any string, `a[k]`, that is stored and called with another `this`, and one read by its name (`Reflect.get`, a descriptor). |
> | Change History | 1.49 (2026-12-28): CCR-EL-440 — T-P6-321 (TSL-C3, TSL-S2; ADR-EL-001, ADR-EL-005) says in §2.1 what each write can change, so that state is refused `TSL-E244` only where a write can change it: a member of a built-in container changes values of that container, the assignment of a name that name, `this.n = 1` an instance. A member is judged by its declaration, not by its name. New: state that such code hands on, to a function it is given, to a place other code reads or to a client, is refused where some such code writes (it was missed); a class is handed on by its own object only. No change of the format |
> | Change History | 1.48 (2026-12-27): CCR-EL-474 — T-P6-442 (soundness; TSL-S2) says in §2 what the key of an instance is: two lists of type arguments have one key only if they are one list. `Record<string, V>` and `Map<string, V>` had one, so two calls of a generic shared the body of one of them. No change of the format |
> | Change History | 1.47 (2026-12-27): CCR-EL-435 — T-P6-262 (TSL-S2; ADR-EL-001) corrects in §4 what a `void` is: any value, not `undefined`, so `void \| undefined` is `void`. No change of the format |
> | Change History | 1.46 (2026-12-27): CCR-EL-425 — T-P6-279 (TSL-C3, TSL-S2; ADR-EL-024; EL-COMP-018 revision 1.17), `tsir/0.20`: a `record` says in `constants` each property that every value of its type has with one string or boolean and that the record leaves out (§3, §8.1, §8.2) |
> | Change History | 1.45 (2026-12-26): CCR-EL-406 — T-P6-277 (TSL-S3; ADR-EL-014; EL-COMP-009 revision 1.37), `tsir/0.19`: an optional field of a `record` carries `admitsUndefined: true` when the key may be there and hold `undefined` (§3, §8.1, §8.2) |
> | Change History | 1.44 (2026-12-25): CCR-EL-399 — T-P6-240 (TSL-C3; D-02; EL-COMP-011 revision 1.17) gives an argument of a port operation (`libCall pkg:effect/Context#Service.op`) a `parameter` site in §6.1: the parameter of the operation, whose type is that of the call's receiver. No change of the format |
> | Change History | 1.43 (2026-12-25): CCR-EL-392 — T-P6-194 (TSL-C3) states in §3 that the `members` of an `enum` are values, for a TypeScript string enum too. No change of the format |
> | Change History | 1.42 (2026-12-25): CCR-EL-387 — T-P6-160 (TSL-C3; ADR-EL-001; EL-COMP-018 revision 1.9, EL-COMP-007 revision 1.42 §6) gives `exact` of a `record` declaration its meaning in §3: `false` for the one record that records with no tag map to. No format change: the field was there and always `true`. |
> | Change History | 1.41 (2026-12-25): CCR-EL-384 — T-P6-155 (TSL-C3; ADR-EL-001) states in §4 what `void` beside `undefined` is: the type `undef`, never an option of `void`. No change of the format |
> | Change History | 1.40 (2026-12-24): CCR-EL-376 — T-P6-108 (TSL-C3; ADR-EL-001; EL-COMP-007 revision 1.38 §6), `tsir/0.18`: one member of a `typeofUnion` may be a record (§3), last, alone or after the `Date`, and §6 states what each test answers for it and what the answer relies on |
> | Change History | 1.39 (2026-12-23): CCR-EL-375 — T-P6-98 (TSL-C3; ADR-EL-001) states in §2 when two types of an overload set are the same: by the checker's identity, and a function type literal by what it states. No change of the format |
> | Change History | 1.38 (2026-12-23): CCR-EL-369 — T-P6-93 (TSL-C3; ADR-EL-001) states in §2 the rule for a function declared with overload signatures (T-P6-85) and where its types come from: the signature its implementation writes, so a defaulted or destructuring parameter and an inferred result are what they are in any other function. No change of the format |
> | Change History | 1.37 (2026-12-23): CCR-EL-365 — T-P6-87 (TSL-C3) narrows the taint of §2.1, module initialization, once more: a `const` bound to a regular-expression literal without `g` and `y` is not state for a writing reach that can only match with it or read a primitive out of it. A match writes `lastIndex` only under those flags (ECMA-262 §22.2.7.2), so what can change a later match is a write to the expression itself (an own `exec`, `flags` or `[Symbol.match]`, `compile`, a `lastIndex` whose conversion throws), and that code has an escaping use. The new uses that are none: the receiver of a called `test` / `exec`, and the first argument of a built-in member of a primitive string (`match`, `matchAll`, `search`, `replace`, `replaceAll`, `split`). Found on tempo@e80e7f2: `iso8601Match` was refused `TSL-E244` because the refused `add` reaches it through `addDay` and `date`, and `addDay` calls `setDate`. No code, node or version is added. |
> | Change History | 1.36 (2026-12-22): CCR-EL-360 — T-P6-57 (D-17; TSL-C3; ADR-EL-005; EL-COMP-008 revision 1.97, EL-COMP-009 revision 1.29) lets the member of tag `object` of a `typeofUnion` be the ES-lib `Date` and adds the `typeTest` operation `instanceof`; the spelling moves to `tsir/0.17` (§3, §6, §8.1, §8.2). A union of primitive members and a `Date` (`string \| Date`, tempo's `DateInput`), which the front end refused `TSL-E103`, is a `typeofUnion` whose last member is the `opaque` type of origin `es/Date`. `x instanceof Date` lowers to `typeTest` with `op: "instanceof"`, `value: "Date"`, and relies on realm assumption 7 (EL-COMP-007 §10): each test carries a located `a:realm.7.<name>.<n>`. The decoder refuses both in a document declaring `tsir/0.16` or older. The goldens differ from their `tsir/0.16` form only by the manifest's `schemaVersion`. |
> | Change History | 1.35 (2026-12-19): CCR-EL-347 — T-P6-22 (TSL-C3; ADR-EL-001, ADR-EL-009; EL-COMP-009 revision 1.26) lets a `typeofUnion` hold one array member and moves the spelling to `tsir/0.16` (§3, §8.1, §8.2). A union of a string and arrays of strings (`string \| string[]`, the compare-versions `string \| string[] \| RegExpMatchArray`), which the front end refused `TSL-E103`, is a `typeofUnion` whose last member is an `array` whose element is of tag `string` (or the `undefined` option of one: the match array), of `typeof` tag `object`; `string[]` and the match array are ONE member (`Array.isArray` cannot tell them apart at run time), the match array's `(string \| undefined)[]`. No key, node or kind is added; the decoder refuses such a member in a document declaring `tsir/0.15` or older. The reads both kinds have (`x.length`, `x[i]`) are lowered with existing nodes, a `cond` over `typeTest typeof "string"` whose arms read the variable at each member's type. The goldens differ from their `tsir/0.15` form only by the manifest's `schemaVersion`. |
> | Change History | 1.34 (2026-12-18): CCR-EL-346 — T-P6-56 (TSL-C3, TSL-S3; ADR-EL-001, ADR-EL-004; EL-COMP-009 revision 1.25, EL-COMP-008 revision 1.95) makes the front end write the option of both nils and moves the spelling to `tsir/0.15` (§3, §8.1, §8.2). `T \| null \| undefined` (an optional parameter `x?: T \| null`, a written `T \| null \| undefined`, a defaulted `x: T \| null = d` at the call) maps to `{ k: "option", some: T, none: "both" }`, which the front end refused before (`TSL-E123`, CCR-EL-148): the translator carries it as `TsLean.Nilable T` (`undef`, `null`, `val`), so `x === null` and `x === undefined` stay distinct, truthiness and `??` treat both nils as absent, and a read the checker narrowed away one nil is a narrowing of the carrier; the value codec has the form `nilable` (EL-COMP-009 §1). No key, node or kind is added: `both` was schema-valid in every version and reads in every version; the bump makes a `tsir/0.14` consumer, whose translator refused to emit it, refuse a document that may carry it by its version. A defaulted parameter of that type binds `x' === undefined ? d : x'` at `T \| null` (only `undefined` selects a default). Still `TSL-E123`: an optional field that also admits `null`, and a nil beneath the option's nils (an instantiated type parameter, `void`). The goldens differ from their `tsir/0.14` form only by the manifest's `schemaVersion` (no corpus module has such a type). |
> | Change History | 1.33 (2026-12-18): CCR-EL-343 — T-P5-22 (ADR-EL-016, ADR-EL-014; EL-COMP-009 revision 1.24, EL-COMP-011 revision 1.14, EL-COMP-013 revision 1.17) states the golden manifest's optional `schemaDomains` key, which T-P5-12 added without a spec change (§8.2): one row `{decl, param, paramName, schema: {module, name, exported}, span}` per parameter of an extracted function declared with an Effect schema's decoded type, sorted by declaration then parameter, decoded strictly. It is a manifest key, not a TSIR shape: no node, key or kind of a module document changes and the spelling stays `tsir/0.14`. |
> | Change History | 1.32 (2026-12-17): CCR-EL-328 — T-P2-158 (TSL-S2, TSL-C3; ADR-EL-001, ADR-EL-014; EL-COMP-008 revision 1.89) marks the `map` type of a string-keyed plain object and moves the spelling to `tsir/0.14` (§3, §8.1, §8.2). Found by T-P2-143: `Record<string, V>` (and an index signature `{ [k: string]: V }`) and `Map<string, V>` both mapped to `{ k: "map", key, value }`, and nothing downstream could tell a plain object from an ES `Map`, so DRT handed a `Record` parameter a JS `Map` and every property read of the plain object was refused (`TSL-E214`). The `map` type gains an optional `plain: true` (absent: an ES `Map`), written by the front end for `Record<K, V>` and a string index signature; its key is a string (`str` or a string literal) in every version. The value codec decodes a plain `map` to a plain object (each key an own data property, `__proto__` included) and encodes one by its own enumerable string keys in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1), refusing entries in any other order; `m[k]`, `m.k`, `m?.[k]`, `m?.k` are modelled own-property reads (`TsLean.JsMap.ownGetM`: a key the object does not own that `Object.prototype` defines is a model failure). Refused on a `tsir/0.13` (or older) document; a `tsir/0.13` document reads losslessly (its maps carry no marker and read as ES `Map`s, as every `tsir/0.13` consumer read them). The goldens differ from their `tsir/0.13` form by the marker on the `Record`-typed parameters and fields of two corpus modules (and the anonymous record named by such a field's shape) and the manifest's `schemaVersion`. |
> | Change History | 1.31 (2026-12-13): CCR-EL-306 — T-P6-20 (TSL-C3; ADR-EL-001, ADR-EL-004, ADR-EL-009; EL-COMP-012 revision 1.8, EL-COMP-008 revision 1.76) adds the relational comparison node `rel` and moves the spelling to `tsir/0.13` (§6, §8.1, §8.2). The front end refused `<`, `<=`, `>`, `>=` on any pair of operands that were not both numbers (`TSL-E212`), so comparing two strings (a sort key, a version segment) and the compare-versions `compareStrings` shape over `string | number` operands could not be extracted. `rel` (`op` one of `lt`, `le`, `gt`, `ge`; operands `l`, `r`) holds two strings, compared by UTF-16 code units, or a string, a number and a union of string and number members (§3 `typeofUnion`), compared by ECMA-262 IsLessThan (two strings by code units, otherwise ToNumeric of both, StringToNumber for a string, then the number order; NaN makes every comparison false). Two numbers keep the `num` comparison: a `rel` whose operands are both numbers is refused in every version. Refused on a `tsir/0.12` (or older) document; a `tsir/0.12` document reads losslessly (it carries no `rel`). The goldens differ from their `tsir/0.12` form only by the manifest's `schemaVersion` (no corpus function compares strings). |
> | Change History | 1.30 (2026-12-12): CCR-EL-300 — T-P4-18 (TSL-S3, ADR-EL-014) marks a plain default-exported function and moves the spelling to `tsir/0.12` (§2, §8.1, §8.2). Found by T-P4-17: the front end marks `export default function f(..)` `exported` with the name `f`, the oracle entry's export name was then `f`, and the module exports only `default`, so every DRT case of such a function would be a harness failure (`export "f" is not a function`); T-P4-17 fixed it for instances only (`instanceOf.default`). `TsirFunction` gains an optional `defaultExport: true`, written by the front end on a plain function whose statement is `export default function`; `exported` is unchanged (ownership reads it as "unknown callers"). Refused on a `tsir/0.11` (or older) document; in every version only on an `exported` function that is not an instance (an instance's mark is `instanceOf.default`). A `tsir/0.11` document reads losslessly (no function in it carries the mark). The goldens differ from their `tsir/0.11` form only by the manifest's `schemaVersion` (no corpus function is default-exported); EL-COMP-009 revision 1.17 states what Node calls. |
> | Change History | 1.29 (2026-12-12): CCR-EL-297 — T-P4-17 (TSL-S3, ADR-EL-014) links a monomorphized instance to its generic and moves the spelling to `tsir/0.11` (§2, §8.1, §8.2). An instance `f__<key>` (T-P0-19) had no link to the generic `f` it was lowered from: the module exports `f`, never `f__<key>`, so DRT and the oracle test looked up an export named after the instance and every case was a harness failure (`export "permissionKey__str_str" is not a function`, measured on the T-P0-74 branch, the first corpus function that is an instance), and the source-map round trip looked for `f__<key>` in a span that is `f`'s node. The name cannot be split at `__` (a plain function may be named `a__b`), and `exported` must stay the generic statement's (ownership reads it as "unknown callers"). `TsirFunction` gains an optional `instanceOf: { name, default? }`, written by the front end on every instance: the generic's source name and, for a default-exported generic, `default: true`. Refused on a `tsir/0.10` (or older) document; in every version the name is an identifier and the instance is named `<name>__<key>`. A `tsir/0.10` document reads losslessly (no function in it carries a link). The goldens differ from their `tsir/0.10` form only by the manifest's `schemaVersion`; EL-COMP-009 revision 1.16 and EL-COMP-004 revision 1.5 state the consumers. |
> | Change History | 1.28 (2026-12-11): CCR-EL-293 — T-P0-27 gives every type declaration a source span and moves the spelling to `tsir/0.10` (§2, §3, §8.1, §8.2). TSIR type declarations carried none, so a Lean declaration made from a type the type mapper synthesizes (an inline object type, a string-literal union, a variant record, a generic instantiation: 86 of the corpus's 155 types) could not be traced to TypeScript (the EL-COMP-004 source maps reported them `ts: null`), and the named ones were located only through the golden manifest's statement spans. Each `TsirTypeDecl` kind gains an optional `span`: a named type's top-level statement (an interface, enum or class declaration, or the alias of a named union), and for a synthesized type the earliest site in source order at which the front end maps a type to it (the smaller start, then the smaller end), a site where it re-uses the registered declaration included, so the order the mapper meets its sites in never decides it; the site is the node being mapped there, a type node for a written type and otherwise the node whose type is mapped (a name, an expression, a statement); its file is the declaring module's. Optional, not required, because a span is a location and never part of a declaration's meaning (two declarations that differ by their spans alone are one type), a `tsir/0.9` document has none, and hand-built declarations (translator, DRT and SMT tests) need none; the front end writes it on every declaration it emits, and the corpus source-map gate requires it on every type. A consumer of `tsir/0.9` refuses the key (strict decode); a `tsir/0.9` (or older) document reads losslessly, and the decoder refuses a span on a document that declares `tsir/0.9` or older, a span outside the declaring module's file and an empty one in every version. The goldens differ from their `tsir/0.9` form by the spans and the manifest's `schemaVersion`. |
> | Change History | 1.27 (2026-12-11): CCR-EL-288 — T-P0-62 (TSL-C1) states in §6 how `a ** b` lowers: it has no numeric operation and is the `Math.pow` libCall (`model: lib:es/Math#pow`, `form: Math.pow`, no receiver, the operands as the two arguments), the very node `Math.pow(a, b)` lowers to, so both run `JsNum.pow` (EL-COMP-006 §3) and the SMT encoder reports both as an unsupported library call. Operands that are not both numbers (BigInt exponentiation) are refused `TSL-E212`. It lowered to `floorDiv` until T-P0-52 (`2 ** 3` was 0) and was refused `TSL-E214` since. No key, node or kind is added, so the spelling is unchanged (§8). |
> | Change History | 1.26 (2026-12-03): CCR-EL-285 — T-P3-17 (spec EL-COMP-007 §9 R-External) adds the external contract and moves the spelling to `tsir/0.9` (§2, §8.1, §8.2). `TsirExternal` gains an optional `contract`: `modifies`, the argument places the external may write during the call, and `captures`, the places whose value it may retain beyond it; a place is `"receiver"` (the value a member call is called on) or the zero-based index of a positional argument (a rest list is one argument). Each list is in place order (`"receiver"` first, then ascending indices) without repeats, so a contract has one spelling; absent means uncontracted (every place may be written and retained). The front end copies it from the external's library registry entry (`LibraryModelEntry.contract`, an `opaque` entry that is no ES built-in), never from a declaration file (`readonly` is no contract, EL-COMP-007 §2). A consumer of `tsir/0.8` refuses the key (strict decode); a `tsir/0.8` (or older) document reads losslessly (no external in it carries one, and every external was judged uncontracted), and the decoder refuses a contract on a document that declares `tsir/0.8` or older and a contract out of its spelling in every version. The goldens differ from their `tsir/0.8` form only by the manifest's `schemaVersion` (no corpus external has a registry contract). |
> | Change History | 1.25 (2026-12-02): CCR-EL-277 — T-P6-14 (P6 generality census gap #5, TSL-C3; ADR-EL-001) admits boolean variant tags and moves the spelling to `tsir/0.8` (§1, §3, §8.1, §8.2). The front end chose a union's discriminant among three fixed property names (`_tag`, `kind`, `type`) and string literals only, and refused every other union `TSL-E103` (33 generality census declarations: zod's `code`-, `status`- and `success`-discriminated unions, tempo's); it now chooses, as TypeScript's narrowing does, any property every member declares with a unit literal type (a string or a boolean literal), distinct per member (EL-COMP-018), so a union's `tagField` may be any property name and its variants' `tag` a string or, from `tsir/0.8`, a boolean (`success: true \| false`). In every version the tags of one union are pairwise distinct and all strings or all booleans (a document that breaks it is refused); a `tsir/0.7` (or older) document with a boolean tag is refused, and reads losslessly otherwise. A variant's name (`variantName`: the tag as a string, `"true"`) names its tsl-value/0 `{variant}` (EL-COMP-009) and its Lean constructor. Unions already discriminated by `_tag`, `kind` or `type` keep their form: the goldens differ from their `tsir/0.7` form only by the manifest's `schemaVersion`. |
> | Change History | 1.24 (2026-12-02): CCR-EL-276 — T-P6-08 (P6 generality census gap #8, TSL-C3) adds the declaration kind `typeofUnion` and moves the spelling to `tsir/0.7` (§1, §3, §8.1, §8.2). A union whose members are of distinct primitive kinds (`string \| number`, `string \| boolean`, `number \| bigint`, a literal or a string enum standing for its kind) needs no tag property: `typeof` discriminates it at run time. The front end refused it `TSL-E103` (17 census declarations: zod's issue `path: (string \| number)[]` field, compare-versions' `forceType`); it now writes `{k: "typeofUnion", id, name, members}`, at least two members, each with one `typeof` tag (`string`, `number`, `bigint`, `boolean`), the tags distinct and in that order. A union that also holds `null` or `undefined` keeps the option rules (`TSL-E123` when it holds both), and a union of string literals stays an `enum`. The decoder refuses the kind in a `tsir/0.6` (or older) document and refuses an ill-formed one in every version; a `tsir/0.6` document reads losslessly (it has no such declaration). The declaration graph has an edge from the union to each enum member. The goldens differ from their `tsir/0.6` form only by the manifest's `schemaVersion` (no corpus module has such a union). EL-COMP-009 revision 1.13 states its value encoding. |
> | Change History | 1.23 (2026-12-01): CCR-EL-261 — T-P0-69 narrows the taint of §2.1, module initialization: a writing reach taints a lookup table only when some code of the reach can hand it to a write. A `const` whose initializer is an object literal of data properties, none of which can hold a function, is new (no other code holds it) and runs no code with itself as `this`; when every use of it in the reach reads a primitive out of it (a property or element read that is no write target, `in`, `typeof`, or an argument of a call of a lib global or package export named directly, or of a lib or package member of a lib global or of a module namespace object (never a method looked up on another receiver, a package export object included, which user code may assign, implement or override), that is no mutator, whose other arguments are all primitives (a function, or an object holding a method at any depth, could be called with the table) and which returns a primitive or an array of primitives), no write of that code can change it. Found by the T-P2-56 review on qadi core: `Record<Tag, true>` tables read only through `Record.keys`/`Object.hasOwn`/`T[k]` were refused `TSL-E244` because a refused Effect initializer that read them wrote a cache entry or called a package method named `set`; qadi core extracts 46 → 51 declarations. A reach that builds code at run time still taints every declaration. |
> | Change History | 1.22 (2026-10-12): CCR-EL-239 — T-CHK-25 (C09.24; D-09) models a rest parameter and moves the spelling to `tsir/0.6` (§2, §3, §8.1, §8.2). A parameter of a function or lambda, and the parameter list of a `fn` type, may carry `rest: true` on the LAST entry only (never `false`: absent means not rest). A rest parameter is an ordinary LIST parameter (`array` typed): a call of a rest signature carries ONE `array` argument in the rest position, packed by the front end (`sum(1, 2, 3)` is `[1, 2, 3]`, `sum()` is `[]`, `sum(...ys)` is `[...ys]`, `sum(1, ...ys)` is `[1, ...ys]`; an omitted optional parameter before the list is the `undefined` constant). A consumer of `tsir/0.5` refuses the new key (strict decode), so it never reads a rest function as taking a single list at every call (C09.20). A `tsir/0.5` (or older) document reads losslessly (no parameter is rest in it: the front refused every rest signature `TSL-E230` until 0.6). The flow rules of §6.1 compare function types positionally up to the rest list and structurally past it: a rest value landing in a fixed-arity slot (or the reverse) is adapted by the translator at the site (EL-COMP-008), never passed as it is. The goldens differ from their `tsir/0.5` form only by the manifest's `schemaVersion`. |
> | Change History | 1.21 (2026-10-11): CCR-EL-230 — T-OUT-16 (C10.13; D-05, D-11) adds `TsirFunction.hoisted` and moves the spelling to `tsir/0.5` (§2, §8.1, §8.2). A `function` declaration is hoisted in JavaScript (it exists from the start of the module, so a module constant above it may call it), while an arrow or function-expression `const` is in its temporal dead zone until its own place; both are `functions` with a span, and the translator sees only the TSIR, so it could not tell them apart and refused a constant that reaches ANY function declared below it (`refused/HOISTED`, T-OUT-15). The front-end now writes `hoisted: true` on a function it lowers from a `function` declaration (every monomorphic instance of a generic one included) and never on an arrow or function-expression `const`. The key is `true` or absent (`hoisted: false` is refused by the schema in every version), and a document of `tsir/0.4` or older that carries it is refused; a `tsir/0.4` (or older) document reads losslessly under `tsir/0.5` and decodes with no `hoisted`, that is, with no function hoisted, which keeps the conservative refusal of a constant that reaches a function declared below it. The goldens differ from their `tsir/0.4` form only by the manifest's `schemaVersion` (the corpus declares no `function` declaration); EL-COMP-008 revision 1.45 states the translator's rule. |
> | Change History | 1.20 (2026-10-11): CCR-EL-235 — T-P3-13 gives a declared exact boundary (`//@ exact <param>`, EL-COMP-007 §6) its own assumption kind, `exact`, and moves the spelling to `tsir/0.4` (§7, §8.1, §8.2). Until now the boundary `a:exact.<fn>.<param>` was recorded with the kind `cast` (CCR-EL-162, which left a dedicated kind as a version step): a consumer that groups assumptions by kind listed it among the `as` casts, though it is a caller obligation about an argument and not a cast in the source. The kind is a node that never occurs in an older document, so it is an additive minor step: a `tsir/0.3` (or older) document reads losslessly under `tsir/0.4` (its boundaries are `cast` assumptions and stay so; no `tsir/0.3` producer wrote `exact`), and the decoder refuses `exact` in a document that declares an older spelling. No other key, node or kind changes; the corpus goldens differ only by the manifest `schemaVersion` (no corpus module carries `//@ exact`). `exact` here is unrelated to the solver-exactness flag `QueryEvidence.exact` that T-CLAIM-07 deleted (EL-COMP-013 §7). |
> | Change History | 1.19 (2026-10-10): CCR-EL-231 — T-CHK-16 (C09.14, C09.22) completes the `place` and `element` rows of §6.1 for the positions a type-valid program never reaches. An index place into a heterogeneous tuple whose index is not a literal inside the tuple (hand-built TSIR; the front refuses a non-literal tuple index, T-CHK-06) lands at the opaque type, like every other position of no known type, instead of `ts-lean internal error`; an item of an array literal whose type is no array (an ill-typed library argument such as `Number.parseFloat([["a", 1]])`, which the loader reports as `TSL-E001` and the type-valid pipeline refuses before any pass) or past the end of its tuple type has no element site. No key, node or kind changes. |
> | Change History | 1.18 (2026-10-10): CCR-EL-229 — T-FLOW-18 (C01.14; D-02) states in §6.1 where the value an `Effect.gen` block returns lands: the **Context** paragraph gives a `genBlock` whose enclosing result is the Effect type `Effect<A, E, R>` the result `A`, so `return xs` inside `Effect.gen<never, Len>(function* () { return xs })` (or a generator with a declared return type) is a `result` site at the declared `Len` and R-Exact refuses the array landing at the record (TSL-E305) instead of passing it unseen. Before, a `return` in a block was enumerated against the lambda's result, the `Effect` type, which no relation can take apart, so the author-declared success type was checked by neither the library relation nor exactness. No key, node or kind changes, so the spelling is unchanged (§8). |
> | Change History | 1.17 (2026-10-06): CCR-EL-204 — T-BLT-19 (C03.6; D-03) removes the text that the `tsir/0.3` step (CCR-EL-203) and the deletion of the translator's `loadProgram` and generated-file header guard (CCR-EL-210) left stale, and states what `contentHash` means on a document of an older spelling. §1 and §8.2: a decoded document of an older version keeps the producer's `contentHash`; it is the hash of the older-spelling content the producer wrote, not a function of the decoded tree (the decoder adds `libCall.form`), so a verifier hashes the source document before decoding and compares only there; the stored hash is never recomputed at decode time, so one produced artifact has one hash. §8.2 names `readTsirGoldens` (the golden reader of the translator tests) instead of the deleted `loadProgram`, drops the generated-file-header bullet (the translator writes no versioned header and no regeneration guard reads one; the guard is the corpus byte-compare), and replaces the closing sentence that promised a `tsir/0.3` that has since been taken with the rule that a further schema change is a new superseding decision (as §8.1 says). No key, node, kind or decoder behaviour changes. |
> | Change History | 1.16 (2026-10-05): CCR-EL-206 — T-CHK-06 (C09.2; T-P0-67) documents which tuples reach TSIR. The `tuple` type of §4 is produced for a FIXED tuple, every member required (`ElementFlags.Required`); a tuple with an optional, rest or variadic member is refused `TSL-E115` and never reaches TSIR. A read at a literal in-range index has the member's type, like the in-range literal index of §6; the translator's treatment of every position a tuple reaches is in EL-COMP-008 revision 1.34. No key, node or kind changes. |
> | Change History | 1.15 (2026-10-05): CCR-EL-203 — T-BLT-06 (C03.6; D-03 §6, D-10 §5) moves the spelling to `tsir/0.3`: `libCall` gains `form: FormId | null`, the call form the front-end selected from the built-in catalogue (EL-COMP-014 §6.3, EL-COMP-015 §2–§4), so the decision is recorded once instead of re-derived by every consumer. §6.2 states the rule: an ES model (`lib:es/…`) carries a `FormId` of its catalogue row with the argument count inside the form's bounds, any other model (`pkg:…`) carries `null`, and the decoder checks both on every `tsir/0.3` document, so an impossible `libCall` is refused at the TSIR boundary with its span and model. §7 names the catalogue (`@ts-lean/tsir/builtins`) as the vocabulary of `libCall.model` and `form`. §8.1 records the 0.3 entry and §8.2 the accepted range (`tsir/0.3`, `tsir/0.2`, `tsir/0.1`, `tsir/0`) and the lossless reading rule: a document of an older version never carries `form` (the key is refused), and the decoder derives each ES `libCall`'s form with `selectForm` over its TSIR types alone and sets it, so every decoded document satisfies the 0.3 contract; an older `libCall` that no form accepts (a constructor shape that was never translatable, such as `new Map(m)`) fails decoding naming the call. The corpus goldens prove the derivation agrees with the front-end's checker-assisted selection on every corpus call. This is the only TSIR version bump of the built-in programme; a further schema change is a new superseding decision. |
> | Change History | 1.14 (2026-10-04): CCR-EL-192 — T-FLOW-04 states in §6.1 how a `place` site is typed below an option: TypeScript reaches a field or element below an optional value only after narrowing it (`if (o.opt !== undefined) o.opt.n = 1`), and TSIR keeps the base place's declared `Option T` type, so the base of a field or index place is looked through to its payload (the assigned place itself keeps its option type). A property of a value that is no record has no declared slot: an array's `length` is a `num`, any other lands at the opaque type. Before, `programFlows` threw an internal error on such places (a real lowered `a.length = 0` and `first.f = xs` after a narrowing). No key, node or kind changes, so the spelling is unchanged by it (§8). |
> | Change History | 1.13 (2026-10-04): CCR-EL-190 — T-FLOW-03 (C01.1, C01.2; D-02 Decision 3, D-10 §6) adds §6.1, Flow positions: the normative table of where a value lands at a declared type (`declared`, `place`, `result`, `thrown`, `self`, `castTo`, `slot`, `element`, `parameter`), how each target is computed (context inheritance of a lambda's result and the thrown type, local and place typing including field and index places, optional record slots at their `Option` type, array and tuple elements, same-program and local-function-value parameters, library parameter types behind `LibraryFlowFacts`, opaque sites), the rule that every flow site converts to its target or is refused with a located diagnostic, the justification of every operand by reference to `FIELD_ROLES`, and the shared-node rule. It is implemented once by `programFlows` in `packages/tsir/src/flows.ts`; the exactness analysis, the translator and the SMT encoder read it instead of keeping their own lists of positions. No key, node or kind changes, so the `tsir/0.2` spelling is kept (§8). |
> | Change History | 1.12 (2026-10-04): CCR-EL-185 — T-BUG-06 (C03.12) states the externals invariant in §2: `externals` lists exactly the external ids the module's kept declarations call (`extCall`), each with its origin and checker-resolved signature. The front-end derives the register from the `extCall`s the lowering emitted, not from "origin not registered"; before this, a call to a registered origin whose call shape the facade does not model (`s.slice(1)`, `xs.map(f, thisArg)`) lowered to an opaque `extCall` that the register omitted, so a report could leave out a real ASSUMED trust point. No key, node or kind changes, so the `tsir/0.2` spelling is kept (§8); a consumer that read the register as the set of unregistered callees now also sees the registered-but-unmodelled ones. |
> | Change History | 1.11 (2026-09-30): CCR-EL-176 — T-P2-56 adds §2.1, module initialization: a constant is the value of its initializer only if no code the TSIR does not carry can write it. Unmodelled code (a top-level statement that is not a declaration, a namespace body, `export default <expr>`, a top-level `using`, a decorator, a refused initializer, a refused function or class) whose reach writes taints the state it reaches (`TSL-E244`, readers `TSL-E217`, compile-time key reads included); an ambient value has no value (`TSL-E243`). Found by the T-P2-50 review: `W.A = 5` through an alias left `aliasTopVal` extracted (Lean 1, Node 5). The T-P2-56 review narrowed "an object the code allocates" (an element of a container built from module state, `new Proxy`/`new Object`, a constructor that returns an object, `this` under such a base were trusted), counted a mutating member reached through a computed key, made every route to code built at run time reach everything (`Reflect.construct(Function, …)`, `globalThis.eval`, a function's `constructor`, a computed key of the global object), and scans every function of a module the census does not lower. |
> | Change History | 1.10 (2026-09-30): CCR-EL-163 — T-P0-58 gives every binding of a declaration its own `LocalId` (§5.1) and moves the spelling to `tsir/0.2` (§8.1, §8.2): `l:<name>` for the first binding of a name, `l:<name>#2`, `l:<name>#3`… for later ones, in lowering order. Ids were one per NAME, and the lowering splices a bare block `{ … }` into the enclosing statement list, so a block's `const x` shadowing an outer `x` outlived the block: `const x = 5; { const x = a * 2; … } return x` returned the inner value (`bareConst(3)` was 6 in the emitted Lean, 5 in Node, silently; the `let` variant failed to elaborate). A `tsir/0.2` producer binds no id twice in a declaration (the front-end checks it on every extraction). The key set and node kinds are unchanged, but the spelling of a later binding's id is new, and a consumer that derived a name from the text after the last `#` (the translator did) would misread it, so it is a new spelling, not a format-neutral rule; `tsir/0.1` and `tsir/0` documents read losslessly under it: a repeated id there keeps its shadowing meaning.
> | Change History | 1.9 (2026-09-30): CCR-EL-162 — T-P3-11 (EL-COMP-007 revision 1.5): §8.1 records that the sixth `realm` assumption `a:realm.6`, the per-declaration reliances on it (`a:realm.6.<name>.<n>`, kind `realm`) and the declared exact boundaries (`a:exact.<fn>.<param>`, kind `cast`) are facts in the existing `assumptions` field with existing kinds: no key, node or kind is added, so the spelling stays `tsir/0.1` (§8.2). |
> | Change History | 1.8 (2026-09-30): CCR-EL-161 — T-P0-59 follows §8's own rule, as the human owner decided (2026-09-30): the additive changes made since `tsir/0` take the minor spelling `tsir/0.1`, and the three paragraphs that kept the `tsir/0` spelling for them (`extCall.receiver`, `spreadMerge`, the populated `ownership` facts) are withdrawn. §8 now records the version history (what `tsir/0.1` adds) and the accepted-range rule: producers write `tsir/0.1`; every decoder accepts exactly `tsir/0.1` and `tsir/0` (reading `tsir/0` as `tsir/0.1` is lossless, argued in §8), refuses any other version before decoding, and refuses every key the schema does not declare, at any depth, instead of dropping it, so a future additive key fails loudly in an older consumer. §1's `schemaVersion` row states the range. The versions are spelled only in `packages/tsir/src/version.ts`; module documents stored without their envelope (the corpus goldens) take their version from their container (the golden manifest's `schemaVersion`). |
> | Change History | 1.7 (2026-09-29): CCR-EL-160 — T-P0-54 states the scoping rule every document obeys (§5.1): a function references only the locals its parameters, earlier `let`s, loop/catch bindings and enclosing lambda parameters bind where the reference is, a lambda's `captures` are bound where it is created, and every `v:` reference names a function or constant of the program. The front-end checks it on every extraction (a violation is an internal error, never an `extracted` declaration); before this, a parameter name outlived its function in the lowering, and a later ambient value of that spelling (`declare const none: number \| undefined`) lowered to a reference to it, which the translator emitted as Lean's `Option.none`. Locals and library constants resolve by the checker's symbol (§7). No key, node or kind changes, so the `tsir/0` spelling is kept (§8). [1.8, CCR-EL-161: the rule holds for every accepted version, §8.] |
> | Change History | 1.6 (2026-09-29): CCR-EL-152 — T-P3-08: the front-end fills every function's `ownership` (spec 007 §2: `ownedLocals`, `borrowedLocals`, `escapingLocals`, disjoint) and gives every module the five `realm` assumptions of spec 007 §10; `mutatesParams` lists a parameter only when a place BELOW it is written (a whole-parameter rebinding is the callee's own name). No key, node or kind is added, so the `tsir/0` spelling is kept (§8). [1.8, CCR-EL-161: withdrawn — this change is part of `tsir/0.1`, §8.] |
> | Change History | 1.5 (2026-09-29): CCR-EL-148 — T-P0-37: `option.none` may still say `both` on the wire, but the front-end never produces it (a type holding both `null` and `undefined` is refused, `TSL-E123`) and the translator refuses to emit it: the Lean `Option` has one `none`, and `null === undefined` is false. |
> | Change History | 1.4 (2026-09-29): CCR-EL-145 — T-P0-29 states, in §3, that the declarations of a module may reference each other cyclically (recursive and mutually recursive groups) and that no group marker is stored (a group is derived: the strongly connected component of the reference graph), and what a variant record is (the variant's fields WITHOUT the tag; an `object` whose `decl` is a variant record still lists the tag literal among its fields, and a `tagEq` test of a union-typed value compares the union's discriminant). No key, node or required shape changes, so the `tsir/0` spelling is kept (§8). [1.8, CCR-EL-161: the rule holds for every accepted version, §8.] |
> | Change History | 1.3 (2026-09-29): CCR-EL-142 — T-P0-25 adds the `spreadMerge` expression (§6): an object literal with several spreads, or a property before a spread that can override it, keeps every source in JavaScript order (`props` groups, `spread` values, and `when` for the spread of a conditional). Later sources win per key; an optional key of a spread source falls through to the earlier value when absent; a later explicit property overrides even with `undefined`. A source whose optional key may hold an explicit `undefined` is refused (`TSL-E216`). §8 records why this new node, which occurs only where the front-end used to refuse, keeps the `tsir/0` spelling. [1.8, CCR-EL-161: withdrawn — this change is part of `tsir/0.1`, §8.] |
> | Change History | 1.2 (2026-09-28): CCR-EL-141 — T-P0-23 gives `extCall` an optional `receiver` expression so the front-end stops dropping the receiver of member calls routed to external declarations (`xs.find(f)` was `find(f)`). The key is absent for a call with no receiver, so every receiver-less document stays valid and means what it meant; §8 records why this additive key keeps the `tsir/0` spelling. [1.8, CCR-EL-161: withdrawn — this change is part of `tsir/0.1`, §8.] |
> | Change History | 1.1 (2026-09-27): CCR-EL-125 — T-PS-02 populates the TsirFunction.specs field (TsirSpecs: requires/ensures TsirExpr arrays) from `//@ requires` / `//@ ensures` annotations; the reserved `__result` local binding denotes the annotated function's result inside ensures expressions, and spec expressions lower through the ordinary expression lowering so they carry the same normative types as the function body. |
> | Change History | 1.0 (2026-09-26): TSIR v0 contract, Effect Schema boundary, canonical serialization, and refusal policy established by CCR-EL-095. |

This document defines the normative JSON contract exchanged by `@ts-lean/front`,
`@ts-lean/translate`, DRT, and SMT analysis. The executable validator is
`packages/tsir/src/schema.ts`. A document is TSIR v0 only when it decodes with
that schema and obeys the ordering and semantic constraints below.

## 1. Envelope and deterministic encoding

A `TsirProgram` has these required fields:

| Field | Type | Rule |
| --- | --- | --- |
| `schemaVersion` | `"tsir/0.8"` | Producers write `tsir/0.8`. Consumers accept exactly the range of §8 (`tsir/0.8`, `tsir/0.7`, `tsir/0.6`, `tsir/0.5`, `tsir/0.4`, `tsir/0.3`, `tsir/0.2`, `tsir/0.1`, `tsir/0`) and refuse every other version. |
| `project` | `ProjectInfo` | Repository-relative tsconfig, required compiler-option snapshot, and TypeScript version. |
| `dependencies` | string-to-string map | Package versions occur once here; origins never carry versions. |
| `modules` | `TsirModule[]` | Sorted by `path` by the producer. |
| `diagnostics` | `Diagnostic[]` | Located refusals and advisories. |
| `contentHash` | 64 lowercase hex characters | SHA-256 of canonical JSON for the envelope with this field omitted, as the producer wrote it. A decoded document of an older version keeps the producer's value (§8.2). |

Canonical JSON recursively sorts object keys, preserves array order, uses two
spaces for indentation, and ends with exactly one LF. Paths are non-empty,
repository-relative, use `/`, contain no `..` segment, and never encode a host
drive or absolute prefix. Producers MUST NOT encode timestamps or absolute
paths. `dependencies`, compiler-option maps, and all other maps serialize as
ordinary JSON objects and therefore receive the same recursive key sorting.

## 2. Identity, spans, origins, and modules

Type and value identities are disjoint even when TypeScript gives them the
same source spelling:

- `TypeId` is `t:<relative-module>#<name>`.
- `DeclId` is `v:<relative-module>#<name>`.
- `LocalId`, `ExternalId`, and `AssumptionId` begin with `l:`, `x:`, and `a:`.
- `LibModelId` is `<origin-kind>:<package-or-lib>/<module>#<export>[.<member>]`,
  where the origin kind is `lib` or `pkg`.

The reserved local binding `__result` denotes the annotated function's result
inside `//@ ensures` spec expressions (T-PS-02); it is a lowering-context
binding and never a source-level name.

The embedded module in `TypeId` and `DeclId` obeys exactly the `RelPath` rules
from §1: it is non-empty and repository-relative, uses `/`, contains no `..`
segment or backslash, and has no absolute or drive prefix. The `#` separator
occurs exactly once, and its declaration name is non-empty.

An `Origin` is one of local `{ module, name }`, package
`{ pkg, module, export }`, or ES-library `{ name }`. It deliberately contains
no package version. <!-- k:local --> <!-- k:package --> <!-- k:lib -->

A `SourceSpan` is `{ file, start, end, line, column }`. Offsets are UTF-16 code
units; `start` and `end` are non-negative integers; line and column are
one-based positive integers.

From `tsir/0.10`, a type declaration (§3) may carry a `span` (T-P0-27): where it comes from in its module's source,
in the declaring module's own file and never empty. A named type's span is its top-level statement (an interface,
enum or class declaration, or the alias statement of a named union). A type the front end's type mapper synthesizes
(an inline object type, a string-literal union, a variant record, a generic instantiation) has no statement of its
own: its span is the earliest site in source order at which the mapper maps a type to it (the smaller start, then the
smaller end), so the order the mapper meets the sites in never decides it. A site counts whether the mapper registers
the declaration there or answers with it once registered (an instantiation it has expanded, an unnamed union met
again, an alias expansion), and it counts for every synthesized declaration the mapping reaches through it, never
through a named one. The site is the node the mapper was mapping there: the type node where it maps a written type,
otherwise the node whose type it maps (a parameter or variable name, an expression, an enclosing statement). The key is
optional (an older document, a hand-built declaration); the front end writes it on every declaration it emits. A
span is a location: two declarations that differ by their spans alone are the same type.

A module contains `path`, `types`, `functions`, `constants`, `externals`, and
`assumptions`. A function contains an empty `typeParams` tuple in v0,
checker-resolved parameters and result/throw types, an effect summary,
ownership facts or `null`, structured statements, a span, and optional
requires/ensures expressions, and, from `tsir/0.5`, `hoisted: true` when the source declares it with a `function`
declaration (hoisted: it exists from the start of the module; the key is absent for an arrow or function-expression
`const`, which is not initialised before its own place). From `tsir/0.6`, the last parameter of a function or lambda carries `rest: true` when the source
declares it `...xs: T[]`: it is typed by the list, and every call of the function carries ONE `array` argument in that position.
From `tsir/0.11`, a monomorphized instance of a generic function (`<generic>__<key>`, T-P0-19) carries
`instanceOf: { name, default? }`, its link to the generic it was lowered from (T-P4-17): `name` is the generic
declaration's own source name, never derived from the instance's (a plain function may be named `a__b`), and
`default: true` says the module exports the generic as its default export (`export default function f<T>`), absent
otherwise (never `false`). Every other function carries no `instanceOf`. The module exports the generic, never the
instance, and type arguments are erased at run time, so a caller outside the module runs the instance by calling the
generic's export (`default` for a default-exported generic, else `name`) with the instance's arguments
(`exportNameOf`; DRT, EL-COMP-009 §8); the instance's `span` is the generic's node, which spells `name` (the source
map round trip, EL-COMP-004). The instance keeps its generic statement's `exported`, which ownership reads as "unknown
callers" (EL-COMP-007). In every version the name is an identifier and the instance's own name is `name`, `__` and a
non-empty key. The key encodes every field of the mapped type arguments, a `Record<string, V>` as `dict(…)` and a
`Map<string, V>` as `map(…)`, so two instances have one name only if their type arguments are one list of types
(T-P6-442); the name of a generic record's instantiation (`Box__num`) has the same key. Only a generic that a statement
of the module declares has instances: one inside a namespace, a block or a function would share the id of the module's own
generic of its name, and a call of it is refused. From `tsir/0.12`, a function that is not an instance and whose statement is `export default function
f(..)` carries `defaultExport: true` (T-P4-18), absent otherwise (never `false`): the module exports it as `default`,
never as `f`, so a caller outside the module calls it through `default` (`exportNameOf`; DRT, EL-COMP-009 §8). It keeps
`exported: true`. In every version the mark sits only on an `exported` function that is not an instance (a
default-exported generic's instances carry `instanceOf.default` instead). A constant has a value expression. An external
has a stable origin and signature. `externals` lists exactly the external ids
the module's kept declarations call (`extCall`), each with its origin and
checker-resolved signature. Every data field and collection is readonly.

A module-level function declared with **overload signatures** is ONE function, its implementation, the code that runs
whichever overload the checker resolves a call to (T-P6-85). Its parameters, its result, its body and its span are the
implementation's, and its types are read from the signature the implementation writes itself, which is none of those the
checker lists for the function (T-P6-93). As in any other function, a parameter with a default value is
`T | undefined` at the call and a binding pattern is one parameter of the pattern's type, both bound at the head of the
body, and a result without an annotation is the one the checker infers. A call through an overload carries the type the
overload states, so the function is lowered only when the implementation signature states the same: each overload has its
result type, passes arguments it takes, and omits only parameters that take `undefined`, a defaulted one among them. With
one overload the function is also a value of that overload's type, whose parameter types must then be the implementation's
exactly. Types are the same by the checker's identity, except that two function type literals (`(part: Part) => boolean`),
which the checker makes two types, are the same when their parameters (number, types, optionality, rest) and results are:
both map to one `fn` (T-P6-98). Every other set is refused, `TSL-E230` (EL-COMP-008 lists the claims).

From `tsir/0.9`, an external may carry a **contract** (EL-COMP-007 §9 R-External, T-P3-17):
`contract: { modifies, captures }`, two lists of argument places. `modifies` names the places
whose value the external may write during the call, `captures` the places whose value it may
retain beyond the call; a place in neither list is only read. A place is `"receiver"`, the value
a member call is called on (`extCall.receiver`), or the zero-based index of a positional argument
(`extCall.args[i]`; a rest list is one argument). Each list is in place order (`"receiver"` first,
then ascending indices) without repeats, so a contract has one spelling. The key is absent on an
**uncontracted** external: every place may be written and retained. The front end copies the
contract from the external's library registry entry (an `opaque` entry that is no ES built-in:
the catalogue's `writes` fact is exact for those, EL-COMP-007 §4a), never from a declaration file
(`readonly` is not a contract, EL-COMP-007 §2), so every module's record of one external id
carries the same contract.

### 2.1 Module initialization (T-P2-56)

A constant denotes the value its initializer computes, and a function reads a
constant as that value. Extraction guarantees that no other code of the
program writes what a constant holds: every declaration that holds state such
code can reach is refused.

*Unmodelled code* is every part of the program whose effect the TSIR does not
carry: a top-level statement that is not a declaration, the body of a namespace
with values, `export default <expression>` / `export =`, a top-level `using`, a
decorator, the initializer of a module variable that is not extracted (a `let`,
a destructuring, a refused or withheld `const`), and the whole of every function
or class that is not extracted (a client of the module may call it). The code
the TSIR carries — an extracted constant's initializer, an extracted function —
writes no module state (`TSL-E313`, `TSL-E314`, `TSL-E215` refuse such writes).

The *reach* of a unit of unmodelled code is the set of module-level declarations
its code names (through imports, re-exports and `ns.name`), closed under the
code of every declaration it reaches; a namespace import used as a value, a
dynamic `import("./m")` or an `export * from "./m"` reaches every declaration of
the module; code built at run time and a dynamic import of a computed specifier
reach every declaration of the program: a use of the global `eval` or
`Function` (other than `x instanceof Function`), a member named `eval`,
`Function` or `constructor` (a function's `constructor` is the Function
constructor; reading only its `name` or comparing it is not a use),
a computed string key of a callable, `any` or `unknown`
value, a pattern that takes `constructor` or a computed string key, `Reflect.get`, `getOwnPropertyDescriptor`,
`getOwnPropertyDescriptors` or `__lookupGetter__` used as a value, or with a key that can be any
string on such a value, and a *root* in a form that is not recognised (below). The reach *writes* when its code holds
an assignment, `++`/`--` or compound assignment whose target is not a local
binding, a `delete`, a call (or a use as a value) of a built-in member that
mutates an operand (EL-COMP-007 §4a's table, by member name, also through a
string-literal-typed computed key; a pattern uses each member it names as a
value, in a declaration, an assignment `({ assign: p } = Object)`, a parameter,
a `for…of` head and a `catch`, and so do `Reflect.get(o, "m")` and
`getOwnPropertyDescriptor(o, "m")`), or a member read through any other computed string key, unless
its value only goes into an operator, a test or a template, or a member of it
other than `call`, `apply` and `bind` is read (`const p = a[k]; xs.forEach(p, K)`
calls it later on another object); except a write one level into an object the same
code allocated and bound to a local `const` (for `Reflect.set`, its receiver argument too; never for `call`, `apply` and `bind`, which write what they are given), or into `this` in a constructor
whose class has no base or a base that allocates. An object the code allocates
is a literal, the result of a built-in member that returns a new container, or
a `new` of a built-in constructor other than `Proxy` and `Object` (which return
the object they are given) or of a program class no constructor of whose chain
returns a value (a package class or a computed constructor may return an
object that exists); or an element of a local container whose initial elements
are such objects (a literal of them, or an empty built-in collection — not
`concat`, `slice`, `Array.from` or a collection built from arguments, whose
elements are the ones they were given), into which only such objects are
stored and which never escapes.

*The roots* (T-P6-457, CCR-EL-483) are `Object`, `Reflect` and the global object (`globalThis`, `window`, `self`, `global`), each by its name
or as a member of the global object with a written name (`globalThis.Reflect`, `globalThis["Reflect"]`, `globalThis.globalThis.Reflect`). Code
reaches every writer and every reader from them, so the list is of the forms that hand on nothing; every other one is any code and a write
of any object. Recognised are:

- a root that is only tested: under `typeof`, in a comparison, an `instanceof`;
- `Object(…)`, `new Object(…)` and `extends Object`;
- a member of the global object with a written name, which is what that name alone is;
- a member of `Object` or `Reflect` with a written name that has a row in the built-in catalogue, where it is called;
- such a member as a value (`xs.map(Object.keys)`), or named in a pattern without a rest (`const { keys } = Object`), when its row says that it
  writes (then the code writes any object), or it is one of those that hand on no member, no prototype and no result of a function;
- `Object.prototype` where it is only tested, or with a member other than `constructor` that has a row.

So `const O = Object`, `[Object]`, `f(Object)`, `{ ...rest } = Object` and `Object[k]`, also with `k` of known names, are any code.

*What a write can change* (T-P6-321, CCR-EL-440). Each write of the reach is one of

- *any object*: a store through a property or an element of an object that is not one of the exceptions above, `delete`, `Object.assign`
  and the other static members that write their argument, a writing member that is not called where it is read (`xs.push` as a value) or
  whose receiver is of an unknown or a union type, `Object` or `Reflect` as a value;
- *the values of one built-in container*: a call of a member that the ES library declares and that writes its receiver (`Array`, `Map`,
  `Set`, `Date`, `RegExp`, `DataView` and so on; not one of `Object` or `Function`). A member the program itself declares is no write by its name (ADR-EL-005: `cart.add(1)`): its body is
  code of the program and is read where it stands. The type of a receiver can hide a library value (`const s: { push(n: number): number }
  = XS`), so a function-typed member with such a name counts as a write of the containers that have it;
- *one module-level name*: its assignment, `++` or `--` changes what the name holds, and no object;
- *an instance of a class*: a store to a field of `this` in a static member, or in a member of a class whose `this` its own chain makes
  (no base, a base that allocates as above, or a base of a package). A base that returns another object makes `this` that object: a store
  there is one of any object, and so is what the class defines on it, a field or a parameter property.

A method can also run on an object that is no instance. `f.call(K)` counts as a write of any object, and a method read off its object is a
function handed on (below). Any other call can give a function an object as its `this` (`xs.forEach(f, K)`), and an instance written by some
unmodelled code then counts as any object, unless one of these holds: the call gives fewer than two arguments, or no object; the code of the
callee is the program's and is read where it stands; or the callee is known to be a built-in, and its row of the catalogue (`choosesThisAt`)
says that this call does not. A built-in is known where the checker resolves the callee to a member or a global that only the ES library
declares, and a row lists it, or where it is a member of a root, or a local name whose one value is such a member: a `const` that is one or that
a pattern on the root declares without a default, and a `let` whose only write is such a pattern (T-P6-457). Another alias, another name taken by a pattern, a computed key, a receiver of type `any` or of a type of the program is not known.
A tag of a template is a callee. `super(…)`, and `new` of a class of the program without a constructor, call the base. A member with the name of one that chooses `this`, read as a value and not
called there, counts too: the library can be who calls it (`m.forEach(Array.from)`).

What a constant holds is read from the literal that makes it, never from its type: a `const` whose initializer is a literal, at any depth,
of primitives, object literals of data properties, lists, regular expressions, other such constants and `Object.freeze` of one holds
lists and expressions only where the literal has them, and an object literal under `Object.freeze` whose values are all primitive or
frozen holds nothing that a write can change. Such a constant is changed by a write of any object, and by one of a container it holds.
Any other state is changed by every write but the assignment of another name.

*State handed on.* State can also leave the code of a reach, and be written by code that does not reach it. It leaves

- to a function the code is given: a call of a parameter, of a field, of the result of a call, or such a function handed on, can run any
  function of the program, so `go = (f) => f(K)` writes `K` when `go(w)` is called and `w` writes its argument;
- to a place other code reads: a module binding, a member of an object or a container the code did not make (`cur = K`, `kept.push(K)`), a
  field of an instance of a class that a client can name;
- to a client: as a result, a yielded or a thrown value of a function that a client can get: one that is exported, by its declaration, a
  list, a default or a namespace, or one that a declaration a client can get names other than by calling it (`export const api = { get }`).

A function that is only tested, compared or thrown away runs nowhere; the functions and constructors of the ES library and of a package, a
function, a class or a `const` of one that the program declares, and a static method called on the name of its class are known: their code is
read where it stands, or trusted. Of the library only a known built-in, as above, is trusted; a function of the host is not. Not
trusted either: `Proxy`, `apply`, `construct`, `get` and `set` of `Reflect`, `call`, `apply` and `bind`, the test `x instanceof c` of a `c` that is not known (`Symbol.hasInstance`),
and a member whose name a class or an object literal of the program has too (`class Tap extends Set { has(o) { … } }`,
`const fake: Pick<Set<T>, "has"> = { has(o) { … } }`), unless the code itself makes the receiver (a list literal, a `new`): the type of an
object does not say where it comes from. A value that the code makes itself and that holds only such values and primitives (`Object.keys(K)`,
`{ ok: true }`, `new Error("…")`, a copy `{ ...K }` of an object literal of primitives) takes no state with it, and a function read out of a
table (`T[0]`) and not called on it takes the function, not the table.

State with an escaping use in a reach that hands anything on is changed by whatever some unmodelled code of the program writes. The rule
is coarse in two ways: it does not follow which state is handed to which place, nor which code finds it there. An extracted `go` is not
covered: the function a client gives it is code outside the model, and the assumption of EL-COMP-007 §9 names the constant.

*A class* is state too: its own object has static fields, a prototype and methods that code can replace. `new C()`, `extends C`,
`instanceof C`, a called static method and what a member does with its own parameters use the class without handing its object on. An
instance leads to its class by its prototype only (`constructor` builds code, below), so where some unmodelled code of the program reads one
(`Object.getPrototypeOf`, `Object` or `Reflect` as a value, `o.__proto__`), every class in a reach counts as handed on.
A name that the code computes counts as every name: `h[k]`, `const { [k]: p } = h` and `Reflect.get(h, k)` can read `__proto__` or
`constructor`, a member that writes, and out of a function the Function constructor.

*A name is known* by what the source writes, never by its type, which a cast or a caller can claim (`c as "a"`, a parameter `n: number`): a
literal, a `const` that holds a known name, a `const` of a loop over a list written there (`for (const k of ["a", "b"])`), and a conditional of
two known names. A symbol that the global `Symbol` makes or holds is none of these members, and neither is a number that the code computes: a
literal, arithmetic other than `+`, `+` of two numbers, the `length` of a list written in the source (`const xs = [...ys]`), and a variable
that is given only such values. An exported variable of a `namespace` has no known value: it is a member of an object, which other code writes
under another name (`Object.assign(N, { i: c })`). A name that is only stored under (`seen[k] = 1`) reads nothing. What is read under one that
nobody knows can be a writing member wherever it is handed on, and not where it is only tested or goes into an operator.
*Refused though right*: the rule does not follow the object, so a method is refused where a number is read out of a table under such a name
(`table[c]`) and an instance is handed on elsewhere in its reach.
*Open* (T-P6-461): two unknown names in a row (`h[a][b](code)`) lead from any object to the Function constructor, and that is not counted.

When a write in the reach of a unit can change it, a declaration in that reach that holds state is
*tainted* — except a lookup table no code of the reach can hand to a write
(T-P0-69): a `const` whose initializer is an object literal of data
properties, none of whose values can be a function, every use of which in the
code of the reach is its declared name, `typeof`, the right operand of `in`, the base of a read whose value
is a primitive and which is no write target (an assignment, `++`/`--`,
`delete`, a `for…in`/`for…of` target or an element of a literal), or an
argument of a call whose callee user code cannot substitute (a lib global or a
package export named directly, or a lib or package member of a lib global or of a
module namespace object, such as `Object.hasOwn` or a function of a package
namespace import `import * as R` or of a namespace re-export `import { Record }`;
never a method looked up on another receiver, a package export object included,
whose members user code may assign, implement or override; a member the program
itself declares on a lib global is user code) that is no mutator, whose other
arguments are all primitives (a function, or an object holding a method at any
depth, could be called with the table as an argument or as `this`), and that returns a primitive or an array of primitives (a namespace object the
code uses as a value is a use of every declaration of its module that is none
of these). The object is new and is never handed to the code, so no write of it can change
the table; *code built at run time* below says when such code does.

The second exception is a constant regular expression (T-P6-87): a `const`
whose initializer is a regular-expression literal without the flags `g` and
`y`, every use of which in the code of the reach is one of the uses above, the
receiver of a called `test` or `exec`, or the first argument of a call of a
built-in member of a primitive string (`s.match(R)`, `matchAll`, `search`,
`replace`, `replaceAll`, `split`). The realm's matching methods keep no
reference to the expression, hand it to no code (a replacement function gets
strings) and, without those flags, write nothing to it (ECMA-262 §22.2.7.2). A
later match or read can be changed only by a write to the expression itself: an
own `exec`, `flags` or `[Symbol.match]`, `compile` (§B.2.4.1), or a `lastIndex`
that is no number, whose conversion runs under any flags and can throw. Each of
these needs a use that is not in the list, and so does handing the expression
on (an alias, an argument of a program function, a field, a returned value, a
later argument of a string member, which a user `[Symbol.replace]` receives, or
a receiver typed `any`). A lookup table keeps its value under the same list: given
as the pattern it is converted to a string, and it holds no function. Under `g` or `y` a match writes `lastIndex`: such a
constant is state.

The third exception is any other constant whose contents are known, as above, or that is a new list of primitives, a literal or the new
container a member of the library returns (`Object.keys(T)`): it keeps its value when every use of it in the code of the reach is one of
the uses above, the source of a `for…of` or a spread, or a pattern, that gives out primitives only (`for (const [unit, size] of UNITS)`), or the
receiver of a called member of the library that writes nothing and returns a primitive, or, of a list of primitives, a new container; a
callback of such a call is an arrow function of at most two parameters, since the member hands its receiver to a third or a later one. One
that holds a regular expression under `g` or `y` is none.

*Code built at run time* runs in the global scope (the Function constructor, a member of the global object, a module imported by a computed name)
or in the scope it stands in (a direct `eval`, `with`). `typeof window` reads no member of the global object, and a store `o[k] = v`
reads none of `o`. Such code taints every declaration that holds state, except a constant of one of the three kinds above that its module, a
file with an import or an export, does not export, that no code of the program hands on, and that is not in the scope of a direct `eval`: no name leads to it. The
message of a declaration tainted for this reason names the place that may build code.

A declaration holds state when it is a module variable whose type is not primitive (or which is a `let`,
`var` or `using`), a class, a non-`const` enum, a namespace, a default-exported
value. A tainted declaration is refused `TSL-E244`, located at its statement,
and every declaration whose SOURCE names a tainted one or such a reader —
including a computed key that reads it at compile time and leaves no reference
in the TSIR — is refused `TSL-E217`. The rule does not depend on which module
loads first: every write that can run at any time is counted.

The statement itself is refused `TSL-E242`, located. An ambient declaration
(`declare …`, `declare module "m"`, `declare global`) has no run-time code; a
value it declares has no value in the program and is refused `TSL-E243`, its
readers `TSL-E217`.

Trusted, as in extracted code: a package function neither writes nor retains a
user value handed to it (the external-contract model of EL-COMP-007 §9,
`TSL-E309`), the realm's built-ins are unmodified (EL-COMP-007 §10), and code
outside the program is not program code. When the extraction lowers one module
(the census), all code of the other modules is unmodelled: a full extraction
refuses every function whose code writes what this rule counts, so scanning
them all finds the same writers (a function nothing calls included).

## 3. Type declarations

| `k` | Required payload | Meaning |
| --- | --- | --- |
| `record` | `id`, `name`, `fields`, `exact`, `constants?` | Named record; each field has `name`, `type`, `optional`, `admitsUndefined?`. The `type` of an optional field is that of its value without `undefined` (a reference is written as its option), and the model has one absent value. From `tsir/0.19`, `admitsUndefined: true` on an optional field says that the key may be there and hold `undefined`: `k?: T \| undefined`, and `k?: T` with `exactOptionalPropertyTypes` off; absent (never `false`), a key that is there holds a `T`. It states which values TypeScript lets a caller pass (EL-COMP-009 §8.7) and has no part in the translation. A field typed `unknown` admits `undefined` by its type and carries no marker. `exact` is `false` for an OPEN record only (T-P6-160, CCR-EL-387): the one record that a union of records with no tag maps to (`{ a: S } \| { b: S }`, EL-COMP-018). An optional field of it may be one that a member of the union does not declare, so a value may hold anything under that name, and a consumer does not read the field at its type (EL-COMP-007 §6). <!-- k:record --> |
| `union` | `id`, `name`, `tagField`, `variants` | Discriminated union; each variant maps a tag to a record type id. `tagField` is the property every member declares with its own literal (the discriminant, EL-COMP-018); a variant's `tag` is that literal, a string or (from `tsir/0.8`) a boolean. The tags of one union are pairwise distinct and all strings or all booleans. <!-- k:union --> |
| `enum` | `id`, `name`, `members` | A union of string literals, or a TypeScript string enum. `members` are the strings a value of the type may be, each once: the literals, or the values of the enum's members (`"red"` for `enum Color { Red = "red" }`), never their names. <!-- k:enum --> |
| `alias` | `id`, `name`, `target` | Named alias after checker reduction and monomorphization. <!-- k:alias --> |
| `typeofUnion` | `id`, `name`, `members` | From `tsir/0.7`: a union of members of distinct primitive kinds, discriminated by `typeof` at run time (`string \| number`). Each member is `str`, `num`, `bigint` or `bool`, a `lit` of one of them, or a `ref` to a string `enum` (kind `string`); there are at least two, their `typeof` tags (`string`, `number`, `bigint`, `boolean`) are pairwise distinct and the members are in that tag order. A value is a value of exactly one member, the one its `typeof` names. From `tsir/0.16` (T-P6-22, CCR-EL-347) a member may also be an `array` whose element is of kind `string` (or the `undefined` option of one, the match array's `(string \| undefined)[]`), of tag `object`, last: at most one, so `string[]` and `RegExpMatchArray` in one union are one member, the match array; its value is the one `Array.isArray` holds. From `tsir/0.17` (T-P6-57, CCR-EL-360) the member of tag `object` may instead be the ES-lib `Date` (`opaque` of origin `es/Date`, `string \| Date`); its value is the one `x instanceof Date` holds. From `tsir/0.18` (T-P6-108, CCR-EL-376) one member may be a record, a `ref` to a `record`, last: `string \| Options`, `string \| Date \| Options`, and `Date \| Options`, which has no primitive member. Its `typeof` is `object` like the `Date`'s, and `x instanceof Date` tells the two apart; it is never beside an array. The front end maps the union only when no other member's type is assignable to the record (`TSL-E103` otherwise: a `string` is assignable to `{ readonly length: number }`, so `typeof` does not follow the static type). A record that holds the union is a recursive family with it. A union that also admits `null` or `undefined` is an `option` of it (one nil only, `TSL-E123`); a union of string literals alone is an `enum`. <!-- k:typeofUnion --> |

Every kind may also carry `span` (from `tsir/0.10`, §2).

Declarations may reference each other, cyclically. A record field, an array element,
an option payload or a union variant may name a declaration that (transitively) names the
first: `RNode { inherits: RNode[] }`, or the interface/union pair `Rule { condition: Policy }`
and `Policy = … | { _tag: "Rules", rules: Rule[] }`. No group marker is stored. A recursive
group is the strongly connected component of the graph "record → the declarations its field
types mention; union → its variant records; `typeofUnion` → its enum members and its record member" (`declarationGroups`, `packages/tsir/src/groups.ts`),
derived from the declarations, so a decoder that predates this paragraph reads the same
declarations (it fails only where it emits them, on a name it has not declared: a refusal at
that consumer, never a different well-typed program). A reference that closes a cycle through a
`map`/`set` value or a `fn` type is not produced (front-end refusal `TSL-E109`).

A variant record holds the variant's own fields WITHOUT the union's tag field: the tag is the
union's discriminant. A variant's name is its tag as a string (`variantName`: `"true"` for the
boolean tag `true`); it names the variant's tsl-value/0 `{variant}` and its Lean constructor, and the
tags of one union being of one kind, the names of its variants are distinct. An `object` expression of a variant record lists the tag literal among its
fields (it is the source object literal); a consumer builds the union value from the variant.
From `tsir/0.20`, `constants` of a record lists the constants of its type (EL-COMP-018 revision 1.17):
`{ name, value }` for each property that every value has with this one string or boolean and that the
record leaves out. `value` has its kind: `true` is not `"true"`. The names ascend in code-unit order, none is
a field of the record, and the key is absent when there is none. The tag of a variant is one of them, and the
`tag` of the union has the same value: the list says what a value holds, also where it is read at the record alone, and the union says which
variant it is. A consumer that builds, reads, compares or writes a value of the record takes all of
them, not the tag of the union at hand only. The decoder refuses a list that breaks one of these rules.

## 4. Types

| `k` | Payload | Meaning |
| --- | --- | --- |
| `num` | — | JavaScript number. <!-- k:num --> |
| `bigint` | — | JavaScript bigint. <!-- k:bigint --> |
| `str` | — | String. <!-- k:str --> |
| `bool` | — | Boolean. <!-- k:bool --> |
| `undef` | — | Undefined. <!-- k:undef --> |
| `null` | — | Null. <!-- k:null --> |
| `void` | — | Void result. TypeScript lets a function that gives any value stand where one of result `void` is asked for (`const log: (n: number) => void = (n) => n + 1`), so a `void` MAY be any value: a consumer MUST NOT take it for `undefined`, and may drop it or hand it on as a `void` (T-P6-262). Only the body of a function shows that its `void` is `undefined` (each `return` of it gives nothing, or such a value; an `async` function gives a promise): a declared type, a type predicate and an assertion show nothing. In Lean it is `TsLean.JsVoid`, into which any value converts, which converts into nothing else, and of which no two are provably equal unless they drop one term. `void \| undefined` is `void`, and never an `option` of `void`; `undefined \| undefined` is `undef`. The same holds for `T \| undefined` with `T` bound to `void` or `undefined`. <!-- k:void --> |
| `lit` | `value` | One finite number, string, or boolean literal. <!-- k:lit --> |
| `ref` | `decl: TypeId` | Named type. <!-- k:ref --> |
| `array` | `elem`, `readonly` | Homogeneous array. <!-- k:array --> |
| `tuple` | `elems`, `readonly` | Fixed tuple: every member required. A tuple with an optional, rest or variadic member is refused (`TSL-E115`) and never reaches TSIR; `readonly` is recorded `false` (writes are refused, `TSL-E314`). <!-- k:tuple --> |
| `option` | `some`, `none` | `T` plus undefined or null (`none` says which: `undef`, `null`, or `both` for `T \| null \| undefined`, produced from `tsir/0.15`, T-P6-56; the translator carries `both` as `TsLean.Nilable`, the value codec as `nilable`). `some` admits no nil of its own under `both` (TSL-E123). <!-- k:option --> |
| `map` | `key`, `value`, `plain?` | Map whose key is primitive under ADR-EL-012. From `tsir/0.14`, `plain: true` when the value is a string-keyed plain object (`Record<string, V>`, an index signature `{ [k: string]: V }`), whose entries are its own enumerable string keys in [[OwnPropertyKeys]] order and whose key is a string (`str` or a string literal); absent (never `false`) for an ES `Map`. <!-- k:map --> |
| `set` | `elem` | Set. <!-- k:set --> |
| `fn` | `params`, `result`, `throws`, `rest?` | Callable type with explicit thrown type. From `tsir/0.6`, `rest: true` when the LAST parameter is a rest list (an `array` type): a caller passes its trailing arguments packed into that one list. Absent otherwise (never `false`). <!-- k:fn --> |
| `lib` | `model`, `args` | Registered library/adaptor type. |
| `opaque` | `origin` | External shape that downstream code MUST NOT inspect. <!-- k:opaque --> |

The front-end refuses, with a diagnostic and no partial declaration, `any`,
non-discriminated non-literal unions, unrepresentable index signatures
(`Record<string,V>` is the `map` exception), unreduced conditional or mapped
types, `symbol`, class inheritance, and intersections that are not record
merges.

## 5. Statements and places

| `k` | Required payload | Meaning |
| --- | --- | --- |
| `let` | `id`, `name`, `type`, `mutable`, `init` | Local declaration. <!-- k:let --> |
| `assign` | `target`, `value` | Assignment to a place. <!-- k:assign --> |
| `expr` | `expr` | Expression statement. <!-- k:expr --> |
| `if` | `cond`, `then`, `else` | Structured branch. <!-- k:if --> |
| `switch` | `scrutinee`, `cases`, `default` | Non-fall-through switch. <!-- k:switch --> |
| `forOf` | `binding`, `iterable`, `body`, `label` | Structured `for…of`. <!-- k:forOf --> |
| `loop` | `kind`, `init`, `cond`, `update`, `body`, `label` | While, do-while, or classic for loop. <!-- k:loop --> |
| `break` | `label` | Break. <!-- k:break --> |
| `continue` | `label` | Continue. <!-- k:continue --> |
| `return` | `value` | Return, with `null` for no expression. <!-- k:return --> |
| `throw` | `value` | Throw. <!-- k:throw --> |
| `try` | `body`, `catchBinding`, `handler`, `finalizer` | Structured try/catch/finally. <!-- k:try --> |
| `genBlock` | `lib`, `body` | Generator body owned by a registered adapter. <!-- k:genBlock --> |

A place is a local, a field over another place, or an index over another place.
<!-- k:field --> <!-- k:index -->
Switch matches have `k: "literal"` and one or more grouped JSON literal values.
<!-- k:literal --> Fall-through MUST be `false`; non-empty fall-through is
refused. Empty-case grouping is represented by multiple values in one match.
Compound assignment and increment/decrement are desugared to `assign` and a
numeric expression before serialization.

### 5.1 Scoping

Every binding of a declaration (a parameter, a `let`, a `forOf` binding, a catch binding, a
lambda parameter, at any depth) has its own `LocalId`: the first binding of a name in the
declaration is `l:<name>`, a later one `l:<name>#<k>` with the least `k ≥ 2` not yet issued, in
lowering order (a method's receiver `l:self` is issued first). `#` is not an identifier
character, so no source name spells a numbered id; the source name is the `name` field (and the
id without `l:` and the `#<k>` suffix), and a consumer never parses anything else out of an id.
A `tsir/0.2` declaration binds no id twice, in nested and in sibling scopes alike, so an id
names exactly one binding; a document of an earlier spelling (`tsir/0.1`, `tsir/0`: ids were one
per name) may bind an id again, and there an inner binding of an id shadows the outer one for
the rest of its scope, as the rules below state (§8.2); the `requires`/`ensures` expressions
are lowered apart from the body and number their own lambda parameters. A consumer that names
locals (the translator's Lean identifiers) must give two bindings visible at once two names:
a bare block's statements are spliced into the enclosing list, where the block's bindings stay
visible to the rest of the list, but no reference after the block names them. Every local a
function references (`var.ref`, `call.callee`, the root of an `assign` place, a lambda's
`captures`) is bound where it is referenced:

- by the function's parameters, in the whole body (and `requires`/`ensures`, where the
  reserved `l:__result` is bound too);
- by a `let`, in the statements after it in the same list and in everything nested in them,
  but not in its own `init`;
- by a `forOf` binding, in its `body` only (not in the `iterable`);
- by the `init` statements of a `loop`, in its `cond`, `update` and `body`;
- by a `try` catch binding, in its `handler` only;
- by a lambda's `params`, in its body; a lambda's `captures` are bound where the lambda is
  created.

Each branch of an `if`, each `case` body and the `default` of a `switch`, a `forOf` or `loop`
body, and each block of a `try` is its own scope: a `let` in it binds nothing after it. Every
`v:` reference names a function or constant of the program. The front-end resolves a source
reference to a local by the checker's symbol of its binding, never by its spelling (so an in-scope
reference names the binding the checker resolves it to, the only binding of its id), and checks
this rule, one binding per id included, on every extraction (`packages/front/src/tsir-scope.ts`): a violation is a front-end
defect, reported as an internal error, never an extracted declaration. A source reference
outside the scope its lowered binding has (a local read in its own initializer, or from
another `case`) and a reference to an ambient value (declared in a `.d.ts` or with `declare`:
the host provides it, and the program does not hold its value) are refused (`TSL-E213`).

## 6. Expressions

Every expression carries `type: TsirType` from the checker and a `span`.

| `k` | Required payload | Meaning |
| --- | --- | --- |
| `lit` | `value` | JSON literal or `{ bigint: decimalString }`. |
| `libConst` | `model` | Registered constant such as `NaN`. <!-- k:libConst --> |
| `var` | `ref` | Resolved local or value declaration. <!-- k:var --> |
| `field` | `obj`, `name`, `optionalChain` | Field access. |
| `index` | `arr`, `index` | Indexed access. |
| `call` | `callee`, `args` | Resolved user/local call. <!-- k:call --> |
| `libCall` | `model`, `form`, `receiver`, `args` | Registered built-in/adaptor call; `form` is the selected call form, see §6.2. <!-- k:libCall --> |
| `extCall` | `ext`, `args`, optional `receiver` | Opaque external call. A member call (`xs.find(f)`) carries the value it is called on as `receiver`; a call with no receiver omits the key. <!-- k:extCall --> |
| `num` | `op`, `args` | Typed numeric operation. |
| `strConcat` | `parts` | String concatenation/template. <!-- k:strConcat --> |
| `eq` | `strict: true`, `negate`, `l`, `r` | Strict equality on non-numeric primitives. <!-- k:eq --> |
| `rel` | `op`, `l`, `r` | Relational comparison (`lt`, `le`, `gt`, `ge`) on operands that are not both numbers (`tsir/0.13`); see below. <!-- k:rel --> |
| `logic` | `op`, `l`, `r` | Short-circuit `and`, `or`, or `nullish`. <!-- k:logic --> |
| `not` | `arg` | Boolean negation. <!-- k:not --> |
| `cond` | `test`, `then`, `else` | Conditional expression. <!-- k:cond --> |
| `object` | `decl`, `fields` | Record construction in declaration order. <!-- k:object --> |
| `spreadUpdate` | `base`, `fields` | Record update: one spread base, then explicit fields over it. <!-- k:spreadUpdate --> |
| `spreadMerge` | `sources` | Object literal with several sources in JavaScript order; see below. <!-- k:spreadMerge --> |
| `array` | `items` | Array construction. |
| `lambda` | `params`, `body`, `captures` | Resolved lambda. <!-- k:lambda --> |
| `typeTest` | `op`, `arg`, `value` | Type/narrowing test: `typeof` (`value` the compared tag, or `null` for the tag itself), `isArray`, `tagEq`, `isUndef`, `isNull`, and from `tsir/0.17` `instanceof`; see below. <!-- k:typeTest --> |
| `assumeCast` | `arg`, `to`, `assumption` | Cast/non-null assertion linked to an assumption. <!-- k:assumeCast --> |
| `yieldStar` | `arg` | Adapter-owned generator yield. <!-- k:yieldStar --> |

A `typeTest` whose `op` is `instanceof` (`tsir/0.17`) is `x instanceof Date`: its
`value` is the constructor's name, always `"Date"`, the ES-lib constructor by
origin (ADR-EL-005). The operand is typed `Date`, or a `typeofUnion` with a `Date`
member, or an option of either. The test is `false` for a primitive, `undefined`
and `null` (ECMA-262 §7.3.21 step 3) and `true` for the `Date` value: that value has
this realm's %Date.prototype% on its prototype chain by realm assumption 7
(EL-COMP-007 §10), so the declaration carries a located `a:realm.7.<name>.<n>` at
each such test, counted in source order with those of its `Date` member calls. A
`Date` of another realm, for which Node answers `false`, is an input the assumption
excludes. `typeof x === "string"` and `typeof x === "object"` on the same union read
its members' tags and rely on nothing.

On a union with a record member (`tsir/0.18`, §3) the tests answer for the record as
the static type says: `typeof` is `"object"`, `instanceof Date` and `isArray` are
`false`. Node answers for the value, so each of the three relies on the value typed as
the record being an object record (EL-COMP-007 §6, *The record member of a union*): the
declaration carries a located `a:realm.6.<name>.<n>` at each, and `instanceof` its
`a:realm.7.<name>.<n>` too. Every other `instanceof` is refused
(`TSL-E213`: its constructor is no value of the program).

`spreadMerge.sources` is an ordered list of `props` (a group of explicit
`fields`), `spread` (a `value` of a record type) and `when` (the spread of a
conditional: a `test`, and the source lists of the `then` and `else` branches).
<!-- k:props --> <!-- k:when --> The node's type is the record the literal
builds. The value of every key is decided left to right, and the later source
wins:

- an explicit property (`props`) always overrides, including a value that is
  `undefined` (the model has no present-but-`undefined` state: an optional field
  is an option, and `none` is what a later read observes either way);
- a required key of a `spread` source always overrides;
- an **optional** key of a `spread` source overrides only when present; when it
  is absent the earlier value stays (`{ ...{ k: 1 }, ...({} as { k?: number }) }`
  keeps `k`). This is exact only when the key's declared type does not include
  `undefined`: under `exactOptionalPropertyTypes` a key declared `k?: T |
  undefined` can hold an explicit `undefined` that overrides in JavaScript, and
  an option cannot tell it from absence, so the front-end refuses that source
  (`TSL-E216`);
- `when` selects the source list of one branch at the position where the
  conditional is evaluated (`...(c ? {} : { k })`); the test is evaluated after
  every earlier source and before every later one;
- a `spread` of an object literal is flattened by the front-end into `props`
  (`{ ...{ a: 1 } }` is `{ a: 1 }`), and a `spread` of a non-record value is
  refused (`TSL-E216`).

The front-end emits `spreadUpdate` when it is exact (one spread, with no
overriding property before it) and `spreadMerge` otherwise.

Array items are `item` or `spread`. <!-- k:item --> <!-- k:spread -->
Numeric operations are `add`, `sub`, `mul`, `div`, `mod`, `neg`, comparisons,
numeric `eq`/`ne`, and `floorDiv`. Exponentiation `a ** b` has no numeric
operation: on two numbers it is the `Math.pow` libCall (`lib:es/Math#pow`, form
`Math.pow`, no receiver, arguments `[a, b]`), the node `Math.pow(a, b)` lowers
to; on any other operands it is refused (`TSL-E212`). The checker-selected operand types decide
whether `+` becomes numeric `num/add` or `strConcat`; implicit coercion is
refused. A relational comparison (`<`, `<=`, `>`, `>=`) on two numbers is the
numeric comparison of the same name; on two strings (a `string`, a string
literal, a union of string literals) it is `rel`, the lexicographic order of
UTF-16 code units (EL-COMP-012 §2); when an operand is a union of string and
number members (§3 `typeofUnion`) and the other a string or such a union it is
`rel` too, read as ECMA-262 IsLessThan (§7.2.13): two strings by code units,
otherwise ToNumeric of both (StringToNumber for a string) and the number order,
where NaN makes the comparison `false`. Any other operand (a boolean, a bigint,
a union with a `boolean` or `bigint` member, an optional value, an object) is
refused (`TSL-E212`), and a `rel` whose operands are both numbers is a malformed
document. Numeric strict equality uses numeric `eq`/`ne` so JavaScript NaN
semantics remain explicit. General `eq` is limited to non-numeric primitives.
Array indexing produces an option unless a tuple index is a known in-range
literal.

### 6.1 Flow positions

A **flow position** is a place where a value lands in a place of declared
type: a `let` initializer, a `return`, a thrown value, a record field, an array
item, an assignment target, a call argument. The static type of the value can
differ from the declared type (a record with more fields than the declared
one, a value where the slot is optional, a callback taking a narrower
parameter), so what a consumer does at the position (convert the value, check
that it may be widened, relate it to a signature) must be decided at every
position and at no position twice.

**Every flow site either converts to its target or is refused with a located
diagnostic; an opaque site is related at lowering to the checker-resolved
signature.** The shared home of the enumeration is `packages/tsir/src/flows.ts`:
`programFlows`, `functionFlows` and `constantFlows` return, per declaration,
every **flow site** `{ value, to, rule, path, span, checkOnly }`, every
**opaque site** `{ value, callee, index, path }`, and `targetOf(value)`, the
conversion target of a value node. The exactness analysis (EL-COMP-007), the
translator (EL-COMP-008) and the SMT encoder read these sites; none keeps its
own list of positions. This section changes no key, node or kind of TSIR, so
the `tsir/0.2` spelling is kept (§8).

**Which fields.** `FIELD_ROLES` in `packages/tsir/src/flows.ts` classifies
every field of every statement, expression, place, object source, array item,
object field and switch case as `data` (an id, a name, a flag, a type),
`operand` (a child whose value is consumed and lands at no declared type: a
condition, an operand of an operator, the receiver of a member call, a
spread's source, a statement block), or `flow(rule)`. Every `operand` carries a
one-line justification (`OPERAND_REASONS`). A field that holds a container
(`object.fields`, `spreadUpdate.fields`, `spreadMerge.sources`, `array.items`,
`switch.cases`) is an `operand`: the sites are the **element** records' own
`value` fields (`ExprField.value` is the slot, `ArrayItem.value` the element),
so a value is never counted twice. A new field is a compile error until it is
classified, and a classified field that is not enumerated fails the per-field
sweep of the test suite.

**Rules.** The target of a site is computed from its parent and the
enclosing context:

| Rule | Site value | Target (`to`) |
| --- | --- | --- |
| `declared` | `let.init`, when not `null` | `let.type` |
| | a constant's `value` (path `value`) | the constant's `type` |
| `place` | `assign.value` | local place: the local's declared type<br>field place: the record slot of the base place's type<br>index place: the element of the base place's array type (a map: its value; a tuple: the element at a literal index, or the common element type of a tuple whose elements are all one type; at any other index of a tuple the opaque type)<br>the base of a field or index place is looked through an option (a narrowed `o.opt`) to its payload<br>a property of a value that is no record: an array's or tuple's `length` is `num`; any other (a library or opaque value's property, an element of a string) has the opaque type, a site nothing converts or checks at |
| `result` | `return.value` | the enclosing result |
| | a lambda's expression body | the enclosing result |
| `thrown` | `throw.value` | the enclosing function's declared `throws`; no site when it is `null` |
| `self` | `cond.then`, `cond.else`, `logic.r`, `assumeCast.arg` | the parent's own `type` |
| | `logic.l` | the parent's own `type`; **no site when `op` is `and`** (`a && b` yields `a` only when it is falsy, a primitive) |
| `castTo` | `assumeCast.arg`, when `to` differs from `type` (canonical key, `readonly` ignored) | `to`; the site is `checkOnly`: exactness checks it, no conversion happens there |
| `slot` | `ExprField.value` of `object` | the slot of the record `{ k: "ref", decl }` |
| | `ExprField.value` of `spreadUpdate`, and of the `props` of `spreadMerge` (at any depth of `when`) | the slot of the node's `type` |
| | all of the above | an optional slot's target is `Option T` (`T` when the declared type is already an option), required and optional slots alike; a union's discriminant field is no slot (the variant constructor carries it) |
| `element` | an `item` of an `array` | the element type (a tuple: the element at the item's position); an array literal whose type is no array, or an item past the end of its tuple type, has no element site |
| | a `spread` item of an `array` | the array type |
| `parameter` | `call.args`, callee `v:` | the declared parameter of the program's function (or of a function-valued constant) |
| | `call.args`, callee `l:` | `params[i]` of the local's `fn` type |
| | `libCall.args` of a port operation (`pkg:effect/Context#Service.op`, EL-COMP-011 §10) | `params[i]` of the `fn` type of the call's `receiver`, the operation called; from a rest parameter on, the element of its list (the arguments are the call's own, not packed); an **opaque site** when there is none |
| | any other `libCall.args`, `extCall.args` | `LibraryFlowFacts.parameterTypes(call)[i]`; an argument the facts do not type is an **opaque site** |

An argument past the end of a signature (an omitted optional parameter) has no
site. A `spreadMerge` `spread` value, `when` test and the receiver of a call are
operands: only the `props` fields of the node are slots.

**Context.** The walk threads a *result* and a *thrown* type. A function sets
them to its `result` and `throws`. A lambda whose `type` is a `fn` type sets the
result to that type's `result`; a lambda whose type is not a `fn` type keeps
the enclosing result. A `genBlock` statement whose enclosing result is an
Effect type (`lib pkg:effect/Effect#Effect` with three arguments, `A`, `E`, `R`:
the calling type of the zero-parameter lambda the front end builds for
`Effect.gen`, EL-COMP-011 §10) sets the result to `A`, so a `return` inside the
block is a `result` site at the success type the author declared (an explicit
type argument `Effect.gen<never, Len>`, a declared generator return type, or the
checker's inference), related like any other `return`. The error and
requirement channels are no data positions: a yielded effect's channels must
embed into the block's (TSL-E405, EL-COMP-011 §4). A `genBlock` whose enclosing
result is not an Effect type keeps the enclosing result. The thrown type is
always the enclosing function's. A module constant has neither.

**Locals.** The types of locals come from `let.type`, function parameters,
lambda parameters, a `forOf` binding (the element of the iterable's type: an
array or tuple element, a set element, a map entry tuple, `str` for a string)
and a `try` catch binding (the function's thrown type, else `opaque`). All
locals of a declaration are collected before any site is computed, because a
`let` may follow a use in a loop. A local, a callee or a record slot that
cannot be found is an internal error, never "no site".

**Types.** Alias chains are resolved through `packages/tsir/src/decls.ts`
(§3) whenever a rule needs a record or array shape; the `to` of a site keeps the
declared spelling (the unresolved `ref`), so a conversion names the declared
type.

**Library calls.** `LibraryFlowFacts.parameterTypes(call)` supplies, per
argument, the type the model calls it at (a callback argument: its `fn` calling
type), instantiated with the call's receiver, argument and result types. An
argument without a type, and every argument when the call is opaque, is an
opaque site. `NO_LIBRARY_FACTS` makes every library and external call opaque. A port
operation asks no fact: its type is in the program, so its sites are the same;
an external's Lean signature follows the call site, so an `extCall` argument is
never converted.

**Order and paths.** `sites` are in walk order (a field's site precedes the
sites inside its value; fields in `FIELD_ROLES` order). A site's `path` names
its position: `body[i]` for a statement of the function body; `.then[i]`,
`.else[i]`, `.body[i]`, `.default[i]`, `.cases[i].body[j]` for nested blocks;
the field name (`.init`, `.value`, `.l`, `.r`) for an expression field;
`.args[i]`, `.parts[i]` for expression lists; `.fields.<name>` for an object
field; `.items[i]` for an array item; `.sources[i]` for an object source; and
`value` for the root of a constant. Diagnostics name the path.

**One node, one target.** TSIR produced by the front-end is a tree, but
in-process TSIR may share subtrees. A node object reached at two positions
with different targets is an internal error (`TSIR node reached at two flow
positions`); a node at one position with two rules (`self` and `castTo` of an
`assumeCast`) is not.

### 6.2 Call forms (`libCall.form`, `tsir/0.3`)

A `libCall` of an ES built-in is one **call form** of its catalogue row: the row
(`@ts-lean/tsir/builtins`, keyed by the model id `lib:es/<Owner>#<member>`) lists the
forms the facade models for that member, and the front-end selects one, once, from the
row and the lowered types (`selectForm`). The choice is recorded on the node:

| `model` | `form` |
| --- | --- |
| `lib:es/…` (an ES built-in) | a `FormId` that belongs to the model's catalogue row, and `args.length` within the form's argument bounds |
| `pkg:…` (an adapter model) | `null` |

A `tsir/0.3` (or later) document states `form` on every `libCall`; the decoder refuses an ES
`libCall` without one, with a form of another row (or no `FormId` at all), with an
argument count outside the form's bounds, and a non-ES `libCall` whose `form` is not
`null`, with `ts-lean/tsir: libCall <model> at <file>:<line>: …`. The form names a call
**shape**; the forms of the Array rows are EL-COMP-014 §6.3, those of `Map`, `Set` and
`Math` EL-COMP-015 §2–§4. No Effect name is in the catalogue (a `pkg:` call has no
form). `model` stays the origin-exact id (ADR-EL-005); `form` is added beside it.
A consumer reads the recorded form and never re-derives it from the types.

## 7. Effects, assumptions, diagnostics, and models

`EffectSummary` records `throws`, mutated parameter ids, capture mutation,
async execution, and sorted library-effect ids. A parameter is mutated when a place below it
(a field, an element, or the storage a receiver-mutating built-in writes) is written, directly,
through a local alias or through a callee; assigning the parameter itself rebinds the callee's
name only and does not count. `ownership` is `null` only where the producer ran no ownership
analysis; the front-end fills it for every function it emits (EL-COMP-007 §2, §13). An assumption has an id, span,
note, and one of the following kinds: `cast`, `nonNull`, `any`, `tsIgnore`,
`external`, `numberInput`, `realm`, `compilerOption`, or `exact` (`tsir/0.4`: a declared
`//@ exact <param>` boundary, `a:exact.<fn>.<param>`, EL-COMP-007 §6; an unchecked assertion
about an argument's runtime own-key set, a caller obligation, not a cast in the source).
<!-- k:cast --> <!-- k:nonNull --> <!-- k:any --> <!-- k:tsIgnore -->
<!-- k:external --> <!-- k:numberInput --> <!-- k:realm --> <!-- k:compilerOption --> <!-- k:exact -->

A diagnostic is `{ code, category, message, span, hint? }`. Codes match
`TSL-E###`; category is `error` or `advisory`. Unsupported constructs MUST
produce a located diagnostic and MUST cause their enclosing declaration to be
omitted rather than partially represented.

Library model ids are stable registry keys, for example
`lib:es/Array#prototype.map`, `lib:es/Math#floor`, and
`pkg:effect/Effect#gen`. The ES ids and the call forms of a `libCall` (`libCall.form`,
§6.2) are the vocabulary of the built-in catalogue, `@ts-lean/tsir/builtins`
(`builtinRef`, `builtinRow`, `FORM_IDS`); `pkg:` ids are the adapters' own. <!-- k:lib --> Resolution uses declaration origins,
never source spelling alone: a `libConst` (`NaN`, `Infinity`, `undefined`, `Number.NaN`,
`Math.PI`, …) is produced only when the checker's symbol of the global it is read through is
the ES library's own, so a local, a parameter or an import spelled `NaN` or `Math` is that
binding (§5.1).

## 8. Version policy

`tsir/0` identifies this breaking-version family. Backward-compatible additive
changes use a minor spelling such as `tsir/0.1` and require consumers to state
their accepted range. Removing a node, changing the meaning or required shape
of a field, or changing canonical encoding produces `tsir/1` and an explicit
migration or refusal. Consumers never silently reinterpret an unknown version.

The schema, this inventory, and `packages/tsir/test/sample.tsir.json` form one
change unit. The TSIR test suite compares the complete set of `k` literals in
the exhaustive sample with the marker set in this document, so either side
drifting fails the merge gate.

### 8.1 Version history

| Spelling | Adds | Registered |
| --- | --- | --- |
| `tsir/0` | The contract of this document: envelope, identifiers, types, expressions, statements, declarations, canonical encoding; `TsirFunction.specs` filled from `//@ requires` / `//@ ensures`. | CCR-EL-095, CCR-EL-125 |
| `tsir/0.1` | The optional `extCall.receiver` key: a member call carries the value it is called on; a call with no receiver omits the key. | CCR-EL-141 |
| | The `spreadMerge` expression and its source list (`props`, `spread`, `when`), where the front-end used to refuse (`TSL-E214`). | CCR-EL-142 |
| | `TsirFunction.ownership` filled (EL-COMP-007 §2) where it was always `null`, the five `realm` assumptions on every module, and `mutatesParams` narrowed to a write below the parameter. | CCR-EL-152 |
| `tsir/0.2` | One `LocalId` per binding (§5.1): the first binding of a name in a declaration is `l:<name>`, a later one `l:<name>#<k>` (`k ≥ 2`); a declaration binds no id twice. No key, node or kind is new; the spelling of the ids of later bindings is, and a `tsir/0.1` consumer that parsed the text after the last `#` of an id would misread it, so the spelling changes. The ownership facts and `mutatesParams` of a function name bindings, so a parameter and a block-level binding of its name are no longer one entry. | CCR-EL-163 |
| `tsir/0.20` | The constants of a record (§3): an optional `constants` on a `record`, `{ name, value }` for each property that every value has with one string or boolean and that the record leaves out. Refused on a `tsir/0.19` (or older) document; an empty list, names that do not ascend, a name that is a field too, and a value that is not the `tag` of a union told apart by that name are refused in every version. The goldens differ from their `tsir/0.19` form by the lists of the variants of their unions and the manifest's `schemaVersion`; no Lean file of the corpus changes. | CCR-EL-425 |
| `tsir/0.19` | The marker of an optional field that admits a present `undefined` (§3): an optional `admitsUndefined: true` on a field with `optional: true`. Refused on a `tsir/0.18` (or older) document, and on a required field in every version. Two anonymous object types that differ by it are two records. The goldens differ from their `tsir/0.18` form by the marker, the name of an anonymous record that carries it, and the manifest's `schemaVersion`. | CCR-EL-406 |
| `tsir/0.18` | The record member of a `typeofUnion` (§3): a `ref` to a `record`, last, at most one and never beside an array, where the front end refused `TSL-E103` (`string \| Options`, `string \| Date \| Options`, `Date \| Options`). No key, node or kind is added; the decoder refuses such a member in a `tsir/0.17` (or older) document, and the bump keeps a `tsir/0.17` consumer, whose translator has no record constructor, from reading such a document. A union with a record member has no `tsl-value/0` form (EL-COMP-009). The goldens differ from their `tsir/0.17` form only by the manifest's `schemaVersion`. | CCR-EL-376 |
| `tsir/0.17` | The `Date` member of a `typeofUnion` (§3): the ES-lib `Date`, of tag `object`, in the place of the array member, where the front end refused `TSL-E103` (`string \| Date`); and the `typeTest` operation `instanceof` (§6), `value` `"Date"`. Both are refused in a `tsir/0.16` (or older) document; an `instanceof` test of another constructor is refused in every version. A union with a `Date` member has no `tsl-value/0` form (EL-COMP-009). The goldens differ from their `tsir/0.16` form only by the manifest's `schemaVersion`. | CCR-EL-360 |
| `tsir/0.16` | The array member of a `typeofUnion` (§3): an `array` of `string`-kind elements (or of the `undefined` option of one), of tag `object`, last and at most one, where the front end refused `TSL-E103` (`string \| string[] \| RegExpMatchArray`). No key, node or kind is added; the decoder refuses such a member in a `tsir/0.15` (or older) document, and the bump keeps a `tsir/0.15` consumer, whose translator and value codec have no array member, from reading such a document. The goldens differ from their `tsir/0.15` form only by the manifest's `schemaVersion`. | CCR-EL-347 |
| `tsir/0.15` | The option of both nils (§3): the front end writes `{ k: "option", some, none: "both" }` for `T \| null \| undefined` (an optional parameter `x?: T \| null`), where it refused `TSL-E123`. No key, node or kind is added (`both` reads in every version); the bump keeps a `tsir/0.14` consumer, whose translator refused to emit it, from reading such a document. The goldens differ from their `tsir/0.14` form only by the manifest's `schemaVersion`. | CCR-EL-346 |
| `tsir/0.14` | The plain-object marker of a `map` type (§3): an optional `plain: true` on a `map` whose value is a string-keyed plain object (`Record<string, V>`, an index signature), absent on an ES `Map`; the key of a plain `map` is a string in every version. The value codec decodes and encodes a plain `map` as a plain object (own keys in [[OwnPropertyKeys]] order), and its property reads are modelled own-property reads. Refused on a `tsir/0.13` (or older) document. The goldens differ from their `tsir/0.13` form by the marker on the `Record`-typed types of two corpus modules and the manifest's `schemaVersion`. | CCR-EL-328 |
| `tsir/0.13` | The relational comparison node `rel` (§6): `op` (`lt`, `le`, `gt`, `ge`), `l`, `r`, on two strings (code-unit order) or on a string, a number and a union of string and number members (ECMA-262 IsLessThan), where the front end refused `TSL-E212`. Refused on a `tsir/0.12` (or older) document; a `rel` whose operands are both numbers is refused in every version (two numbers compare with `num`). The goldens differ from their `tsir/0.12` form only by the manifest's `schemaVersion` (no corpus function compares strings). | CCR-EL-306 |
| `tsir/0.12` | The default-export mark (§2): an optional `defaultExport: true` on a function that is not an instance and whose statement is `export default function f(..)`; the module exports it as `default`, never as `f`. Refused on a `tsir/0.11` (or older) document; a mark on a function that is not `exported`, or on an instance, is refused in every version. DRT and the oracle tests call such a function through `default` (EL-COMP-009 §8). The goldens differ from their `tsir/0.11` form only by the manifest's `schemaVersion` (no corpus function is default-exported). | CCR-EL-300 |
| `tsir/0.11` | The instance link (§2): an optional `instanceOf: { name, default? }` on a function that is a monomorphized instance, the generic's source name and whether the module exports the generic as its default export. Refused on a `tsir/0.10` (or older) document; a link whose name is no identifier, or whose instance is not named `<name>__<key>`, is refused in every version. DRT and the oracle tests call the generic's export with an instance's arguments, and the source-map round trip reads the generic's name in an instance's span (EL-COMP-009 §8, EL-COMP-004). The goldens differ from their `tsir/0.10` form only by the manifest's `schemaVersion` (no corpus function is an instance yet). | CCR-EL-297 |
| `tsir/0.10` | The type declaration span (§2, §3): an optional `span` on every `TsirTypeDecl` kind, the statement of a named type or the earliest site of a synthesized one, in the declaring module's file. Refused on a `tsir/0.9` (or older) document; a span outside its module's file, or empty, is refused in every version. The EL-COMP-004 source maps read it (`spanSource: "tsir"` for every entry). The goldens differ from their `tsir/0.9` form by the spans and the manifest's `schemaVersion`. | CCR-EL-293 |
| `tsir/0.9` | The external contract (§2): an optional `contract: { modifies, captures }` on `TsirExternal`, each a list of argument places (`"receiver"` or an argument index) in place order without repeats; absent means uncontracted. Refused on a `tsir/0.8` (or older) document; a contract out of its spelling is refused in every version. R-External reads it (EL-COMP-007 §9). The goldens differ from their `tsir/0.8` form only by the manifest's `schemaVersion`. | CCR-EL-285 |
| `tsir/0.8` | Boolean variant tags (§3): a `union` discriminated by a boolean literal property (`success: true \| false`) carries the booleans as its variants' `tag`. Refused on a `tsir/0.7` (or older) document; in every version a union's tags are pairwise distinct and all strings or all booleans. The goldens differ from their `tsir/0.7` form only by the manifest's `schemaVersion`. | CCR-EL-277 |
| `tsir/0.7` | The declaration kind `typeofUnion` (§3): a union of members of distinct primitive kinds, discriminated by `typeof`. Refused on a `tsir/0.6` (or older) document; an ill-formed one (fewer than two members, a member with no `typeof` tag, tags repeated or out of order) is refused in every version. The goldens differ from their `tsir/0.6` form only by the manifest's `schemaVersion`. | CCR-EL-276 |
| `tsir/0.6` | The rest flag (§2, §3): `rest: true` on the last parameter of a function or lambda and on a `fn` type whose last parameter is the rest list, absent otherwise (never `false`). A call of a rest signature carries one `array` argument in the rest position. Optional, and refused on a `tsir/0.5` (or older) document. The goldens differ from their `tsir/0.5` form only by the manifest's `schemaVersion`. | CCR-EL-239 |
| `tsir/0.5` | The `TsirFunction.hoisted` key (§2): `true` on a function the source declares with a `function` declaration, absent otherwise (never `false`). Optional, and refused on a `tsir/0.4` (or older) document. The translator's declared-after rule for a constant skips a function with `hoisted` and nothing else (EL-COMP-008, `TSL-E502`). The goldens differ from their `tsir/0.4` form only by the manifest's `schemaVersion` (the corpus has no `function` declaration). | CCR-EL-230 |
| `tsir/0.4` | The assumption kind `exact` (§7): a declared `//@ exact <param>` boundary `a:exact.<fn>.<param>` (EL-COMP-007 §6), recorded as a `cast` until then. A `tsir/0.3` (or older) document that carries the kind is refused. The goldens differ from their `tsir/0.3` form only by the manifest's `schemaVersion`. | CCR-EL-235 |
| `tsir/0.3` | The `libCall.form` key (§6.2): the call form the front-end selected for an ES built-in (a `FormId` of the model's catalogue row), `null` for a `pkg:` model. Required on every `tsir/0.3` `libCall`, refused on an older document. The goldens differ from their `tsir/0.2` form only by this key and the manifest's `schemaVersion`. | CCR-EL-203 |

The rules stated since `tsir/0` without a new key, node or kind (the front-end did not
produce `option.none = "both"` before `tsir/0.15`, CCR-EL-148, CCR-EL-346; cyclic declaration groups and variant
records, CCR-EL-145; the scoping rule of §5.1, CCR-EL-160) hold for every accepted
version: they describe what a well-formed document of the family is. So do the
front-end changes that write existing shapes where it used to refuse or write `null`:
block-bodied lambdas in expression position (CCR-EL-146), the Effect adapter's `lib`
types, `libCall`s and `genBlock`s (CCR-EL-156), and `specs` filled on extraction
(CCR-EL-157; the field and its meaning are `tsir/0`'s, CCR-EL-125). The golden
manifest's declaration spans (CCR-EL-143) and the refusal codes added since belong to
the extraction report and EL-COMP-008, not to the TSIR shape. CCR-EL-162 (EL-COMP-007 §6/§10)
adds facts in the existing `assumptions` field with existing kinds and is format-neutral in the same
way: `a:realm.6` is a sixth `realm` assumption on every module (the CCR-EL-152 row's five are now
six), a declaration that relies on it carries a located `realm` assumption
`a:realm.6.<name>.<n>`, and a declared exact boundary is an assumption
`a:exact.<fn>.<param>` (an unchecked assertion about an argument's runtime type). CCR-EL-162
recorded it with the existing kind `cast`; CCR-EL-235 gives it the kind `exact`, a version step
(`tsir/0.4`, below).

### 8.2 Accepted range

Producers write `tsir/0.20`. Every decoder of `@ts-lean/tsir` (`decodeTsirProgram`,
`decodeTsirModule`), and through them the translator (its tests read the corpus goldens with `readTsirGoldens`), the corpus
generator (which also writes the corpus source maps and DRT oracles) and the source-map
gate, accepts exactly `tsir/0.20`, `tsir/0.19`, `tsir/0.18`, `tsir/0.17`, `tsir/0.16`, `tsir/0.15`, `tsir/0.14`, `tsir/0.13`, `tsir/0.12`, `tsir/0.11`, `tsir/0.10`, `tsir/0.9`, `tsir/0.8`, `tsir/0.7`, `tsir/0.6`, `tsir/0.5`, `tsir/0.4`, `tsir/0.3`, `tsir/0.2`, `tsir/0.1` and `tsir/0`. The versions are spelled in one place,
`packages/tsir/src/version.ts` (`SCHEMA_VERSION`, `ACCEPTED_SCHEMA_VERSIONS`), and every
other producer or consumer names them through it.

- **Unknown versions are refused.** A document whose `schemaVersion` is outside the range
  (including a later minor such as `tsir/0.21`, and a missing one) is refused before its
  shape is decoded, with a message naming the accepted range.
- **Unknown keys are refused.** A key the schema does not declare, at any depth, is a
  decode error, never dropped (the codec runs with `onExcessProperty: "error"`; the open
  maps `project.compilerOptions` and `dependencies` take any key). So a document that
  carries an addition a consumer does not know fails loudly in that consumer even if its
  producer forgot to change the spelling, and an encoder refuses an in-memory value with
  an extra key instead of stripping it.
- **Reading `tsir/0` as `tsir/0.1` is lossless.** `tsir/0.1` only adds: an optional key
  whose absence means what it always meant (a call with no receiver), a node kind that
  never occurs in a `tsir/0` document, and facts in a field that `tsir/0` already had
  with the same meaning (`ownership`, the `realm` kind); the `mutatesParams`
  narrowing only lets a consumer refuse less, never accept what a `tsir/0` reading
  refused. So every `tsir/0` document decodes under the `tsir/0.1` schema to the same
  value, keeps its `schemaVersion`, and re-encodes to the same bytes. A document the
  front-end wrote under the `tsir/0` spelling while the withdrawn carve-outs were in
  force may already carry a receiver, a `spreadMerge` or ownership facts: it is a
  `tsir/0.1` document under the old spelling and reads as such. A document written
  before CCR-EL-141 by a front-end that dropped a member call's receiver reads as the
  receiver-less call it states; that loss happened in its producer, not in the reading.
- **Reading `tsir/0.1` (and `tsir/0`) as `tsir/0.2` is lossless.** The schema is the
  same, so every such document decodes to the same value. Its meaning is kept too: its ids are one per name, and §5.1 gives a repeated id
  the meaning it had (the inner binding shadows the outer one for the rest of its scope);
  a `tsir/0.2` consumer names the two bindings apart (the translator's
  `packages/translate/src/scoped-names.ts`) and every consumer that keys facts by id reads
  the scoped facts as before (the SMT encoder restores a shadowed binding at scope exit).
  A `tsir/0.1` document the front-end wrote for a bare block that shadows an outer local
  states the spliced scope (the block's binding visible to the rest of the list): that
  loss happened in its producer, and the reading keeps what the document states.
- **Reading `tsir/0.19` as `tsir/0.20` is lossless.** The schema differs by one optional key on a `record` (§3). A
  `tsir/0.19` document does not carry it, so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the
  same bytes. The one constant that its records leave out is the tag of a variant, which its union says. The decoder
  refuses the key in a document that declares `tsir/0.19` or older.
- **Reading `tsir/0.18` as `tsir/0.19` is lossless.** The schema differs by one optional key on a record field (§3). A
  `tsir/0.18` document does not carry it, so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the
  same bytes. It does not say which of its optional fields admit a present `undefined`; a consumer that generates values
  draws none for them. The decoder refuses the key in a document that declares `tsir/0.18` or older.
- **Reading `tsir/0.17` as `tsir/0.18` is lossless.** The schema is the same; the member rule of `typeofUnion` (§3) admits
  one more member. A `tsir/0.17` document never carries it (its producer refused such a union, `TSL-E103`), so it decodes
  to the same value, keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses a record member in a
  document that declares `tsir/0.17` or older.
- **Reading `tsir/0.16` as `tsir/0.17` is lossless.** The schema differs by one operation of `typeTest` (§6) and one more
  admitted member of `typeofUnion` (§3). A `tsir/0.16` document carries neither (its producer refused such a union,
  `TSL-E103`, and every `instanceof`, `TSL-E213`), so it decodes to the same value, keeps its `schemaVersion` and
  re-encodes to the same bytes. The decoder refuses both in a document that declares `tsir/0.16` or older.
- **Reading `tsir/0.15` as `tsir/0.16` is lossless.** The schema is the same; the member rule of `typeofUnion` (§3) admits
  one more member. A `tsir/0.15` document never carries an array member (its producer refused such a union, `TSL-E103`),
  so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses an
  array member in a document that declares `tsir/0.15` or older.
- **Reading `tsir/0.13` as `tsir/0.14` is lossless.** The schema differs by one optional key on the `map` type (§3). A
  `tsir/0.13` document never carries `plain` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes; each of its maps reads as an ES `Map`, which is how every `tsir/0.13`
  consumer read it (the front end refused every property read of a plain object, `TSL-E214`, T-P2-143). The decoder
  refuses the key in a document that declares `tsir/0.13` or older.
- **Reading `tsir/0.12` as `tsir/0.13` is lossless.** The schema differs by one expression kind (§6). A `tsir/0.12`
  document never carries a `rel` (no producer wrote one: the front end refused every relational comparison whose operands
  were not both numbers, `TSL-E212`), so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the same
  bytes. The decoder refuses the kind in a document that declares `tsir/0.12` or older.
- **Reading `tsir/0.11` as `tsir/0.12` is lossless.** The schema differs by one optional key on `TsirFunction` (§2). A
  `tsir/0.11` document never carries `defaultExport` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes, and a default-exported plain function in it reads as the function
  every `tsir/0.11` consumer took it for (called by its own name). The decoder refuses the key in a document that
  declares `tsir/0.11` or older.
- **Reading `tsir/0.10` as `tsir/0.11` is lossless.** The schema differs by one optional key on `TsirFunction` (§2). A
  `tsir/0.10` document never carries `instanceOf` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes, and every function in it, an instance included, reads as the plain
  function every `tsir/0.10` consumer took it for (called by its own name). The decoder refuses the key in a document
  that declares `tsir/0.10` or older.
- **Reading `tsir/0.9` as `tsir/0.10` is lossless.** The schema differs by one optional key on every type declaration
  (§2, §3). A `tsir/0.9` document never carries a type declaration `span` (no producer wrote one), so it decodes to the
  same value, keeps its `schemaVersion` and re-encodes to the same bytes; a span is a location, so its absence changes no
  declaration's meaning (a source map reports such a type `ts: null`, EL-COMP-004). The decoder refuses the key in a
  document that declares `tsir/0.9` or older.
- **Reading `tsir/0.8` as `tsir/0.9` is lossless.** The schema differs by one optional key on `TsirExternal` (§2). A
  `tsir/0.8` document never carries `contract` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes, and every external in it is uncontracted, which is how every
  external was judged before `tsir/0.9` (R-External refused every writable hand-off to one). The decoder refuses the key
  in a document that declares `tsir/0.8` or older, so an external is never read with a contract its spelling does not have.
- **Reading `tsir/0.7` as `tsir/0.8` is lossless.** The schema differs by the value domain of a variant's `tag` (§3). A
  `tsir/0.7` document never carries a boolean tag (its producer refused a union discriminated by one, `TSL-E103`), so it
  decodes to the same value, keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses a boolean
  tag in a document that declares `tsir/0.7` or older.
- **Reading `tsir/0.6` as `tsir/0.7` is lossless.** The schema differs by one declaration kind (§3). A `tsir/0.6`
  document never carries `typeofUnion` (its producer refused such a union, `TSL-E103`), so it decodes to the same value,
  keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses the kind in a document that declares
  `tsir/0.6` or older. A module decoded on its own (`decodeTsirModule` without the program's declarations) accepts an
  enum member naming a declaration it was not given; a whole program, or a module decoded with its context, requires that
  declaration to be an `enum`.
- **Reading `tsir/0.4` as `tsir/0.5` is lossless.** The schema differs by one optional key (§2). A `tsir/0.4` document never
  carries `hoisted` (its producer did not tell a `function` declaration from an arrow `const`), so it decodes to the same
  value, keeps its `schemaVersion` and re-encodes to the same bytes, and no function in it is hoisted: a consumer that
  needs the fact (the translator's rule for a constant that reaches a function declared below it) takes its absence as
  "not hoisted" and keeps refusing, which is the conservative reading. The decoder refuses the key `hoisted` in a document
  that declares `tsir/0.4` or older, and `hoisted: false` in every version, so a function is never read with a fact its
  spelling does not have.
- **Reading `tsir/0.3` as `tsir/0.4` is lossless.** The schema differs by one member of the assumption kinds (§7). A
  `tsir/0.3` document never carries `exact` (its producer recorded a declared exact boundary as a `cast`), so it decodes
  to the same value, keeps its `schemaVersion` and re-encodes to the same bytes; its `cast` boundary stays a `cast`
  (the id `a:exact.<fn>.<param>` is what identifies a boundary in a report, EL-COMP-013 §4). The decoder refuses the
  kind `exact` in a document that declares `tsir/0.3` or older, so a boundary is never read with a kind its spelling
  does not have.
- **Reading `tsir/0.2` (and older) as `tsir/0.3` is lossless.** A document of version 0.2
  or older never carries `libCall.form` (the decoder refuses the key there, as any key
  its version does not declare), and states every call by model and operand types. The
  decoder derives each `lib:es` `libCall`'s form with `selectForm` over the call's TSIR
  types (alias refs resolved over the declarations of the document, no checker facts)
  and sets it, and sets `null` on every other model, so a decoded document of any
  accepted version satisfies §6.2; it keeps its `schemaVersion`, and re-encodes to the
  same document plus the derived `form` keys (the "re-encodes to the same bytes" of the
  bullets above holds for the document without them). The derivation is the one the front-end's
  checker-assisted selection agrees with on every corpus call (the golden migration test
  strips the forms of every golden and re-derives them). A `libCall` that no form
  accepts (`new Map(m)`, a constructor shape the facade never modelled) fails decoding
  with `ts-lean/tsir: libCall <model> at <file>:<line>: …`: it was never translatable.
- **The golden manifest's schema input domains (T-P5-12).** The `tsir-goldens/1` manifest
  (`packages/tsir/src/goldens.ts`, `GoldenManifest`) has an optional key `schemaDomains`: one row
  `{ decl, param, paramName, schema: { module, name, exported }, span }` for each parameter of an
  extracted function (a function the front end refused has no TSIR and no row) that is declared with
  the decoded type of an Effect schema const (`typeof S.Type`; the Effect adapter's
  `schemaInputDomains`, EL-COMP-011 §6). `decl` is the function's TSIR id, `param` its zero-based
  parameter index and `paramName` its source name; `schema` names the const's module, its name, and
  whether the module exports it (a harness can import only an exported one, EL-COMP-009 §8.7); `span`
  is the parameter's declaration (name and type annotation). The rows are sorted by `decl` (code-unit order), then by `param`;
  the producer (`packages/cli/src/corpus.ts`, for the corpus goldens and `ts-lean extract --out`) writes the key on every manifest, empty when there is no such parameter. The
  manifest is decoded as strictly as the modules: every row and its `schema` must have exactly these
  keys, `param` is a non-negative integer, `exported` a boolean, `span` a source span, and any other key
  is refused; a manifest written before T-P5-12, without the key, reads as one with no schema domain.
  The key is a fact of the manifest, read by DRT (EL-COMP-009 §8.6, §8.7) and `verify` (EL-COMP-013 §4),
  not a TSIR shape: no node, key or kind of a module document changes, so it takes no version step.
- **Envelope-less modules take their container's version.** A module stored on its own
  (the corpus goldens under `fixtures/golden/tsir/`, the per-module files `ts-lean
  extract` writes next to `program.tsir.json`) has no `schemaVersion`; its container
  states it (the golden `manifest.json` key `schemaVersion`, the program index), and a
  reader passes that version to `decodeTsirModule`, which applies the same rules.
- **A migrated document keeps the producer's `contentHash`.** `contentHash` identifies the document as
  its producer wrote it (§1). Decoding a `tsir/0.2` (or older) document adds `libCall.form` to its ES
  calls, so the decoded tree no longer hashes to the stored value: the stored value is the hash of the
  older-spelling content, not a function of the decoded tree. The decoder does not recompute it (a
  recomputed value would give one produced artifact two hashes and leave a `tsir/0.2` report's recorded
  hash unverifiable against its own bytes). A verifier that wants to check it hashes the source document
  before decoding, or compares `contentHash` only on `tsir/0.3` and later documents; nothing in `src/` checks it today.

A further change to the schema is a new superseding decision (§8.1): its version is appended to the range
only if every earlier document reads losslessly under it, otherwise it is a `tsir/1` change.
