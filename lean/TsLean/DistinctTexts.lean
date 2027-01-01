import TsLean.String
/-!
Are the texts of a list all different? `JsMap.ofTexts`, `JsMap.fromTexts` and `JsSet.ofTexts` ask this once for a whole table of a module constant, so that
Lean does not compare each key with all keys before it (EL-COMP-015 §1): a merge sort, and then one look at each pair of neighbours. Only one direction is proven, and only that one is used: where the
answer is `true`, no text stands there twice (`allDifferent_nodup`).
-/
namespace TsLean.DistinctTexts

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

/-- A text as the list of its code units. -/
abbrev Units := List UInt16

/-- `x` and then `rest`, merged into a list: `x` stands before the first that it comes before. By recursion on one list at a time, so that the kernel can
unfold it. -/
def mergeAfter (x : Units) (rest : List Units → List Units) : List Units → List Units
  | [] => x :: rest []
  | y :: ys => bif unitsBefore x y then x :: rest (y :: ys) else y :: mergeAfter x rest ys

/-- Two ascending lists as one. -/
def mergeUnits : List Units → List Units → List Units
  | [] => fun ys => ys
  | x :: xs => mergeAfter x (mergeUnits xs)

/-- Each list merged with its neighbour. -/
def mergePairs : List (List Units) → List (List Units)
  | [] => []
  | a :: r => match r with
    | [] => [a]
    | b :: r => mergeUnits a b :: mergePairs r

/-- All lists as one, in at most `n` rounds of `mergePairs`; 64 rounds are enough for 2^64 lists. -/
def mergeRounds : Nat → List (List Units) → List Units
  | 0, l => l.flatten
  | n + 1, l => match l with
    | [] => []
    | a :: r => match r with
      | [] => a
      | b :: r => mergeRounds n (mergePairs (a :: b :: r))

/-- Each text comes before the next one. -/
def ascending : List Units → Bool
  | [] => true
  | a :: r => match r with
    | [] => true
    | b :: _ => unitsBefore a b && ascending r

/-- The texts are all different: sorted, each comes before the next one. -/
def allDifferent (xs : List Units) : Bool := ascending (mergeRounds 64 (xs.map fun x => [x]))

theorem mergeAfter_perm (x : Units) (xs : List Units) (rest : List Units → List Units) (h : ∀ ys, (rest ys).Perm (xs ++ ys)) (ys : List Units) :
    (mergeAfter x rest ys).Perm (x :: xs ++ ys) := by
  induction ys with
  | nil => exact (h []).cons x
  | cons y ys ih =>
    rw [mergeAfter]
    cases unitsBefore x y with
    | true => exact (h _).cons x
    | false => exact (ih.cons y).trans List.perm_middle.symm

theorem mergeUnits_perm (xs ys : List Units) : (mergeUnits xs ys).Perm (xs ++ ys) := by
  induction xs generalizing ys with
  | nil => exact .refl _
  | cons x xs ih => exact mergeAfter_perm x xs _ ih ys

theorem mergePairs_perm : (l : List (List Units)) → (mergePairs l).flatten.Perm l.flatten
  | [] => .refl _
  | [_] => .refl _
  | a :: b :: r => by
    simp only [mergePairs, List.flatten_cons, ← List.append_assoc]
    exact (mergeUnits_perm a b).append (mergePairs_perm r)

theorem mergeRounds_perm (n : Nat) (l : List (List Units)) : (mergeRounds n l).Perm l.flatten := by
  induction n generalizing l with
  | zero => exact .refl _
  | succ n ih =>
    match l with
    | [] => exact .refl _
    | [a] => simp [mergeRounds]
    | a :: b :: r => exact (ih _).trans (mergePairs_perm _)

theorem ascending_pairwise : (l : List Units) → ascending l = true → l.Pairwise (unitsBefore · · = true)
  | [], _ => .nil
  | [_], _ => by simp
  | a :: b :: r, h => by
    simp only [ascending, Bool.and_eq_true] at h
    have rest := ascending_pairwise (b :: r) h.2
    refine List.pairwise_cons.mpr ⟨fun c hc => ?_, rest⟩
    cases hc with
    | head => exact h.1
    | tail _ hc => exact unitsBefore_trans h.1 ((List.pairwise_cons.mp rest).1 c hc)

theorem allDifferent_nodup {xs : List Units} (h : allDifferent xs = true) : xs.Nodup := by
  have p := mergeRounds_perm 64 (xs.map fun x => [x])
  have single (ys : List Units) : (ys.map fun x => [x]).flatten = ys := by
    induction ys with
    | nil => rfl
    | cons y ys ih => rw [List.map_cons, List.flatten_cons, ih]; rfl
  rw [single] at p
  refine p.nodup_iff.mp ((ascending_pairwise _ h).imp fun {a b} hab e => ?_)
  rw [e, unitsBefore_irrefl] at hab; cases hab

end TsLean.DistinctTexts
