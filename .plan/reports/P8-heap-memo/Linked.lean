import Core
open TsLean
namespace HeapMemo.Linked

structure Node where
  n : Int
  tail : Option (Ref Node)
structure Heap where
  next : Nat
  nodes : Store Node
instance : Has Heap Node := ⟨(·.nodes), fun h s => { h with nodes := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
abbrev M := St Heap String

/-- The list at `l` holds the values and stands at the addresses of `xs`. -/
def IsList (h : Heap) : Option (Ref Node) → List (Nat × Int) → Prop
  | none, [] => True
  | some r, (a, n) :: xs => r.addr = a ∧ ∃ t, h.nodes a = some ⟨n, t⟩ ∧ IsList h t xs
  | _, _ => False

theorem IsList.frame {h h' : Heap} : ∀ {l xs}, IsList h l xs →
    (∀ a ∈ xs.map (·.1), h'.nodes a = h.nodes a) → IsList h' l xs := by
  intro l xs
  induction xs generalizing l with
  | nil => intro r _; cases l <;> simp_all [IsList]
  | cons x xs ih =>
    intro r same
    cases l with
    | none => simp [IsList] at r
    | some l =>
      obtain ⟨e, t, ht, rest⟩ := r
      exact ⟨e, t, by rw [same _ (by simp)]; exact ht, ih rest fun a m => same a (by simp_all)⟩

/-- `incAll(l) { if (l) { l.n += 1; incAll(l.tail) } }` -/
def incAll (l : Option (Ref Node)) : M Unit := do
  match l with
  | none => pure ()
  | some r =>
    let x ← r.get
    r.set { x with n := x.n + 1 }
    incAll x.tail
partial_fixpoint

theorem incAll_border {xs} : ∀ {h l}, IsList h l xs → (xs.map (·.1)).Nodup →
    ∃ h', (incAll l).exec h = some (.ok (), h') ∧ IsList h' l (xs.map fun x => (x.1, x.2 + 1))
      ∧ h'.next = h.next ∧ ∀ a, a ∉ xs.map (·.1) → h'.nodes a = h.nodes a := by
  induction xs with
  | nil => intro h l r _; cases l <;> simp_all [IsList]; rw [incAll]; simp
  | cons x xs ih =>
    intro h l r nd
    cases l with
    | none => simp [IsList] at r
    | some l =>
      obtain ⟨a, n⟩ := x; obtain ⟨l⟩ := l
      obtain ⟨rfl, t, ht, rest⟩ := r
      simp only [List.map_cons, List.nodup_cons] at nd
      let h1 : Heap := Has.put h l (⟨n + 1, t⟩ : Node)
      have keep : ∀ a, a ≠ l → h1.nodes a = h.nodes a := by
        intro a ne; simp [h1, Has.put, Has.store, Has.look, ne]
      have here : h1.nodes l = some ⟨n + 1, t⟩ := by simp [h1, Has.put, Has.store]
      obtain ⟨h', run, rep, nx, out⟩ := ih (h := h1) (rest.frame fun a m => keep a fun q => nd.1 (q ▸ m)) nd.2
      refine ⟨h', ?_, ⟨rfl, t, ?_, rep⟩, nx, ?_⟩
      · rw [incAll]; simpa [Has.look, ht] using run
      · rw [out _ nd.1, here]
      · intro a m; simp only [List.map_cons, List.mem_cons, not_or] at m; rw [out a m.2, keep a m.1]

/-- `while (cur) { const next = cur.tail; cur.tail = prev; prev = cur; cur = next } return prev` -/
def reverse (prev cur : Option (Ref Node)) : M (Option (Ref Node)) := do
  match cur with
  | none => pure prev
  | some r =>
    let x ← r.get
    r.set { x with tail := prev }
    reverse (some r) x.tail
partial_fixpoint

theorem reverse_spec {xs} : ∀ {h prev cur ys}, IsList h cur xs → IsList h prev ys →
    (xs.map (·.1) ++ ys.map (·.1)).Nodup →
    ∃ h' l, (reverse prev cur).exec h = some (.ok l, h') ∧ IsList h' l (xs.reverse ++ ys)
      ∧ h'.next = h.next ∧ ∀ a, a ∉ xs.map (·.1) → h'.nodes a = h.nodes a := by
  induction xs with
  | nil => intro h prev cur ys r p _; cases cur <;> simp_all [IsList]; rw [reverse]; exact ⟨h, prev, by simp, p, rfl, fun _ => rfl⟩
  | cons x xs ih =>
    intro h prev cur ys r p nd
    cases cur with
    | none => simp [IsList] at r
    | some l =>
      obtain ⟨a, n⟩ := x; obtain ⟨l⟩ := l
      obtain ⟨rfl, t, ht, rest⟩ := r
      let h1 : Heap := Has.put h l (⟨n, prev⟩ : Node)
      have keep : ∀ a, a ≠ l → h1.nodes a = h.nodes a := by
        intro a ne; simp [h1, Has.put, Has.store, Has.look, ne]
      have here : h1.nodes l = some ⟨n, prev⟩ := by simp [h1, Has.put, Has.store]
      have r1 : IsList h1 t xs := rest.frame fun a m => keep a (by rintro rfl; simp_all)
      have p1 : IsList h1 (some ⟨l⟩) ((l, n) :: ys) := ⟨rfl, prev, here, p.frame fun a m => keep a (by rintro rfl; simp_all)⟩
      obtain ⟨h', l', run, rep, nx, out⟩ := ih r1 p1 (by grind [List.nodup_append])
      refine ⟨h', l', ?_, by simpa using rep, nx, ?_⟩
      · rw [reverse]; simpa [Has.look, ht] using run
      · intro a m; simp only [List.map_cons, List.mem_cons, not_or] at m; rw [out a m.2, keep a m.1]

/-- `const a = new Node(1); a.tail = a` : a cycle is an ordinary heap. -/
def knot : M (Ref Node) := do
  let a ← alloc (⟨1, none⟩ : Node)
  let x ← a.get
  a.set { x with tail := some a }
  pure a
theorem knot_spec (h : Heap) : ∃ h', knot.exec h = some (.ok ⟨h.next⟩, h') ∧ h'.nodes h.next = some ⟨1, some ⟨h.next⟩⟩
    ∧ h.next ≤ h'.next ∧ ∀ a < h.next, h'.nodes a = h.nodes a := by
  exact ⟨_, by simp [knot, Has.look, Has.put, Has.store, Has.next, Has.tick]; rfl, by simp, Nat.le_succ _,
    fun a lt => by simp [Nat.ne_of_lt lt]⟩

/-- `len(l) = l ? 1 + len(l.tail) : 0` never returns on a cycle, as in Node (which overflows its stack). -/
def len (l : Option (Ref Node)) : M Nat := do
  match l with
  | none => pure 0
  | some r => let x ← r.get; let k ← len x.tail; pure (k + 1)
partial_fixpoint
theorem len_knot (h : Heap) (a : Nat) (n : Int) (loop : h.nodes a = some ⟨n, some ⟨a⟩⟩) :
    (len (some ⟨a⟩)).exec h = none := by
  apply len.fixpoint_induct (motive := fun f => (f (some ⟨a⟩)).exec h = none)
  · refine Lean.Order.admissible_apply (fun _ (m : M Nat) => m.exec h = none) _ ?_
    refine Lean.Order.admissible_apply (β := fun _ => Option _) (fun _ r => r = none) h ?_
    exact Lean.Order.admissible_flatOrder _ rfl
  · intro f ih; simp [Has.look, loop, ih]
#print axioms len_knot
#print axioms incAll_border
#print axioms reverse_spec
#print axioms knot_spec
end HeapMemo.Linked
