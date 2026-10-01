---
id: D-12
title: "H-13: should ADR-EL-002 be amended to add a seventh workspace package, @ts-lean/lean, for the Lean toolchain?"
status: decided
decided_by: claude (decision delegated by the human owner on 2026-10-01)
date: 2026-10-01
epics: [PIPE, TRK]
adrs: [ADR-EL-002, ADR-EL-003]
reopens: ["D-07 §Decision 'Package over A′' (the @ts-lean/lean package)", "D-10 §4 rejected-branch fallback (scripts/lib/resolve-lake.mjs)"]
human_gate: H-13
---

# D-12 — H-13 resolved: no seventh package; the Lean toolchain module stays a dependency-free leaf in `cli`

## Question

D-07 put the Lean toolchain adapter (`resolveLake`, the `LeanToolchain` port with its process and recorded adapters, `auditLibrary`, `readLakefile`, introspection) in a new package, `@ts-lean/lean`. That amends ADR-EL-002, an ADR accepted at the P0 exit, so it became human gate **H-13**. D-10 §4 started the module at `packages/cli/src/lean/` and left only T-PIPE-06, the promotion to a package, waiting on the gate. For the rejected branch it fixed a fallback: `scripts/lib/resolve-lake.mjs` plus check step 82.

The owner delegated the decision on 2026-10-01 ("do a deep investigation to take the decision on behalf of me").

## Method

Two independent, read-only investigations ran against `main` @ 87316129:
- One built the strongest evidence-backed case **for** the package.
- One built the strongest case **against** it.

Each had to list the weakest points of its own case and check every factual claim in D-07 and D-10 against the code. The key facts were then re-verified directly before deciding.

## Constraints

- **ADR-EL-002 package rules.**
  - The rules: `tsir` depends only on Effect Schema; `front` is the only package allowed to import TypeScript; `translate`, `drt` and `smt` consume `tsir`; `cli` composes them.
  - The translator "does not invoke TypeScript or Lean".
  - `drt` owns "generators, TypeScript runner, Lean oracle, comparator".
  - Its rationale is that "unstable APIs and generated artifacts cannot spread implicitly".
- **ADR-EL-003** isolates the unstable TypeScript checker API in one *module*, `front/src/tsapi.ts`, inside its only consumer. It is not a separate package.
- **C07.2 must close either way.** Every hard-coded toolchain path goes through one discovery point.

## Evidence (verified)

| Fact | Evidence |
|---|---|
| Only `cli` runs Lean in shipped code. | `cli/src/commands/verify.ts:208`, `commands/drt.ts:189,213`, `kernel-audit.ts`, `introspect.ts`. `drt/src/run.ts:179` spawns an oracle *binary* that cli builds; it never spawns `lake` or `lean`. |
| The other consumers are tests and scripts, using three operations: find `lake`, `lake build <target>`, `lake env lean <file>`. | Tests: translate has 7 files (via `test/support/lean-probe.ts:23-27`, which has 25 importers), plus `front/test/adapter-effect.test.ts:547-550`, `drt/test/run.test.ts:31,116` and `cli/test/axiom-audit.test.ts:19`. Scripts: 11 under `scripts/`, plus `spec/scripts/extraction-dashboard.ts:30`. In-flight T-P4-07 adds `scripts/drt-mutation.mjs:59,426`. |
| Workspace manifests enforce nothing here. | Every package is `private: true`, and P7 has no publish task. `smt/package.json` already depends on `@ts-lean/drt`, against ARCHITECTURE §3 (C06.4). 25 test files deep-import other packages' `src`. `drt/test/run.test.ts:7` imports `cli/src`. No manifest can stop a `spawnSync("lake")`. |
| A seam gate is needed in both options. | T-PIPE-06's own approved branch still relies on check step 82 rule (d) (T-PIPE-06:187). |
| Scripts already import `cli` sources. | `scripts/check-lean-axioms.mjs:40` (`cli/src/kernel-audit.ts`), `gen-corpus-lean.mjs:32`, `gen-tsir-goldens.mjs:17`, `tsl-census-e2e.mjs:361` (`cli/src/corpus.ts`). |
| The toolchain code depends on nothing. | `kernel-audit.ts` has no imports; `introspect.ts` imports only `kernel-audit.ts`. |
| D-10's fallback keeps the private adapters. | Only `resolveLake` moves to `scripts/lib/resolve-lake.mjs` (T-PIPE-06:142-145). The build, elaborate and diagnostics logic in `lean-probe.ts` and the other test helpers survives: about nine private adapters. No `packages/*/src` file imports from `scripts/` today, so `cli/src/lean/discovery.ts` re-exporting from `scripts/` would be a first. |
| The package would be cheap to wire. | `pnpm-workspace.yaml`, `packages/tsconfig.json`, `vitest.config.ts` and `typecheck:packages` all glob `packages/*`. The cost is the ADR amendment plus its CCR, ARCHITECTURE §2/§3, and T-PIPE-06's 47 touched paths across four packages at the end of the critical path. |

