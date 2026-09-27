# lean-smt (cvc5) evaluation for kernel-checked SMT goals

> **Task:** T-PS-06 · **Date:** 2026-09-27 · **Author:** omp-lean-p1-06 · **Status:** review
> **Evaluated:** ufmg-smite/lean-smt, `main` and `no_mathlib` branches as of 2026-09-27 (deps: lean-auto `eb9c694`, lean-cvc5 `7e33659`)
> **Repo pin (unchanged):** `leanprover/lean4:4.34.0` · **H-6 rule:** adopt only if it builds on our pin without Mathlib

## 1. Verdict

**Do not adopt now; re-evaluate on a trigger.** lean-smt works as advertised — on its own
Lean 4.33.0 pin, without Mathlib (`no_mathlib` branch), it closed 22/22 benchmark VCs
distilled from the P2 proof-port theorems with kernel-checked proofs carrying only the
standard axioms, at ~34 ms/VC warm. But it (a) does **not** build on our 4.34.0 pin yet
(one module, a small patch surface), (b) is Mathlib-free only on an experimental branch,
and (c) loses to our existing core automation on the very VC class the P2 port emits:
linear-integer/Boolean goals close 2× faster with `omega`/`grind`/`simp_all` at half the
proof-source size. The calculus changes when translator-emitted VCs leave that class —
nonlinear arithmetic, bitvectors (the `UInt16` string model!), or quantifiers — which is
exactly what lean-smt's roadmap targets and our core tactics cannot discharge.

## 2. Does it build on our pin without Mathlib? (H-6 gate)

Measured in a scratch Lake project outside the repo (instruction 1); the repo was never
modified. Reproduce:

```sh
mkdir -p /tmp/smt-eval-proj && cd /tmp/smt-eval-proj
printf 'leanprover/lean4:v4.34.0\n' > lean-toolchain
cat > lakefile.toml <<'EOF'
name = "smt-eval"
[[require]]
name = "smt"
git = "https://github.com/ufmg-smite/lean-smt.git"
rev = "no_mathlib"
EOF
~/.elan/bin/lake update && ~/.elan/bin/lake build Smt
```

| Configuration | Result | Evidence |
|---|---|---|
| `main` branch, Lean 4.34.0 | not attempted to completion | `main` hard-requires `mathlib @ v4.33.0` (lakefile.lean); Mathlib v4.33.0 does not build on 4.34.0 — dead on arrival under H-6 |
| `no_mathlib` branch, Lean 4.34.0 (our pin) | ❌ **build fails** | `lake build Smt` → 374 jobs, 4 fail, all in `Smt/Tactic/WHNFConfigurable.lean`: `Invalid field 'canUnfold?': The environment does not contain 'Lean.Meta.Context.canUnfold?'` (lines 445, 704) + a follow-on `Function expected at canUnfold` (706). Everything else — lean-auto, the cvc5 plugin + FFI (dylib), and 366/374 jobs of Smt itself — **compiles cleanly on 4.34.0** |
| `no_mathlib` branch, Lean 4.33.0 (its pin) | ✅ **build succeeds** | `lake build Smt` → `Build completed successfully (372 jobs)`, ≈ 198 s cold including the 4.33.0 toolchain download; cvc5 ships as a prebuilt static blob (`cvc5-macOS-arm64-static`), no source build |

**Gap statement (R-5, measured):** lean-smt lags our pin by one minor version (4.33.0 vs
4.34.0). The 4.34 breakage is one file deep: `Lean.Meta.Context.canUnfold?` was removed in
4.34's WHNF-config refactor, and the file's `canUnfold` helper depends on it. That is a
small port patch (rewrite `WHNFConfigurable.lean`'s configurable-WHNF against the 4.34
`Meta.Simp` context), not a redesign — but it is a real maintenance liability we would own,
on an experimental branch, for the duration of the toolchain skew.

## 3. Benchmark: 22 VCs from the P2 proof port

Method: 22 VC shapes distilled from the P2-port source theorems in `proof/Proof/*.lean`
(ChainSafety, MatcherEval, DecisionFold, EvaluatorKernels, RolePermissions, SecurityLabel,
CombiningAlgorithms, PolicyFieldOptions, JsonGetByPath, GroupByHead, IterativeRoleNames,
NumberGuardErasure, SimplifyPolicy, PredicateAgreement, FieldPathProject,
PermissionProvenance). Each is the quantitative/boolean core of its source theorem, posed
in contradiction form (hypotheses + `False`), inside lean-smt's supported theories
(QF_UFLIA + Bool). Each was run through `smt [hyps]` on lean-smt's pin (4.33.0) **and**
through the project's current automation (`omega` / `simp_all` / `grind`) on our pin
(4.34.0). Warm timings (`lean` wall clock, second run, M3 Pro):

