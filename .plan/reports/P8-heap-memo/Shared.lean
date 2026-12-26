import Core
open TsLean
namespace HeapMemo.Shared

/-! zod's `ParseContext`: a child context has its own `path` and the `common` of its parent.
      addIssue(ctx, i) { ctx.common.issues.push(i) } -/
structure Common where issues : List String
structure Ctx where
  common : Ref Common
  path : List String
  parent : Option (Ref Ctx)
structure Heap where
  next : Nat
  commons : Store Common
  ctxs : Store Ctx
instance : Has Heap Common := ⟨(·.commons), fun h s => { h with commons := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
instance : Has Heap Ctx := ⟨(·.ctxs), fun h s => { h with ctxs := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
abbrev M := St Heap String

def addIssue (ctx : Ref Ctx) (i : String) : M Unit := do
  let x ← ctx.get
  let c ← x.common.get
  x.common.set { c with issues := c.issues ++ [i] }
def child (ctx : Ref Ctx) (key : String) : M (Ref Ctx) := do
  let x ← ctx.get
  alloc (⟨x.common, x.path ++ [key], some ctx⟩ : Ctx)
def issues (ctx : Ref Ctx) : M (List String) := do
  let x ← ctx.get
  let c ← x.common.get
  pure c.issues

/-- What every context of one parse agrees on. The shared part is a state, not a part of a tree. -/
def At (h : Heap) (ctx : Ref Ctx) (c : Ref Common) (is : List String) : Prop :=
  (∃ x, h.ctxs ctx.addr = some x ∧ x.common = c) ∧ h.commons c.addr = some ⟨is⟩

theorem addIssue_spec {h ctx c is} (i : String) (at_ : At h ctx c is) :
    ∃ h', (addIssue ctx i).exec h = some (.ok (), h') ∧ h'.ctxs = h.ctxs ∧ h'.next = h.next
      ∧ ∀ d, At h d c is → At h' d c (is ++ [i]) := by
  obtain ⟨⟨x, hx, rfl⟩, hc⟩ := at_
  refine ⟨Has.put h x.common.addr (⟨is ++ [i]⟩ : Common), ?_, rfl, rfl, fun d hd => ⟨hd.1, ?_⟩⟩
  · simp [addIssue, Has.look, hx, hc]
  · simp [Has.put, Has.store]

/-- An issue added through a child is seen through the parent. -/
theorem child_reports {h ctx c is} (i key : String) (at_ : At h ctx c is) (old : ctx.addr < h.next) :
    ∃ h', (do let k ← child ctx key; addIssue k i; issues ctx : M _).exec h = some (.ok (is ++ [i]), h') := by
  obtain ⟨⟨x, hx, rfl⟩, hc⟩ := at_
  have ne := Nat.ne_of_lt old
  exact ⟨_, by simp [child, addIssue, issues, Has.look, Has.put, Has.store, Has.next, Has.tick, hx, hc, ne]; rfl⟩
#print axioms addIssue_spec
#print axioms child_reports
end HeapMemo.Shared
