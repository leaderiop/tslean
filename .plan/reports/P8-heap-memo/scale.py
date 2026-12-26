#!/usr/bin/env python3
"""Proof time of one straight-line program over four forms of heap (../P8-heap-memo.md, section 4).

    LEAN_PATH=... python3 scale.py <empty work directory>        (lean and LEAN_PATH as in Core.lean's users)

N classes of K number fields, W objects: allocate each, add one to T fields of each, one statement per field, return a
field of the first object. One `simp` call proves the answer 1 from every start heap. R: a record with one store per
class. F: a family of stores indexed by the class. S: one store of a sum of the classes. B: one store from address and
field to a boxed value. All stores are sealed tree maps, and each has one proved rule for a read after a write.
Printed: seconds without + for the proof (user time, best of 3; each round runs every form once, so a change of load
hits all of them). Exit 1 if a proof fails or runs out of time.
"""
import os
import resource
import subprocess
import sys

WORK = sys.argv[1]


def head(): return "import Core\nopen TsLean\nset_option maxRecDepth 100000\nset_option maxHeartbeats 4000000\nnamespace B\n"
def gen(kind,N,W,K,T):
    o=head(); L="Has.look, Has.put, Has.store, Has.next, Has.tick"
    flds=' '.join(f"n{j}" for j in range(K)); zeros=', '.join(['0']*K)
    for i in range(N): o+=f"structure C{i} where ({flds} : Int)\n"
    if kind=='R':
        o+="structure Heap where\n  next : Nat\n"+"".join(f"  m{i} : HeapMemo.Store C{i}\n" for i in range(N))
        for i in range(N): o+=f"instance : HeapMemo.Has Heap C{i} := ⟨(·.m{i}), fun h s => {{ h with m{i} := s }}, (·.next), fun h => {{ h with next := h.next + 1 }}⟩\n"
    if kind=='F':
        o+="inductive K where "+" ".join(f"| k{i}" for i in range(N))+"\n  deriving DecidableEq\n"
        o+="@[reducible] def K.T : K → Type "+" ".join(f"| .k{i} => C{i}" for i in range(N))+"\n"
        o+="structure Heap where\n  next : Nat\n  objs : (k : K) → HeapMemo.Store k.T\n"
        o+="""def upd (f : (k : K) → HeapMemo.Store k.T) (k : K) (s : HeapMemo.Store k.T) : (k : K) → HeapMemo.Store k.T :=
  fun k' => if h : k' = k then h ▸ s else f k'
@[simp] theorem upd_same (f k s) : upd f k s k = s := by simp [upd]
@[simp] theorem upd_ne (f k s k') (h : k' ≠ k) : upd f k s k' = f k' := by unfold upd; rw [dite_eq_right h]
"""
        for i in range(N): o+=f"instance : HeapMemo.Has Heap C{i} := ⟨(·.objs .k{i}), fun h s => {{ h with objs := upd h.objs .k{i} s }}, (·.next), fun h => {{ h with next := h.next + 1 }}⟩\n"
    if kind=='S':
        o+="inductive Obj where "+" ".join(f"| c{i} (c : C{i})" for i in range(N))+"\n"
        o+="structure Heap where\n  next : Nat\n  objs : HeapMemo.Store Obj\n"
        o+="class Cls (C : Type) where\n  inj : C → Obj\n  prj : Obj → Option C\n"
        for i in range(N): o+=f"instance : Cls C{i} := ⟨.c{i}, fun | .c{i} c => some c"+(" | _ => none" if N>1 else "")+"⟩\n"
        o+="""def get {C} [Cls C] (r : HeapMemo.Ref C) : HeapMemo.St Heap String C := fun h =>
  match (h.objs r.addr).bind Cls.prj with
  | some c => some (.ok c, h)
  | none => some (.error (.model .unsupported), h)
def put {C} [Cls C] (h : Heap) (a : Nat) (c : C) : Heap := { h with objs := h.objs.put a (Cls.inj c) }
def set {C} [Cls C] (r : HeapMemo.Ref C) (c : C) : HeapMemo.St Heap String Unit := fun h => some (.ok (), put h r.addr c)
def new {C} [Cls C] (c : C) : HeapMemo.St Heap String (HeapMemo.Ref C) := fun h =>
  some (.ok ⟨h.next⟩, { put h h.next c with next := h.next + 1 })
@[simp] theorem e1 {C} [Cls C] (r : HeapMemo.Ref C) (h) : (get r).exec h = match (h.objs r.addr).bind Cls.prj with
  | some c => some (.ok c, h)
  | none => some (.error (.model .unsupported), h) := rfl
@[simp] theorem e2 {C} [Cls C] (r : HeapMemo.Ref C) (c : C) (h) : (set r c).exec h = some (.ok (), put h r.addr c) := rfl
@[simp] theorem e3 {C} [Cls C] (c : C) (h) : (new c).exec h = some (.ok ⟨h.next⟩, { put h h.next c with next := h.next + 1 }) := rfl
"""
        L="put, Cls.inj, Cls.prj"
    if kind=='B':
        o+="inductive Val where | num (n : Int) | ref (a : Nat) | str (s : String)\ninductive Fld where "+" ".join(f"| f{i}_{j}" for i in range(N) for j in range(K))+"\n  deriving DecidableEq\n"
        fs=[f"f{i}_{j}" for i in range(N) for j in range(K)]
        o+="def Fld.num : Fld → Nat "+" ".join(f"| .{f} => {q}" for q,f in enumerate(fs))+"\n"
        o+="def Fld.at : Nat → Fld "+" ".join(f"| {q+1} => .{f}" for q,f in enumerate(fs[1:]))+" | _ => .f0_0\n"
        o+="theorem Fld.at_num (f : Fld) : Fld.at f.num = f := by cases f <;> rfl\n"
        o+="""structure Boxes where
  objs : Std.ExtTreeMap (Nat × Nat) Val (compareLex (compareOn (·.1)) (compareOn (·.2)))
def Boxes.look (s : Boxes) (a : Nat) (f : Fld) : Option Val := s.objs[(a, f.num)]?
def Boxes.put (s : Boxes) (a : Nat) (f : Fld) (v : Val) : Boxes := ⟨s.objs.insert (a, f.num) v⟩
theorem Fld.idx (f g : Fld) : f.num = g.num ↔ f = g :=
  ⟨fun h => by rw [← Fld.at_num f, h, Fld.at_num], fun h => h ▸ rfl⟩
@[simp] theorem Boxes.look_put (s : Boxes) (a b : Nat) (f g : Fld) (v : Val) :
    (s.put a f v).look b g = if b = a ∧ g = f then some v else s.look b g := by
  have key : compareLex (compareOn (·.1)) (compareOn (·.2)) (a, f.num) (b, g.num) = .eq ↔ b = a ∧ g = f := by
    rw [compareLex_eq_eq]
    exact and_congr (Nat.compare_eq_eq.trans eq_comm) (Nat.compare_eq_eq.trans ((Fld.idx f g).trans eq_comm))
  simp only [look, put, Std.ExtTreeMap.getElem?_insert, key]
structure Heap where
  next : Nat
  cells : Boxes
def getN (a : Nat) (f : Fld) : HeapMemo.St Heap String Int := fun h =>
  match h.cells.look a f with
  | some (.num n) => some (.ok n, h)
  | _ => some (.error (.model .unsupported), h)
def put (h : Heap) (a : Nat) (f : Fld) (v : Val) : Heap := { h with cells := h.cells.put a f v }
def putAll (h : Heap) (a : Nat) : List (Fld × Val) → Heap
  | [] => h
  | (f, v) :: fs => putAll (put h a f v) a fs
def setF (a : Nat) (f : Fld) (v : Val) : HeapMemo.St Heap String Unit := fun h => some (.ok (), put h a f v)
def new (fs : List (Fld × Val)) : HeapMemo.St Heap String Nat := fun h => some (.ok h.next, { putAll h h.next fs with next := h.next + 1 })
@[simp] theorem e1 (a f h) : (getN a f).exec h = match h.cells.look a f with
  | some (.num n) => some (.ok n, h)
  | _ => some (.error (.model .unsupported), h) := rfl
@[simp] theorem e2 (a f v h) : (setF a f v).exec h = some (.ok (), put h a f v) := rfl
@[simp] theorem e3 (fs h) : (new fs).exec h = some (.ok h.next, { putAll h h.next fs with next := h.next + 1 }) := rfl
"""
        L="put, putAll"
    o+="open HeapMemo\n"
    o+=f"def prog : HeapMemo.St Heap String Int := do\n"
    for w in range(W):
        c=w%N
        o+= f"  let o{w} ← new [{', '.join(f'(.f{c}_{j}, .num 0)' for j in range(K))}]\n" if kind=='B' else f"  let o{w} ← {'new' if kind=='S' else 'alloc'} (⟨{zeros}⟩ : C{c})\n"
    for w in range(W):
        c=w%N
        for q in range(w,w+T):
            j=q%K
            if kind=='B': o+=f"  let x ← getN o{w} .f{c}_{j}\n  setF o{w} .f{c}_{j} (.num (x + 1))\n"
            elif kind=='S': o+=f"  let x ← B.get o{w}\n  B.set o{w} {{ x with n{j} := x.n{j} + 1 }}\n"
            else: o+=f"  let x ← o{w}.get\n  o{w}.set {{ x with n{j} := x.n{j} + 1 }}\n"
    o+= "  B.getN o0 .f0_0\n" if kind=='B' else ("  let r ← B.get o0\n  pure r.n0\n" if kind=='S' else "  let r ← o0.get\n  pure r.n0\n")
    o+="end B\n"
    base=o
    thm=f"namespace B\nopen HeapMemo\ntheorem t (h : Heap) : (prog.exec h).map (·.1) = some (.ok 1) := by simp [prog, {L}, Nat.add_assoc]\nend B\n"
    return base,thm

