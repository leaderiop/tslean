# P8 memo: which heap for shared mutable objects

> **Task:** [T-P8-01](../phases/P8-heap/tasks/T-P8-01-heap-memo.md) · **Date:** 2026-12-26 · **Lean:** 4.34.0
> **Already decided:** a heap for the types that need it, never for all code ([D-31](../../.tasks/decisions/D-31-coverage-programme.md), [ADR-EL-020](../../spec/decisions/020-state-and-heap-by-type.md)). This memo says how.
> **Labels:** *[ran]* = run for this memo, files in [P8-heap-memo/](P8-heap-memo/); *[study]* = taken from the [coverage study](coverage-study-2026-12-26.md) or its notes; *[estimate]* = judgement.

## 1. Answer

**Build the typed heap of ADR-EL-020: one record with one store per class, one address counter, and a generated border theorem to the pure version. The two cases that were open, a nested object and a `Map` of objects, are both proved** *[ran]*. Nothing found here speaks for another model.

The experiments add four conditions to the design:

1. **The border theorem needs a hypothesis: the parts of the object are different objects.** Without it the theorem is false, and Lean proves the counterexample. The hypothesis belongs in the printed claim.
2. **Where parts are shared on purpose, there is no pure version.** The heap function then stands alone. zod's `ParseContext` is such a case, and its proofs are short.
3. **The invariant of a reachable heap has a third clause:** every address inside a held object is held. ADR-EL-020 lists only two.
4. **A store is a sealed tree map, not a function.** The proofs are the same, and a run with 4,000 objects takes under 0.1 s instead of 8 to 24 s.

No separation logic now. In-place list reversal took 23 lines of proof without it.

**Next:** T-P8-02, with the stop rule of section 7.

## 2. How many refusals are about the heap?

**By refusal code, few: 15 of 286 refused declarations (5 %) of the scored libraries have a `TSL-E3xx` code, and none of the 15 needs a heap.** The code measures the first obstacle, not the need.

| Code | Declarations | What they need |
|---|---:|---|
| `TSL-E313` | 9 (std-semver 1, tempo 8) | an update of an owned local or `Date`: more precise tracking |
| `TSL-E303` | 3 (std-semver) | the unknown bit of ADR-EL-020 section 3 |
| `TSL-E302` | 1 (tempo `add`) | state threaded through a closure that does not escape |
| `TSL-E309` | 1 (tempo `calendarDiff`) | the hand-off of an owned value |
| `TSL-E314` | 1 (tempo `normStr`) | a field write to a parameter, which the caller gets back |

Counted at `428fffafd` from `ts-lean extract --json` on the three libraries *[ran]*. The sum equals the committed census. All 15 have no other code. In qadi, 20 of 539 refused declarations have one (`TSL-E305` 11, `TSL-E313` 5, `TSL-E303` 4, committed census); 11 of these are about unknown extra keys, not about sharing.

**By need, many.** A shared object hides behind an earlier refusal, mostly "class" (`TSL-E107`, `TSL-E121`):

| Measure (script of the study, run again on this branch, same result) | Declarations of 525 |
|---|---:|
| need the heap themselves | 16 |
| need it themselves or through what they call | 129 |
| lost if everything except the heap is built | 121 |
| gained by the heap alone | 0 |

The 16 are 7 constants and functions of tempo around one shared pattern table, and 9 declarations of zod. These are upper bounds, and some of the reasons were read by hand *[study]*.

Two conclusions. The heap pays only together with classes, so P12 is the right place. And progress must not be measured by the number of `TSL-E3xx`: it can reach 0 without a heap.

## 3. The options

| Option | Model | What it costs the user | Fit |
|---|---|---|---|
| **A. Typed heap with references and frame rules** in `ExceptT (JsFault ε) (StateT σ Option)` | a store per class, address = identity | hypotheses about different objects, and an invariant | **chosen** |
| **B. Separation logic in Lean 4** | the same heap below, with `∗` and `↦` in the specifications | learn the logic; predicates for each structure | later, as a layer on A |
| **C. Aeneas** | no heap: a `&mut` becomes a returned value | nothing, but Rust's types prove there is no alias | already our first choice for owned data |
| **D. Strata Laurel** | one map: reference, field, boxed value | `modifies` clauses; proofs by SMT | two ideas taken |
| **E. JaVerT and Gillian-JS** | the full ES5 object: properties, prototypes, scopes | separation-logic specifications for each function | precedent only |

**B.** Lean has three candidates. The demonstration in Lean's own tests proves reverse and append on a doubly linked list; its reusable logic is about 700 lines, and it is a test file, not a library. [Iris-Lean](https://github.com/leanprover-community/iris-lean) is complete but made for concurrency, with step indexing that sequential code does not need. SPLean has no recursion *[study]*. All three work on a heap such as A, so A does not close this way.

