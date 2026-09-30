---
id: T-P2-45
title: "`check-lean-axioms` replays the kernel: a declaration added without kernel checking passes the axiom audit today"
phase: P2
lane: lean
status: review
owner: omp-lean-245b
claimed_at: 2026-09-30T00:00Z
size: S
priority: normal
depends_on: [T-P2-10]
human_gate: null
touches:
  - "scripts/check-lean-axioms.mjs"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/kernel-audit.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "scripts/check-steps/76-lake-proofs.mjs"
  - "spec/README.md"
  - "spec/invariants.md"
  - "spec/process/definitions-of-done.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S4]
adrs: []
evidence: []
ccr: CCR-EL-169
---

# T-P2-45 — The axiom audit replays the kernel

> **Filed by:** T-P2-10 review (omp-reviewer), 2026-09-30.

## Goal

`node scripts/check-lean-axioms.mjs <Lib>` fails when any declaration of the library (or anything it depends on outside the Lean toolchain) is rejected by the kernel on replay, not only when a forbidden token or a disallowed axiom is found.

## Why

The audit (DoD row "no `axiom`, `sorry`, `admit`, `native_decide`") scans tokens and runs `#print axioms`. A declaration added with `set_option debug.skipKernelTC true` (or a raw `addDecl` in a `run_cmd`) is in the built environment without the kernel ever checking it and depends on no axiom, so the audit passes it. The T-P2-10 review showed it on a scratch proof library: `false_claim : False` added that way, then `clampDepth NaN = 42` proved from it — `lake build` ok, `check-lean-axioms` clean. `ts-lean verify` now replays the theorems' dependency closure through the kernel (`Lean.Kernel.Environment.replay` into an environment holding only the toolchain's modules, `packages/cli/src/introspect.ts`) and reports nothing PROVEN on a failed replay; the repository's own merge gate does not.

## Deliverables

- `check-lean-axioms` replays every declaration of the audited library and its closure outside the toolchain (share the replay with `introspect.ts`, one implementation), reporting the rejected declaration with its module.
- A negative test: a scratch library with a `debug.skipKernelTC` declaration fails the audit; the repository libraries still pass.

## Acceptance criteria

