# NAME — Lean spelling of a reference

**Goal.** One Lean name environment (`LeanNames`, in `packages/translate/src/lean-names.ts`) owns every spelling of a TSIR reference:
- module and file identity, and the TSL-E510 layout check;
- the module, External, Shapes and Oracle namespaces;
- declaration-site names and fully qualified references;
- each declaration's scoped locals and reserving fresh supply, with the call order checked inside.

There is no global root, and the id grammar (`idModule`/`idName`) lives in `@ts-lean/tsir`.

**Decision:** [D-05](../../decisions/D-05-translator-linking.md) (Decision 4, Consequences "Names" row, Migration step 3, Verification), reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md):
- §2: `packages/tsir/src/ids.ts` is the only parser of `v:`/`l:` ids.
- §6: the translator column.
- §8: order of `cli/src/commands/verify.ts`.
- §9: D-05's NAME-2, the deletion of `backward.ts`, became T-OUT-03, which rebuilds backward functions first.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C05.1 | A `var` reference is printed unqualified, a `call` qualified (T-P2-55's silent wrong constant) | T-NAME-01 |
| C05.2 | A module-global `leanRoot` is read implicitly by five spellers | T-NAME-01 |
| C05.3 | Hand re-spellings of qualified names, and about six copies of the id-grammar regex | T-NAME-01 (translator, cli) + T-OUT-02 (scripts, census, verify) |
| C05.4 | Callers keep the naming call order by hand; `stmt.ts` saves and restores `locals` | T-NAME-01 |
| C05.5 | `types.leanName` is a pass-through; `declName` has its own escaping | T-NAME-01 |

C05.6 (the dormant `backward.ts` with a third naming scheme) is in this epic's decision but is closed by [T-OUT-03](../OUT/tasks/T-OUT-03-backward-mode.md) (D-10 §9).

## Tasks

| Task | Size | Pri | What |
|---|---|---|---|
| [T-NAME-01](tasks/T-NAME-01-lean-names.md) | L | | `lean-names.ts` and `ids.ts`; the global root deleted; TSL-E510 moved into the translator; `forDeclaration` enforces order; corpus byte-identical |
| [T-NAME-EXIT](tasks/T-NAME-EXIT-name-exit.md) | S | | the exit gate, deletion check, residual list, glossary |

```mermaid
flowchart LR
  P255["T-P2-55 (.plan)"]:::plan
  REF01["T-REF-01"]:::ext
  PIPE01["T-PIPE-01"]:::ext
  PIPE02["T-PIPE-02<br/>(verify.ts audit as data)"]:::ext
  NAME01["T-NAME-01<br/>LeanNames + ids.ts"]
  NAMEX["T-NAME-EXIT"]
  OUT01["T-OUT-01"]:::ext
  OUT02["T-OUT-02<br/>(closes C05.3 scripts half)"]:::ext
  RUN05["T-RUN-05<br/>(RESULT_LOCAL in ids.ts)"]:::ext
  VAL04["T-VAL-04<br/>(shared translator tests)"]:::ext
  TRKX["T-TRK-EXIT"]:::ext
  P255 --> REF01 --> NAME01
  P255 --> NAME01
  PIPE01 --> PIPE02 --> NAME01
  NAME01 --> NAMEX --> TRKX
  NAME01 --> OUT01 --> OUT02
  NAME01 --> RUN05
  VAL04 --> NAME01
  classDef plan fill:#eef,stroke:#88a
  classDef ext fill:#f6f6f6,stroke:#aaa,stroke-dasharray: 3 3
```

## Sequencing
- **Translator column** (D-10 §6): T-P2-55 → T-BUG-04 → T-REF-01 → **T-NAME-01** → T-OUT-01 → …. No other epic's translator task lands between T-REF-01 and T-OUT-01.
- **Shared CLI and script files** (D-10 §8):
  - `cli/src/commands/verify.ts`: PIPE-01 → PIPE-02 → **NAME-01** → OUT-02 → PIPE-04 → CLAIM-02.
  - `cli/src/corpus.ts`: T-P2-55 → **NAME-01** → OUT-01 → OUT-02 → PIPE-04.
  - `scripts/tsl-census-e2e.mjs`: PIPE-01 → **NAME-01** → OUT-02 → PIPE-04.
  
  T-NAME-01 re-reads `verify.ts` after T-PIPE-02.
- **Shared translator tests:** `packages/translate/test/{oracle,throw-values,lone-surrogate-literals}.test.ts`: VAL-02 → VAL-04 → **NAME-01** → OUT-01 (edge `T-NAME-01 depends_on T-VAL-04`, added by the planner).
- **Export block.** `packages/tsir/src/index.ts`'s export block is append-only (D-10 §2). T-NAME-01 adds one line for `ids.ts`; T-RUN-05 later adds `RESULT_LOCAL` to `ids.ts`.
- **Transitional residuals**, each with the task that deletes it:
  - the `layout.ts` re-export shim for tests, and `scopeNames`' default root for hand-built test contexts → T-OUT-01;
  - the `moduleIdentity` export, and the transitional deep imports in `scripts/check-corpus-sourcemaps.mjs` → T-OUT-02.

## Expected CCRs
- **Spec 008** (T-NAME-01): the TSL-E510 producer becomes the translator (`lean-names.ts` `layoutProblems`). The TSIR-document half stays in `cli/src/corpus.ts` `tsirGoldenFiles`. This is a wording change to an append-only file.
- **No TSIR schema change.** `ids.ts` is functions over the existing grammar (D-10 §5), so there is no spec 005 change.

## Exit gate (T-NAME-EXIT)

| # | Check | Target | Command |
|---|---|---|---|
| 1 | Behaviour preserved | Corpus, maps and determinism byte-identical | `gen-corpus-lean.mjs --check`, `check-determinism.mjs --lean`, `check-corpus-sourcemaps.mjs` |
| 2 | Name probes | Unchanged assertions, passing | `pnpm vitest run packages/translate/test/{names,name-capture,shadowing,lean-reserved-names,cross-module-ref}.test.ts packages/cli/test/cross-module-ref.test.ts` |
| 3 | No global root | 0 hits | `rg -n "let leanRoot\|currentLeanRoot\|withLeanRoot" packages/translate/src packages/cli/src scripts` |
| 4 | Spellers only in `lean-names.ts` | 0 hits elsewhere | the deletion-check `rg` in T-NAME-EXIT |
| 5 | No id-regex copies | 0 hits in the translator and `cli/src/corpus.ts` | the id-regex `rg` in T-NAME-EXIT |
| 6 | `forDeclaration` order | Misuse throws | `pnpm vitest run packages/translate/test/lean-names.test.ts` |
| 7 | Residuals named | Each has its deleting task | the report's section 5 |

## Risks
| Risk | Mitigation |
|---|---|
| `idName` (source name) confused with the emitted local name (`l:x#2` → `«x#2»`) | `DeclarationNames.local` keeps `localName` semantics. This is a named pitfall in T-NAME-01, and the shadowing probes guard it |
| The root is part of the capture vocabulary (T-P2-43) | `isVocabulary` depends on the `LeanNames` root, and it is tested under two roots |
| TSL-E510 messages are pinned by CLI tests | They move verbatim, and the CLI tests stay unchanged |
| Many test files import `namespacePrefix` from `layout.ts` (about 23, including T-P2-56's `module-statements.test.ts`) | `layout.ts` stays a re-export shim until T-OUT-01 migrates every test (D-10 §6) |
