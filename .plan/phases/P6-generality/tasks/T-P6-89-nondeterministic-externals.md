---
id: T-P6-89
title: "No call of a nondeterministic external is modelled as a constant: `Math.random()`, `performance.now()`"
phase: P6
lane: front
status: in-progress
owner: wf132-impl-T-P6-89
claimed_at: 2026-12-22T23:26Z
size: M
priority: critical-path
depends_on: [T-P6-60, T-P6-85]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/external-determinism.test.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "packages/front/test/fixtures/nondeterministic-externals/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/registry/index.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/substitution-base.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/input.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/thrown-type-long-chain.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-367
---

# T-P6-89 — nondeterministic externals

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
Two calls of a function whose result JavaScript does not fix by its arguments are never equal in the model by construction. Each such call is a fresh value, or the function is refused with a located diagnostic.

## Why
An opaque external is one Lean constant applied to its arguments, so two calls with the same arguments are provably equal. Measured on `main` `a373a39c8` with a scratch project: `performance.now() - performance.now()` and `Math.random() - Math.random()` are both `extracted` with no diagnostic. By the emission rule both are provably 0 (T-P6-60's review states it for `performance.now()`), and in Node both can be non-zero. This is the case H-18 (a) decided for `new Date()` and `Date.now()`.

## Read first
- [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (H-18 (a)), T-P6-60 (`packages/tsir/src/clock.ts`, `packages/front/src/effects.ts` `clockRefusals`), how externals are emitted (`packages/translate/src`) and which assumption the report names for them (spec 013)

## Instructions
1. Prove the wrong equality in Lean first, for both, and record what `ts-lean verify` reports (level, reliances): if an existing assumption already covers it, say whether its text really tells a reader that `f() - f() = 0` is assumed.
2. The general case is any external: `declare function next(): number`, a method of a library object, `crypto.randomUUID()`. List the classes and decide each: known nondeterministic, unknown, known pure. For an unknown one the model must not silently choose "pure"; if refusing it would refuse most of the corpus, keep it with a located reliance that says so, and record the measured count.
3. Prefer refusing over a new modelled effect in this task; a fresh-read model for randomness can be a later task.
4. The `touches` list is a first guess (`external-reads.ts` is a new file): list the exact files in the claim commit.


## Acceptance criteria
- [ ] `npx vitest run packages/front/test/nondeterministic-externals.test.ts` → exit 0: both measured functions no longer allow the equality; one row per class of instruction 2
- [ ] A probe theorem `elapsed = 0` over an extracted program does not compile, or the function is refused
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A model of randomness or of a monotonic clock.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T00:49Z · wf132-impl-T-P6-89 · in-progress → blocked
- Did: the rule, its tests, spec 008/013 (CCR-EL-367) are on the branch. One file is missing: `packages/front/test/lower-panic.test.ts`, held on `main` by T-P6-85 (§6 step 3(c)). Its five entries on `panic-packages/rest` (`call-flows.ts:469`, `:471`, `module.ts:1503`, `:1642`, `:1665`) expect callers of package functions to be extracted, and this task refuses them.
- Unblocking condition: T-P6-85 `done`. Then: rebase, §6.3 amendment for that file, apply the patch below, run the file and the §7 gates, hand off.
- The patch, run in a throwaway detached worktree (removed): 351 passed (load 34); the two `kill` entries keep their power (`certain` removed at `unionParts(restType)` and at `intersectionParts(type)`: the named kills fail). It applies to T-P6-85's branch.

```diff
diff --git a/packages/front/test/lower-panic.test.ts b/packages/front/test/lower-panic.test.ts
index 667dafa6a..bf863c3fc 100644
--- a/packages/front/test/lower-panic.test.ts
+++ b/packages/front/test/lower-panic.test.ts
@@ -3,6 +3,7 @@ import { tmpdir } from "node:os"
 import { join } from "node:path"
 import { afterAll, describe, expect, it } from "vitest"
 import { extractProgram } from "../src/extract.ts"
+import { LibraryRegistry, discoverAreaEntries, type LibraryModelEntry } from "../src/registry/index.ts"
 import { extractProgram as extractKeepingEffects } from "../src/lower/module.ts"
 import { probeNativeReads } from "../src/tsapi.ts"
 import { memoInTests } from "./support/extract-cache.ts"
@@ -63,6 +64,13 @@ import { memoInTests } from "./support/extract-cache.ts"
  * (with `PANIC_SITE_ALL=1` for every read of the line) narrow a run; `PANIC_STATIC=0`
  * skips the two source scans, so a mutation is judged by fault injection alone. */
 const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
+/** The default registry, every function of `tsl-shapes` declared deterministic: extraction refuses a caller of a package
+ * function whose result nothing fixes (T-P6-89), and a refused caller would hide a lost read of the external's record. */
+class ShapesRegistry extends LibraryRegistry {
+  override get(id: LibraryModelEntry["id"]): LibraryModelEntry | undefined {
+    return super.get(id) ?? (id.startsWith("pkg:tsl-shapes/") ? { id, kind: "fn", status: "opaque", deterministic: true } : undefined)
+  }
+}
 /** The panic fixture first (it holds the refusals the property is built around); the others reach the
  * contained reads it does not. A key already swept in an earlier fixture is not swept again. */
 interface Target {
@@ -230,7 +238,7 @@ async function run(target: Target, at: number | undefined, trace = false, sticky
           },
     )
     const project = projectOf(target)
-    const options = { repoRoot: project.repoRoot, ...(target.only === undefined ? {} : { onlyModule: target.only }) }
+    const options = { repoRoot: project.repoRoot, ...(target.package === undefined ? {} : { registry: new ShapesRegistry(await discoverAreaEntries()) }), ...(target.only === undefined ? {} : { onlyModule: target.only }) }
     const result = await (target.keepEffects === true ? extractKeepingEffects(project.tsconfig, { ...options, keepEffectComputations: true }) : extractProgram(project.tsconfig, options))
     const items = new Map<string, string>()
     const externals = new Map<string, string>()
```
