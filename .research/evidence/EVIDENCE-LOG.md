# Evidence log

Every KPI baseline and review claim in 08–10 cites an entry here. Each entry records the command, the raw result and what it shows.

- **Snapshot:** commit `590c3de` (HEAD, 2026-09-25). LOC and rule counts are taken with `git show HEAD:<file>`, because the working tree had uncommitted edits to `src/` from another session while this was collected.
- **Environment:** macOS (Darwin 25.6), Node v22.22.0, Lean `4.34.0` (repo `lean-toolchain`), `typescript` 7.0.2, `effect` 4.0.0-rc.117.
- **Probe hygiene:** every probe script ran from the session scratchpad or from a temporary `.scratch/` file that was deleted immediately. No repo file was modified.

---

## EV-01: Codebase size (HEAD)

`git show HEAD:<file> | wc -l`

| File | LOC |
|---|---|
| src/extract.ts | 4,743 |
| src/emitLean.ts | 1,876 |
| src/elir.ts | 368 |
| src/cli.ts | 367 |
| src/report.ts | 165 |
| src/parseTree.ts | 91 |
| src/effect-adapter.ts | 66 |
| **total src** | **7,676** |
| lean/ (EffectLean library) | 117 |
| proof/Proof/*.lean | 46 files, 4,468 LOC, 365 theorems/lemmas, 0 `sorry`, 0 `axiom` declarations |
| fixtures/apps | 47 TS fixtures; fixtures/corpus 67 TS (35 negative) |
| spec/subset/002 | 124 SUB-R rules |

## EV-02: Front-end fragility counts (`src/extract.ts` at HEAD)

| Measure | Count | Command |
|---|---|---|
| positional child reads `kids(x)[N]` | 89 | `grep -c -E "kids\([a-zA-Z.]+\)\[[0-9]\]"` |
| string `kind ===` comparisons | 294 | `grep -c "kind ==="` |
| name-text comparisons `.text === "…"` | 53 | `grep -c '\.text === "'` |
| synthesized nodes `synN(` | 92 | `grep -c "synN("` |
| refusal sites `fail(ctx` | 82 | `grep -c "fail(ctx"` |
| subset rules about types/widening/aliases/cross-module | ~30 / 124 | keyword grep over SUB-R rows (directional) |

## EV-03: Real-world extraction rate (qadi) and its trend

Source: `.reports/pilot/qadi-census.json` (el-census/0), plus `git log -- .reports/pilot/qadi-census.json` replayed commit by commit.

- **Now:** 226 / 554 declarations extracted = **40.8 %**. 42 modules, **8 / 42 with zero refusals**. 221 refusals.
- **Refusal ranking:** E043 85 (top-level values that aren't object literals or arrows, mostly Schema consts), E012 39 (generic types), E020 21, E026 13 (Promise/classes/regex…), E033 11 (loops), E011 11 (non-string unions), E014 8, E042 7, others ≤ 4.
- **Trend** (43 census commits, 2026-09-24 11:36 → 2026-09-25 10:47):

```text
105 → 114 → 121 → 123 → 125 (×5) → 136 → 138 → 139 → 149 → 155 → 155 → 156 → 157 → 156*
→ 167 → 169 → 170 → 174 (×3) → 175 → 196 → 199 → 202 → 207 → 209 → 209 → 213 → 220 → 220
→ 221 → 223 → 224 → 225 → 226 → 226
(*157 was a non-determinism bug in the extractor; corrected to 156)
```

- **Throughput:** the last 8 census commits added **+6 declarations in total (≈0.75 per commit)**. At that rate, the 221 remaining refusals would take on the order of **~290 more idiom rounds**. That's the quantitative case for replacing idiom-by-idiom growth (docs 06/07).
- **Determinism incident:** census commit `f7e7a4f` corrected a *non-deterministic* extraction count caused by leaked mutable context (`ctx.jsonNarrowed`). It was caught only by running twice and diffing.

## EV-04: `number → Nat` divergence, demonstrated on a shipped fixture

Fixture `fixtures/apps/ledger-service.ts` (`transfer`) vs its generated golden `fixtures/golden/ledger-service.lean` (`amount : Nat`, `balance : Nat`).

Real TS, run with Node `--experimental-strip-types` + `Effect.runSync`:

| Case | Input | TS result `accounts` |
|---|---|---|
| duplicate-from | `[{a,10},{a,3}]`, a→b, 5 | `[{a,5},{a,-2},{b,5}]` |
| negative-start | `[{a,-5}]`, a→b, 1 | `[{a,-5}]` (refused: −5 < 1) |
| fractional | `[{a,1}]`, a→b, 0.5 | `[{a,0.5},{b,0.5}]` |
| float-drift | `[{a,0.3}]`, a→b, 0.1 | `[{a,0.19999999999999998},{b,0.1}]` |

Generated Lean, `#eval` on the same "duplicate-from" input:

```text
"[(a, 5), (a, 0), (b, 5)]"
```

**What it shows:** on the same input, TS yields a balance of **−2** and the Lean model yields **0** (Nat truncated subtraction). The fractional and float cases **can't even be expressed** in the model, so every theorem over `Nat` silently excludes them. The proofs in `proof/Proof/TransferSafety.lean` and `LedgerAccounting.lean` are about the Nat model, and that restriction isn't surfaced as an assumption. Severity: **High (soundness / claim scope)**.

## EV-05: The extractor accepts code that `tsc` rejects

Command: `tsc -p <tmp tsconfig: strict, nodenext, files = fixtures/apps/*.ts>`. The same result came back through the TS 7 API `getSemanticDiagnostics`.

**10 of 47 fixtures have type errors**, yet all of them extract and several carry proved theorems:

| Fixture | Error |
|---|---|
| authorization-service.ts:34 | TS2322: `Effect<…, string, never>` not assignable to `Effect<Execution, "AuthorizationDenied", never>` |
| class-service-port.ts:30 | TS2322: `Effect<string, string, Directory>` not assignable to `Effect<string, string, never>` (an unsatisfied service requirement) |
| decisions-fail-closed.ts:49 | TS2322: error channel `string` vs `"AttributeStoreOutage"` |
| field-path-project.ts:112 | TS2345: `object` vs `Record<string, unknown>` |
| json-get-by-path.ts:41 | TS7053: implicit `any` index |
| policy-field-options.ts:34, policy-history-options.ts:34, policy-relationship-signature.ts:59/91/110 | TS2322: optional vs required property mismatches |
| service-port.ts:43 | TS2322: `Effect<User, string, AuditService \| DatabaseService>` not assignable to `Effect<User, "InactiveUser", never>` (error channel **and** unsatisfied requirements) |
| signature-history.ts:83 | TS2322: `Effect<number, string, SignatureHistory>` not assignable to `Effect<number, string, never>` (unsatisfied requirement) |

*(Corrected 2026-09-26 per the plan review. With `"target": "esnext"` the fixtures give exactly 12 errors in 10 files; without it, `tsc` adds 3 errors inside `effect`'s own `.d.ts`.)*

**What it shows:** without the checker, the front-end verifies programs that aren't valid TypeScript under strict settings. Several declared types that the extractor trusts (error channels, requirements `R = never`) are wrong. Severity: **High**. (Some messages depend on tsconfig flags; the Effect error-channel and requirement errors don't.)

## EV-06: Front-end performance, today vs the TS 7 API

All 47 `fixtures/apps/*.ts`:

| Front-end | Wall time | Output |
|---|---|---|
| `tools/tsgoparse` (47 process spawns) | **376 ms** | 597 KB JSON, syntax only, byte offsets |
| `typescript/unstable/sync` (1 program) | **216 ms** total (92 ms program + 125 ms walk + batched typing) | 9,895 nodes, **3,163 identifiers typed** in batched `getTypeAtLocation`, semantic diagnostics included |

Single fixture (payment-service.ts): 69 ms program, 86 ms total (probe 1 in 04).

## EV-07: Lean 4.34 capabilities the blueprint relies on

Scratch files compiled with `~/.elan/bin/lean` (Lean 4.34.0):

| Capability | Result |
|---|---|
| TS-shaped `do` code (`let mut`, `for`, `if`, checked add) in `Except` | ✓ runs: `Except.ok 7`; overflow case gives `Except.error unsafeNumber` |
| `partial_fixpoint` over `Option` (non-tail recursion) | ✓ `some 3` |
| `partial_fixpoint` over plain `Except` (non-tail) | ✗ "Could not prove … monotone … missing `Lean.Order.MonoBind` instance" |
| `partial_fixpoint` over **`ExceptT E Option`** (non-tail) | ✓ `some (Except.ok 3)`, so ok / throw / div is available from core with no custom library |
| `grind` | ✓ proves a small Int fact |
| `mvcgen` loop proof (`sumPos xs = xs.sum` via invariant + `grind`) | ✓ proved, but Lean prints: **"The `mvcgen` tactic is experimental and still under development. Avoid using it in production projects."** |

**What it shows:** the `JsResult` design is feasible on core Lean *if* it's built as `ExceptT … Option` (or with a custom `MonoBind`/CCPO, as Aeneas does over interaction trees). `mvcgen` works but is officially experimental in 4.34, which is a real dependency risk for 07 §2.

> **Version note (2026-09-26):** the EV-07 spikes first ran on the elan default toolchain **4.34.1**. All four were re-run on the repo pin **4.34.0** (`lean +leanprover/lean4:v4.34.0`) with identical results.

## EV-08: Existing product KPIs and gates

- `.reports/data/kpis.json` (v2): KPI-01…KPI-25 are defined (coverage, proof coverage, extraction success, maintenance, DORA, TCB audit, translator defect rate, …).
- `.reports/data/extraction-dashboard.json`: positive 32/32 extracted and compiled, negative 34/34 correct rejections, misfires 0. That's on the *curated* corpus, which EV-03 shows doesn't represent real code (100 % vs 40.8 %).
- `.reports/g3/gate-run.txt`: vitest 20 passed / 5 skipped.
- Git: 106 commits between 2026-09-22 and 2026-09-25; 95 reference a CCR-EL item.

## EV-09: Probe of the TS 7 API (04)

See `04-probe-evidence.md`: checker types for `Effect.gen` calls, UTF-16-correct offsets with emoji and em-dash, 0 diagnostics on `payment-service.ts`.

## EV-11: String sort order diverges (emitter bug at HEAD)

`src/emitLean.ts:410-411` (HEAD) emits JS `.sort()` on strings as `mergeSort (· ≤ ·)`, which is Lean `String` order (Unicode code points). JS's default sort compares **UTF-16 code units**.

```text
node: ["！","\u{1F600}"].sort()          → ["😀","！"]   (0xD83D < 0xFF01)
lean: ["！","😀"].mergeSort (· ≤ ·)           → ["！","😀"]   (U+FF01 < U+1F600)
```

Any theorem about a sorted string list is about a different order than the program's once astral characters meet U+E000–U+FFFF. Severity: Medium (a latent bug in the current tool; found by the independent review, reproduced here).

Related, not reproduced: `src/emitLean.ts:363` lowers `===` to Lean `=` (structural equality). If the dialect admits `===` between object-typed operands, that differs from JS reference identity. **To check** in the current subset.

## EV-12: Lean verification API churn (Std.Do → Std.WP)

`gh api repos/leanprover/lean4/pulls/15290`: "feat: move `vcgen` to `Std.WP.Tactic` and deprecate the `Std.Do` proof mode", **merged 2026-09-24T14:34Z**. `import Std.WP` now provides `vcgen`, and `mintro`/`mspec`/… emit deprecation warnings.

`gh api …/pulls/14146`: "refactor: rename the `mvcgen'` tactic to `vcgen`", merged 2026-06-22 (so `mvcgen'` → `vcgen`; `mvcgen` was not renamed).

Combined with EV-07 (`mvcgen` prints "experimental … avoid in production" on 4.34.0), the Lean-side VC generation API is **actively moving**. Plan against `Std.WP` + `vcgen`, not `Std.Do`.

## EV-13…EV-17: Z3 spikes (doc 11)

Z3 5.1.0 (Python API), symbolic model of `transfer` (`fixtures/apps/ledger-service.ts`; JS semantics restricted to Int; first-match lookup, debit all matching entries, credit-or-append).

| EV | Query | Result | Time |
|---|---|---|---|
| 13a | total conserved by a successful transfer? | sat: all 3 entries named `1`, 1 → `0`, amount 1 (debited 3×, credited once) | 4.6 ms |
| 13b | new negative balance possible? | sat: duplicate entry with balance 0 → −1 | 1.2 ms |
| 13c | conservation in the Nat model | sat | 1.8 ms |
| 14 | conservation with unique names, N = 3/6/10 | unsat (holds, bounded) | 2.8 / 5.2 / 12.0 ms |
| 15 | Nat model ≠ JS model on the same non-negative inputs? | sat (automatic divergence witness) | 4.2 ms |
| 16 | 5 distinct precondition-satisfying inputs (amount > 1000) | 5 generated via blocking clauses | 4.5 ms |
| 17a | Float64 `x+y` inexact for safe-int operands, unbounded result | sat (witness near 2^52) | 3.4 s |
| 17b | Float64 `x+y` inexact when operands and result are safe ints | **unknown** (timeout) | 90 s |
| 17c | same via mixed Int ↔ Float64 conversion | no answer (killed) | > 300 s |

**What it shows:** Z3 is excellent for counterexamples, bounded checks, divergence search and input generation (milliseconds), and poor at proving the general IEEE lemma, which stays in Lean.

## EV-18: Declaration origin is available from the TS 7 API (replaces name-guessing)

Probe file with `import { Effect as E } from "effect"`, `import * as Arr from "effect/Array"`, and a *local* object named `Effect` with a `gen` method. For each call's callee: `checker.getSymbolAtLocation` → `checker.getAliasedSymbol` → `declarations[0].path`:

| Callee text | Resolved declaration path | Correct classification |
|---|---|---|
| `E.gen` (renamed import) | `…/node_modules/.pnpm/effect@4.0.0-rc.117/node_modules/effect/dist/effect.d.ts` | Effect library ✓ |
| `Effect.gen` (local look-alike) | the user's own file | NOT Effect ✓ |
| `Arr.map` | `…/effect/dist/array.d.ts` | Effect Array module ✓ |

Declaration handles expose `{canonicalProject, index, kind, path}`. **`path` is the canonical, lower-cased path on macOS**, so package detection must compare case-insensitively (or re-resolve through `program.getSourceFileNames()`).

## EV-19: TS 7 checker API at real-project scale (qadi core)

`qadi/packages/core` with qadi's own `tsconfig.src.json`: 42 files, 11,585 LOC, 30,068 nodes, **10,709 identifiers, every one typed and symbol-resolved** with batched `getTypeAtLocation` / `getSymbolAtLocation`, plus semantic diagnostics for every file. **Total 682–688 ms** (2 runs) → ≈ 59 ms per kLOC (TSL-P2 baseline).

## EV-20: Semantic diagnostics include Effect language-service suggestions

On qadi core, `program.getSemanticDiagnostics()` returned 20 entries, all with codes **377xxx** (Effect LSP rules, e.g. 377098 "This Schema number API accepts NaN…", 377019 "yield* Effect.fail…"). Plain `tsc -p tsconfig.src.json --noEmit` exits **0**. **What it shows:** the type-validity gate (ADR/TSL-S1) must gate on `category === DiagnosticCategory.Error` and treat plugin codes as advisory. Otherwise it would wrongly refuse a clean project.

## EV-21: Lean 4.34.x verification-condition API state

| Check (Lean 4.34.0 / 4.34.1) | Result |
|---|---|
| `mvcgen` (Std.Tactic.Do) | works; prints "experimental … avoid in production" |
| `vcgen` tactic | exists; prints "experimental drop-in replacement for `mvcgen`"; failed on the probe with `Unknown constant Std.Internal.Do.Triple.intro` |
| `set_option experimental.vcgen` | **unknown option** (it arrives with lean4 #15290) |
| `import Std.WP` | **module does not exist** in 4.34.x |

**What it shows:** on the pinned toolchain the only usable VC generator is `mvcgen`. `Std.WP` + `vcgen` (lean4 #15290, merged 2026-09-24) needs a future toolchain, hence the facade in ADR-EL-011 / plan T-P1-09.

## EV-22: End-to-end loop proof in the planned carrier (Lean 4.34.0, no sorry)

Carrier `ExceptT String Option` (it has both `ExceptT.instWP`/`Option.instWP` and `MonoBind`; `ExceptT … (OptionT Id)` lacks `MonoBind`). A TS-shaped `for…of` loop with overflow-checked addition is proved **never to fail under a bound and to return the sum**, using `mvcgen` + `simp_all` + `grind`. `#print axioms sumAll_ok` gives `[propext, Classical.choice, Quot.sound]` (standard; no `sorryAx`).

```lean
import Std.Tactic.Do
open Std.Do
abbrev JsM := ExceptT String Option

def MAXI : Int := 9007199254740991
def checkedAdd (a b : Int) : JsM Int :=
  if a + b ≤ MAXI then pure (a + b) else throw "unsafeNumber"

def sumAll (xs : List Nat) : JsM Int := do
  let mut acc : Int := 0
  for x in xs do
    acc ← checkedAdd acc x
  return acc

@[spec] theorem checkedAdd_spec (a b : Int) (h : a + b ≤ MAXI) :
    ⦃⌜True⌝⦄ checkedAdd a b ⦃⇓ r => ⌜r = a + b⌝⦄ := by
  mvcgen [checkedAdd]

-- Under a bound on the total, the loop never fails and returns the sum.
set_option maxHeartbeats 400000 in
theorem sumAll_ok (xs : List Nat) (hb : (xs.sum : Int) ≤ MAXI) :
    ⦃⌜True⌝⦄ sumAll xs ⦃⇓ r => ⌜r = xs.sum⌝⦄ := by
  mvcgen [sumAll]
  case inv1 => exact ⇓⟨cur, acc⟩ => ⌜acc = (cur.prefix.sum : Int)⌝
  all_goals mleave
  all_goals (try simp_all)
  all_goals (try grind [List.sum_append])
```

**What it shows:** the P1 design (JsResult carrier + checked JsNum + VC generation + `grind`) works today on the pinned toolchain, including a loop invariant over `cur.prefix`.

## EV-10: External facts (sources)

| Fact | Source |
|---|---|
| Aeneas pipeline, backends, limitations, External templates | https://github.com/AeneasVerif/aeneas (README); `backends/lean/Aeneas/Std/Primitives.lean` (`Result` over `RustEffect`, `partial_fixpoint_monotone`), lean-toolchain `v4.31.0`, 987★, Apache-2.0 (via `gh api`, 2026-09-25) |
| Charon ULLBC (CFG) / LLBC (structured), JSON | https://github.com/AeneasVerif/charon, arXiv 2410.18042 |
| SymCrypt scale (16.7 KLOC Rust / 237 KLOC Lean) | arXiv 2609.15648 |
| Oxlint type-aware = tsgolint on typescript-go | https://oxc.rs/blog/2026-07-22-type-aware-linting-stable |
| Cedar DRT (21 bugs by DRT/PBT, 4 by proofs) | arXiv 2407.01688 |
| mvcgen / Std.Do | https://lean-lang.org/doc/reference/latest/The--mvcgen--tactic/ |
| Strata (dialects, Laurel, Python front-end, "breaking changes") | https://github.com/strata-org/Strata |
| LemmaScript "Tech Preview" | https://github.com/midspiral/LemmaScript |
