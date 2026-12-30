import TsLeanProject.Semver.Shared

/-!
# @std/semver (generality library A, T-P6-03a): properties of the translated comparators

Every theorem below is about the definitions `ts-lean verify --project` emits for
`fixtures/generality/std-semver@f834d02/semver/_shared.ts` (namespace `TsLeanProject.Semver.Shared`), not about a
hand-written model. Run:

```sh
pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json \
  --proofs SemverProofs --proof-dir proof/TsLeanProofs/Generality/A --report .tmp/semver/report.json --gate
```

The properties are the ones D-13 §6 pre-registered for @std/semver, stated on what extracts. `compare` itself is
refused `TSL-E303` (its first statement `version1 === version2` is an identity comparison of two records, the
R-Identity rule H-11 kept), so `equals`, `greaterThan` and `lessThan` are refused as its callers (`TSL-E217`), and
`checkIdentifier` is refused by the translator (`TSL-E500`, `v1.length && !v2.length`: `&&` over a number and a
boolean). The two comparators `compare` is built from that do translate carry the D-13 §6 properties 1 and 2:

| D-13 §6 | Upstream test | Theorem |
| --- | --- | --- |
| 1. reflexivity | `compare_test.ts` "handles prerelease" (`1.2.3` vs `1.2.3`, `1.2.3-alpha.0.pr.1` vs itself) | `compareNumber_refl`, `compareIdentifier_refl` |
| 2. antisymmetry | `compare_test.ts` tables, both directions | `compareNumber_antisymm`, `compareIdentifier_antisymm` |
| (same tests) | `compare_test.ts` "throws on NaN" | `compareNumber_nan` |
| (same tests) | `compare_test.ts` "handles prerelease" (`1.2.3-alpha.0.pr.1` vs `1.2.3-alpha.0.2` is 1) | `compareIdentifier_string_above_number` |

Properties 3 (build metadata ignored), 4 (a pre-release below its release: `checkIdentifier`) and 5
(`greaterThan`/`lessThan` against `compare`) are about declarations that do not translate; see
`.plan/reports/P6-generality-a.md`.

## Model boundaries in the statements

* `JsNum` erases a fractional value (`frac`): `frac === frac` and `frac < 1` stop with the model fault
  `nonIntegral` instead of computing. Antisymmetry needs no premise (both directions fault identically);
  reflexivity excludes `frac` (and `NaN`, which JavaScript itself makes non-reflexive here: it throws).
* `compareIdentifier` loops over an index `i` with checked addition; its statements assume each array has fewer
  than 2^32 elements (`ArrLen`), which every JavaScript array satisfies (ECMA-262 §10.4.2).

## Proof method

`compareIdentifier_eq` proves the emitted `TsLean.Loop.run` loop equal to `cmpSpec`, a structural recursion over the
two lists (one `stepSpec` decision per pair of elements), by induction on the iterations left; the properties are
then inductions over `cmpSpec`.
-/

namespace SemverProofs

open TsLean TsLean.Loop TsLeanProject.Semver.Shared

/-- `0 - r`: the result of a comparison the other way round. -/
def opp {ε : Type} (r : JsNum) : JsResult ε JsNum := JsNum.sub (.int 0) r

/-! ## `compareNumber` -/

/-- D-13 §6.1 on `compareNumber`: a number that is not `NaN` compares equal to itself. -/
theorem compareNumber_refl (a : JsNum) (hn : a ≠ .nan) (hf : ∀ v, a ≠ .frac v) :
    compareNumber a a = pure (JsNum.int 0) := by
  cases a <;> simp_all [compareNumber, JsNum.isNaN, JsNum.strictEq] <;> rfl

