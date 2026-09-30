import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PredicateTree
-- generated from apps/predicate-tree.ts — do not edit
structure Record_PNode where
  tag : TsLean.JsString
  op : TsLean.JsString
  bound : TsLean.JsNum
  children : (List TsLeanCorpus.Apps.PredicateTree.Record_PNode)
end TsLeanCorpus.Apps.PredicateTree

namespace TsLeanCorpus.Apps.PredicateTree
-- generated from apps/predicate-tree.ts — do not edit
def evalTree {ε : Type} (self : TsLeanCorpus.Apps.PredicateTree.Record_PNode) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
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
