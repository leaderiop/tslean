# TypeScript 7 native API cookbook (verified against `typescript@7.0.2`)

> Every snippet here was exercised in the research probes (EV-06, EV-09, EV-18, EV-19, EV-20). Only `packages/front/src/tsapi.ts` may import these modules (CONVENTIONS §1).

## Modules

| Import | Gives |
|---|---|
| `typescript/unstable/sync` | `API`, `DiagnosticCategory`, `SymbolFlags`, `TypeFlags`, `ObjectFlags`, `SignatureKind`, … (synchronous IPC client to the bundled `tsgo`) |
| `typescript/unstable/ast` | `SyntaxKind`, node interfaces (`CallExpression.expression/.arguments`, …) |
| `typescript/unstable/ast/is` | `isCallExpression`, `isIdentifier`, … guards |
| `typescript/unstable/ast/scanner` | `skipTrivia(text, pos)`, `computeLineStarts`, … |
| `typescript/unstable/ast/utils` | `formatSyntaxKind`, `cast`, `tryCast`, … |

Declarations: `node_modules/typescript/dist/api/sync/api.d.ts` (Checker methods at lines ~207–330) and `dist/ast/ast.generated.d.ts`.

## Open a project and always close it

```ts
import { API, DiagnosticCategory } from "typescript/unstable/sync"

const api = new API({ cwd: repoRoot })                    // spawns the bundled tsgo
try {
  const snapshot = api.updateSnapshot({ openProjects: [tsconfigAbsPath] })
  const project = snapshot.getProjects()[0]              // or snapshot.getProject(tsconfigAbsPath)
  const { program, checker } = project
  // … work …
} finally {
  api.close()
}
```

- A **tsconfig is required**. For the corpus use `fixtures/tsconfig.json` (T-M0-04). For ad-hoc single files in tests, write a temp tsconfig under the test's temp dir with `"files": [abs]`.
- `program.getSourceFileNames()` includes lib and `node_modules` `.d.ts` files. Filter to the project's own files (`!program.isSourceFileFromExternalLibrary(sf) && !program.isSourceFileDefaultLibrary(sf)`).

## Diagnostics: gate on errors only (EV-20)

```ts
// `file` is a FILE NAME (DocumentIdentifier), not a SourceFile object: passing the object crashes ("Converting circular structure to JSON")
const diags = [...program.getSyntacticDiagnostics(fileName), ...program.getSemanticDiagnostics(fileName)]
const errors   = diags.filter(d => d.category === DiagnosticCategory.Error)
const advisory = diags.filter(d => d.category !== DiagnosticCategory.Error)   // e.g. Effect LSP 377xxx
```

`Diagnostic` = `{ fileName?, pos, end, code, category, messageText, … }`. Plugin suggestions (codes 377xxx from `@effect/tsgo`) are **advisory**, never refusals.

## Walking the AST

```ts
import { SyntaxKind } from "typescript/unstable/ast"
const sf = program.getSourceFile(absPath)!
sf.forEachChild(function visit(node) {
  if (node.kind === SyntaxKind.CallExpression) { /* node.expression, node.arguments */ }
  node.forEachChild(visit)
})
```

- Use **named fields** (`node.expression`, `node.arguments`, `node.parameters`, `node.body`), never positional children (TSL-M3).
- Offsets are **UTF-16** already (EV-09). `node.pos` includes leading trivia, so use `node.getStart(sf)` for the real start. Line/column: `sf.getLineAndCharacterOfPosition(start)` (0-based → add 1).

## Types and symbols: batch them

```ts
const types   = checker.getTypeAtLocation(nodes)      // arrays are accepted, one IPC round trip
const symbols = checker.getSymbolAtLocation(nodes)
checker.typeToString(type)                            // for messages only, never for logic
checker.getPropertiesOfType(type)                     // record fields
checker.getResolvedSignature(callNode)                // overload resolution
checker.getReturnTypeOfSignature(sig)
checker.getTypeArguments?.(typeRef)                   // generic instantiation (check availability in api.d.ts)
checker.isArrayType(t) / isTupleType(t)
checker.getNonNullableType(t)
```

EV-19 scale: 10,709 identifiers typed **and** symbol-resolved for qadi core in ≈ 0.6 s using per-file batches.

## Declaration origin (EV-18)

```ts
let sym = checker.getSymbolAtLocation(calleeExpr)
if (sym && (sym.flags & SymbolFlags.Alias)) sym = checker.getAliasedSymbol(sym)
const decl = sym?.declarations?.[0] ?? sym?.valueDeclaration   // a handle: { canonicalProject, index, kind, path }
const declPath = decl?.path                                    // canonical path; LOWER-CASED on macOS
```

- Package: walk up from `declPath` to the nearest `package.json` (compare case-insensitively, or map through `program.getSourceFileNames()` to recover the real casing), then read `name` and `version`.
- ES built-ins resolve to **`bundled:///libs/lib.es5.d.ts`** (etc.) in TS 7, not to files under `node_modules/typescript/lib`. Special-case the `bundled:///libs/` prefix → origin `lib:es`, and don't walk up to a package.json for them (review I3).
- A same-named **local** object (e.g. `const Effect = { gen }`) resolves into the user's file → **not** a library construct.
- `E.gen` with `import { Effect as E } from "effect"` resolves into `effect/dist/effect.d.ts` → `pkg:effect/Effect#gen`.

## Pitfalls seen in probes

- The installed binary may be **patched** by `@effect/tsgo` (`tsc --version` → `7.0.2+effect-tsgo.0.45.0`, H-9). Advisory 377xxx diagnostics come from that patch plus the project's plugin config.
- `SyntaxKind` numeric values differ from TS 5. Always compare against the enum, never hard-coded numbers (an early probe used `80` and matched nothing).
- zsh doesn't word-split `$VAR` in `for f in $FILES`, so use arrays or `find … -print0` in scripts (EV-06 rerun).
- The API process must be closed, or Node won't exit.
