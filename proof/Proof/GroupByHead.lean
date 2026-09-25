/-!
# GroupByHead — INV-PILOT-032 (CCR-EL-086, SUB-R-202)

`groupByHead`/`groupByFirst` — real qadi's OWN `groupByHead` (`FieldPath.ts`,
non-exported there), copied byte-faithful. A genuinely different shape from
every prior CCR-EL-082..085 round in this while-loop/mutable-state
subsystem: not a `while`-loop/DFS idiom at all, and not resynthesized into
an already-proven form — a plain `new Map`, filled by a for-of loop's own
get-or-insert-then-push accumulation, grouping each tail by its own head.

`groupByFirst`/`groupByFirstGo`/`mapUpsertAppend` are a genuinely NEW Lean
primitive (`elir.ts`/`emitLean.ts`), emitter-internal — no ordinary TS
syntax ever produces this node; a narrow structural recognizer
(`groupByHeadWalk`, `src/extract.ts`) matches real qadi's exact idiom and
resynthesizes it directly. `mapUpsertAppend` threads a single accumulator
LEFT TO RIGHT through the input list, matching a real `Map`'s own
insertion-ordered iteration: a new key is appended at the END of the
association list, and a repeated key's own values accumulate in
first-encountered order.
-/

open EL.GroupByHead

/-- `mapUpsertAppend` always leaves the just-inserted `value` reachable
under `key` — the load-bearing "insert never loses the thing you just
inserted" promise every other property below builds on. -/
theorem mem_mapUpsertAppend_self (acc : List (String × List (List String))) (key : String) (value : List String) :
    ∃ vs, (key, vs) ∈ mapUpsertAppend acc key value ∧ value ∈ vs := by
  induction acc with
  | nil => exact ⟨[value], by simp [mapUpsertAppend]⟩
  | cons hd tl ih =>
    obtain ⟨k, vs⟩ := hd
    by_cases hk : k = key
    · subst hk
      refine ⟨vs ++ [value], ?_, ?_⟩
      · simp [mapUpsertAppend]
      · simp
    · obtain ⟨vs', hmem, hval⟩ := ih
      refine ⟨vs', ?_, hval⟩
      simp only [mapUpsertAppend, if_neg hk]
      exact List.mem_cons_of_mem _ hmem

