open EL.PermissionKey

/-- Validity: the segment carries no colon — qadi's SEGMENT_PATTERN at the
trust boundary, as a proposition over the character list (CCR-EL-048). -/
def colonFree (s : String) : Prop := s.toList.contains ':' = false

/-- The list-level collision lemma: colon-free segments have disjoint keys.
The colon in `l1 ++ ['\x3A'] ++ m1` sits at exactly position `l1.length`
(both sides' only colon), so string equality forces equal segment lengths,
then equal segments. -/
theorem key_list_injective
    (l1 m1 l2 m2 : List Char)
    (h1 : l1.contains ':' = false) (h2 : m1.contains ':' = false)
    (h3 : l2.contains ':' = false) (h4 : m2.contains ':' = false)
    (heq : l1 ++ [':'] ++ m1 = l2 ++ [':'] ++ m2) :
    l1 = l2 ∧ m1 = m2 := by
  -- the get? function at |l1| on both sides reads the separator colon
  have hL : (l1 ++ [':'] ++ m1)[l1.length]? = some ':' := by
    rw [List.getElem?_append]
    simp
  have hR : (l2 ++ [':'] ++ m2)[l1.length]? = some ':' := by
    rw [← heq]
    exact hL
  -- the RHS colon position pins |l1| to |l2|
  have hlen : l1.length = l2.length := by
    rcases Nat.lt_or_ge l1.length l2.length with hlt | hge
    · -- the RHS get? lands inside l2: a colon inside a colon-free list
      have hlen' : (l2 ++ [':']).length = l2.length + 1 := by simp [List.length_append]
      rw [List.getElem?_append] at hR
      rw [if_pos (by omega : l1.length < (l2 ++ [':']).length)] at hR
      rw [List.getElem?_append] at hR
      rw [if_pos (by omega : l1.length < l2.length)] at hR
      have hmem : ':' ∈ l2 := List.mem_of_getElem? hR
      have hcontains : l2.contains ':' = true := List.contains_iff_mem.mpr hmem
      rw [hcontains] at h3
      exact Bool.noConfusion h3
    · -- the RHS get? lands past l2: at the separator only if lengths equal,
      -- else inside m2
      have hlen' : (l2 ++ [':']).length = l2.length + 1 := by simp [List.length_append]
      rw [List.getElem?_append] at hR
      by_cases hlt1 : l1.length < (l2 ++ [':']).length
      · have hlen'' : l1.length = l2.length := by omega
        omega
      · rw [if_neg hlt1] at hR
        have hmem : ':' ∈ m2 := List.mem_of_getElem? hR
        have hcontains : m2.contains ':' = true := List.contains_iff_mem.mpr hmem
        rw [hcontains] at h4
        exact Bool.noConfusion h4
  -- lengths equal → take gives l1 = l2, drop gives m1 = m2
  constructor
  · have ht := congrArg (fun l => List.take l1.length l) heq
    rw [List.take_append] at ht
    rw [List.take_append] at ht
    rw [List.take_append] at ht
    rw [List.take_append] at ht
    rw [hlen] at ht
    have hE : (l1 ++ [':']).length = l1.length + 1 := by simp [List.length_append]
    have hF : (l2 ++ [':']).length = l2.length + 1 := by simp [List.length_append]
    rw [hE, hF] at ht
    have hA2 : l1.length ≤ l2.length := by omega
    have hz1 : l2.length - l2.length = 0 := by omega
    have hz2 : l2.length - (l1.length + 1) = 0 := by omega
    have hz3 : l2.length - (l2.length + 1) = 0 := by omega
    rw [List.take_of_length_le hA2, hz1, List.take_zero, hz2, List.take_zero,
        List.take_length, hz3, List.take_zero] at ht
    simp only [List.append_nil] at ht
    exact ht
  · have hd := congrArg (fun l => List.drop l1.length l) heq
    rw [List.drop_append] at hd
    rw [List.drop_append] at hd
    rw [List.drop_append] at hd
    rw [List.drop_append] at hd
    rw [hlen] at hd
    have hA2 : l1.length ≤ l2.length := by omega
    have hz1 : l2.length - l2.length = 0 := by omega
    have hz2 : l2.length - (l1.length + 1) = 0 := by omega
    have hz3 : l2.length - (l2.length + 1) = 0 := by omega
    have hE : (l1 ++ [':']).length = l1.length + 1 := by simp [List.length_append]
    have hF : (l2 ++ [':']).length = l2.length + 1 := by simp [List.length_append]
    rw [hE, hF] at hd
    rw [List.drop_of_length_le hA2, hz1, List.drop_zero, hz2, List.drop_zero,
        List.drop_length, hz3, List.drop_zero, List.nil_append] at hd
    exact List.append_cancel_left hd

/-- INV-PILOT-001 — the collision-freedom invariant of qadi's permission-key
boundary (the module's documented reason to exist; the predecessor shipped
the collision): two valid (colon-free) permission segments can never produce
the same lookup key. -/
theorem permission_key_injective
    (p1 p2 : Permission)
    (h1 : colonFree p1.resource) (h2 : colonFree p1.action)
    (h3 : colonFree p2.resource) (h4 : colonFree p2.action)
    (heq : permissionKey p1 = permissionKey p2) :
    p1.resource = p2.resource ∧ p1.action = p2.action := by
  -- toString on String is the identity, so the emitted key unfolds to the
  -- plain append chain definitionally.
  -- toString on String is the identity, so heq is the plain append equality
  rw [show permissionKey p1 = p1.resource ++ ":" ++ p1.action from rfl,
      show permissionKey p2 = p2.resource ++ ":" ++ p2.action from rfl] at heq
  have heq' : String.toList p1.resource ++ [':'] ++ String.toList p1.action =
      String.toList p2.resource ++ [':'] ++ String.toList p2.action := by
    have h2 := congrArg (fun (s : String) => s.toList) heq
    simp only [String.toList_append] at h2
    exact h2
  have hinj := key_list_injective
    (String.toList p1.resource) (String.toList p1.action) (String.toList p2.resource) (String.toList p2.action) h1 h2 h3 h4 heq'
  constructor
  · rw [String.toList_inj.mp hinj.1]
  · rw [String.toList_inj.mp hinj.2]