/-- D-13 §6.2 on `compareNumber`: swapping the operands gives `0 - r` for the result `r`, for every pair of numbers; a throw
(`NaN`) or a model fault (`frac`) is the same in both directions. It is not `-r`: two equal numbers give 0 both ways, and `-0` is
another value (T-P6-683). -/
theorem compareNumber_antisymm (a b : JsNum) :
    compareNumber b a = (compareNumber a b >>= opp) := by
  cases a <;> cases b <;> try rfl
  case int.negZero i =>
    simp only [compareNumber, JsNum.isNaN, JsNum.strictEq, JsNum.lt]
    by_cases h1 : i = 0
    · subst h1; rfl
    · by_cases h2 : i < 0
      · have : ¬ 0 < i := by omega
        simp [h1, h2, this]; rfl
      · have : 0 < i := by omega
        simp [h1, h2, this]; rfl
  case negZero.int i =>
    simp only [compareNumber, JsNum.isNaN, JsNum.strictEq, JsNum.lt]
    by_cases h1 : i = 0
    · subst h1; rfl
    · by_cases h2 : i < 0
      · have : ¬ 0 < i := by omega
        simp [h1, h2, this]; rfl
      · have : 0 < i := by omega
        simp [h1, h2, this]; rfl
  rename_i i j
  simp only [compareNumber, JsNum.isNaN, JsNum.strictEq, JsNum.lt]
  by_cases h1 : i = j
  · subst h1; simp; rfl
  · by_cases h2 : i < j
    · have : ¬ j < i := by omega
      simp [h1, Ne.symm h1, h2, this]; rfl
    · have : j < i := by omega
      simp [h1, Ne.symm h1, h2, this]; rfl

/-- `compare_test.ts` "compare() throws on NaN": a `NaN` operand throws
`Error("Cannot compare against non-numbers")`. -/
theorem compareNumber_nan (a b : JsNum) (h : a = .nan ∨ b = .nan) :
    compareNumber a b = throwJs (JsError.construct (JsString.ofUtf16 "Error")
      (JsString.ofUtf16 "Cannot compare against non-numbers")) := by
  rcases h with rfl | rfl
  · rfl
  · cases a <;> rfl

/-! ## `compareIdentifier`: the loop as a recursion over the two lists -/


/-- A pre-release identifier: `string | number`. -/
abbrev S := Sum_StringOrNumber

def sn : S → JsStrNum
  | .string s => .str s
  | .number n => .num n

def stepSpec {ε : Type} (a b : S) : JsResult ε (Option JsNum) :=
  match a, b with
  | .string _, .number _ => pure (some (.int 1))
  | .number _, .string _ => pure (some (.int (-1)))
  | _, _ => do
      let l ← JsStrNum.lt (sn a) (sn b)
      if l then pure (some (.int (-1))) else do
        let g ← JsStrNum.gt (sn a) (sn b)
        if g then pure (some (.int 1)) else pure none

def cmpSpec {ε : Type} : List S → List S → JsResult ε JsNum
  | [], [] => pure (.int 0)
  | [], _ :: _ => pure (.int (-1))
  | _ :: _, [] => pure (.int 1)
  | a :: as, b :: bs => stepSpec a b >>= fun r => match r with
      | some r => pure r
      | none => cmpSpec as bs

def bodySpec {ε : Type} (v1 v2 : List S) (len k : Nat) : JsResult ε (Step JsNum JsNum) :=
  if k < len then
    match v1[k]?, v2[k]? with
    | none, none => pure (.done (.ret (.int 0)) (.int k))
    | some _, none => pure (.done (.ret (.int 1)) (.int k))
    | none, some _ => pure (.done (.ret (.int (-1))) (.int k))
    | some a, some b => stepSpec a b >>= fun r => match r with
        | some r => pure (.done (.ret r) (.int k))
        | none => pure (.next (.int ((k : Int) + 1)))
  else pure (.done .normal (.int k))

theorem getIndex_nat {α : Type} (xs : List α) (k : Nat) :
    Array.getIndex xs (.int (k : Int)) = xs[k]? := by
  simp only [Array.getIndex, Array.canonicalIndex?]
  by_cases h : k < xs.length
  · have : (0 : Int) ≤ k ∧ (k : Int) < xs.length := ⟨by omega, by omega⟩
    simp [this]
  · have : ¬ ((0 : Int) ≤ k ∧ (k : Int) < xs.length) := by omega
    simp only [this, ite_false, Option.bind_none]
    exact (List.getElem?_eq_none (by omega)).symm

theorem drop_some {α : Type} {l : List α} {k : Nat} {a : α} (h : l[k]? = some a) :
    l.drop k = a :: l.drop (k + 1) := by
  obtain ⟨hk, rfl⟩ := List.getElem?_eq_some_iff.mp h
  exact List.drop_eq_getElem_cons hk

theorem drop_none {α : Type} {l : List α} {k : Nat} (h : l[k]? = none) : l.drop k = [] :=
  List.drop_eq_nil_of_le (List.getElem?_eq_none_iff.mp h)

