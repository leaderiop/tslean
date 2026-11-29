# CLAIM exit report

> **Task:** T-CLAIM-EXIT · **Measured:** 2026-11-29 on branch `tsl/T-CLAIM-EXIT-claim-exit`, cut from `main` `56449ee2` (the claim commit; code identical to `main`: the diff of this branch is this report, `.plan/GLOSSARY.md` and the task file) · **Author:** wf4-impl-T-CLAIM-EXIT
> **Verdict:** the exit gate of D-08 §Verification, as re-homed by D-10 §8, holds. Every check of the task's Instructions step 2 was run for real and passes. One check needs a reading note (section 4.1): the deletion pattern `type Verdict =|t\.axioms\.every` run over all of `packages/*/src` matches five lines. None of them is the deleted code. Three are other domains' `Verdict` types (the DRT comparison bucket, the constant-initialiser reference run, the call-flow rule answer), and two are shape validation inside `claims.ts`, the owner. The scoped forms that the owning tasks T-CLAIM-02 and T-CLAIM-03 used return no match. Nothing was fixed here.

All commands were run from the worktree `../tsl-T-CLAIM-EXIT`, with `TMPDIR=$PWD/.tmp`, ripgrep 15.2.0, lean 4.34.0, unpiped exit codes. The task's `rg -nE` form parses `-E` as `--encoding` in ripgrep 15 (found by T-SRC-EXIT and T-CLAIM-03/05 too), so the patterns were run with `rg -n -e`. Ripgrep regexes are already extended, and the pattern text is unchanged.

## 0. Every CLAIM task is done; C08.* closed

`node scripts/check-plan.mjs` → exit 0, `check-plan: 524 tasks valid` (2 warnings: both trackers stale on this branch, by design, PROTOCOL §2).

| Task | Status | Findings |
|---|---|---|
| T-CLAIM-01 | `done` | C08.1, C08.7 |
| T-CLAIM-02 | `done` | C08.1, C08.2, C08.5, C08.7 |
| T-CLAIM-03 | `done` | C08.3, C08.7 |
| T-CLAIM-04 | `done` | C08.4, C08.7 |
| T-CLAIM-05 | `done` | C08.4, C08.5, C08.6, C08.7, C08.8, C08.9 |
| T-CLAIM-06 | `done` | C08.1 |
| T-CLAIM-07 | `done` | C08.12 |
| T-CLAIM-08 | `done` | C08.10 |
| T-CLAIM-09 | `done` | C08.11, C08.14 |
| T-CLAIM-10 | `done` | C08.13 |

`.tasks/TRACKER.md` §5 (findings coverage) shows C08.1 … C08.14 all `closed`. The fulfils ledger shows `T-PS-07 | done | T-CLAIM-05 | done`. T-PS-07 is `done` in `.plan` (`.plan/phases/PS-smt/tasks/T-PS-07-claim-levels.md`). T-PS-09 (`depends_on: [T-PS-07]`) is therefore unblocked and `todo`. T-P6-03a/b/c no longer wait on T-PS-07. They still wait on T-P6-02, T-P5-05 and T-P5-06 (`todo`), which are outside CLAIM.

PASS.

## 1. One allowed-axiom list

```text
$ rg -n '"Quot.sound"' packages/*/src
packages/cli/src/lean/kernel-audit.ts:48:export const ALLOWED_AXIOMS: readonly string[] = ["propext", "Classical.choice", "Quot.sound"]
exit=0
```

This is exactly one TypeScript definition, in the toolchain module (D-10 §8; D-12 keeps it in `packages/cli/src/lean/`). Its users are `packages/cli/src/lean/index.ts:15` (re-export), `kernel-audit.ts:276` (the generated Lean `allowedAxioms`) and `packages/cli/src/claims.ts:15` (import), used at `claims.ts:112` by `judgeTheorem` (`rg -n 'ALLOWED_AXIOMS' packages/*/src`). PASS.

## 2. Producers carry no level words

```text
$ rg -n -e '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src
exit=1   (no match)
```

PASS.

## 3. One producer of level words

```text
$ rg -n -e '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'
exit=1   (no match)
```

PASS.

## 4. Deletion check

### 4.1 Deleted judgement code