/-- `mapUpsertAppend` never DROPS an existing group: every element already
reachable under some key `k'` is still reachable under `k'` afterward
(possibly joined by the newly-inserted `value`, when `k' = key`). -/
theorem mem_mapUpsertAppend_mono (acc : List (String × List (List String))) (key : String) (value : List String)
    (k' : String) (vs' : List (List String)) (hin : (k', vs') ∈ acc) (x : List String) (hx : x ∈ vs') :
    ∃ vs'', (k', vs'') ∈ mapUpsertAppend acc key value ∧ x ∈ vs'' := by
  induction acc with
  | nil => cases hin
  | cons hd tl ih =>
    obtain ⟨k, vs⟩ := hd
    rcases List.mem_cons.mp hin with heq | hrest
    · injection heq with hk hvs
      subst hk; subst hvs
      by_cases hkey : k' = key
      · subst hkey
        refine ⟨vs' ++ [value], ?_, List.mem_append_left _ hx⟩
        simp [mapUpsertAppend]
      · refine ⟨vs', ?_, hx⟩
        simp [mapUpsertAppend, hkey]
    · by_cases hkey : k = key
      · subst hkey
        refine ⟨vs', ?_, hx⟩
        simp only [mapUpsertAppend, if_pos rfl]
        exact List.mem_cons_of_mem _ hrest
      · obtain ⟨vs'', hmem, hval⟩ := ih hrest
        refine ⟨vs'', ?_, hval⟩
        simp only [mapUpsertAppend, if_neg hkey]
        exact List.mem_cons_of_mem _ hmem

/-- `groupByFirstGo` never drops an entry already established in `acc`,
whatever further tails it still has to process — `mem_mapUpsertAppend_mono`
threaded through the whole remaining walk. -/
theorem groupByFirstGo_mono (tails : List (List String)) :
    ∀ (acc : List (String × List (List String))) (k' : String) (vs' : List (List String)),
      (k', vs') ∈ acc → ∀ (x : List String), x ∈ vs' → ∃ vs'', (k', vs'') ∈ groupByFirstGo acc tails ∧ x ∈ vs'' := by
  induction tails with
  | nil => intro acc k' vs' hin x hx; exact ⟨vs', by simpa [groupByFirstGo] using hin, hx⟩
  | cons hd tl ih =>
    intro acc k' vs' hin x hx
    cases hd with
    | nil => simpa [groupByFirstGo] using ih acc k' vs' hin x hx
    | cons hh ht =>
      obtain ⟨vs2, hmem2, hval2⟩ := mem_mapUpsertAppend_mono acc hh ht k' vs' hin x hx
      have := ih (mapUpsertAppend acc hh ht) k' vs2 hmem2 x hval2
      simpa [groupByFirstGo] using this

/-- The load-bearing promise at `groupByHead`'s own doc comment ("groups
path tails by their first remaining segment, consuming it"): every
non-empty tail `h :: t` in the input ends up grouped under key `h`, with
`t` (the tail's own remaining segments) reachable in that group, over
whatever `acc` the walk started from. -/
theorem groupByFirstGo_mem (tails : List (List String)) :
    ∀ (acc : List (String × List (List String))) (h : String) (t : List String),
      (h :: t) ∈ tails → ∃ vs, (h, vs) ∈ groupByFirstGo acc tails ∧ t ∈ vs := by
  induction tails with
  | nil => intro acc h t hin; cases hin
  | cons hd tl ih =>
    intro acc h t hin
    rcases List.mem_cons.mp hin with heq | hrest
    · subst heq
      obtain ⟨vs0, hmem0, hval0⟩ := mem_mapUpsertAppend_self acc h t
      have hmono := groupByFirstGo_mono tl (mapUpsertAppend acc h t) h vs0 hmem0 t hval0
      simpa [groupByFirstGo] using hmono
    · cases hd with
      | nil =>
        obtain ⟨vs, hmem, hval⟩ := ih acc h t hrest
        simpa [groupByFirstGo] using (⟨vs, hmem, hval⟩ : ∃ vs, (h, vs) ∈ groupByFirstGo acc tl ∧ t ∈ vs)
      | cons hh ht =>
        obtain ⟨vs, hmem, hval⟩ := ih (mapUpsertAppend acc hh ht) h t hrest
        simpa [groupByFirstGo] using (⟨vs, hmem, hval⟩ : ∃ vs, (h, vs) ∈ groupByFirstGo (mapUpsertAppend acc hh ht) tl ∧ t ∈ vs)

/-- `groupByFirst` on no tails at all groups nothing. -/
theorem groupByFirst_nil : groupByFirst [] = [] := rfl

/-- An empty tail (no head to group by) is DROPPED, never grouped under
some placeholder key — `groupByHead`'s own real behavior (the `if (head
=== undefined) continue` real qadi's own doc comment calls "unreachable,
not decoration"). -/
theorem groupByFirst_drops_empty (rest : List (List String)) :
    groupByFirst ([] :: rest) = groupByFirst rest := rfl

/-- The load-bearing promise, at `groupByFirst` itself (the empty-accumulator
entry point). -/
theorem groupByFirst_mem (tails : List (List String)) (h : String) (t : List String)
    (hin : (h :: t) ∈ tails) : ∃ vs, (h, vs) ∈ groupByFirst tails ∧ t ∈ vs := by
  unfold groupByFirst
  exact groupByFirstGo_mem tails [] h t hin

/-- The load-bearing corollary at `groupByHead`'s own exported entry point
(a bare `unfold` boundary — `groupByHead` is `groupByFirst` under a
different name, real qadi's own `ReadonlyMap` return type). -/
theorem groupByHead_mem (tails : List (List String)) (h : String) (t : List String)
    (hin : (h :: t) ∈ tails) : ∃ vs, (h, vs) ∈ groupByHead tails ∧ t ∈ vs := by
  unfold groupByHead
  exact groupByFirst_mem tails h t hin

/-- A concrete witness: two tails share a head (`"a"`), one is unique
(`"b"`) — the shared head's group accumulates BOTH remaining tails in
encounter order, and the unique head gets its own singleton group,
appended after `"a"`'s (real `Map` insertion order), computed through
actual calls to `mapUpsertAppend`, not just rewritten symbolically. -/
theorem groupByHead_witness :
    groupByHead [["a", "x"], ["b", "y"], ["a", "z"]] = [("a", [["x"], ["z"]]), ("b", [["y"]])] := by
  unfold groupByHead groupByFirst groupByFirstGo mapUpsertAppend
  decide

#print axioms mem_mapUpsertAppend_self
#print axioms mem_mapUpsertAppend_mono
#print axioms groupByFirstGo_mono
#print axioms groupByFirstGo_mem
#print axioms groupByFirst_nil
#print axioms groupByFirst_drops_empty
#print axioms groupByFirst_mem
#print axioms groupByHead_mem
#print axioms groupByHead_witness
