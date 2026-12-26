#!/usr/bin/env python3
"""Proof time of one straight-line program over four forms of heap (../P8-heap-memo.md, section 4).

    LEAN_PATH=... python3 scale.py <empty work directory>        (lean and LEAN_PATH as in Core.lean's users)

N classes, W objects: allocate each, add one to each, return the first. One `simp` call proves the answer 1 from every
start heap. R: a record with one store per class. F: a family of stores indexed by the class. S: one store of a sum of
the classes. B: one map from address and field to a boxed value. Printed: seconds without + for the proof (user time,
best of 2).
"""
import os
import resource
import subprocess
import sys

WORK = sys.argv[1]


def head(): return "import Core\nopen TsLean\nset_option maxRecDepth 100000\nset_option maxHeartbeats 4000000\nnamespace B\n"
def gen(kind,N,W):
    o=head(); L="Has.look, Has.put, Has.store, Has.next, Has.tick"
    for i in range(N): o+=f"structure C{i} where n : Int\n"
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
        o+="inductive Val where | num (n : Int) | ref (a : Nat) | str (s : String)\ninductive Fld where "+" ".join(f"| f{i}" for i in range(N))+"\n  deriving DecidableEq\n"
        o+="""structure Heap where
  next : Nat
  cells : Nat → Fld → Option Val
def getN (a : Nat) (f : Fld) : HeapMemo.St Heap String Int := fun h =>
  match h.cells a f with
  | some (.num n) => some (.ok n, h)
  | _ => some (.error (.model .unsupported), h)
def put (h : Heap) (a : Nat) (f : Fld) (v : Val) : Heap := { h with cells := fun b g => if b = a ∧ g = f then some v else h.cells b g }
def setF (a : Nat) (f : Fld) (v : Val) : HeapMemo.St Heap String Unit := fun h => some (.ok (), put h a f v)
def new (f : Fld) (v : Val) : HeapMemo.St Heap String Nat := fun h => some (.ok h.next, { put h h.next f v with next := h.next + 1 })
@[simp] theorem e1 (a f h) : (getN a f).exec h = match h.cells a f with
  | some (.num n) => some (.ok n, h)
  | _ => some (.error (.model .unsupported), h) := rfl
@[simp] theorem e2 (a f v h) : (setF a f v).exec h = some (.ok (), put h a f v) := rfl
@[simp] theorem e3 (f v h) : (new f v).exec h = some (.ok h.next, { put h h.next f v with next := h.next + 1 }) := rfl
"""
        L="put"
    o+="open HeapMemo\n"
    o+=f"def prog : HeapMemo.St Heap String Int := do\n"
    for w in range(W):
        c=w%N
        o+= f"  let o{w} ← new .f{c} (.num 0)\n" if kind=='B' else f"  let o{w} ← {'new' if kind=='S' else 'alloc'} (⟨0⟩ : C{c})\n"
    for w in range(W):
        c=w%N
        if kind=='B': o+=f"  let x ← getN o{w} .f{c}\n  setF o{w} .f{c} (.num (x + 1))\n"
        elif kind=='S': o+=f"  let x ← B.get o{w}\n  B.set o{w} {{ x with n := x.n + 1 }}\n"
        else: o+=f"  let x ← o{w}.get\n  o{w}.set {{ x with n := x.n + 1 }}\n"
    o+= "  B.getN o0 .f0\n" if kind=='B' else ("  let r ← B.get o0\n  pure r.n\n" if kind=='S' else "  let r ← o0.get\n  pure r.n\n")
    o+="end B\n"
    base=o
    thm=f"namespace B\nopen HeapMemo\ntheorem t (h : Heap) : (prog.exec h).map (·.1) = some (.ok 1) := by simp [prog, {L}, Nat.add_assoc]\nend B\n"
    return base,thm

def t(f):
    a=resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime
    r=subprocess.run(['lean',os.path.join(WORK,f)],capture_output=True,text=True,timeout=280)
    return resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime-a, r.returncode, r.stdout[:200]
print('N,W |',' | '.join('RFSB'))
for N,Wn in [(1,5),(1,10),(1,20),(5,5),(5,10),(5,20),(20,5),(20,20),(5,40)]:
    row=[]
    for k in 'RFSB':
        base,thm=gen(k,N,Wn)
        for i,text in enumerate((base,base+thm)):
            with open(os.path.join(WORK,f'b_{k}_{N}_{Wn}_{i}.lean'),'w') as out: out.write(text)
        try:
            z=min(t(f'b_{k}_{N}_{Wn}_0.lean')[0] for _ in range(2)); o=[t(f'b_{k}_{N}_{Wn}_1.lean') for _ in range(2)]
            m=min(x[0] for x in o); row.append(f'{z:.2f}+{m-z:.2f}'+('' if o[0][1]==0 else '!FAIL '+o[0][2][:80].replace('\n',' ')))
        except subprocess.TimeoutExpired: row.append('timeout')
    print(N,Wn,'|',' | '.join(row),flush=True)