```text
$ rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|ALLOWED_AXIOMS: ReadonlySet|PROVEN with a disallowed axiom|t\.axioms\.every' packages/*/src
packages/drt/src/compare.ts:368:export type Verdict =
packages/translate/src/model-run.ts:32:export type Verdict =
packages/front/src/lower/call-flows.ts:71:type Verdict = Settled | typeof NOT_APPLICABLE
packages/cli/src/claims.ts:520:  if (!obj(t) || !Array.isArray(t.axioms) || !t.axioms.every((a) => typeof a === "string") || ...
packages/cli/src/claims.ts:623:      const axioms = Array.isArray(t.axioms) && t.axioms.every((a) => typeof a === "string") ? ...
exit=0
```

The task expects "nothing" here. Each hit, classified:

| Hit | What it is | The deleted code it could be |
|---|---|---|
| `drt/src/compare.ts:368` | DRT case comparison bucket (`agree` / `outside` / `divergence` / `harness`), added by T-P4-05 on 2026-09-30 | none: a per-case comparison result, not a claim level. `judgeFidelity` turns the buckets into TESTED/REFUTED |
| `translate/src/model-run.ts:32` | a constant initialiser's reference run (`completes` / `fails` / `undecided`), added by T-OUT-17 on 2026-10-11 | none |
| `front/src/lower/call-flows.ts:71` | a local alias for a relation rule's answer (`Settled \| NOT_APPLICABLE`), added by T-FLOW-11 | none |
| `cli/src/claims.ts:520`, `:623` | shape validation (`every axiom is a string`) before `judgeTheorem` re-judges a recorded theorem | none: in the owner, and not the old PROVEN rule `t.axioms.every((a) => ALLOWED.has(a))` |

What D-08 deletes is `aggregateVerdict` and its `type Verdict` (`analyze.ts`), `ReplayVerdict` (`smt`), `verify.ts`'s `ALLOWED_AXIOMS: ReadonlySet` and its `t.axioms.every` PROVEN rule. The scoped forms that the owning tasks used return no match:

```text
$ rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|NO_QUERY_REASON = ' packages/cli/src/commands packages/smt/src     (T-CLAIM-03)
exit=1   (no match)
$ rg -n 'ALLOWED|t\.axioms\.every|kernelChecked &&|PROVEN with a disallowed axiom|PROVEN without the kernel replay' packages/cli/src --glob '!claims.ts' --glob '!**/lean/**'     (T-CLAIM-02)
exit=1   (no match)
$ rg -n 'ALLOWED_AXIOMS: ReadonlySet|PROVEN with a disallowed axiom|ReplayVerdict|function aggregateVerdict' packages/*/src
exit=1   (no match)
```

PASS, because the deleted code is gone. The literal pattern is too wide for `packages/*/src`: its `type Verdict =` and `t\.axioms\.every` alternatives also match unrelated code. This is a measurement-scope note, not a reopened task.

### 4.2 Old formats only in refusals

```text
$ rg -n 'tsl-report/0|smt-analyze/2|tsl-drt-report/0' packages/*/src
packages/cli/src/commands/verify.ts:543:  // Another format (a tsl-report/0) has another shape: refused whole, never half-read.
exit=0
```

The one hit is the comment on the refusal of an earlier verify format. No producer writes an old format. `claimInvariants` refuses any unsupported `format` and names its regeneration (`claims.test.ts` "claimInvariants: unsupported documents", "unsupported documents name their regeneration (C08.9)"). PASS.

## 5. Tests

```text
$ pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts
 Test Files  2 passed (2)
      Tests  219 passed (219)
   Duration  83.95s
exit=0
```

- **`claims.test.ts` covers every level and non-claim.** Each of the ten level words of `Claim` / `NoClaim` (`claims.ts:18-30`) is asserted as a `level:` in a test, counted with `rg -c 'level: "<L>"' packages/cli/test/claims.test.ts`: PROVEN 7, UNPROVEN 6, BOUNDED 5, TESTED 4, REFUTED 10, ASSUMED 5, unconfirmed 6, unknown 6, untested 7, stale 1 (plus `toMatchObject({ level: "stale" })` in `describe("freshness")`). There are 25 `describe` blocks, among them `judgeTheorem`, `judgeSpec`, `judgeFidelity`, `judgeAssumption`, `headline`, `theoremBoundaries`, `freshness`, `combineClaims: every level of every property` and `combineClaims: contradictions, freshness, the cross-property boundary, findings`.
- **The T-PS-21 table:** `claims.test.ts:56` "Each case mirrors a case of analyze.test.ts "bench entry verdict" / "aggregateVerdict" (T-PS-21)", followed by seven `[bench]` cases (unknown spec beside a bounded no-fail is not BOUNDED, and the reverse; a no-fail counterexample is unconfirmed or REFUTED; all bounded is BOUNDED; spec first; an unconfirmed spec counterexample; no answer is unknown) and three `[aggregate]` cases.
- **`analyze.test.ts` has no `describe("aggregateVerdict")`:** `rg -n 'describe\("aggregateVerdict' packages/cli/test/analyze.test.ts` → exit 1, no match.
- **`report.test.ts`** holds the D-08 cases: `:193` "T-PS-07: a PROVEN theorem whose axioms include sorryAx exits 1", `:204` "TSL-S8: a REFUTED spec whose replay record lacks input or result, or has confirmed: false, exits 1", `:225` "a stale module, a contradiction and a fidelity-refuted boundary each fail the document", `:97` stale smt module, `:104` contradiction, `:121` "two runs on the same inputs write byte-identical output", `:920` the corpus forged copy without the replay record.