| Metric | lean-smt + cvc5 (4.33.0) | Core tactics (4.34.0, production) |
|---|---|---|
| VCs closed | **22 / 22** | **22 / 22** |
| Elaboration + solve + proof-reconstruction + kernel check | 2.48 s total, ≈ **34 ms/VC** over the 1.74 s import overhead | 0.32 s total ≈ **15 ms/VC** |
| Proof source size (benchmark files) | 5038 B (explicit hypothesis plumbing per VC) | 2545 B (tactic + hypotheses only) |
| Reconstructed proof term (one representative VC) | ≈ 2.3 KB printed term (`#print bench_axioms`) | `omega`/`grind` proof terms, comparable order |
| Tactics needed | one: `smt` | three: `omega`, `simp_all`, `grind` (VC 08's Bool-distributivity needs `grind` on 4.34; `simp_all` alone fails there) |

Reproduce the SMT side (plugin path is mandatory — without `--plugin` the FFI aborts with
`Could not find native implementation of external declaration 'cvc5.TermManager.new'`):

```sh
cd /tmp/smt-eval-proj
~/.elan/bin/lake env lean \
  --plugin=".lake/packages/cvc5/.lake/build/lib/libcvc5_cvc5.dylib" SmtBench.lean
# silence = all 22 discharged; exit 0
```

Per-VC notes (all 22 closed; timings above are totals):

- Rows 1–5, 9–10, 14–18, 21–22 (linear Int): trivial for both sides; `omega` at parity or faster.
- Rows 6–7, 13, 19 (Bool combining algorithms): closed by `smt`; core side needs `simp_all`.
- Row 8 (DecisionFold distributivity): closed by `smt` as a single Bool equality; the core side needed `grind` on 4.34 (`simp_all` made no progress) — the one shape where the SMT route was *more* robust across toolchain versions.
- Row 11 (SecurityLabel, uninterpreted `lbl`): UF congruence + reflexivity; both close.
- Row 12 (SecurityLabel transitivity, `Prop` implications): both close; see encoding note (b).

## 4. Axioms of the produced proofs

```lean
theorem bench_axioms (b f : Int) (h1 : 0 ≤ b) (h2 : b ≤ f) (h3 : f + 1 ≤ b) : False := by
  smt [h1, h2, h3]
#print axioms bench_axioms
-- 'bench_axioms' depends on axioms: [propext, Classical.choice, Quot.sound]
```

Only the standard axioms — identical to what our existing proofs depend on (the TSL-S5
audit allowlist). cvc5's proof is fully reconstructed and kernel-checked; no solver trust
is imported. This satisfies the ADR-EL-015 "kernel-checked SMT" requirement *in principle*.

## 5. Encoding lessons (what it costs to use)

1. **Hypotheses must be `Prop`-shaped.** Boolean equalities like `(h1 : p && q = true)`
   failed to translate ("unable to prove goal…", i.e. the solver reported SAT) where the
   coercion form `(h1 : p && q)` closes immediately. Ported proofs would need their Bool
   hypotheses restated as coercions/negations.
2. **No `HPow` translation.** `2^53` fails with `incorrect number of universe levels
   instPowNat`; safe-range VCs must write `9007199254740992` as a literal.
3. **The failure mode is honest but costly.** A mis-encoded (satisfiable) VC reports
   "unable to prove goal, either it is false or you need to provide more facts" — correct,
   but the caller gets no divergence witness without the experimental `+model`.
4. **Plugin plumbing.** Every `lean` invocation needs `--plugin=<libcvc5 dylib>`; the lake
   test driver does this, but a facade integration would have to thread the path.

## 6. Recommendation for H-6

**Hold.** Concretely:

1. **Do not add the dependency now.** It fails our pin (§2), needs the experimental
   `no_mathlib` branch, and its supported-theory sweet spot (LIA + UF + Bool) is exactly
   the segment our core tactics already close, twice as fast, with a smaller proof
   footprint and no new dependency surface (§3).
2. **Re-evaluation triggers** (any one):
   - lean-smt releases a Lean ≥ 4.34-compatible version (watch `WHNFConfigurable.lean`),
     ideally with `no_mathlib` promoted from experimental;
   - the translator begins emitting **bitvector** VCs — the `UInt16` code-unit string model
     (EL-COMP-012) and `UInt64` float bits are the natural fit, and lean-smt lists bv
     support (experimental) that `omega`/`grind` do not have at all;
   - a P2/P5 proof port stalls on **nonlinear** or **quantified** VCs that `grind` cannot
     close and a human writes anyway.
3. **If adopted later**, scope it as an *additional* tactic behind `TsLean.Spec` (ADR-EL-011),
   never a replacement: `tsl_smt` wrapping `smt` with the plugin path resolved by Lake, so
   user proofs keep the facade and the toolchain-lag risk (R-5) stays inside one module.
4. **Carry the pin gap as the standing risk.** Until lean-smt's pin matches ours, every
   Lean upgrade must re-verify the build (the same discipline as the canary, T-P1-11/13).

## 7. Honesty notes

- Timings are single-machine (M3 Pro, warm second run) wall clocks of the whole `lean`
  process, with the empty-import overhead subtracted only where stated; they are
  comparative, not absolute.
- The 22 VCs are *distilled shapes* of the port theorems' quantitative cores, not the full
  translator-emitted VC streams (P2 has not emitted any yet — that is inherent to the
  timing of this evaluation, per the task's "VCs from the P2 proof port" framing).
- The 4.34 failure is as of 2026-09-27 against `no_mathlib` @ its current revision; upstream
  may fix it at any time — the re-run is two commands (§2).
- The cvc5 binary comes as a prebuilt static blob from the lean-cvc5 package; its supply
  chain (abdoo8080's fork packaging) is part of the dependency surface H-6 would accept.
