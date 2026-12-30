import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PredicateTree
-- generated from apps/predicate-tree.ts — do not edit
/-- `PNode`: the canonical shape `Shape_bound_children_op_tag_5a9a8ab2` (structural identity, T-P2-09-F4). -/
abbrev Record_PNode := TsLeanCorpus.Shapes.Shape_bound_children_op_tag_5a9a8ab2
end TsLeanCorpus.Apps.PredicateTree

namespace TsLeanCorpus.Apps.PredicateTree.Codec
  -- codecs of apps/predicate-tree.ts's records and unions (T-VAL-05) — do not edit
  mutual
    /-- `PNode` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PNode (x : TsLeanCorpus.Apps.PredicateTree.Record_PNode) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("tag", TsLean.Oracle.encStr x.tag)] ++ [("op", TsLean.Oracle.encStr x.op)] ++ [("bound", TsLean.Oracle.encNum x.bound)] ++ [("children", (TsLean.Oracle.encList TsLeanCorpus.Apps.PredicateTree.Codec.enc_Record_PNode) x.children)])
    /-- `{rec}` → `PNode`: declared fields only, required fields present. -/
    partial def dec_Record_PNode (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PredicateTree.Record_PNode := do
      let fields ← TsLean.Oracle.recFields ["tag", "op", "bound", "children"] v
      let f0 ← TsLean.Oracle.reqField fields "tag" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "op" TsLean.Oracle.decStr
      let f2 ← TsLean.Oracle.reqField fields "bound" TsLean.Oracle.decNum
      let f3 ← TsLean.Oracle.reqField fields "children" (TsLean.Oracle.decList TsLeanCorpus.Apps.PredicateTree.Codec.dec_Record_PNode)
      pure ({ tag := f0, op := f1, bound := f2, children := f3 } : TsLeanCorpus.Apps.PredicateTree.Record_PNode)
  end
end TsLeanCorpus.Apps.PredicateTree.Codec

namespace TsLeanCorpus.Apps.PredicateTree
-- generated from apps/predicate-tree.ts — do not edit
def evalTree {ε : Type} (self : TsLeanCorpus.Apps.PredicateTree.Record_PNode) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    TsLean.mayNotEnd
    if (self.tag == (TsLean.JsString.ofUtf16 "true")) then
      return true
    if (self.tag == (TsLean.JsString.ofUtf16 "false")) then
      return false
    if (self.tag == (TsLean.JsString.ofUtf16 "compare")) then
      if (self.op == (TsLean.JsString.ofUtf16 "Eq")) then
        let eq_1 ← TsLean.JsNum.strictEq self.bound field
        return eq_1
      if (self.op == (TsLean.JsString.ofUtf16 "Neq")) then
        let ne_2 ← TsLean.JsNum.strictEq self.bound field
        return (!ne_2)
      if (self.op == (TsLean.JsString.ofUtf16 "Gte")) then
        let ge_3 ← TsLean.JsNum.ge field self.bound
        return ge_3
      let lt_4 ← TsLean.JsNum.lt field self.bound
      return lt_4
    if (self.tag == (TsLean.JsString.ofUtf16 "and")) then
      let mapM_6 ← TsLean.Array.mapM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
          let evalTree_5 ← TsLeanCorpus.Apps.PredicateTree.evalTree c field
          pure evalTree_5) self.children
      let results := mapM_6
      let everyM_7 ← TsLean.Array.everyM (fun (r : Bool) => do
          pure (r == true)) results
      return everyM_7
    if (self.tag == (TsLean.JsString.ofUtf16 "or")) then
      let mapM_9 ← TsLean.Array.mapM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
          let evalTree_8 ← TsLeanCorpus.Apps.PredicateTree.evalTree c field
          pure evalTree_8) self.children
      let results := mapM_9
      let someM_10 ← TsLean.Array.someM (fun (r : Bool) => do
          pure (r == true)) results
      return someM_10
    if (self.tag == (TsLean.JsString.ofUtf16 "negate")) then
      let mapM_12 ← TsLean.Array.mapM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
          let evalTree_11 ← TsLeanCorpus.Apps.PredicateTree.evalTree c field
          pure evalTree_11) self.children
      let results := mapM_12
      let someM_13 ← TsLean.Array.someM (fun (r : Bool) => do
          pure (r == true)) results
      let inner := someM_13
      if (inner == true) then
        return false
      return true
    return false
partial_fixpoint
def evalTreeDirect {ε : Type} (self : TsLeanCorpus.Apps.PredicateTree.Record_PNode) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    TsLean.mayNotEnd
    if (self.tag == (TsLean.JsString.ofUtf16 "true")) then
      return true
    if (self.tag == (TsLean.JsString.ofUtf16 "false")) then
      return false
    if (self.tag == (TsLean.JsString.ofUtf16 "compare")) then
      if (self.op == (TsLean.JsString.ofUtf16 "Eq")) then
        let eq_14 ← TsLean.JsNum.strictEq self.bound field
        return eq_14
      if (self.op == (TsLean.JsString.ofUtf16 "Neq")) then
        let ne_15 ← TsLean.JsNum.strictEq self.bound field
        return (!ne_15)
      if (self.op == (TsLean.JsString.ofUtf16 "Gte")) then
        let ge_16 ← TsLean.JsNum.ge field self.bound
        return ge_16
      let lt_17 ← TsLean.JsNum.lt field self.bound
      return lt_17
    if (self.tag == (TsLean.JsString.ofUtf16 "and")) then
      let everyM_19 ← TsLean.Array.everyM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
          let evalTreeDirect_18 ← TsLeanCorpus.Apps.PredicateTree.evalTreeDirect c field
          pure evalTreeDirect_18) self.children
      return everyM_19
    if (self.tag == (TsLean.JsString.ofUtf16 "or")) then
      let someM_21 ← TsLean.Array.someM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
          let evalTreeDirect_20 ← TsLeanCorpus.Apps.PredicateTree.evalTreeDirect c field
          pure evalTreeDirect_20) self.children
      return someM_21
    if (self.tag == (TsLean.JsString.ofUtf16 "negate")) then
      let someM_23 ← TsLean.Array.someM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
          let evalTreeDirect_22 ← TsLeanCorpus.Apps.PredicateTree.evalTreeDirect c field
          pure evalTreeDirect_22) self.children
      let inner := someM_23
      if (inner == true) then
        return false
      return true
    return false
partial_fixpoint
def explainTree {ε : Type} (self : TsLeanCorpus.Apps.PredicateTree.Record_PNode) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    TsLean.mayNotEnd
    let own := (if (self.tag == (TsLean.JsString.ofUtf16 "compare")) then (TsLean.List.ofArray [self.op]) else (TsLean.List.ofArray [self.tag]))
    let mapM_25 ← TsLean.Array.mapM (fun (c : TsLeanCorpus.Apps.PredicateTree.Record_PNode) => do
        let explainTree_24 ← TsLeanCorpus.Apps.PredicateTree.explainTree c
        pure explainTree_24) self.children
    let fromChildren := (TsLean.Array.flat mapM_25)
    return (own ++ fromChildren)
partial_fixpoint
end TsLeanCorpus.Apps.PredicateTree

namespace TsLeanCorpus.Apps.PredicateTree
-- extern signatures for apps/predicate-tree.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PredicateTree