- [x] the scratch `skipKernelTC` library fails `check-lean-axioms`, with the declaration named
- [x] `check-lean-axioms` on TsLean, TsLean.Examples, TsLeanCorpus, TsLeanCorpus.Oracle, TsLeanProofs passes
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T06:50Z · omp-lean-245 · claimed → review
- Did: `packages/cli/src/kernel-audit.ts` (new): `KERNEL_AUDIT_LEAN`, the one Lean implementation of the trusted base (toolchain modules by `.olean` path, toolchain-name shadowing check) and of `Lean.Kernel.Environment.replay` into an environment importing only the toolchain; `kernelAuditProgram(lib)` imports the BUILT library with `importModules … (loadExts := false)` (no code of the audited library runs in the auditor) and reports: kernel-replay rejection (innermost `while replaying declaration`, with module), axioms declared outside the toolchain, transitive disallowed axioms from EVERY declaration outside the toolchain (private/non-namespaced/aux included; before, only `<Lib>.`-prefixed names), `unsafe` constants (except a `partial def`'s `_unsafe_rec`), forbidden environment extensions per module (implemented_by, extern, export, csimp, regular/builtin init, command/term/tactic elaborators, simprocs, delaborators), shadowed toolchain modules. `introspect.ts` (`ts-lean verify`) now uses the same closure + replay (+ shadow check). `scripts/check-lean-axioms.mjs`: source scan extended (keywords `unsafe implemented_by extern csimp run_cmd run_elab run_meta run_tac by_elab elab elab_rules initialize builtin_initialize simproc dsimproc …`, API names qualified or not `addDecl* addAndCompile* modifyEnv setEnv skipKernelTC sorryAx ofReduceBool ofReduceNat trustCompiler reduceBool reduceNat`, `#eval`, `+native`, `native :=`; forbidden attributes in `@[…]`/`attribute […]`; `set_option` allowlist: maxHeartbeats, maxRecDepth, synthInstance.maxHeartbeats/maxSize, autoImplicit, relaxedAutoImplicit, linter.*, pp.*, trace.*); stripper fixed so char literals (`\'"\'`), raw strings (`r"\"`, `r#"…"#`) and «keyword» identifiers neither hide code nor raise false positives; `lakefile.lean` and lakefile options/plugins (`leanOptions`, `moreLeanArgs`, `weakLeanArgs`, `moreServer*`, `plugins`, `dynlibs`) refused. Allowlist principle: syntax-only extensions (`syntax`, `macro`, `macro_rules`, `notation`) stay allowed, since whatever they expand to is elaborated and replayed; anything that runs user meta code or makes compiled code differ from the kernel definition is refused. Check-step 76 now audits `TsLeanProofs` (it had no audit in `pnpm check`). Tests: `packages/cli/test/axiom-audit.test.ts` (14 tests); `verify.test.ts` skipKernelTC case now expects `audit: fail` naming `ScratchProofs.false_claim`. Spec (CCR-EL-169): README 1.170, INV-EL-003 (invariants 1.4), DoD 1.99 row 30, EL-COMP-013 1.1.
- Red-gate evidence (each injected in a scratch Lake package, gate exit 1; `pnpm vitest run packages/cli/test/axiom-audit.test.ts` → 14 passed): skipKernelTC + addDecl False → `kernel replay rejected SkipKernel.false_claim (module SkipKernel): … declaration type mismatch` + option/token lines; run_cmd injection with the option name built from string pieces (no forbidden option in the text) → replay names `RunCmdInject.hidden`; `native_decide` / `decide +native` → aux axiom `…._native.….ax_1_1` declared + `depends on disallowed axiom`; local `axiom` → declared-axiom + dependents; `sorry` → `depends on disallowed axiom sorryAx`; `implemented_by` + native → `Lean.Compiler.implementedByAttr` + axiom; `unsafe def` used in a proof → unsafe constant + `kernel replay rejected UnsafeProof.t: unknown constant 'UnsafeProof.cheat'`; opaque with fake inhabitant → `kernel replay rejected FakeOpaque.proof: declaration type mismatch`; extern/csimp/export → extension findings; initialize/elab/simproc → extension findings; char-literal/raw-string hiding `run_cmd` → both lines reported; `moreLeanArgs` in lakefile → refused; a local module named `Lake.Util.Casing` → shadowing finding. Clean scratch lib using the whole allowlist → exit 0.
- Acceptance: scratch skipKernelTC lib fails with the declaration named (above); `node scripts/check-lean-axioms.mjs <L>` for TsLean / TsLean.Examples / TsLeanCorpus / TsLeanCorpus.Oracle / TsLeanProofs → clean (1698 / 2075 / 4085 / 4527 / 5621 declarations kernel-replayed); `pnpm check` → exit 0 (second run; the first stopped at vitest on `packages/smt/test/check-isolation.test.ts` "short timeout … next check" returning `unknown` under load avg ~90, passes alone 12/12, unrelated file); `pnpm tsc -p packages/tsconfig.json` → 0; `lake build TsLean TsLean.Tests TsLean.Examples TsLeanCorpus TsLeanProofs tsl-oracle` → ok; spec gates (registries, links, ccr) → 0; check-dod-table → 35 rows agree; `node scripts/check-plan.mjs` → 0. Golden verify digest unchanged (verify.test.ts 12/12).
- Timings (load avg 50–90): per library old gate 3.5–4.8 s, new gate 6.8–9.0 s (import + toolchain base import ≈ 3 s, replay 0.4–3.7 s); `pnpm check` adds ≈ 4×3.5 s + ≈ 9 s for the new TsLeanProofs audit; axiom-audit.test.ts ≈ 80–110 s wall (runs in parallel with other vitest files).
- Deviations: touches extended (CCR reserved on main in 9b9a21e): `packages/cli/src/kernel-audit.ts` (the shared implementation), `packages/cli/test/verify.test.ts` (its skipKernelTC case asserted `audit: pass`, the hole this task closes), `scripts/check-steps/76-lake-proofs.mjs`, four spec docs; plus `packages/cli/src/node-cli.d.ts` (declares `execFile` for the parallel test runner; added here, not reserved on main). The replay skips `partial`/`unsafe` constants (Lean's `replay` does); sound because the kernel forbids a safe constant to reference either — shown by the UnsafeProof case.
- Open: none filed. Residual: the trusted base is the running toolchain binary and its `lib/lean` oleans (by design).

### 2026-09-30T10:00Z · omp-lean-245b · review → in-progress
- Owner decision (human owner, 2026-09-30): T-P2-45 goes back to implementation to fix the static review findings of the stopped review (unverified, read from the code): (1) a module re-declaring a toolchain constant is trusted and never replayed; (2) the source scan hides code inside interpolated strings, treats `!`/`?` as identifier characters before a character literal, and misses `set_option«…»`; (3) the lakefile check misses sub-tables, quoted/escaped keys, `precompileModules`, `extraDepTargets`, and `[[require]]` is undecided; (4) the scan's coverage, the trusted base and the LEAN_PATH/elan override are undocumented; (5) a theorem mentioning a `partial def` may fail replay. Each is to be confirmed against Lean v4.34.0's sources before the code changes.
- Rebased onto main 180f4fb1; spec/README collision with CCR-EL-168 (1.170): this task's entry renumbered 1.171 (Revision 1.171), CCR-EL-169 kept.

### 2026-09-30T13:00Z · omp-lean-245b · in-progress → review
- Findings, each checked against Lean v4.34.0 sources before changing code:
  1. CONFIRMED (blocker). `finalizeImport` (`Lean/Environment.lean`) replaces an axiom with a theorem of the same name/type/levels (`subsumesInfo`) and keeps the first module as owner (`const2ModIdx.insertIfNew`). Probe: `prelude; import Init.Prelude; theorem Lean.trustCompiler : True` in a module the library imports → old gate `clean` (exit 0), new gate `Lean.trustCompiler (module RedeclareBase): redeclares a constant of module Init.Core` (exit 1). Fix (`kernel-audit.ts`, shared with `introspect.ts`): constants are read from each untrusted module's own `ModuleData`; a re-declaration is refused (verify: kernel not ok). Real duplicates exist in TsLeanProofs (equation lemmas `…eq_1` / `_simp_1` realized in several modules): a theorem copy with the owner's own name/type/levels/`all` is accepted and every copy is replayed under a fresh name (`replay` silently skips a theorem already present, so renaming is required); the replay also renames theorems whose name the toolchain has. Probe: bogus copy `Dup.t` (skipKernelTC) owned by the first importer, legit copy kept by the environment → old `clean`, new `kernel replay rejected Dup.t (module DupC)`. Dead `_unsafe_rec` exemption removed (4.34 `partial def f` = safe `opaque f` + `partial` `f._unsafe_rec`; no legitimate unsafe constant).
  2. CONFIRMED. Old scan missed `sorry` in `s!"x {…}"` and a `run_cmd` after `s!"{'"'}"`, lexed `!'"'` (the `!` operator) as an identifier, and printed `«…»` option names as underscores / missed `set_option«debug»…`. Fix (`scripts/check-lean-axioms.mjs` `lexLean`): Lean's `isIdFirst`/`isIdRest`/`isLetterLike` (ASCII-only `isAlpha`, numerals lexed out), interpolation bodies lexed as code recursively (`interpolatedStrFn`); since interpolation is decided by the grammar (`throwErrorAt t "…"`, `trace[c] "…"`, user syntax), a literal whose plain and interpolated readings end at different offsets is scanned under both (memoized paths, ≤ 4096, else the file is refused; a nested ambiguous literal inside an interpolation is refused); `set_option` names parsed with `«…»` parts. Tests: Interp, CharBang, SetOpt (built), Lex/Amb (scan-only), Clean additions (braces in plain strings, `s!` with char literals, `set_option «maxHeartbeats»`).
  3. CONFIRMED. Fix: `tomlKeyPaths` tokenizes lakefile.toml (headers, dotted, quoted, `\u`/`\U`-escaped, inline-table keys, as Lake's `Toml/Grammar.lean` decodes them); refused anywhere: leanOptions, more/weakLeanArgs, moreServerOptions/Args, moreGlobalServerArgs, plugins, dynlibs, loadDynlibs, precompileModules, extraDepTargets, needs, bootstrap, roots, globs. `[[require]]` decision: refusing it broke `ts-lean verify --lake-root` (an external proof package requires this repo; verify.test "broken proof" failed), so a dependency is FOLLOWED: it must be a `[[require]]` table, located (`path`, else `.lake/packages/<name>`), configured by lakefile.toml only (no `lakefile.lean` anywhere) and pass the same check recursively; `require` spelled any other way is refused. 16 lakefile cases in one test.
  4. Done. The scan now reads the library's files and the source of every module outside the toolchain the library imports (module list from the audit summary; a module with no source under the audited packages' srcDirs fails). INV-EL-003 states this, the trusted base (the toolchain on disk when the audit runs), build-time IO in any module as able to alter it, and LEAN_PATH / elan / lake overrides as out of scope. Spec: invariants 1.4 entry, README CCR-EL-169 (1.171) entry, EL-COMP-013 1.1 entry amended.
  5. NOT CONFIRMED (no false positive): `partial def f` makes `f` a safe opaque; `theorem loop_self : loop 0 = loop 0 := rfl` added to the Clean library, which passes.
- Acceptance: `pnpm vitest run packages/cli/test/axiom-audit.test.ts packages/cli/test/verify.test.ts` → 33 passed (axiom-audit 21 tests); `pnpm check` → exit 0 (151 files, 4154 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; `check-lean-axioms` TsLean / TsLean.Examples / TsLeanCorpus / TsLeanCorpus.Oracle / TsLeanProofs → clean (1698 / 2075 / 4085 / 4527 / 5907 replayed; 38 / 24 / 99 / 82 / 80 source files); `pnpm ts-lean verify --gate --report <scratch> --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 595 PROVEN, digest byte-identical on re-run; check-registries/links/ccr/dod-table → 0; `node scripts/check-plan.mjs` → 0 (2 unrelated overlap warnings).
- Deviation: touches += `packages/cli/test/golden/corpus.report.digest.json` (no active task touches it): verify's kernel replay now includes the accepted theorem copies (1697 → 1705 declarations in the report's theorems detail, the only report difference, checked by diffing reports); claims unchanged. Owner field now omp-lean-245b.
- Residuals: trusted base = the toolchain on disk + the `lean`/`lake` elan resolves (build-time IO altering it, and LEAN_PATH/elan overrides, out of scope, documented in INV-EL-003). The scan is lexical: a string literal is scanned under both readings where only the grammar decides, a plain string's `{…}` text is scanned as code (conservative false positive), and a file whose literals cannot be delimited is refused. A re-declared constant is refused, not replayed. A toolchain equation lemma realized again in an audited module is accepted as a copy and its proof replayed.
