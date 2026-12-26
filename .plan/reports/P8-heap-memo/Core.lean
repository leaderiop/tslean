import TsLean.Result
import TsLean.Map
import Std.Data.ExtTreeMap

/-! The heap of the experiments of ../P8-heap-memo.md: one map per class, one address counter, the carrier of ADR-EL-020. -/
open TsLean
namespace HeapMemo

/-- ADR-EL-020 section 1. -/
abbrev St (σ ε α : Type) := ExceptT (JsFault ε) (StateT σ Option) α

variable {σ ε α β : Type}

def St.exec (m : St σ ε α) (s : σ) : Option (Except (JsFault ε) α × σ) := m s
def St.throwJs (e : ε) : St σ ε α := fun s => some (.error (.thrown e), s)
def St.tryCatch (m : St σ ε α) (h : ε → St σ ε α) : St σ ε α := fun s =>
  match m s with
  | some (.error (.thrown e), s') => h e s'
  | r => r

@[simp] theorem exec_pure (a : α) (s : σ) : (pure a : St σ ε α).exec s = some (.ok a, s) := rfl
@[simp] theorem exec_throw (e : ε) (s : σ) :
    (St.throwJs e : St σ ε α).exec s = some (.error (.thrown e), s) := rfl
@[simp] theorem exec_bind (m : St σ ε α) (f : α → St σ ε β) (s : σ) :
    (m >>= f).exec s = match m.exec s with
      | none => none
      | some (.ok a, s') => (f a).exec s'
      | some (.error e, s') => some (.error e, s') := by
  simp only [St.exec, bind, ExceptT.bind, ExceptT.mk, StateT.bind, Option.bind]
  cases m s with
  | none => rfl
  | some r => obtain ⟨r, s'⟩ := r; cases r <;> rfl
@[simp] theorem exec_map (g : α → β) (m : St σ ε α) (s : σ) :
    (g <$> m).exec s = match m.exec s with
      | none => none
      | some (.ok a, s') => some (.ok (g a), s')
      | some (.error e, s') => some (.error e, s') := by
  rw [map_eq_pure_bind, exec_bind]; rfl
@[simp] theorem exec_tryCatch (m : St σ ε α) (h : ε → St σ ε α) (s : σ) :
    (m.tryCatch h).exec s = match m.exec s with
      | some (.error (.thrown e), s') => (h e).exec s'
      | r => r := rfl
@[simp] theorem exec_ite {c : Prop} [Decidable c] (a b : St σ ε α) (s : σ) :
    (if c then a else b).exec s = if c then a.exec s else b.exec s := by split <;> rfl

/-- The identity of an object. The class is a phantom, so classes may refer to each other. -/
structure Ref (C : Type) where
  addr : Nat
/-- Written by hand: `deriving` would ask for decidable equality of the class. -/
instance : DecidableEq (Ref C) := fun a b =>
  if h : a.addr = b.addr then isTrue (by cases a; cases b; simp_all) else isFalse (by rintro rfl; exact h rfl)

/-- The objects of one class. Sealed: proofs use the two rules below, never the map inside. -/
structure Store (C : Type) where
  objs : Std.ExtTreeMap Nat C
def Store.look {C : Type} (s : Store C) (a : Nat) : Option C := s.objs[a]?
def Store.put {C : Type} (s : Store C) (a : Nat) (c : C) : Store C := ⟨s.objs.insert a c⟩
def Store.empty {C : Type} : Store C := ⟨∅⟩
instance {C : Type} : CoeFun (Store C) fun _ => Nat → Option C := ⟨Store.look⟩
@[simp] theorem Store.look_put {C : Type} (s : Store C) (a b : Nat) (c : C) :
    (s.put a c) b = if b = a then some c else s b := by
  simp only [look, put, Std.ExtTreeMap.getElem?_insert]
  split <;> split <;> simp_all
@[ext] theorem Store.ext {C : Type} {s t : Store C} (h : ∀ a, s a = t a) : s = t := by
  cases s; cases t; simp only [mk.injEq]; exact Std.ExtTreeMap.ext_getElem? h

/-- Where a heap keeps the objects of class `C`: one generated instance per class. -/
class Has (σ C : Type) where
  look : σ → Store C
  store : σ → Store C → σ
  next : σ → Nat
  tick : σ → σ

variable {C : Type} [Has σ C]

def Has.put (h : σ) (a : Nat) (c : C) : σ :=
  Has.store h ((Has.look h).put a c)

def Ref.get (r : Ref C) : St σ ε C := fun h =>
  match (Has.look h r.addr : Option C) with
  | some c => some (.ok c, h)
  | none => some (.error (.model .unsupported), h)
def Ref.set (r : Ref C) (c : C) : St σ ε Unit := fun h => some (.ok (), Has.put h r.addr c)
def alloc (c : C) : St σ ε (Ref C) := fun h =>
  some (.ok ⟨Has.next C h⟩, Has.tick C (Has.put h (Has.next C h) c))

@[simp] theorem exec_get (r : Ref C) (h : σ) : (r.get : St σ ε C).exec h =
    match (Has.look h r.addr : Option C) with
    | some c => some (.ok c, h)
    | none => some (.error (.model .unsupported), h) := rfl
@[simp] theorem exec_set (r : Ref C) (c : C) (h : σ) :
    (r.set c : St σ ε Unit).exec h = some (.ok (), Has.put h r.addr c) := rfl
@[simp] theorem exec_alloc (c : C) (h : σ) : (alloc c : St σ ε (Ref C)).exec h =
    some (.ok ⟨Has.next C h⟩, Has.tick C (Has.put h (Has.next C h) c)) := rfl
end HeapMemo