**C.** The [README](https://github.com/AeneasVerif/aeneas) says the team is "in the process of extending the functional model with reasoning based on separation logic", for unsafe and concurrent code (read today). It is the same move as ours, a second tier beside a pure one. Nothing is published that we could reuse. We cannot copy its first tier for shared objects, because TypeScript types say nothing about ownership.

**D.** [Heap parameterization](https://github.com/strata-org/Strata/blob/main/StrataLaurel/Implementation/HeapParameterization.lean) gives the heap only to procedures that reach it, through all calls: writers get it in and out, readers only in. We take this rule; ADR-EL-020 has it for the carrier. Its heap is a map from reference to field to `$Box`, with a `nextReference` counter (read today). We take the counter and not the boxes: each read would need a type test, and section 4 shows no gain in proof time. Boxes would fit objects with computed keys, which belong to P13.

**E.** They prove that separation logic can cover JavaScript objects, and they show the price of the full object model: prototype chains and property descriptors in each specification. Gillian-JS is for ES5 ([repository](https://github.com/GillianPlatform/Gillian), read today). ts-lean refuses those features or treats them as assumptions about the realm, so its heap can be typed.

## 4. Which form of typed heap?

Four forms, each with the same program: allocate W objects of N classes, add one to each, return the first. One `simp` call proves the answer from every start heap *[ran]*. Seconds of proof, without the definitions:

| N classes, W objects | one store per class, in a record | stores indexed by class | one store of a sum | boxed fields |
|---|---:|---:|---:|---:|
| 1, 10 | 0.32 | 0.34 | 0.38 | 0.39 |
| 5, 10 | 0.27 | 0.38 | 0.43 | 0.42 |
| 5, 20 | 0.98 | 1.22 | 1.36 | 1.83 |
| 20, 20 | 1.17 | 1.26 | 1.56 | 1.65 |
| 5, 40 | 4.01 | 4.69 | 5.14 | 7.65 |

Best of 2 runs on a busy machine; differences below about 20 % mean nothing.

- **The record wins or ties with several classes, and a write to one class leaves the others unchanged by `rfl`.** With one store of a sum, this needs the fact that the address held the first class.
- The sum store has one advantage: an address holds one object by construction. The record needs the invariant of ADR-EL-020, whose proof is there.
- **All forms grow with the square of the number of objects in one function**: 4 times for twice the objects. So a proof must go function by function, with the border theorem at each call, and never by unfolding a whole program.

**The store.** The study's experiment used `Nat → Option C`. Each write adds a closure, and each read walks through all of them. `Std.ExtTreeMap` behind two rules (what a write changes, and equality from equal reads) replaced it. Of the proofs of section 5, only one witness and one statement had to change.

| Objects | function | sealed tree map |
|---:|---:|---:|
| 1,000 | 0.5 to 0.6 s | 15 ms |
| 2,000 | 2.0 to 2.5 s | 30 to 40 ms |
| 4,000 | 8 to 24 s | 60 to 90 ms |

Three runs at different load, in the interpreter.

DRT will run such programs, so this matters. The map must stay sealed: `simp` turns a visible `m[a]? = some v` into another form, and then our rules no longer apply.

## 5. The experiments

Each file compiles without `sorry`. Every theorem that was printed uses only `propext`, `Classical.choice` and `Quot.sound`. Node gave the same answers for the programs named here.

| # | File | Program | Result | Proof |
|---:|---|---|---|---:|
| 1 | `Nested.lean` | `Pair` with two `Cell` fields; a method writes both | border theorem with frame | 9 lines |
| 2 | `Registry.lean` | `Map<string, Counter>`; `bump` updates an entry or allocates one | border theorem, on the real `JsMap` | 60 lines and 73 lines of lemmas |
| 3 | `Shared.lean` | zod's contexts that share `common` | an issue added by a child is seen by the parent | 7 and 5 lines |
| 4 | `Linked.lean` | mutable list: add one to all, reverse in place, a cycle | specifications; `len` of a cycle gives no result | 22, 23 and 7 lines |
| 5 | `Fixtures.lean` | E300, E301, E303, E304, E307, E314 of `fixtures/ownership/negative` | Node's answer, from every start heap | 1 to 4 lines |
| 6 | `Vc.lean` | move an amount between two cells, with `mvcgen` | specification proved | 10 lines |

**1. Nested object.** `Rep h a p v` says: address `a` holds the tree `v`, and its parts `p` are different objects. Then the heap method returns normally, the new heap represents the *pure* method applied to `v`, and every address outside the parts is unchanged.
- If both fields hold one `Cell`, the pure version says 6 for a cell that has 5 in Node and in the heap (`shared_parts`). So the hypothesis cannot be dropped.
- A caller with two `Pair` objects needs four inequalities, one for each pair of parts. For many objects, state it once as "this list of addresses has no duplicates"; experiments 2 and 4 do that.
- On a heap where a field holds a free address, the method leaves the model (`open_heap`). With the third clause it always returns, also when parts are shared (`shift_total`).

**2. `Map` of objects.** The proof needs three facts: no two entries hold one object, no key is twice, and all addresses are older than the counter. The first is a real hypothesis. The others are invariants that the library can keep. The lemmas do not depend on the class and are written once.

**3. Shared parts.** There is no tree here. The shared object is treated as a state with several readers: "`ctx` belongs to the parse with this `common`". Proofs stay short because no frame is needed.

**4. Linked data.** Recursion over the heap works with `partial_fixpoint` over the carrier. A cycle is an ordinary heap, and a function that walks it for ever is `none`, by the generated induction rule. Node ends that program with a `RangeError`, because its stack is finite; ts-lean treats this as divergence.

**6. Verification conditions.** One lemma (`spec_of_exec`) turns an equation about a run into a rule for `mvcgen`. The proof is not smooth: `mvcgen` stops at each read until the address is known to be held. `mvcgen` is replaced by `vcgen` in later Lean versions, so tune this after the upgrade (T-P11-01), not before.

### Rules for the implementation

1. One generated record for the project, next to the shared types (D8). Addresses carry their class as a phantom type, so classes may refer to each other. Their equality is written by hand; `deriving` would ask for equality of the class.
2. A class hierarchy shares one store, because it is one Lean sum (ADR-EL-021).
3. A pure version and a border theorem are generated only when the parts form a tree of known shape, a list or a map. Otherwise the heap function stands alone, and the report says so.
4. **Arrays, `Map`, `Set` and `Date` are objects too.** One that no other name reaches stays inside the object that holds it, as `byName` in experiment 2. If the array type itself moves to the heap, each array of that type moves, in the whole program. This is the largest risk of spreading, and T-P12-01 must count it.
5. The report prints "the parts of the argument are different objects" as a hypothesis of the claim. An exported function assumes nothing about aliases unless it prints this.

## 6. Effort

**For the person who proves something** (lines of proof, *[ran]* unless marked):

| Situation | Lines |
|---|---:|
| closed program, or a method on objects with known addresses | 1 to 5 |
| lift a theorem about the pure version to a nested object | 0 to 10 *[estimate]*, when the border theorem is generated |
| a caller of two such methods | about 10, for the different parts |
| shared part with several readers | 5 to 10 |
| loop over a singly linked list | 20 to 30, and 12 once for each structure |
| doubly linked list | 70 to 200 *[study]* |
| trees with shared nodes, graph marking | hundreds *[estimate]*, from published proofs of other tools |

**For us** (*[estimate]*, sizes of the protocol: M is 1 to 2 days, L is 3 to 5):

| Work | Range | Main uncertainty |
|---|---|---|
| T-P8-02 prototype | M to L | general properties instead of single answers |
| T-P12-01 placement | L | how far arrays spread |
| T-P12-02 library | M to L | `vcgen` rules; the border for maps and lists is done here in draft |
| T-P12-03 emission | L, probably two tasks of L | generated border theorems for shapes that nobody tried |
| P15-07 separation logic | L or more | only on demand |

## 7. What T-P8-02 should do, and when to stop

Take E300 (an array of objects), E307 (a write before a `throw`) and E313-local-builder-vanishes (a `Map` of arrays under two names). Prove a property for all inputs, not one answer.

Stop and return here if one of these happens:
- a property needs more than 100 lines of its own proof after the general lemmas are taken out;
- one function takes more than 10 s to check;
- a proof needs an axiom outside the three standard ones.

## 8. What was not tested

- Methods chosen at run time, generic classes, and functions stored in objects. A function in the heap that itself uses the heap is not a plain inductive type; it needs a tag for each lambda, or a refusal.
- A getter or callback that writes during a loop over the same object.
- State shared across `await`.
- `Map` keys that are numbers with a fraction: experiment 2 uses strings.
- Generated text. All programs were translated by hand.
- None of the external tools was run.

## 9. Run it again

From the repository root, with `lake` on the path:

```sh
lake build TsLean.Map TsLean.Spec
R=.plan/reports/P8-heap-memo; D=$PWD/.tmp/heap; mkdir -p $D/scale
lake env lean -o $D/Core.olean $R/Core.lean
export LEAN_PATH=$PWD/.lake/build/lib/lean:$D
for f in Nested Registry Shared Linked Fixtures Vc; do lean $R/$f.lean; done
lean --run $R/Run.lean
python3 $R/scale.py $D/scale
```

These files are evidence for this memo. No build and no gate compiles them; T-P12-02 writes the library with its own tests.
