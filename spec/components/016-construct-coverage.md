# EL-COMP-016 — Construct coverage (TSL-C4)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-016 |
> | Revision | 1.2 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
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
| `ForOfStatement` | modelled | `forOf` over arrays and strings |
| `ContinueStatement` | modelled | `continue`, single-level |
| `BreakStatement` | modelled | `break`, single-level |
| `ReturnStatement` | modelled | `return` with or without value |
| `WithStatement` | refused (TSL-E234) | TSL-E234 — `with` statements |
| `SwitchStatement` | modelled | `switch` with literal case matches; fall-through refused |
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
| `CallExpression` | modelled | `call`/`libCall`/`extCall` via origin + registry; Array.isArray → typeTest |
| `NewExpression` | modelled (Map/Set) or refused | `libCall` against registered constructor models; otherwise TSL-E205 |
| `TaggedTemplateExpression` | refused (TSL-E206) | TSL-E206 — tagged templates |
| `NoSubstitutionTemplateLiteral` | modelled | `lit` (string) |
| `ArrowFunction` | modelled (lambda) or refused | `lambda` with captures, an expression body or a block body (statement body, own scope, `return` returns from the lambda); a write through a capture is TSL-E302, through the lambda's own parameter TSL-E230; generators refuse TSL-E251 outside registered block owners |
| `FunctionDeclaration` | modelled | module-level function declaration; the body lowers with the statement lowering |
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
| `PrefixUnaryExpression` | modelled or refused | `-` → num neg, `!` → not; `++`/`--` desugar at statement level; others refuse |
| `PostfixUnaryExpression` | refused (TSL-E215) | TSL-E215 — `++`/`--` desugar at statement level |
| `BinaryExpression` | modelled or refused | type-directed: numeric ops, eq/ne, logic and/or/nullish, strConcat; loose equality E200, `in` E201, comma E204, invalid `+` mix E212, assignment E215 |
| `ConditionalExpression` | modelled | `cond` |
| `YieldExpression` | refused (TSL-E252) | TSL-E252 bare yield inside owned blocks; TSL-E238 outside |
| `ClassExpression` | refused (TSL-E214) | TSL-E214 — class expressions |
| `OmittedExpression` | n/a | sparse array holes are outside the verified subset |
| `AsExpression` | modelled | `assumeCast` with a recorded cast assumption |
| `NonNullExpression` | modelled | `assumeCast` with a recorded nonNull assumption |
| `SyntheticExpression` | n/a | synthetic; never appears in user code |
| `SatisfiesExpression` | modelled | erased: satisfies only checks, never converts |
| `TemplateSpan` | modelled | strConcat part |
| `JsxExpression` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxElement` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxSelfClosingElement` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |
| `JsxAttribute` | refused (TSL-E214) | TSL-E214 — JSX is outside the verified subset |

## Types (`SyntaxKind` type kinds)

| Construct | Status | v0 mapping |
| --- | --- | --- |
| `FunctionType` | modelled | `fn` type |
| `ConstructorType` | refused (TSL-E107) | TSL-E107 — constructor types |
| `ArrayType` | modelled | `array` |
| `TupleType` | modelled | `tuple`; rest/optional members refuse TSL-E115 |
| `OptionalType` | modelled | option wrapping |
| `RestType` | refused (TSL-E115) | TSL-E115 — rest members in tuples |
| `UnionType` | modelled | string-literal unions → enum; one-sided undefined/null → option; both null and undefined with another member → TSL-E123; discriminated unions; otherwise TSL-E103 |
| `IntersectionType` | modelled or refused | object merges → record; non-object members refuse TSL-E108 |
| `ConditionalType` | refused (TSL-E105) | TSL-E105 — unresolved conditional types |
| `InferType` | refused (TSL-E105) | TSL-E105 — infer types |
| `ParenthesizedType` | modelled | transparent |
| `ThisType` | refused (TSL-E214) | TSL-E214 — this types |
| `IndexedAccessType` | refused (TSL-E116) | TSL-E116 — unresolved indexed access |
| `MappedType` | refused (TSL-E106) | TSL-E106 — unresolved mapped types |
| `LiteralType` | modelled | `lit` |
| `TemplateLiteralType` | refused (TSL-E110) | TSL-E110 — template literal types |
| `ImportType` | refused (TSL-E214) | TSL-E214 — import types |
| `JSDocAllType` | n/a | JSDoc syntax only |
| `JSDocNullableType` | n/a | JSDoc syntax only |
| `JSDocNonNullableType` | n/a | JSDoc syntax only |
| `JSDocOptionalType` | n/a | JSDoc syntax only |
| `JSDocVariadicType` | n/a | JSDoc syntax only |

## Coverage test

`packages/front/test/construct-coverage.test.ts` pins this table to the
runtime `SyntaxKind` enumeration: every SyntaxKind name in the table must
exist, and every statement/expression kind the lowering dispatches on must
have a row. New constructs land here in the same change that models or
refuses them.
