---
id: T-PIPE-06
title: "Promote the toolchain module to @ts-lean/lean (ADR-EL-002 amendment) and route every package's tests through it"
phase: PIPE
lane: evidence
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-CLAIM-05, T-OUT-03, T-CHK-07, T-FLOW-07, T-RUN-04, T-P4-07, T-RUN-05]
human_gate: H-13
touches:
  - "packages/lean/**"
  - "packages/cli/src/lean/**"
  - "packages/cli/package.json"
  - "packages/translate/package.json"
  - "packages/front/package.json"
  - "pnpm-lock.yaml"
  - ".plan/ARCHITECTURE.md"
  - "spec/decisions/002-workspace-package-layout.md"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/permission-provenance.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/shapes.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/backward.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "scripts/check-lean-seam.mjs"
  - "scripts/lib/resolve-lake.mjs"
  - "scripts/lib/resolve-lake.d.mts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/pipeline/**"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/drt-mutation.mjs"
  - "scripts/check-steps/50-lake-tslean.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/52-lake-tslean-examples.mjs"
  - "scripts/check-steps/75-lake-corpus.mjs"
  - "scripts/check-steps/76-lake-proofs.mjs"
  - "scripts/check-steps/80-lake-oracle.mjs"
  - "scripts/run-check.mjs"
  - "scripts/gen-lean-tokens.mjs"
  - "scripts/dpg1-pack.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "spec/scripts/extraction-dashboard.ts"
  - "spec/components/013-tsl-report.md"
kpis: []
adrs: [ADR-EL-002, ADR-EL-003]
evidence: []
ccr: null
decision: [D-07, D-10]
findings: [C07.2]
fulfils: []
relates: []
---

# T-PIPE-06 — Promote the toolchain module to @ts-lean/lean (ADR-EL-002 amendment) and route every package's tests through it

## Goal
Every Lean invocation in the repository goes through one toolchain module, and check step 82 has no exemption left except the legacy `src/` (P7). How that looks depends on the human gate:

**H-13 approved** (the recommended branch):
- `packages/cli/src/lean/` becomes the dependency-free workspace package `@ts-lean/lean` (`packages/lean`).
- ADR-EL-002 and ARCHITECTURE §2/§3 record the seventh package.
- The translate and front test helpers reach Lean only through it. `lean-probe.ts` becomes a thin wrapper over `elaborate`.

**H-13 rejected** (D-10 §4: re-scoped, not dropped):
- `resolveLake`'s single implementation moves to the plain module `scripts/lib/resolve-lake.mjs`. `packages/cli/src/lean/discovery.ts` re-exports it, and the translate and front test helpers import it.
- No package is added and no ADR changes.

C07.2 closes either way.

## Why
C07.2, remaining part. After T-PIPE-01 and T-PIPE-05, the only `.elan/bin` spellings left outside the toolchain module are in:
- the translate test files `oracle`, `permission-provenance`, `recursive`, `shapes`, `spread-merge` and `backward`;
- `packages/translate/test/support/lean-probe.ts`, which is a third private toolchain adapter (`:14-31`);
- `packages/front/test/adapter-effect.test.ts:547`.

These are in check step 82's `EXEMPT_UNTIL` list. They cannot import `packages/cli/src/lean/` without a reverse edge from translate or front tests into the composing package, which is the edge T-PIPE-05's seam rule (c) forbids.

D-07 Option A argued that only a package gives each consumer a legitimate one-way dependency. That is the same argument ADR-EL-003 made for the TS checker. So promotion is a real ADR-EL-002 amendment, and only the human owner can make it (D-10 §4).

## Findings addressed
- **C07.2:** the last part. Every package's Lean access goes through the one module, and step 82's exemption list is empty apart from `src/**`.

## Decision
- **D-07 Decision 1** (the package `@ts-lean/lean`, no workspace dependencies) and **Option A′** (the fallback).
- **D-10 §4:**
  - only T-PIPE-06 carries H-13;
  - the H-13 row text below is the recommendation T-TRK-01 writes into `.plan/DECISIONS-NEEDED.md`;
  - if H-13 is rejected, T-PIPE-06 is re-scoped per the rejected branch, never dropped.
- **D-10 §8:** `.plan/ARCHITECTURE.md` order OUT-02 → CLAIM-05 → PIPE-06; `pnpm-lock.yaml` order SRC-01 → RUN-02 → PIPE-06.

### H-13 row (recorded by T-TRK-01; reproduced here verbatim so the gate and the task cannot drift)
> | **H-13** | Approve an ADR-EL-002 amendment adding a seventh workspace package, `@ts-lean/lean` (`packages/lean`, no workspace dependencies), which becomes the only code that spawns `lake`/`lean`, as `tsapi.ts` is for the TS checker (ADR-EL-003)? | T-PIPE-06 | **Approve.** The Lean toolchain has consumers in four packages' tests (translate, front, drt, cli) and nine scripts. A package boundary makes "only one module spawns Lean" something the manifest enforces rather than a grep, and the package depends on nothing. If rejected, T-PIPE-06 moves `resolveLake` to `scripts/lib/resolve-lake.mjs` and the finding still closes (D-10 §4). | open |