**D-07 and D-10 claims checked:**

| Claim | Verdict |
|---|---|
| "22 hard-coded paths in 21 files" | Undercount: 24 `…/.elan/bin/lake` spellings in 24 files, plus 2 `…/.elan/bin/lean`. |
| "Reached from four packages' tests" | Holds: translate, front, drt, cli. |
| "Nine scripts" | Undercount: 12, or 13 with T-P4-07's. |
| "Only a package makes it something the manifest enforces" | Refuted: a grep gate is needed either way, and manifests are not checked against ADR-EL-002 today. |
| "The same argument ADR-EL-003 made" | Only half right. The one-adapter point holds, but ADR-EL-003 chose a *module inside the sole consumer*. That precedent favours `cli/src/lean/`, the only runtime consumer's own module. |
| D-10 §4: "C07.2 closes either way" | Holds. |

## Options considered

### Option A — Accept H-13: the `@ts-lean/lean` package (D-07)

- **For:** one named, discoverable home for a second external toolchain. Test helpers in translate, front and drt get a legitimate one-way dependency, and ADR-EL-002's rationale about toolchain churn (H-7) applies.
- **Against:** the only runtime consumer is `cli`. The manifest would enforce nothing a grep gate doesn't already have to enforce. It reopens an ADR accepted at the P0 exit for a benefit that is mostly test convenience.

### Option B — Reject H-13 with D-10's fallback (`scripts/lib/resolve-lake.mjs`)

- Closes C07.2 for discovery only. The private build and elaborate adapters in test helpers survive, so locality stays poor.
- It would make a `packages/*/src` file import from `scripts/` for the first time.

### Option C — Reject H-13; `cli/src/lean/` is a dependency-free leaf that every Lean consumer imports (chosen)

- The toolchain module stays in its only runtime consumer, as ADR-EL-003 did for the TS checker.
- It is made structurally equivalent to a leaf package by a checked invariant rather than by a manifest: it imports nothing but `node:` built-ins and its own files.
- Tests in every package and all scripts import its `index.ts` directly. `lean-probe.ts` and the other helpers become thin wrappers over `build`/`elaborate`, so there is **one** adapter, not about nine.
- Check step 82 enforces the rules below.

## Decision