PASS.

## 6. The gate

### 6.1 The corpus

```text
$ time node scripts/check-report-claims.mjs
check-report-claims: ok (329 declarations, 48 module hashes re-derived from a fresh extraction, 1 intended refutation(s) REFUTED and confirmed: v:apps/spec-claims.ts#grantIgnoringRevocation)
exit=0   36 s wall (loadavg 14.17 17.36 25.67, a shared machine)
```

PASS.

### 6.2 Tampered copies

The corpus document was built by hand with the gate's own five steps (`verify --gate`, `analyze`, `drt --profile pr`, `report`) into `.tmp/corpus/` (not tracked). `ts-lean report` exits 1 with `verdict fail` because of the intended refutation `v:apps/spec-claims.ts#grantIgnoringRevocation` (T-CLAIM-10). The corpus mode of the gate accepts it, and the path mode does not apply that list. Each tampered copy was therefore judged twice: by the path mode (the CLI), and by `checkCorpusClaims` (the corpus mode's judgement, imported from `scripts/check-report-claims.mjs`, without the fresh-hash re-derivation). On the untampered document the corpus judgement has 0 violations, and the path mode prints only the two `verdict is "fail"` lines.

| Copy | Path-mode gate | Corpus judgement | The located violation |
|---|---|---|---|
| untampered | exit 1 (only `verdict is "fail", not pass` / `because: … spec is REFUTED`) | 0 violations, exit 0 | none |
| `sorryAx` added to the PROVEN theorem `TsLeanProofs.CombiningAlgorithms.algorithms_distinguish_permit_then_deny` | **exit 1** | 4 violations, **exit 1** | `declarations[6].theorems[0].headline: recorded PROVEN { "level": "PROVEN" }, re-judged UNPROVEN { "level": "UNPROVEN", "reason": "depends on sorryAx" }` |
| the REFUTED spec of `grantIgnoringRevocation` with its replay record removed | **exit 1** | 4 violations, **exit 1** | `declarations[319].spec.evidence[0][0].replay: not a replay outcome with a boolean confirmed`; `intended refutation …: no counterexample confirmed by the TypeScript replay with the Lean oracle agreeing` |
| a TESTED fidelity headline (`batchDecide`) relabelled REFUTED with no evidence (extra probe) | **exit 1** | 10 violations, **exit 1** | `declarations[167].fidelity.headline: recorded REFUTED …, re-judged TESTED { "cases": 200, … }`, plus the missing `fidelity-refuted` boundaries on the theorems that reach it |

PASS. The probe script is not committed: it is a throwaway at the gate's public interface, and `report.test.ts:193`, `:204` and `:920` are the committed regression guards for the same cases.

### 6.3 Step 90 in `pnpm check`

See section 9. PASS.

## 7. Corpus content

`jq '.summary' .tmp/corpus/claims.json`:

```json
{ "ASSUMED": 2015, "BOUNDED": 1, "PROVEN": 1142, "REFUTED": 1, "TESTED": 84,
  "UNPROVEN": 0, "stale": 0, "unconfirmed": 0, "unknown": 96, "untested": 20 }
```

`report: 0 contradictions, 0 stale evidence entries, 0 replay findings`. Two runs of `ts-lean report` on the same inputs were byte-identical (`cmp` exit 0).

