import Core
open TsLean
namespace HeapMemo.Fixtures

/-! Refused programs of `fixtures/ownership/negative`, with Node's answer, from any start heap. -/
structure Obj where n : Int
structure Heap where
  next : Nat
  objs : Store Obj
instance : Has Heap Obj := ⟨(·.objs), fun h s => { h with objs := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
abbrev M := St Heap String
/-- The value of a program, from every heap. -/
def Gives {α} (m : M α) (v : α) : Prop := ∀ h, ∃ h', m.exec h = some (.ok v, h')
macro "heap" "[" ds:ident,* "]" : tactic =>
  `(tactic| (intro h; exact ⟨_, by simp [$[$ds:ident],*, Has.look, Has.put, Has.store, Has.next, Has.tick]; rfl⟩))

-- E300: const o = { n: 30 }; result.push(o); o.n = 0; return result[0].n
def mutateAfterEscape : M Int := do
  let o ← alloc (⟨30⟩ : Obj); let result := [o]
  let x ← o.get; o.set { x with n := 0 }
  match result[0]? with
  | some r => return (← r.get).n
  | none => return -1
theorem e300 : Gives mutateAfterEscape 0 := by heap [mutateAfterEscape]

-- E301: const alias = config; touch(config); return alias.n
def touch (c : Ref Obj) : M Unit := do let x ← c.get; c.set { x with n := 5 }
def aliasObserves : M Int := do
  let config ← alloc (⟨1⟩ : Obj); let alias_ := config
  touch config; return (← alias_.get).n
theorem e301 : Gives aliasObserves 5 := by heap [aliasObserves, touch]

-- E303: two literals are not one object, and an alias is
def distinctLiterals : M (Bool × Bool) := do
  let a ← alloc (⟨1⟩ : Obj); let b ← alloc (⟨1⟩ : Obj); return (a == b, a == a)
theorem e303 : Gives distinctLiterals (false, true) := by heap [distinctLiterals]

-- E304: new Set([a, b]).size of equal records
def setOfTwins : M Nat := do
  let a ← alloc (⟨1⟩ : Obj); let b ← alloc (⟨1⟩ : Obj); return [a, b].eraseDups.length
theorem e304 : Gives setOfTwins 2 := by
  intro h; exact ⟨_, by simp [setOfTwins, Has.look, Has.put, Has.store, Has.next, Has.tick, List.eraseDups_cons]; rfl⟩

-- E307: try { c.n = k; if (k < 0) throw "negative" } catch {} return c.n
def setThenCheck (c : Ref Obj) (k : Int) : M Unit := do
  let x ← c.get; c.set { x with n := k }
  if k < 0 then St.throwJs "negative" else pure ()
def afterThrow (k : Int) : M Int := do
  let c ← alloc (⟨0⟩ : Obj)
  St.tryCatch (setThenCheck c k) fun _ => pure ()
  return (← c.get).n
theorem e307 (k : Int) : Gives (afterThrow k) k := by
  intro h
  by_cases neg : k < 0 <;>
    exact ⟨_, by simp [afterThrow, setThenCheck, neg, Has.look, Has.put, Has.store, Has.next, Has.tick]; rfl⟩

-- E314: const p = o; o.n = 2; return p.n
def aliasSees : M Int := do
  let o ← alloc (⟨1⟩ : Obj); let p := o
  let x ← o.get; o.set { x with n := 2 }
  return (← p.get).n
theorem e314 : Gives aliasSees 2 := by heap [aliasSees]
#print axioms e307
#print axioms e304
end HeapMemo.Fixtures