## Read first
- `.plan/DECISIONS-NEEDED.md`, the H-13 row. **Check its resolution before claiming;** this task is `needs-human` until it is resolved.
- `spec/decisions/002-workspace-package-layout.md` (ADR-EL-002) and `.plan/ARCHITECTURE.md` §2 (layout) and §3 (dependency rules).
- `packages/cli/src/lean/**`, as T-PIPE-01…04 left it. Its importers: `rg -ln "src/lean/|\.\./lean/|\./lean/" packages scripts spec/scripts`.
- `packages/translate/test/support/lean-probe.ts:14-31`, and the six translate test files and `packages/front/test/adapter-effect.test.ts:547` in the exemption list.
- `scripts/check-lean-seam.mjs` (`EXEMPT_UNTIL`), and `packages/*/package.json` for the workspace dependency style (`"@ts-lean/tsir": "workspace:*"`).
- ADR-EL-003 (the model for the single-adapter argument); PROTOCOL §8 (ADR changes need the human gate and a CCR).

## Deliverables
**H-13 approved:**
- **`packages/lean/`:**
  - `package.json` (`@ts-lean/lean`, private, `type: module`, exports `./src/index.ts`, no dependencies);
  - `tsconfig.json` extending `tsconfig.base.json`;
  - `src/**`, moved with `git mv` from `packages/cli/src/lean/**`.
- **Importers:**
  - `packages/cli/package.json` depends on `@ts-lean/lean: workspace:*`;
  - every cli importer (`commands/{verify,drt,analyze}.ts`, `pipeline/**`, `claims.ts`, `replay-target.ts`, cli tests, `test/fixtures/lean/drivers.ts`) imports `@ts-lean/lean`;
  - scripts import `../packages/lean/src/index.ts` (relative, as they do today): `check-lean-axioms.mjs`, `lean-scenarios.mjs`, `check-lean-seam.mjs`, check steps 50/51/52/75/76/80, `run-check.mjs`, `gen-lean-tokens.mjs`, `dpg1-pack.mjs`, `tsl-census-e2e.mjs` and `spec/scripts/extraction-dashboard.ts`, and `drt-mutation.mjs` (created by `.plan` T-P4-07, a direct dependency of this task);
  - `packages/cli/src/lean/` is deleted.
- **`packages/translate/package.json` and `packages/front/package.json`:** `devDependencies` gain `@ts-lean/lean: workspace:*`. Tests only: a production dependency would let `translate` invoke Lean, which ADR-EL-002 forbids.
- **`packages/translate/test/support/lean-probe.ts`:** a thin wrapper, `processToolchain(resolveLake())`, then `build(REPO, ["TsLean"])`, then `elaborate(REPO, { name: "probe", file, text })`. The six translate test files and `adapter-effect.test.ts` use it, or the port directly, instead of `spawnSync(join(HOME, ".elan/bin/lake"), …)`.
- **`pnpm-lock.yaml`:** regenerated with `pnpm install`.
- **`scripts/check-lean-seam.mjs`:**
  - the allowed directory becomes `packages/lean/src/`;
  - `EXEMPT_UNTIL` keeps only `src/**` (P7);
  - new rule (d): only `packages/lean/package.json` may declare a package named `@ts-lean/lean`, and no production `dependencies` entry for `@ts-lean/lean` appears in `packages/{tsir,translate,front,drt,smt}/package.json`.
- **`spec/decisions/002-workspace-package-layout.md`:** the amendment (seven packages; `lean → (nothing)`; `cli → front, translate, drt, smt, tsir, lean`; translate/front/drt tests may depend on `lean` as a devDependency). Its change record cites the H-13 resolution and the CCR.
- **`.plan/ARCHITECTURE.md`:** §2 lists `packages/lean/` and §3 gets the dependency row. Put the reason in its change note.
- **`spec/components/013-tsl-report.md`:** §1.2 step 4's pointer changes from `packages/cli/src/lean/audit.ts` to `packages/lean/src/audit.ts`.

**H-13 rejected** (re-scoped):
- **`scripts/lib/resolve-lake.mjs`:** dependency-free ESM holding `resolveLake`, `LeanToolchainMissing` and `toolchainHint`, moved verbatim from `packages/cli/src/lean/discovery.ts`, with `scripts/lib/resolve-lake.d.mts` for its types.
- **`packages/cli/src/lean/discovery.ts`:** re-exports them. Same interface, one implementation.
- **Test helpers:** `packages/translate/test/support/lean-probe.ts`, the six translate test files and `packages/front/test/adapter-effect.test.ts` resolve lake through `scripts/lib/resolve-lake.mjs`.
- **`scripts/check-lean-seam.mjs`:** allows `.elan` only in `scripts/lib/resolve-lake.mjs` and forbids it everywhere else; `EXEMPT_UNTIL` keeps only `src/**`.
- **Unchanged:** no ADR, ARCHITECTURE, package or lockfile change.