- **TESTED(K, seed) for every declaration DRT ran.** `drt/pr.json` ran 88 functions (`totals`: 17003 cases, 14991 agree, 2012 out of model, 0 divergences, 0 flaky, 0 harness). In the combined report, 84 of them have fidelity headline TESTED, and for every one K equals the DRT record's `agree` and the seed equals its `seed` (0 mismatches). The other 4 (`number-guard-erasure.ts`: `clampDepth`, `isBoundedValue`, `isInvalidPermits`, `isValidPermits`) are `untested` with "every one of 200 cases was outside the model": K = 0 agreeing cases. By the TESTED definition (K ≥ 1 agreeing cases, D-08, `judgeFidelity`) that is not a test and must not be reported as one. The 16 declarations DRT did not run are `untested` with DRT's reason. PASS.
- **A BOUNDED, REFUTED or unknown headline per analyzed function.** `smt.json` analyzed 98 functions, and the combined report has 98 spec headlines: BOUNDED 1 (`grantWhenAllowed`, depth 3), REFUTED 1 (`grantIgnoringRevocation`, witness `{allowed: true, revoked: true}` → `false`, smt-replay, confirmed by both replays), unknown 96 (mostly "no query planned: the function has no `//@ ensures` and its result is not a number"). PASS.
- **PROVEN theorems with their ASSUMED entries.** 1142 theorem rows, all PROVEN, each with at least one ASSUMED register entry (0 PROVEN rows with an empty `assumed`; e.g. `algorithms_distinguish_permit_then_deny` rests on `a:realm.1` … `a:realm.6`). The register has 36 entries, and all 329 declarations list their ASSUMED entries. PASS.

## 8. T-PS-07 (closed as delivered by T-CLAIM-05)

Its three acceptance lines, re-run verbatim:

| Line | Result |
|---|---|
| `node scripts/check-report-claims.mjs` exits 0 on the corpus report | exit 0, section 6.1 |
| a tampered report (PROVEN with `sorryAx`) makes it exit 1 | exit 1, section 6.2 |
| `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied | section 9 |

PASS.

## 9. Glossary and the full check

`.plan/GLOSSARY.md`, in alphabetical place:

- **New rows:** Claim level judgement, Combined claims report, Contradiction, `fidelity-refuted`, Stale evidence.
- **Extended rows:** TESTED(K, seed) gains "K = agreeing cases", and ASSUMED gains "each register entry is one ASSUMED claim".

No row is duplicated.

The full check ran on this branch, detached, with `TMPDIR=$PWD/.tmp`:

```text
$ pnpm check
> check-step 90-report-claims.mjs: ts-lean report: the corpus's combined per-property claims report, re-judged (TSL-S8; T-CLAIM-05, EL-COMP-013 §7)
check-report-claims: ok (329 declarations, 48 module hashes re-derived from a fresh extraction, 1 intended refutation(s) REFUTED and confirmed: v:apps/spec-claims.ts#grantIgnoringRevocation)
  90-report-claims                                                    31977 ms  ok
 Test Files  1 failed | 309 passed (310)
      Tests  3 failed | 10599 passed (10602)
KNOWN-FAILURE tests/differential/evaluate-decision.differential.test.ts > INV-QD-018 … (3 tests, the known baseline)
run-check: all steps passed
exit=0   950 s wall (loadavg 11.16 15.70 24.28 at start, 28.68 23.04 23.29 mid-run)
```

Step 90 is green. The only failing tests are the three known `evaluate-decision.differential` tests, so baseline-only is yes. No load flake needed a re-run. PASS.

`node .tasks/tracker.mjs` (acceptance line 4):

- On this branch it exits 1 with `.tasks/TRACKER.md is stale` only, which is the branch-by-design staleness (R2).
- In a throwaway detached checkout of this branch's HEAD, after `node scripts/check-plan.mjs --write` (removed afterwards, nothing committed), it exits 0: `tracker: 244 tasks, 253 findings, 12 decisions valid`.
- On `main` `56449ee2` (the primary checkout, read-only) it exits 0.

`node scripts/check-plan.mjs` exits 0 on the branch (`524 tasks valid`, 2 stale-tracker warnings). PASS.

## 10. Residuals

- **R1 (measurement wording, no owner needed).** The task's literal deletion pattern (section 4.1) is wider than D-08's deletion list. A future epic exit that copies it should scope `type Verdict =` to `packages/cli/src/commands packages/smt/src` and `t\.axioms\.every` to `--glob '!claims.ts'`, as the owning tasks did.
- **R2 (tracker shim on a branch).** `node .tasks/tracker.mjs` exits 1 on a task branch only because `.tasks/TRACKER.md` is stale there by design (PROTOCOL §2, §5). Its strict form passes on `main` after the merge's `--write`. Section 9 records the run.