theorem loop_eq {ε : Type} (v1 v2 : List S) (body : JsNum → JsResult ε (Step JsNum JsNum))
    (f : Ctl JsNum × JsNum → JsResult ε JsNum)
    (hbody : ∀ k : Nat, body (.int k) = bodySpec v1 v2 (max v1.length v2.length) k)
    (hret : ∀ r s, f (.ret r, s) = pure r) (hnormal : ∀ s, f (.normal, s) = pure (.int 0)) :
    ∀ n k, max v1.length v2.length - k = n → k ≤ max v1.length v2.length →
      (Loop.run body (.int k) >>= f) = cmpSpec (v1.drop k) (v2.drop k) := by
  intro n
  induction n with
  | zero =>
    intro k hn hk
    have hk' : k = max v1.length v2.length := by omega
    have hb : body (.int k) = pure (.done .normal (.int k)) := by
      rw [hbody]; simp [bodySpec]; omega
    rw [Loop.run_done body _ _ _ hb]
    have h1 : v1.drop k = [] := List.drop_eq_nil_of_le (by omega)
    have h2 : v2.drop k = [] := List.drop_eq_nil_of_le (by omega)
    simp [h1, h2, cmpSpec, hnormal]
  | succ n ih =>
    intro k hn hk
    have hlt : k < max v1.length v2.length := by omega
    rw [Loop.run.eq_def, hbody]
    simp only [bodySpec, hlt, ite_true]
    cases h1 : v1[k]? <;> cases h2 : v2[k]?
    · exfalso
      rcases (show k < v1.length ∨ k < v2.length by omega) with h | h
      · rw [List.getElem?_eq_getElem h] at h1; cases h1
      · rw [List.getElem?_eq_getElem h] at h2; cases h2
    · rw [drop_none h1, drop_some h2]
      simp [cmpSpec, hret]
    · rw [drop_some h1, drop_none h2]
      simp [cmpSpec, hret]
    · rename_i a b
      rw [drop_some h1, drop_some h2]
      simp only [cmpSpec, bind_assoc]
      congr 1
      funext r
      cases r with
      | some r => simp [hret]
      | none =>
        simp only [pure_bind]
        have := ih (k + 1) (by omega) (by omega)
        simpa using this


theorem s_ne_n : JsString.ofUtf16 "string" ≠ JsString.ofUtf16 "number" := by decide
theorem n_ne_s : JsString.ofUtf16 "number" ≠ JsString.ofUtf16 "string" := by decide
theorem neg_one {ε : Type} : (JsNum.neg (.int 1) : JsResult ε JsNum) = pure (.int (-1)) := rfl
theorem lt_num {ε : Type} (m n : JsNum) :
    (JsStrNum.lt (.num m) (.num n) : JsResult ε Bool) = JsNum.lt m n := by
  simp [JsStrNum.lt, JsStrNum.toNum]

theorem shape {ε β : Type} (p q : JsResult ε Bool) (F : JsNum → β) (a b : JsNum) (c : β) :
    (do let l ← p; if l = true then pure (F a) else do let g ← q; if g = true then pure (F b) else pure c) =
    (do let x ← p
        let r ← (if x = true then pure (some a) else do
          let g ← q
          if g = true then pure (some b) else pure none : JsResult ε (Option JsNum))
        match r with
        | some v => pure (F v)
        | none => pure c) := by
  congr 1; funext l
  cases l
  · simp only [Bool.false_eq_true, ite_false, bind_assoc]
    congr 1; funext g
    cases g <;> simp
  · simp

theorem lt_int {ε : Type} (a b : Int) :
    (JsNum.lt (.int a) (.int b) : JsResult ε Bool) = pure (decide (a < b)) := rfl

theorem max_two {ε : Type} (a b : Int) :
    (Math.max [JsNum.int a, JsNum.int b] : JsResult ε JsNum) = pure (JsNum.int (if a ≤ b then b else a)) := rfl

/-- A JavaScript array has fewer than 2^32 elements (ECMA-262 §10.4.2). -/
abbrev ArrLen (xs : List S) : Prop := xs.length ≤ 4294967295