## Interface
Either branch keeps the interfaces T-PIPE-01…04 introduced (`resolveLake`, `LeanToolchain`, `processToolchain`, `recordedToolchain`, `auditLibrary`, `introspect`, `readLakefile`, `prepareWorkspace`). The only difference is the import specifier:
```ts
import { auditLibrary, processToolchain, resolveLake } from "@ts-lean/lean"            // approved (cli, and devDependency tests)
import { resolveLake } from "../../../scripts/lib/resolve-lake.mjs"                     // rejected (translate/front test helpers)
```

## Instructions
1. **Read the H-13 row.**
   - Unresolved: the task is `needs-human`, and you pick another task (PROTOCOL §10).
   - Resolved: follow the branch it names. A resolution that is neither approval nor rejection is a plan change (PROTOCOL §10): stop and report.
2. **Claim and reserve a CCR.** Approved branch only: ADR-EL-002, ARCHITECTURE and spec 013 change.
3. **Approved branch:**
   1. `git mv packages/cli/src/lean packages/lean/src`, then add `package.json` and `tsconfig.json`.
   2. Rewrite the imports: `rg -ln "src/lean/|\.\./lean/|\./lean/" packages scripts spec/scripts` gives the list, and every hit must be in this task's `touches`. A hit outside `touches` is a PROTOCOL §6.3 amendment (check the in-flight overlap first). `scripts/drt-mutation.mjs` (created by `.plan` T-P4-07) is listed in `touches`; this task depends on T-P4-07 directly (V10).
   3. Add the devDependencies, run `pnpm install`, and commit the lockfile.
   4. Rewrite `lean-probe.ts` and the six translate tests and the front test onto the port.
   5. Tighten `check-lean-seam.mjs`.
   6. Write the ADR-EL-002 amendment and the ARCHITECTURE §2/§3 rows.
4. **Rejected branch:** move `resolveLake` to `scripts/lib/resolve-lake.mjs`, re-export it from `packages/cli/src/lean/discovery.ts`, re-point the test helpers, and tighten `check-lean-seam.mjs`.
5. **Both branches:** `pnpm typecheck:packages`, `pnpm vitest run packages/translate/test packages/front/test/adapter-effect.test.ts packages/cli/test`, `node scripts/check-lean-seam.mjs`, `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** none. The toolchain interface's tests (`lean-toolchain`, `lean-audit`, `lean-scenarios`) move with the module in the approved branch, to `packages/lean/test/`, with the same assertions.
- **Moved (approved branch):** `packages/cli/test/lean-toolchain.test.ts`, `lean-audit.test.ts` and `lean-scenarios.test.ts` go to `packages/lean/test/`, so the package's tests live with it. `axiom-audit.test.ts` and `pipeline.test.ts` stay in `cli`, because they exercise cli behaviour and the scripts.
- **Kept unchanged (regression guards):**
  - the Lean-backed assertions of the six translate tests and `adapter-effect.test.ts`: only their Lean access changes, never an expectation;
  - `verify.test.ts`; check steps 50–82.

## Acceptance criteria
- [ ] `node scripts/check-lean-seam.mjs` → exit 0, with `EXEMPT_UNTIL` containing only `src/**`.
- [ ] `rg -n '\.elan' --glob '*.{ts,mts,mjs,js,cjs}' packages scripts spec/scripts` → matches only in `packages/lean/src/discovery.ts` (approved) or `scripts/lib/resolve-lake.mjs` (rejected).
- [ ] **Approved:** `rg -n "src/lean/" packages scripts spec/scripts` → no match; `cat packages/lean/package.json | jq '.dependencies // {} | length'` → `0`; `pnpm typecheck:packages` → exit 0.
- [ ] **Approved:** the ADR-EL-002 amendment and the ARCHITECTURE §3 row are present. `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm vitest run packages/translate/test packages/front/test/adapter-effect.test.ts packages/cli/test` → all pass, with the same test counts as before (record them).
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **Never ship a production dependency from translate or front on `@ts-lean/lean`.** It would let `translate` spawn Lean, which ADR-EL-002 forbids. Rule (d) of the seam gate catches it.
- **The branch comes from the resolution, not from the implementer.** If H-13 is still open, the task is `needs-human`. Do not start either branch speculatively.
- **The lockfile needs one install.** Only one install regenerates `pnpm-lock.yaml`; never edit it by hand.

## Out of scope
- New toolchain capabilities.
- Changing any interface. This task relocates or re-points only.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