**H-13 is rejected: ADR-EL-002 is not amended, and no seventh package is created.** The Lean toolchain module is `packages/cli/src/lean/` (D-07's interfaces, unchanged), and it obeys these rules, enforced by `scripts/check-lean-seam.mjs` (check step 82):

| Rule | Statement |
|---|---|
| **L1: one spawner** | No file under `packages/`, `scripts/`, `spec/scripts/` or `tests/` spawns `lake` or `lean`, or spells an `…/.elan/bin/…` path, outside `packages/cli/src/lean/**`. The only exception is PIPE-01's frozen `EXEMPT_UNTIL` list, which only shrinks and is empty after T-PIPE-06. |
| **L2: a leaf** | `packages/cli/src/lean/**` imports only `node:` built-ins and files inside `packages/cli/src/lean/`. It never imports another `cli` module, another workspace package, or `scripts/`. |
| **L3: one door** | Code outside the module imports it only through `packages/cli/src/lean/index.ts`. |
| **L4: who may import** | `packages/cli/src/**`, any `packages/*/test/**`, `scripts/**`, `spec/scripts/**` and `tests/**`. No other package's `src/` may import it, because production Lean access stays in `cli` (ADR-EL-002: "the translator does not invoke Lean"). |
| **L5: narrow exemption to T-PIPE-05 rule (c)** | Rule (c) forbids tests outside `cli` importing `cli/src`. It exempts exactly `packages/cli/src/lean/index.ts`. L2 guarantees such an import pulls in nothing of the `cli` composition. |

**Revisit trigger.** Recorded so future reviews don't re-litigate this. Promote the module to a package only if either becomes true:
- a second package needs Lean in **shipped** code (not tests); for example, drt building its own oracle;
- the project decides to publish `@ts-lean/*` packages.

L2 makes the promotion a mechanical move.

## Rationale

- **Depth and locality are the same as the package.** There is one adapter and one discovery point, and every consumer goes through `index.ts`. Option C gets this without the manifest. Option B does not: its private adapters survive.
- **The seam is enforced where enforcement actually happens.** In this repository that is the grep gate. Manifests are private, unchecked, and already violated (smt → drt).
- **ADR-EL-003 is the matching precedent.** An unstable external toolchain gets a module inside its only runtime consumer.
- **No accepted ADR is reopened, and the human gate leaves the critical path.** T-PIPE-06 becomes an ordinary task.
- **Cost.** L2 costs one rule in an existing gate. It gives up only the "named package" discoverability, which a README line and ARCHITECTURE §3 recover.

## Interface sketch

```ts
// packages/cli/src/lean/index.ts: the only door (L3); a leaf (L2); D-07's interfaces unchanged
export { resolveLake, checkToolchainVersion } from "./discovery.ts"
export type { LeanToolchain, BuildResult, ElaborateResult, LeanDiagnostic } from "./toolchain.ts"
export { processToolchain } from "./process.ts"          // production adapter
export { recordedToolchain } from "./recorded.ts"        // test adapter (scenario recordings, re-run by a gate)
export { auditLibrary, readLakefile, ALLOWED_AXIOMS } from "./audit.ts"
export { introspect } from "./introspect.ts"

// packages/translate/test/support/lean-probe.ts: a thin wrapper, no spawn of its own (L1)
import { processToolchain, resolveLake } from "../../../cli/src/lean/index.ts"
export async function lean(text: string) { /* toolchain.build("TsLean"); toolchain.elaborate(file) */ }
```

## Consequences for the plan

- **T-PIPE-06** loses `human_gate: H-13` and its two branches. It is retitled to converge every Lean consumer on the leaf module:
  - re-point the translate, front and drt test helpers and all scripts, including T-P4-07's `drt-mutation.mjs`, to `cli/src/lean/index.ts`;
  - `lean-probe.ts` becomes a thin wrapper;
  - empty `EXEMPT_UNTIL`;
  - add L2 to L5 to check step 82 with red proofs;
  - add the rule and the revisit trigger to ARCHITECTURE §3 (a planning document; no ADR change and no CCR).
- **Removed from T-PIPE-06's `touches`:** `packages/lean/**`, the package manifests, `pnpm-lock.yaml`, `spec/decisions/002-workspace-package-layout.md` and `scripts/lib/resolve-lake.{mjs,d.mts}`. Its dependency edges stay (V8 ordering on the shared test files).
- **T-PIPE-05's** rule (c) text gains the L5 exemption. **T-PIPE-01/02** add L2 to the gate from the start, so the module is born a leaf.
- **T-TRK-01** no longer writes an H-13 row. The row is recorded as resolved in `.plan/DECISIONS-NEEDED.md`.
- **FINDINGS C07.2's** count is corrected (24 + 2 spellings).
- **Supersedes:**
  - D-07 §Decision's package choice. Its interfaces and everything else stand.
  - D-10 §4's "If H-13 is rejected" fallback.
  - T-PIPE-06's "approved" and "rejected" branches.

## Verification

- After T-PIPE-06:
  - `rg -n '\.elan/bin/(lake|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` finds nothing;
  - `rg -ln 'spawnSync|execFileSync|spawn\(' packages/*/test` shows no call whose command is `lake` or `lean`;
  - `node scripts/check-lean-seam.mjs` exits 0, and each of L1 to L5 is proven red with a scratch violation.
- `packages/cli/src/lean/**` imports only `node:*` and relative paths inside the module (L2, checked by the gate).
- `node .tasks/tracker.mjs` shows no H-13 warning.

## Open risks

| Risk | Mitigation |
|---|---|
| A later task needs Lean in a non-cli package's shipped code. | That is the revisit trigger. L2 makes the promotion a mechanical move, done under a new gate. |
| Test imports of `cli/src/lean` read as reverse edges. | L2 makes the module a leaf, and L5 is the only exemption and names one file. The same pattern already exists for scripts (`check-lean-axioms.mjs:40`). |
