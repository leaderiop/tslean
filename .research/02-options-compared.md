# 02: Options compared

What we need from a front-end, in priority order. The order comes from `01` and from PRD §6.2: "use the compiler's own semantic model rather than implement a second TypeScript parser/type checker."

1. **Semantic fidelity**: symbols, resolved imports, and types that exactly match what `tsc` accepts.
2. **Trusted computing base (TCB) and reproducibility**: pinned through the lockfile, no out-of-tree builds (PRD §57, SEC-006).
3. **A typed AST with named fields**, so a TS upgrade shows up as a compile error instead of silently wrong matching.
4. **Low integration cost** in a TypeScript/Effect codebase (`extract.ts` is TS, and so are the tests and the check runner).
5. Performance. Only needs to be adequate.

## Summary table

| Option | Parser fidelity | Symbols / imports | **Types** | TCB / build | Fit | Verdict |
|---|---|---|---|---|---|---|
| **Status quo**: Go shim over `tsc/internal/parser` | exact | ✗ | ✗ | out-of-tree Go build, unpinned | untyped JSON | works, but is why `extract.ts` keeps growing |
| **oxc** (`oxc-parser` npm / Rust crates) | very high, but its own AST (ESTree/TS-ESTree-like), a *second* TS grammar | scopes and symbols (oxc_semantic), single file | **✗** (type-aware lint delegates to typescript-go through tsgolint) | Rust toolchain for crates, or a prebuilt napi binary | new AST to re-map; mismatch with TS's own AST | **Reject** |
| **swc** | high, its own AST | ✗ (only hygiene marks) | ✗ | Rust / napi | same as oxc | **Reject** |
| **Babel** `@babel/parser` | good; lags on new TS syntax | via `@babel/traverse` scopes | ✗ | JS | ESTree | **Reject** |
| **tree-sitter-typescript** | error-tolerant, CST, known to be inexact on TS edge cases | ✗ | ✗ | C / WASM | editor-oriented | **Reject** |
| **Biome** | high, its own CST | partial | ✗ (a type-inference effort exists, but it isn't `tsc`) | Rust | not an embeddable library | **Reject** |
| **Rust TS type checkers** (ezno, stc) | own implementations | yes | own, partial; stc is abandoned, ezno is experimental | Rust | can't handle Effect's heavy generics reliably | **Reject**: a *second* checker, which is exactly what PRD §6.2 forbids |
| **Full Rust rewrite** of the extractor and emitter | depends on the above | … | … | adds a whole language | throws away ~7.7k lines of working TS | **Reject** |
| **Extend the Go shim** to also run the binder and checker and serialize types | exact | ✓ | ✓ | same out-of-tree build problem, *more* Go | lots of bespoke serialization | viable, but strictly worse than the next row |
| **TS 7 native API**: `typescript/unstable/sync` (already installed, 7.0.2) | exact (same Go parser) | ✓ `getSymbolAtLocation`, `getAliasedSymbol`, `resolveName` | **✓ full `Checker`** | npm-pinned, bundled `tsgo` binary, no checkout | typed AST (`CallExpression.expression/arguments`), `SyntaxKind` enum, `forEachChild`, UTF-16 offsets | **Adopt** |
| `@effect/tsgo` 0.45 (already installed) | n/a | n/a | Effect-aware type parsers (in Go) | npm | LSP / diagnostics, not an extraction API | **Use as a reference / second gate**, not as the front-end |

## Notes per option

### oxc

- Excellent parser, very fast, and conforms to test262 and the TypeScript test suite. But the job here is **not** "parse TS faster". effect-lean runs on a handful of files per check, and the TS 7 checker already answered in about 86 ms (see `04`).
- **oxc doesn't have types.** Its own type-aware story (Oxlint type-aware, stable since July 2026) runs `tsgolint`, which "builds TypeScript programs using typescript-go". Adopting oxc for semantics would therefore still leave us calling typescript-go, just with an extra Rust hop in between.
- Its AST follows ESTree/TS-ESTree conventions, not TypeScript's node kinds. Every recognizer in `extract.ts` would have to be re-mapped (for example `ArrowFunction` → `ArrowFunctionExpression`, and the differences between `PropertyAccessExpression` and `MemberExpression`). That's churn with zero semantic gain.
- It also enlarges the TCB: a second TS grammar implementation whose edge-case behavior could differ from `tsc`, which is exactly what the "same-version directive" behind CCR-EL-004 set out to eliminate.

### Rust in general

Rust would help if we were CPU-bound, needed memory safety in a long-running service, or were extracting *Rust* source (as Aeneas does, with Charon). None of those apply. The Lean side has its own toolchain, and the extractor is a batch TS→ELIR translator. Rust would add a second compiled language, cross-platform binaries and napi glue, while leaving the actual bottleneck (semantics) where it is.

### TS 7 native API (`typescript/unstable/sync`)

- It ships inside the exact `typescript@7.0.2` the repo already pins, and spawns the bundled native `tsgo` over IPC (msgpack, `vscode-jsonrpc`).
- The surface (`dist/api/sync/api.d.ts`):
  - `API` → `updateSnapshot({ openProjects: [tsconfig] })` → `Project { program, checker }`
  - `Program.getSourceFile`, and `getSyntactic`/`Semantic`/`BindDiagnostics`
  - `Checker.getTypeAtLocation`, `getSymbolAtLocation`, `getAliasedSymbol`, `getResolvedSignature`, `getReturnTypeOfSignature`, `getPropertiesOfType`, `getTypeFromTypeNode`, `isTypeAssignableTo`, `typeToString`, `getConstantValue`, … Most methods also accept arrays, so calls can be batched and IPC round-trips stay low.
  - A typed AST under `typescript/unstable/ast` (named fields, a `SyntaxKind` enum, `is*` guards, a visitor and a factory).
- The catch: it's labeled **"unstable"**. The API can change between minors. Mitigations are in `03`.
- It satisfies PRD §6.2 literally ("use the compiler's own semantic model"). The current shim only satisfies it for syntax.

### `@effect/tsgo`

The Effect team's language service is built on typescript-go. It already contains Go-side "type parsers" that recognize `Effect<A, E, R>`, `Layer`, `Context.Service`, generator yields, and so on. It isn't a library we can call for extraction. But:

- (a) its recognition logic is the best reference for how to identify Effect constructs *by type* instead of by name;
- (b) running `effect-tsgo diagnostics --project` as a pre-gate would reject whole classes of anti-patterns before extraction even starts.