/-- The emitted `compareIdentifier` is `cmpSpec` of its two arrays (an absent array is `[]`, the `= []` default). -/
theorem compareIdentifier_eq {ε : Type} (o1 o2 : Option (List S))
    (h1 : ArrLen (o1.getD [])) (h2 : ArrLen (o2.getD [])) :
    compareIdentifier (ε := ε) o1 o2 = cmpSpec (o1.getD []) (o2.getD []) := by
  have e1 : Logic.nullish o1 (fun () => (List.ofArray [] : List S)) = o1.getD [] := by
    cases o1 <;> rfl
  have e2 : Logic.nullish o2 (fun () => (List.ofArray [] : List S)) = o2.getD [] := by
    cases o2 <;> rfl
  unfold compareIdentifier
  simp only [e1, e2, Array.length, max_two, pure_bind]
  generalize o1.getD [] = v1 at h1 ⊢
  generalize o2.getD [] = v2 at h2 ⊢
  have hm : (if (v1.length : Int) ≤ v2.length then (v2.length : Int) else v1.length) = ((max v1.length v2.length : Nat) : Int) := by
    split <;> omega
  rw [hm]
  refine Eq.trans (loop_eq (ε := ε) v1 v2 _ _ ?hb ?hr ?hn _ 0 rfl (Nat.zero_le _)) ?fin
  case fin => simp
  case hr => intro r s; rfl
  case hn => intro s; rfl
  case hb =>
    intro k
    have hlen : max v1.length v2.length ≤ 4294967295 := by unfold ArrLen at h1 h2; omega
    simp only [getIndex_nat, lt_int, bodySpec]
    by_cases hk : k < max v1.length v2.length
    · have hadd : (JsNum.add (.int (k : Int)) (.int 1) : JsResult ε JsNum) = pure (.int ((k : Int) + 1)) := by
        have hs : JsNum.safeInt (k : Int) ∧ JsNum.safeInt 1 ∧ JsNum.safeInt ((k : Int) + 1) := by
          simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
        simp only [JsNum.add]
        simp only [hs, and_self, ite_true]
      have hk' : ¬ max v1.length v2.length ≤ k := by omega
      simp only [hk, ite_true]
      cases h1' : v1[k]? <;> cases h2' : v2[k]?
      · simp [hk']
      · simp [hk']; rfl
      · simp [hk']
      · rename_i a b
        cases a <;> cases b <;>
          simp [hk', Sum_StringOrNumber.tsTypeof, stepSpec, sn, hadd, JsStrNum.gt, s_ne_n, n_ne_s, neg_one,
            ]
        all_goals exact shape _ _ (fun v => Step.done (Ctl.ret v) (JsNum.int (k : Int))) _ _ _
    · simp [hk]

theorem failModel_bind {ε α β : Type} (e : ModelError) (f : α → JsResult ε β) :
    (failModel e >>= f) = failModel e := rfl
theorem failModel_map {ε α β : Type} (e : ModelError) (f : α → β) :
    (f <$> (failModel e : JsResult ε α)) = failModel e := rfl

theorem stepSpec_antisymm {ε : Type} (a b : S) :
    (stepSpec b a : JsResult ε (Option JsNum)) = (stepSpec a b >>= fun r => match r with
      | some r => some <$> opp r
      | none => pure none) := by
  cases a <;> cases b
  · rename_i x y
    simp only [stepSpec, sn, JsStrNum.gt, JsStrNum.lt_str]
    cases hxy : JsString.lt x y <;> cases hyx : JsString.lt y x <;> simp <;> first | rfl | skip
    exact absurd (JsString.lt_asym x y hxy) (by simp [hyx])
  · rfl
  · rfl
  · rename_i m n
    simp only [stepSpec, sn, JsStrNum.gt, lt_num]
    cases m <;> cases n <;> simp [JsNum.lt, failModel_bind] <;> try rfl
    all_goals (repeat' split) <;> first | rfl | omega | (simp_all; done) | (exfalso; omega)

theorem cmpSpec_antisymm {ε : Type} : ∀ xs ys : List S,
    (cmpSpec ys xs : JsResult ε JsNum) = (cmpSpec xs ys >>= opp)
  | [], [] => rfl
  | [], _ :: _ => rfl
  | _ :: _, [] => rfl
  | a :: as, b :: bs => by
    simp only [cmpSpec, stepSpec_antisymm a b, bind_assoc]
    congr 1; funext r
    cases r with
    | none => simp only [pure_bind]; exact cmpSpec_antisymm as bs
    | some r => simp only [bind_map_left, pure_bind, bind_pure]

theorem stepSpec_refl {ε : Type} (a : S) (h : ∀ v, a ≠ .number (.frac v)) :
    (stepSpec a a : JsResult ε (Option JsNum)) = pure none := by
  cases a with
  | string x => simp [stepSpec, sn, JsStrNum.gt, JsStrNum.lt_str, JsString.lt_irrefl]
  | number n =>
    cases n <;> simp_all [stepSpec, sn, JsStrNum.gt, lt_num, JsNum.lt]

theorem cmpSpec_refl {ε : Type} : ∀ xs : List S, (∀ x ∈ xs, ∀ v, x ≠ .number (.frac v)) →
    (cmpSpec xs xs : JsResult ε JsNum) = pure (.int 0)
  | [], _ => rfl
  | a :: as, h => by
    simp only [cmpSpec, stepSpec_refl a (h a (List.mem_cons_self ..)), pure_bind]
    exact cmpSpec_refl as (fun x hx => h x (List.mem_cons_of_mem _ hx))

theorem cmpSpec_prefix {ε : Type} : ∀ (p xs ys : List S), (∀ x ∈ p, ∀ v, x ≠ .number (.frac v)) →
    (cmpSpec (p ++ xs) (p ++ ys) : JsResult ε JsNum) = cmpSpec xs ys
  | [], _, _, _ => rfl
  | a :: p, xs, ys, h => by
    simp only [List.cons_append, cmpSpec, stepSpec_refl a (h a (List.mem_cons_self ..)), pure_bind]
    exact cmpSpec_prefix p xs ys (fun x hx => h x (List.mem_cons_of_mem _ hx))

/-! ## The properties -/

/-- D-13 §6.2 on the pre-release comparator: swapping the two identifier lists gives `0 - r` for the result `r`, for every pair
of lists (a model fault on a `frac` element is the same in both directions). -/
theorem compareIdentifier_antisymm {ε : Type} (o1 o2 : Option (List S))
    (h1 : ArrLen (o1.getD [])) (h2 : ArrLen (o2.getD [])) :
    compareIdentifier (ε := ε) o2 o1 = (compareIdentifier o1 o2 >>= opp) := by
  rw [compareIdentifier_eq o2 o1 h2 h1, compareIdentifier_eq o1 o2 h1 h2]
  exact cmpSpec_antisymm _ _

/-- D-13 §6.1 on the pre-release comparator: an identifier list compares equal to itself (no `frac` element: the
model cannot compare an erased fraction with itself). `NaN` elements are allowed: neither `<` nor `>` holds. -/
theorem compareIdentifier_refl {ε : Type} (o : Option (List S)) (h : ArrLen (o.getD []))
    (hf : ∀ x ∈ o.getD [], ∀ v, x ≠ .number (.frac v)) :
    compareIdentifier (ε := ε) o o = pure (.int 0) := by
  rw [compareIdentifier_eq o o h h]
  exact cmpSpec_refl _ hf

/-- `compare_test.ts` "handles prerelease" (`1.2.3-alpha.0.pr.1` vs `1.2.3-alpha.0.2` is 1; SemVer 2.0.0 §11.4.3):
at the first identifier where two lists differ, a string identifier ranks above a numeric one, whatever follows. -/
theorem compareIdentifier_string_above_number {ε : Type} (p xs ys : List S) (s : JsString) (n : JsNum)
    (hp : ∀ x ∈ p, ∀ v, x ≠ .number (.frac v))
    (h1 : ArrLen (p ++ .string s :: xs)) (h2 : ArrLen (p ++ .number n :: ys)) :
    compareIdentifier (ε := ε) (some (p ++ .string s :: xs)) (some (p ++ .number n :: ys)) = pure (.int 1) := by
  rw [compareIdentifier_eq (some _) (some _) h1 h2]
  simp only [Option.getD_some]
  rw [cmpSpec_prefix p _ _ hp]
  rfl

/-- `compare_test.ts` "handles prerelease", row `1.2.3-alpha.0.pr.1` vs `1.2.3-beta.0.pr.1` is -1, on the
pre-release lists (string identifiers compare by UTF-16 code units). -/
theorem compareIdentifier_alpha_below_beta :
    compareIdentifier (ε := Empty)
      (some [.string (JsString.ofUtf16 "alpha"), .number (.int 0), .string (JsString.ofUtf16 "pr"), .number (.int 1)])
      (some [.string (JsString.ofUtf16 "beta"), .number (.int 0), .string (JsString.ofUtf16 "pr"), .number (.int 1)])
      = pure (.int (-1)) := by
  rw [compareIdentifier_eq (some _) (some _) (by decide) (by decide)]
  rfl

end SemverProofs
