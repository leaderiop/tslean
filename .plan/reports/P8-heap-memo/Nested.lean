import Core
open TsLean
namespace HeapMemo.Nested

/-! class Cell { n = 0 }   class Pair { left: Cell; right: Cell
      shift(k) { this.left.n += k; this.right.n -= k } } -/
structure Cell where n : Int
structure Pair where (left right : Ref Cell)
structure Heap where
  next : Nat
  cells : Store Cell
  pairs : Store Pair
instance : Has Heap Cell := ⟨(·.cells), fun h s => { h with cells := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
instance : Has Heap Pair := ⟨(·.pairs), fun h s => { h with pairs := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
abbrev M := St Heap String

def shift (this : Ref Pair) (k : Int) : M Unit := do
  let p ← this.get
  let l ← p.left.get
  p.left.set { l with n := l.n + k }
  let p ← this.get
  let r ← p.right.get
  p.right.set { r with n := r.n - k }

/-- The pure version, which Tier 1 would emit for owned data. -/
structure PairV where (left right : Cell)
def PairV.shift (v : PairV) (k : Int) : PairV := ⟨⟨v.left.n + k⟩, ⟨v.right.n - k⟩⟩

/-- Address `a` holds the tree `v`; `p` names its parts, which are different objects. -/
structure Rep (h : Heap) (a : Ref Pair) (p : Pair) (v : PairV) : Prop where
  root : h.pairs a.addr = some p
  left : h.cells p.left.addr = some v.left
  right : h.cells p.right.addr = some v.right
  apart : p.left.addr ≠ p.right.addr

/-- What the method writes, in order. -/
def Pair.shifted (h : Heap) (p : Pair) (v : PairV) (k : Int) : Heap :=
  Has.put (Has.put h p.left.addr (v.shift k).left) p.right.addr (v.shift k).right

theorem border {h a p v} (k : Int) (rep : Rep h a p v) :
    (shift a k).exec h = some (.ok (), p.shifted h v k) ∧ Rep (p.shifted h v k) a p (v.shift k)
      ∧ ∀ b, b ≠ p.left.addr → b ≠ p.right.addr → (p.shifted h v k).cells b = h.cells b := by
  obtain ⟨h1, h2, h3, h4⟩ := rep
  have h5 := h4.symm
  refine ⟨?_, ?_, ?_⟩
  · simp [shift, Pair.shifted, PairV.shift, Has.look, Has.put, Has.store, h1, h2, h3, h5]
  · constructor <;> simp_all [Pair.shifted, PairV.shift, Has.look, Has.put, Has.store]
  · intro b n1 n2; simp_all [Pair.shifted, Has.look, Has.put, Has.store]

/-- Without `apart` the pure version is wrong: one Cell in both fields keeps its value in Node. -/
theorem shared_parts : ∃ h a p v, h.pairs (Ref.addr a) = some p ∧ h.cells p.left.addr = some (PairV.left v)
    ∧ h.cells p.right.addr = some v.right ∧ ∃ h', (shift a 1).exec h = some (.ok (), h')
    ∧ h'.cells p.left.addr ≠ some (v.shift 1).left :=
  ⟨⟨2, Store.empty.put 0 ⟨5⟩, Store.empty.put 1 ⟨⟨0⟩, ⟨0⟩⟩⟩, ⟨1⟩, ⟨⟨0⟩, ⟨0⟩⟩, ⟨⟨5⟩, ⟨5⟩⟩, rfl, rfl, rfl, _, rfl,
    by simp [PairV.shift, Has.put, Has.store, Has.look]⟩

/-! A caller. The pure version of `shift(a, k); shift(b, j)` applies when the parts of `a` and `b` are apart. -/
theorem Rep.frame {h h' : Heap} {a p v} (rep : Rep h a p v) (pairs : h'.pairs a.addr = h.pairs a.addr)
    (l : h'.cells p.left.addr = h.cells p.left.addr) (r : h'.cells p.right.addr = h.cells p.right.addr) :
    Rep h' a p v := ⟨pairs ▸ rep.root, l ▸ rep.left, r ▸ rep.right, rep.apart⟩

def shiftBoth (a b : Ref Pair) (k j : Int) : M Unit := do shift a k; shift b j

theorem shiftBoth_border {h a b p q v w} (k j : Int) (ra : Rep h a p v) (rb : Rep h b q w)
    (d1 : p.left.addr ≠ q.left.addr) (d2 : p.left.addr ≠ q.right.addr)
    (d3 : p.right.addr ≠ q.left.addr) (d4 : p.right.addr ≠ q.right.addr) :
    ∃ h', (shiftBoth a b k j).exec h = some (.ok (), h') ∧ Rep h' a p (v.shift k) ∧ Rep h' b q (w.shift j) := by
  obtain ⟨run1, ra1, out1⟩ := border k ra
  have rb1 := rb.frame (h' := p.shifted h v k) rfl (out1 _ d1.symm d3.symm) (out1 _ d2.symm d4.symm)
  obtain ⟨run2, rb2, out2⟩ := border j rb1
  exact ⟨q.shifted (p.shifted h v k) w j, by simp [shiftBoth, run1, run2], ra1.frame (h' := q.shifted (p.shifted h v k) w j) rfl (out2 _ d1 d2) (out2 _ d3 d4), rb2⟩

/-! The invariant of a reachable heap. `Closed`: an object holds only addresses that hold an object. -/
def Closed (h : Heap) : Prop :=
  ∀ a p, h.pairs a = some p → (∃ c, h.cells p.left.addr = some c) ∧ ∃ c, h.cells p.right.addr = some c

/-- Without it `shift` leaves the model on a heap that no program reaches. -/
theorem open_heap : ∃ (h : Heap) (a : Ref Pair) (p : Pair), h.pairs a.addr = some p
    ∧ (shift a 1).exec h = some (.error (.model .unsupported), h) :=
  ⟨⟨1, Store.empty, Store.empty.put 0 ⟨⟨0⟩, ⟨0⟩⟩⟩, ⟨0⟩, ⟨⟨0⟩, ⟨0⟩⟩, by simp, by
    simp [shift, Has.look]; simp [Store.empty, Store.look]⟩

theorem closed_set {h : Heap} (ok : Closed h) (r : Ref Cell) (c : Cell) : Closed (Has.put h r.addr c) := by
  intro a p hp
  obtain ⟨⟨x, hx⟩, y, hy⟩ := ok a p hp
  constructor <;> simp only [Has.put, Has.store, Has.look, Store.look_put] <;> split <;> simp_all
theorem closed_new {h : Heap} (ok : Closed h) (p : Pair) (l : ∃ c, h.cells p.left.addr = some c)
    (r : ∃ c, h.cells p.right.addr = some c) : Closed (Has.put h h.next p) := by
  intro a q hq
  simp only [Has.put, Has.store, Has.look, Store.look_put] at hq
  split at hq
  · cases hq; exact ⟨l, r⟩
  · exact ok a q hq

/-- With it `shift` never fails, whatever the two fields share. -/
theorem shift_total {h : Heap} (ok : Closed h) {a p} (k : Int) (hp : h.pairs (Ref.addr a) = some p) :
    ∃ h', (shift a k).exec h = some (.ok (), h') ∧ Closed h' := by
  obtain ⟨⟨x, hx⟩, y, hy⟩ := ok _ p hp
  by_cases e : p.right.addr = p.left.addr
  · refine ⟨Has.put (Has.put h p.left.addr (⟨x.n + k⟩ : Cell)) p.right.addr (⟨x.n + k - k⟩ : Cell), ?_,
      closed_set (closed_set ok _ _) _ _⟩
    simp [shift, Has.look, Has.put, Has.store, hp, hx, e]
  · refine ⟨Has.put (Has.put h p.left.addr (⟨x.n + k⟩ : Cell)) p.right.addr (⟨y.n - k⟩ : Cell), ?_,
      closed_set (closed_set ok _ _) _ _⟩
    simp [shift, Has.look, Has.put, Has.store, hp, hx, hy, e]

#print axioms border
#print axioms shared_parts
#print axioms shiftBoth_border
#print axioms open_heap
#print axioms shift_total
end HeapMemo.Nested
