import Core
open TsLean
namespace HeapMemo.Registry

/-! class Counter { n: number }   class Registry { byName = new Map<string, Counter>()
      bump(name) { const c = this.byName.get(name)
                   if (c) c.n += 1; else this.byName.set(name, new Counter(1)) } } -/
structure Counter where n : Int
structure Reg where byName : JsMap (Ref Counter)
structure Heap where
  next : Nat
  counters : Store Counter
  regs : Store Reg
instance : Has Heap Counter := ⟨(·.counters), fun h s => { h with counters := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
instance : Has Heap Reg := ⟨(·.regs), fun h s => { h with regs := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
abbrev M := St Heap String

def bump (this : Ref Reg) (name : JsString) : M Unit := do
  let reg ← this.get
  match reg.byName.get (.str name) with
  | some c => let x ← c.get; c.set { x with n := x.n + 1 }
  | none => let c ← alloc (⟨1⟩ : Counter); this.set { reg with byName := reg.byName.set (.str name) c }

/-- The pure version: the map holds the counters themselves. -/
def bumpV (m : JsMap Counter) (name : JsString) : JsMap Counter :=
  match m.get (.str name) with
  | some c => m.set (.str name) ⟨c.n + 1⟩
  | none => m.set (.str name) ⟨1⟩

theorem same_str (k : JsKey) (s : JsString) : k.sameValueZero (.str s) = true ↔ k = .str s := by
  cases k <;> simp [JsKey.sameValueZero]

/-- The entries of `m` point to the counters of `v`, in order. -/
def Points (counters : Store Counter) : List (JsKey × Ref Counter) → List (JsKey × Counter) → Prop
  | [], [] => True
  | (k, r) :: m, (k', c) :: v => k = k' ∧ counters r.addr = some c ∧ Points counters m v
  | _, _ => False

structure Rep (h : Heap) (a : Ref Reg) (m : JsMap (Ref Counter)) (v : JsMap Counter) : Prop where
  root : h.regs a.addr = some ⟨m⟩
  parts : Points h.counters m.entries v.entries
  apart : (m.entries.map (·.2.addr)).Nodup
  keys : (m.entries.map (·.1)).Nodup
  old : ∀ r ∈ m.entries.map (·.2.addr), r < h.next

theorem Points.frame {s s' : Store Counter} {m v} (p : Points s m v)
    (same : ∀ a ∈ m.map (·.2.addr), s' a = s a) : Points s' m v := by
  induction m generalizing v with
  | nil => cases v <;> simp_all [Points]
  | cons x m ih => cases v <;> simp_all [Points]

theorem Points.append {s : Store Counter} {m v k r c} (p : Points s m v) (h : s r.addr = some c) :
    Points s (m ++ [(k, r)]) (v ++ [(k, c)]) := by
  induction m generalizing v with
  | nil => cases v <;> simp_all [Points]
  | cons x m ih => cases v <;> simp_all [Points]

theorem Points.has {s : Store Counter} {m v} (p : Points s m v) (k : JsKey) :
    v.any (fun e => e.1.sameValueZero k) = m.any (fun e => e.1.sameValueZero k) := by
  induction m generalizing v with
  | nil => cases v <;> simp_all [Points]
  | cons x m ih =>
    cases v with
    | nil => simp [Points] at p
    | cons y v => simp only [List.any_cons, ih p.2.2]; rw [show y.1 = x.1 from p.1.symm]

/-- The pure `set` leaves the entries of other keys alone. -/
theorem update_none {v : List (JsKey × Counter)} {name : JsString} (c : Counter)
    (none : v.any (fun e => e.1.sameValueZero (.str name)) = false) :
    (v.map fun e => if e.1.sameValueZero (.str name) then (e.1, c) else e) = v := by
  induction v with
  | nil => rfl
  | cons y v ih => simp only [List.any_cons, Bool.or_eq_false_iff] at none; simp [none.1, ih none.2]

/-- A write to the counter found under `name` is `Map#set` in the pure version. -/
theorem Points.update {s : Store Counter} {m v} (p : Points s m v) (apart : (m.map (·.2.addr)).Nodup)
    (keys : (m.map (·.1)).Nodup) {name : JsString} {r : Ref Counter}
    (hit : (.str name, r) ∈ m) (c : Counter) :
    Points (s.put r.addr c) m
      (v.map fun e => if e.1.sameValueZero (.str name) then (e.1, c) else e) := by
  induction m generalizing v with
  | nil => simp at hit
  | cons x m ih =>
    cases v with
    | nil => simp [Points] at p
    | cons y v =>
      obtain ⟨k, q⟩ := x; obtain ⟨k', d⟩ := y
      obtain ⟨e, hd, rest⟩ := p
      subst e
      simp only [List.map_cons, List.nodup_cons] at apart keys
      rcases List.mem_cons.1 hit with e | hit
      · obtain ⟨rfl, rfl⟩ := Prod.mk.inj e
        have out : v.any (fun e => e.1.sameValueZero (.str name)) = false := by
          rw [rest.has]; simp only [List.any_eq_false, same_str]
          intro e m' q'; exact keys.1 (q' ▸ List.mem_map_of_mem m')
        rw [List.map_cons, update_none c out]
        have yes := (same_str (.str name) name).2 rfl
        simp only [yes, ite_true]
        refine ⟨rfl, by simp, rest.frame fun a m' => ?_⟩
        have : a ≠ r.addr := fun q' => apart.1 (q' ▸ m')
        simp [this]
      · have k1 : k ≠ .str name := fun q' => keys.1 (q' ▸ List.mem_map_of_mem hit)
        have k2 : q.addr ≠ r.addr := fun q' => apart.1 (q' ▸ List.mem_map_of_mem (f := (·.2.addr)) hit)
        have no : k.sameValueZero (.str name) = false := by simpa using mt (same_str k name).1 k1
        simp only [List.map_cons, no, Bool.false_eq_true, ite_false]
        exact ⟨rfl, by simp [k2, hd], ih rest apart.2 keys.2 hit⟩

theorem Points.value {s : Store Counter} {m v} (p : Points s m v) (k : JsKey) :
    match m.find? (fun e => e.1.sameValueZero k), v.find? (fun e => e.1.sameValueZero k) with
    | some e, some f => s e.2.addr = some f.2
    | none, none => True
    | _, _ => False := by
  induction m generalizing v with
  | nil => cases v <;> simp_all [Points]
  | cons x m ih =>
    cases v with
    | nil => simp [Points] at p
    | cons y v =>
      obtain ⟨e, hd, rest⟩ := p
      simp only [List.find?_cons, ← e]
      cases x.1.sameValueZero k
      · exact ih rest
      · exact hd

theorem border {h a m v} (name : JsString) (rep : Rep h a m v) :
    ∃ h' m', (bump a name).exec h = some (.ok (), h') ∧ Rep h' a m' (bumpV v name)
      ∧ ∀ b < h.next, b ∉ m.entries.map (·.2.addr) → h'.counters b = h.counters b := by
  obtain ⟨root, parts, apart, keys, old⟩ := rep
  have val := parts.value (.str name)
  cases hm : m.entries.find? (fun e => e.1.sameValueZero (.str name)) with
  | some e =>
    cases hv : v.entries.find? (fun e => e.1.sameValueZero (.str name)) with
    | none => simp [hm, hv] at val
    | some f =>
      simp only [hm, hv] at val
      have hit := List.mem_of_find?_eq_some hm
      have key := (same_str e.1 name).1 (by simpa using List.find?_some hm)
      have has : v.has (.str name) = true := by
        simp only [JsMap.has, List.any_eq_true]
        exact ⟨f, List.mem_of_find?_eq_some hv, by simpa using List.find?_some hv⟩
      obtain ⟨k, r⟩ := e; dsimp only at key val; subst key
      refine ⟨Has.put h r.addr (⟨f.2.n + 1⟩ : Counter), m, ?_, ⟨root, ?_, apart, keys, old⟩, ?_⟩
      · simp [bump, Has.look, root, JsMap.get, hm, val]
      · simpa [bumpV, JsMap.get, hv, JsMap.set, has, Has.put, Has.store, Has.look]
          using parts.update apart keys hit ⟨f.2.n + 1⟩
      · intro b _ out
        have : b ≠ r.addr := fun q => out (q ▸ List.mem_map_of_mem (f := (·.2.addr)) hit)
        simp [Has.put, Has.store, Has.look, this]
  | none =>
    cases hv : v.entries.find? (fun e => e.1.sameValueZero (.str name)) with
    | some f => simp [hm, hv] at val
    | none =>
      have hasM : m.has (.str name) = false := by simpa [JsMap.has] using hm
      have hasV : v.has (.str name) = false := by simpa [JsMap.has] using hv
      let fresh : Ref Counter := ⟨h.next⟩
      let h1 : Heap := Has.tick Counter (Has.put h h.next (⟨1⟩ : Counter))
      have keep : ∀ b < h.next, h1.counters b = h.counters b := by
        intro b lt; simp [h1, Has.tick, Has.put, Has.store, Has.look, Nat.ne_of_lt lt]
      refine ⟨Has.put h1 a.addr (⟨m.set (.str name) fresh⟩ : Reg), m.set (.str name) fresh,
        ?_, ⟨by simp [Has.put, Has.store], ?_, ?_, ?_, ?_⟩, fun b lt _ => keep b lt⟩
      · simp [bump, Has.look, root, JsMap.get, hm, h1, fresh, Has.next, Has.tick, Has.put, Has.store]
      · simp only [bumpV, JsMap.get, hv, JsMap.set, hasM, hasV]
        exact Points.append (parts.frame fun b mem => keep b (old b mem))
          (by simp [Has.put, Has.store, h1, Has.tick, fresh])
      · simp only [JsMap.set, hasM]
        simp only [Bool.false_eq_true, ite_false, List.map_append, List.map_cons, List.map_nil]
        exact List.nodup_append.2 ⟨apart, by simp, fun x mx y my => by
          simp only [List.mem_singleton] at my; subst my; exact Nat.ne_of_lt (old x mx)⟩
      · simp only [JsMap.set, hasM]
        simp only [Bool.false_eq_true, ite_false, List.map_append, List.map_cons, List.map_nil]
        refine List.nodup_append.2 ⟨keys, by simp, fun x mx y my => ?_⟩
        simp only [List.mem_singleton] at my; subst my
        rintro rfl
        obtain ⟨e, me, ke⟩ := List.mem_map.1 mx
        have := List.find?_eq_none.1 hm e me
        exact this ((same_str _ _).2 ke)
      · intro r mr
        simp only [JsMap.set, hasM] at mr
        simp only [Bool.false_eq_true, ite_false, List.map_append, List.mem_append, List.map_cons, List.map_nil,
          List.mem_singleton] at mr
        show r < h.next + 1
        rcases mr with mr | rfl
        · exact Nat.lt_succ_of_lt (old r mr)
        · exact Nat.lt_succ_self _

#print axioms border
end HeapMemo.Registry
