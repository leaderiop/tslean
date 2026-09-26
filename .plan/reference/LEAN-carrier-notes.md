# Lean carrier and proof-machinery notes (verified on Lean 4.34.0)

> Every claim here was checked in the research spikes (EV-07, EV-21, EV-22), with the files compiled against `leanprover/lean4:v4.34.0`.

## Carrier choice

| Candidate | `partial_fixpoint` (non-tail) | Std.Do `WP` instance | Verdict |
|---|---|---|---|
| `Except ε` | ✗ (no `MonoBind`) | ✓ | rejected |
| `Option` | ✓ | ✓ `Option.instWP` | no error channel |
| **`ExceptT ε Option`** | **✓** (EV-07) | **✓** `ExceptT.instWP` over `Option.instWP` | **chosen** |
| `ExceptT ε (OptionT Id)` | ✗ (no `MonoBind`) | ✓ | rejected |

```lean
inductive ModelError where
  | unsafeNumber | nonIntegral | signOfZero | unsupported
  deriving Repr, DecidableEq

inductive JsFault (ε : Type) where
  | thrown (e : ε)          -- a real JS exception (catchable by translated try/catch)
  | model  (m : ModelError) -- left the verified model: proofs show it's unreachable
  deriving Repr

abbrev JsResult (ε α : Type) := ExceptT (JsFault ε) Option α

-- Required instances (verified on 4.34.0, review B9):
--   deriving DecidableEq on ModelError and JsFault (given [DecidableEq ε])
--   instance [DecidableEq ε] [DecidableEq α] : DecidableEq (Except ε α)   -- core has none; needed for `#guard x.run = some (.ok v)`
--   instance : Inhabited (JsResult ε α) := ⟨ExceptT.mk none⟩               -- needed by `opaque` externals
-- run: (x.run : Option (Except (JsFault ε) α)); `none` = divergence (partial_fixpoint)
```

## Verified pattern (EV-22, no `sorry`, standard axioms only)

```lean
@[spec] theorem checkedAdd_spec (a b : Int) (h : a + b ≤ MAXI) :
    ⦃⌜True⌝⦄ checkedAdd a b ⦃⇓ r => ⌜r = a + b⌝⦄ := by
  mvcgen [checkedAdd]

theorem sumAll_ok (xs : List Nat) (hb : (xs.sum : Int) ≤ MAXI) :
    ⦃⌜True⌝⦄ sumAll xs ⦃⇓ r => ⌜r = xs.sum⌝⦄ := by
  mvcgen [sumAll]
  case inv1 => exact ⇓⟨cur, acc⟩ => ⌜acc = (cur.prefix.sum : Int)⌝
  all_goals mleave
  all_goals (try simp_all)
  all_goals (try grind)
```

The full file is in the evidence log (EV-22).

## Toolchain facts (EV-21)

- On 4.34.x, `mvcgen` works but prints **"experimental … avoid in production"**.
- `vcgen` exists but failed on the probe (`Unknown constant Std.Internal.Do.Triple.intro`), and `set_option experimental.vcgen` is unknown.
- `import Std.WP` doesn't exist yet (lean4 #15290 was merged 2026-09-24 and will ship in a later release).
- **Consequence:** `TsLean.Spec` (T-P1-09) wraps `mvcgen` today. The facade migration to `Std.WP` + `vcgen` is a planned task, triggered by the toolchain upgrade (T-P1-11, H-7).

## `partial_fixpoint` notes

- Needs `MonoBind` for the monad (`ExceptT ε Option` ✓). Higher-order combinators used inside a `partial_fixpoint` body (e.g. `List.mapM` with a recursive callback) need `@[partial_fixpoint_monotone]` lemmas. Provide them in TsLean for every monadic builtin (T-P1-07).
- Termination is a **separate** theorem: `(f x).run ≠ none` under a measure argument (fixpoint induction). Pattern and example: T-P1-10. Aeneas's `backends/lean/Aeneas/Std/WP.lean` (≈ lines 52–93) is the design reference for admissibility proofs.

## Lean hygiene

- `#print axioms thm` must show only `propext`, `Classical.choice`, `Quot.sound` (a `scripts/check-lean-axioms.mjs` gate, T-P1-01).
- No `native_decide`, and no `bv_decide`, in proofs we report as PROVEN. Both add native-code axioms (`…_native.bv_decide.ax_…`) that fail TSL-S5.
