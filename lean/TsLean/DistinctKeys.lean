import TsLean.Num
import TsLean.String
/-!
Are the keys of a list all different? `JsMap.ofTexts`, `JsMap.fromTexts`, `JsSet.ofTexts`, `JsMap.ofNumbersM` and `JsSet.ofNumbersM` ask this once for a whole table of a module constant, so that
Lean does not compare each key with all keys before it (EL-COMP-015 §1): a merge sort, and then one look at each pair of neighbours. Only one direction is proven, and only that one is used: where the
answer is `true`, no key stands there twice (`allDifferent_nodup`).
-/
namespace TsLean.DistinctKeys

/-- Does the text `as` come before `bs`, by code units? -/
def unitsBefore : List UInt16 → List UInt16 → Bool
  | [], bs => match bs with
    | [] => false
    | _ :: _ => true
  | a :: as, bs => match bs with
    | [] => false
    | b :: bs => bif Nat.beq a.toNat b.toNat then unitsBefore as bs else Nat.blt a.toNat b.toNat

theorem unitsBefore_irrefl (as : List UInt16) : unitsBefore as as = false := by
  induction as with
  | nil => rfl
  | cons a as ih => simp [unitsBefore, ih]

theorem unitsBefore_trans {as bs cs : List UInt16} (h : unitsBefore as bs = true) (k : unitsBefore bs cs = true) : unitsBefore as cs = true := by
  induction as generalizing bs cs with
  | nil => cases bs <;> cases cs <;> simp_all [unitsBefore]
  | cons a as ih =>
    cases bs with
    | nil => simp [unitsBefore] at h
    | cons b bs =>
      cases cs with
      | nil => simp [unitsBefore] at k
      | cons c cs =>
        simp only [unitsBefore, Bool.cond_eq_ite, Nat.beq_eq] at h k ⊢
        split at h <;> split at k
        · rename_i e f; rw [ite_eq_left (e.trans f)]; exact ih h k
        · rename_i e f; rw [e, ite_eq_right f]; exact k
        · rename_i e f; rw [← f, ite_eq_right e]; exact h
        · have h := (Nat.blt_eq).mp (by simpa using h); have k := (Nat.blt_eq).mp (by simpa using k)
          rw [ite_eq_right (by omega)]; exact (Nat.blt_eq).mpr (by omega)

/-- Is the whole number `a` less than `b`? By comparisons of natural numbers, which the kernel has built in. -/
def intBefore (a b : Int) : Bool := match a with
  | .ofNat a => match b with
    | .ofNat b => Nat.blt a b
    | .negSucc _ => false
  | .negSucc a => match b with
    | .ofNat _ => true
    | .negSucc b => Nat.blt b a

theorem intBefore_irrefl (a : Int) : intBefore a a = false := by
  cases a <;> exact Bool.eq_false_iff.mpr fun h => Nat.lt_irrefl _ (Nat.blt_eq.mp h)

theorem intBefore_trans {a b c : Int} (h : intBefore a b = true) (k : intBefore b c = true) : intBefore a c = true := by
  cases a <;> cases b <;> cases c <;>
    first
    | exact absurd h Bool.false_ne_true
    | exact absurd k Bool.false_ne_true
    | rfl
    | exact Nat.blt_eq.mpr (Nat.lt_trans (Nat.blt_eq.mp h) (Nat.blt_eq.mp k))
    | exact Nat.blt_eq.mpr (Nat.lt_trans (Nat.blt_eq.mp k) (Nat.blt_eq.mp h))

variable {κ : Type} (before : κ → κ → Bool)

/-- `x` and then `rest`, merged into a list: `x` stands before the first that it comes before. By recursion on one list at a time, so that the kernel can
unfold it. -/
def mergeAfter (x : κ) (rest : List κ → List κ) : List κ → List κ
  | [] => x :: rest []
  | y :: ys => bif before x y then x :: rest (y :: ys) else y :: mergeAfter x rest ys

/-- Two ascending lists as one. -/
def mergeKeys : List κ → List κ → List κ
  | [] => fun ys => ys
  | x :: xs => mergeAfter before x (mergeKeys xs)

/-- Each list merged with its neighbour. -/
def mergePairs : List (List κ) → List (List κ)
  | [] => []
  | a :: r => match r with
    | [] => [a]
    | b :: r => mergeKeys before a b :: mergePairs r