def t(f):
    a=resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime
    r=subprocess.run(['lean',os.path.join(WORK,f)],capture_output=True,text=True,timeout=280)
    return resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime-a, r.returncode, r.stdout[:200]
FORMS='RFSB'
failed=False
print('N,W,K,T |',' | '.join(FORMS))
for row in [(1,5,1,1),(1,10,1,1),(1,20,1,1),(5,5,1,1),(5,10,1,1),(5,20,1,1),(20,5,1,1),(20,20,1,1),(5,40,1,1),
            (5,10,4,1),(5,10,4,4),(5,10,8,1),(5,10,8,8),(5,20,4,1),(5,20,4,4)]:
    name='_'.join(map(str,row)); best={}; bad={}
    for k in FORMS:
        base,thm=gen(k,*row)
        for i,text in enumerate((base,base+thm)):
            with open(os.path.join(WORK,f'b_{k}_{name}_{i}.lean'),'w') as out: out.write(text)
    for _ in range(3):
        for k in FORMS:
            if k in bad: continue
            for i in (0,1):
                try: sec,code,text=t(f'b_{k}_{name}_{i}.lean')
                except subprocess.TimeoutExpired: bad[k]='timeout'; break
                if code!=0: bad[k]='FAIL '+text[:80].replace('\n',' '); break
                best[k,i]=min(sec,best.get((k,i),sec))
    failed=failed or bool(bad)
    print(*row,'|',' | '.join(bad[k] if k in bad else f'{best[k,0]:.2f}+{best[k,1]-best[k,0]:.2f}' for k in FORMS),flush=True)
sys.exit(failed)
