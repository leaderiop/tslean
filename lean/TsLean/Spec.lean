import Std.Tactic.Do
import TsLean.Num
import TsLean.Result

/-!
The `TsLean.Spec` verification facade (ADR-EL-011): the one stable surface
user proofs are written against, so proof code does not break when the Lean
proof machinery moves (EV-12, EV-21, R-1).

**Stable surface** (what user proofs and reports may use):

- `@[tsl_spec]` — registers a theorem as a spec lemma for `tsl_vcgen` (today
  an alias of Std.Do's `@[spec]`; the attribute name is the stable contract).
- `tsl_vcgen [f, g] invariant (fun … => …)` — verification-condition
  generation over the `JsResult` carrier: `mvcgen` on the named functions (or,
  with no list, everything registered `@[tsl_spec]`/`@[spec]`), optionally
  with one loop invariant.
- `tsl_finish` — the facade closing stage `mleave <;> simp_all <;> try grind`
  on every remaining goal. It never hides work: goals it cannot close stay
  open and fail the theorem loudly, so users see exactly where manual help is
  needed.
- The triple notation `⦃⌜P⌝⦄ f x ⦃⇓ r => ⌜Q r⌝⦄` comes from `Std.Do`; user
  files `open Std.Do` alongside `TsLean.Spec`. The notation is shared by both
  the current and the planned proof mode, so it is already migration-stable.

**Internal** (may change without notice; do not use in user proofs): the
`mvcgen`/`mleave` tactics themselves and Std.Do's goal shapes (`inv`,
`wakeUp`, …) referenced by error messages.

**Migration note (Std.WP, T-P1-11 trigger).** `mvcgen` is experimental on
Lean 4.34.0 (EV-21: it prints "experimental … avoid in production"), and the
`Std.Do` proof mode was deprecated 2026-09-24 in favour of `Std.WP`/`vcgen`
(EV-12). Once the pinned toolchain ships `Std.WP` (lean4 #15290), the
`macro_rules` below re-point from `mvcgen` to `vcgen`; `tsl_finish` is
unchanged. User proofs and the `@[tsl_spec]` attribute are untouched by that
migration (ADR-EL-011). Until then the experimental warning from `mvcgen` is
expected and MUST NOT be suppressed globally; it is tracked as KPI evidence
TSL-E4.
-/

namespace Lean.Parser.Tactic

/-- `tsl_vcgen` — the TsLean facade over `mvcgen` (ADR-EL-011): the stable
proof entry point. Grammar: an optional `@[tsl_spec]`-lemma list and an
optional single loop invariant. Follow it with `tsl_finish` to discharge the
remaining goals; anything automation cannot close stays visible for manual
work instead of being hidden. The `macro_rules` are the only thing that
changes in the `Std.WP`/`vcgen` migration. -/
syntax (name := tsl_vcgen) "tsl_vcgen"
  (" [" withoutPosition((simpStar <|> simpErase <|> simpLemma),*,?) "] ")?
  (" invariant " colGt term)? : tactic

macro_rules
  | `(tactic| tsl_vcgen [$[$lems],*] invariant $inv:term) =>
      `(tactic| (mvcgen [$[$lems],*] invariants · $inv))
  | `(tactic| tsl_vcgen [$[$lems],*]) =>
      `(tactic| (mvcgen [$[$lems],*]))
  | `(tactic| tsl_vcgen invariant $inv:term) =>
      `(tactic| (mvcgen invariants · $inv))
  | `(tactic| tsl_vcgen) =>
      `(tactic| mvcgen)

/-- The facade closing stage: `mleave` every goal, then `simp_all`, then
`grind` where applicable. -/
syntax (name := tsl_finish) "tsl_finish" : tactic

macro_rules
  | `(tactic| tsl_finish) => `(tactic| (all_goals (mleave <;> simp_all <;> try grind)))

end Lean.Parser.Tactic

namespace TsLean.Spec

/-- Register a theorem as a spec lemma usable by `tsl_vcgen` (ADR-EL-011).

Today this is Std.Do's `@[spec]`; the alias exists so the user-facing name
survives the `Std.WP`/`vcgen` migration unchanged. -/
macro "tsl_spec" : attr => `(attr| spec)

end TsLean.Spec
