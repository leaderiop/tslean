# TSIR v0: outline for implementers

> **Status:** planning reference (non-normative). The **normative** spec is written by T-P0-01 as `spec/components/005-tsir-v0.md`, and the executable schema lives in `packages/tsir/src/schema.ts` (Effect Schema). If this outline and the spec disagree, the spec wins. Update this outline only via a plan change.

## Design rules

1. **Typed:** every expression node carries `type: TsirType`, taken from the checker, not re-inferred.
2. **Resolved:** every name reference carries a `ref` to a declaration id (a local binding id, a module-level declaration id, or a library model id). The translator never resolves names.
3. **Structured control flow is preserved** (LLBC-like): `if`, `switch`, loops, `break`/`continue`, `return`, `throw`, `try`. The translator decides the Lean shape.
4. **Refusals are data:** unsupported constructs never produce partial IR. The declaration is omitted and a `Diagnostic` is emitted.
5. **Canonical JSON:** sorted keys, no absolute paths, spans in UTF-16 offsets, `schemaVersion: "tsir/0"`, `contentHash` = sha256 of the canonical JSON *without* the `contentHash` field.
6. **Tag field is `k`** (the repo's ELIR convention).

## Top level

```text
TsirProgram {
  schemaVersion: "tsir/0"
  project: { tsconfig: RelPath, compilerOptions: RequiredOptionsSnapshot, typescriptVersion: string }
  modules: TsirModule[]                      // sorted by path
  diagnostics: Diagnostic[]                  // refusals + advisory (category tagged)
  contentHash: string
}

TsirModule {
  path: RelPath                              // repo-relative, "/" separators
  types: TsirTypeDecl[]                      // named records, unions, aliases (monomorphized instances included)
  functions: TsirFunction[]
  constants: TsirConst[]                     // top-level const values (literals, arrays, objects)
  externals: TsirExternal[]                  // opaque callees this module references (by origin)
  assumptions: Assumption[]
}
```

## Declarations

```text
TsirFunction {
  id: DeclId                                 // "v:<module>#<name>" (values); types use TypeId "t:<module>#<name>" — TS allows a type and a value with the same name (6 corpus cases)
  name: string                               // TS name
  exported: boolean
  typeParams: []                             // v0: always empty (monomorphized instances are separate functions)
  params: { id: LocalId, name: string, type: TsirType }[]
  result: TsirType                           // for async/Effect: the adapter type (P5)
  throws: TsirType | null                    // union of thrown types (effect analysis), null = never throws
  effects: EffectSummary
  ownership: OwnershipFacts | null           // filled in P3
  body: TsirStmt[]
  span: SourceSpan
  specs: { requires: TsirExpr[], ensures: TsirExpr[] } | null   // from //@ annotations (PS-02)
}

TsirTypeDecl =
  | { k: "record", id, name, fields: { name, type, optional: boolean }[], exact: boolean }
  | { k: "union", id, name, tagField: string, variants: { tag: string, record: RecordRef }[] }   // discriminated only
  | { k: "enum", id, name, members: string[] }                         // string-literal unions
  | { k: "alias", id, name, target: TsirType }

TsirExternal { id: ExternalId, origin: Origin, params: TsirType[], result: TsirType, throws: TsirType | null }

Origin { k: "local", module, name } | { k: "package", pkg, module, export } | { k: "lib", name /* ES lib */ }   // no version here: versions live once in TsirProgram.dependencies (goldens don't churn on bumps)
```

## Types

```text
TsirType =
  | { k: "num" } | { k: "bigint" } | { k: "str" } | { k: "bool" } | { k: "undef" } | { k: "null" } | { k: "void" }
  | { k: "lit", value: string | number | boolean }                     // single literal type
  | { k: "ref", decl: DeclId }                                         // named record/union/enum/alias
  | { k: "array", elem: TsirType, readonly: boolean }
  | { k: "tuple", elems: TsirType[], readonly: boolean }
  | { k: "option", some: TsirType, none: "undef" | "null" | "both" }  // T | undefined / T | null
  | { k: "map", key: TsirType, value: TsirType }                       // key must be primitive (ADR-EL-012)
  | { k: "set", elem: TsirType }
  | { k: "fn", params: TsirType[], result: TsirType, throws: TsirType | null }
  | { k: "lib", model: LibModelId, args: TsirType[] }                  // e.g. Effect<A,E,R> (P5)
  | { k: "opaque", origin: Origin }                                    // unknown/external shape, never inspected
```

Refused in v0 (a diagnostic, not IR): non-discriminated unions of non-literals, index signatures (except `Record<string, V>` → `map`), conditional/mapped types that the checker can't reduce to one of the above, `any`, classes with inheritance, `symbol`, intersections that aren't record merges.

## Statements

```text
TsirStmt =
  | { k: "let", id: LocalId, name, type, mutable: boolean, init: TsirExpr | null }
  | { k: "assign", target: Place, value: TsirExpr }                   // Place = local | field path of an owned local (P3)
  | { k: "expr", expr: TsirExpr }
  | { k: "if", cond: TsirExpr, then: TsirStmt[], else: TsirStmt[] }
  | { k: "switch", scrutinee: TsirExpr, cases: { match: CaseMatch, body: TsirStmt[], fallsThrough: false }[], default: TsirStmt[] | null }
  | { k: "forOf", binding: LocalId, iterable: TsirExpr, body: TsirStmt[], label: string | null }
  | { k: "loop", kind: "while" | "doWhile" | "for", init: TsirStmt[], cond: TsirExpr | null, update: TsirStmt[], body: TsirStmt[], label: string | null }
  | { k: "break", label: string | null } | { k: "continue", label: string | null }
  | { k: "return", value: TsirExpr | null }
  | { k: "throw", value: TsirExpr }
  | { k: "try", body: TsirStmt[], catchBinding: LocalId | null, handler: TsirStmt[] | null, finalizer: TsirStmt[] | null }
  | { k: "genBlock", lib: LibModelId, body: TsirStmt[] }                // function* bodies owned by an adapter (P5)
```

Switch fall-through is refused in v0 (`TSL-E2xx`), except the empty-case grouping `case "a": case "b":`, which lowers to a multi-match.

## Expressions

```text
TsirExpr (every node also has: type: TsirType, span: SourceSpan) =
  | { k: "lit", value: JsonLiteral | { bigint: string } }
  | { k: "libConst", model: LibModelId }                               // NaN, Infinity, undefined, Number.MAX_SAFE_INTEGER, Math.PI …
  | { k: "var", ref: LocalId | DeclId }
  | { k: "field", obj: TsirExpr, name: string, optionalChain: boolean }
  | { k: "index", arr: TsirExpr, index: TsirExpr }                    // → option elem (noUncheckedIndexedAccess)
  | { k: "call", callee: DeclId | LocalId, args: TsirExpr[] }          // resolved user function
  | { k: "libCall", model: LibModelId, receiver: TsirExpr | null, args: TsirExpr[] }   // builtins & adapters
  | { k: "extCall", ext: ExternalId, args: TsirExpr[] }               // opaque
  | { k: "num", op: NumOp, args: TsirExpr[] }                         // add sub mul div mod neg lt le gt ge eq ne floorDiv …
  | { k: "strConcat", parts: TsirExpr[] }                             // `+` on strings, template literals
  | { k: "eq", strict: true, negate: boolean, l: TsirExpr, r: TsirExpr } // operands primitive-typed (P3 enforces)
  | { k: "logic", op: "and" | "or" | "nullish", l: TsirExpr, r: TsirExpr }   // short-circuit preserved
  | { k: "not", arg: TsirExpr }
  | { k: "cond", test: TsirExpr, then: TsirExpr, else: TsirExpr }
  | { k: "object", decl: DeclId, fields: { name, value: TsirExpr }[] }   // fields in declared order
  | { k: "spreadUpdate", base: TsirExpr, fields: { name, value: TsirExpr }[] }
  | { k: "array", items: ({ k: "item", value } | { k: "spread", value })[] }
  | { k: "lambda", params: { id, name, type }[], body: TsirStmt[] | TsirExpr, captures: LocalId[] }
  | { k: "typeTest", op: "typeof" | "isArray" | "tagEq" | "isUndef" | "isNull", arg: TsirExpr, value: string | null }
  | { k: "assumeCast", arg: TsirExpr, to: TsirType, assumption: AssumptionId }   // `as` / `!` → recorded (TSL-S4)
  | { k: "yieldStar", arg: TsirExpr }                                 // only inside genBlock (P5)
```

**Compound assignment and `++`/`--`** are desugared to `assign` + `num add/sub` (checked). **Numeric `===`/`!==`** on `num` operands lowers to `num eq/ne` (NaN rules); `eq` is only for non-numeric primitives. `index` on a **tuple** with a literal in-range index is direct (not an option).

**Numeric operators are chosen from types.** `+` with both operands `num` → `num add`; with a `str` operand → `strConcat`. Any other mix is refused (no implicit coercion in v0).

## Effect summary, assumptions, diagnostics

```text
EffectSummary { throws: boolean, mutatesParams: LocalId[], mutatesCaptures: boolean, async: boolean, libEffects: LibModelId[] }
Assumption   { id, k: "cast" | "nonNull" | "any" | "tsIgnore" | "external" | "numberInput" | "realm" | "compilerOption", span, note }
Diagnostic   { code: "TSL-E###", category: "error" | "advisory", message, span, hint? }
SourceSpan   { file: RelPath, start: number, end: number, line: number, column: number }   // UTF-16, 1-based line/col
```

## Library model ids (registry keys)

`<origin-kind>:<package-or-lib>/<module>#<export>[.<member>]`, for example:

- `lib:es/Array#prototype.map`, `lib:es/String#prototype.slice`, `lib:es/Math#floor`, `lib:es/JSON#parse`
- `pkg:effect/Effect#gen`, `pkg:effect/Effect#fail`, `pkg:effect/Schema#decodeUnknown`

Resolved from `getSymbolAtLocation` → `getAliasedSymbol` → `declarations[0].path` (EV-18). ES lib symbols resolve into `lib.*.d.ts` files of the TypeScript package.