/-- All lists as one, in at most `n` rounds of `mergePairs`; 64 rounds are enough for 2^64 lists. -/
def mergeRounds : Nat → List (List κ) → List κ
  | 0, l => l.flatten
  | n + 1, l => match l with
    | [] => []
    | a :: r => match r with
      | [] => a
      | b :: r => mergeRounds n (mergePairs before (a :: b :: r))

/-- Each key comes before the next one. -/
def ascending : List κ → Bool
  | [] => true
  | a :: r => match r with
    | [] => true
    | b :: _ => before a b && ascending r

/-- The keys are all different: sorted, each comes before the next one. -/
def allDifferent (xs : List κ) : Bool := ascending before (mergeRounds before 64 (xs.map fun x => [x]))

theorem mergeAfter_perm (x : κ) (xs : List κ) (rest : List κ → List κ) (h : ∀ ys, (rest ys).Perm (xs ++ ys)) (ys : List κ) :
    (mergeAfter before x rest ys).Perm (x :: xs ++ ys) := by
  induction ys with
  | nil => exact (h []).cons x
  | cons y ys ih =>
    rw [mergeAfter]
    cases before x y with
    | true => exact (h _).cons x
    | false => exact (ih.cons y).trans List.perm_middle.symm

theorem mergeKeys_perm (xs ys : List κ) : (mergeKeys before xs ys).Perm (xs ++ ys) := by
  induction xs generalizing ys with
  | nil => exact .refl _
  | cons x xs ih => exact mergeAfter_perm before x xs _ ih ys

theorem mergePairs_perm : (l : List (List κ)) → (mergePairs before l).flatten.Perm l.flatten
  | [] => .refl _
  | [_] => .refl _
  | a :: b :: r => by
    simp only [mergePairs, List.flatten_cons, ← List.append_assoc]
    exact (mergeKeys_perm before a b).append (mergePairs_perm r)

theorem mergeRounds_perm (n : Nat) (l : List (List κ)) : (mergeRounds before n l).Perm l.flatten := by
  induction n generalizing l with
  | zero => exact .refl _
  | succ n ih =>
    match l with
    | [] => exact .refl _
    | [a] => simp [mergeRounds]
    | a :: b :: r => exact (ih _).trans (mergePairs_perm before _)

theorem ascending_pairwise (trans : ∀ {a b c}, before a b = true → before b c = true → before a c = true) : (l : List κ) → ascending before l = true → l.Pairwise (before · · = true)
  | [], _ => .nil
  | [_], _ => by simp
  | a :: b :: r, h => by
    simp only [ascending, Bool.and_eq_true] at h
    have rest := ascending_pairwise trans (b :: r) h.2
    refine List.pairwise_cons.mpr ⟨fun c hc => ?_, rest⟩
    cases hc with
    | head => exact h.1
    | tail _ hc => exact trans h.1 ((List.pairwise_cons.mp rest).1 c hc)

theorem allDifferent_nodup (irrefl : ∀ a, before a a = false) (trans : ∀ {a b c}, before a b = true → before b c = true → before a c = true) {xs : List κ}
    (h : allDifferent before xs = true) : xs.Nodup := by
  have p := mergeRounds_perm before 64 (xs.map fun x => [x])
  have single (ys : List κ) : (ys.map fun x => [x]).flatten = ys := by
    induction ys with
    | nil => rfl
    | cons y ys ih => rw [List.map_cons, List.flatten_cons, ih]; rfl
  rw [single] at p
  refine p.nodup_iff.mp ((ascending_pairwise before trans _ h).imp fun {a b} hab e => ?_)
  rw [e, irrefl] at hab; cases hab

/-- The numbers of a list, if all are whole. -0 is none: a table keeps 0 for it. -/
def wholeNumbers : List JsNum → Option (List Int)
  | [] => some []
  | x :: r => match x with
    | .int i => match wholeNumbers r with
      | some l => some (i :: l)
      | none => none
    | _ => none

theorem wholeNumbers_eq : (xs : List JsNum) → {l : List Int} → wholeNumbers xs = some l → xs = l.map .int
  | [], _, h => by cases h; rfl
  | x :: r, l, h => by
    cases x <;> simp only [wholeNumbers] at h <;> try contradiction
    split at h
    · rename_i k; cases h; rw [wholeNumbers_eq r k]; rfl
    · contradiction

end TsLean.DistinctKeys
