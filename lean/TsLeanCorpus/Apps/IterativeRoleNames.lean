import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes
import TsLeanCorpus.Apps.PermissionSupport

open TsLean

namespace TsLeanCorpus.Apps.IterativeRoleNames
-- generated from apps/iterative-role-names.ts — do not edit
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
structure Record_Role__str where
  name : TsLean.JsString
  permissions : (List TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission)
  inherits : (List TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str)
end TsLeanCorpus.Apps.IterativeRoleNames

namespace TsLeanCorpus.Apps.IterativeRoleNames.Codec
  -- codecs of apps/iterative-role-names.ts's records and unions (T-VAL-05) — do not edit
  /-- `Permission` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Permission (x : TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("resource", TsLean.Oracle.encStr x.resource)] ++ [("action", TsLean.Oracle.encStr x.action)])
  /-- `{rec}` → `Permission`: declared fields only, required fields present. -/
  def dec_Record_Permission (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission := do
    let fields ← TsLean.Oracle.recFields ["resource", "action"] v
    let f0 ← TsLean.Oracle.reqField fields "resource" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "action" TsLean.Oracle.decStr
    pure ({ resource := f0, action := f1 } : TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission)
  mutual
    /-- `Role__str` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_Role__str (x : TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("name", TsLean.Oracle.encStr x.name)] ++ [("permissions", (TsLean.Oracle.encList TsLeanCorpus.Apps.IterativeRoleNames.Codec.enc_Record_Permission) x.permissions)] ++ [("inherits", (TsLean.Oracle.encList TsLeanCorpus.Apps.IterativeRoleNames.Codec.enc_Record_Role__str) x.inherits)])
    /-- `{rec}` → `Role__str`: declared fields only, required fields present. -/
    partial def dec_Record_Role__str (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str := do
      let fields ← TsLean.Oracle.recFields ["name", "permissions", "inherits"] v
      let f0 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "permissions" (TsLean.Oracle.decList TsLeanCorpus.Apps.IterativeRoleNames.Codec.dec_Record_Permission)
      let f2 ← TsLean.Oracle.reqField fields "inherits" (TsLean.Oracle.decList TsLeanCorpus.Apps.IterativeRoleNames.Codec.dec_Record_Role__str)
      pure ({ name := f0, permissions := f1, inherits := f2 } : TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str)
  end
end TsLeanCorpus.Apps.IterativeRoleNames.Codec

namespace TsLeanCorpus.Apps.IterativeRoleNames
-- generated from apps/iterative-role-names.ts — do not edit
def flattenPermissions (self : TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str) : TsLean.JsResult TsLean.TslValue TsLean.JsSet :=
  do
    let mut keys := (TsLean.JsSet.ofValues [])
    let mut stack := (TsLean.List.ofArray [self])
    let (_, loop_1_st) ← TsLean.Loop.run (ε := TsLean.TslValue) (ρ := TsLean.JsSet) (fun (loop_1 : type_of% (keys, stack)) => do
        let mut keys := loop_1.1
        let mut stack := loop_1.2
        let gt_2 ← TsLean.JsNum.gt (TsLean.Array.length stack) (TsLean.JsNum.int 0)
        if !gt_2 then
          return (TsLean.Loop.Step.done .normal (keys, stack))
        let current := (_root_.List.getLast? stack)
        stack := (_root_.List.dropLast stack)
        if (current).isNone then
          return (TsLean.Loop.Step.next (keys, stack))
        let current_some_3 ← current.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        for p in current_some_3.permissions do
          let permissionKey__str_str_4 ← TsLeanCorpus.Apps.PermissionSupport.permissionKey__str_str p
          keys := (TsLean.JsSet.add keys (TsLean.JsKey.str permissionKey__str_str_4))
        let current_some_5 ← current.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        for parent in current_some_5.inherits do
          stack := (TsLean.Array.concat stack (TsLean.List.ofArray [parent]))
        pure (TsLean.Loop.Step.next (keys, stack))
      ) (keys, stack)
    keys := loop_1_st.1
    stack := loop_1_st.2
    return keys
def flattenAll (roles : (List TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str)) : TsLean.JsResult TsLean.TslValue TsLean.JsSet :=
  do
    let mut keys := (TsLean.JsSet.ofValues [])
    for r in roles do
      let flattenPermissions_6 ← TsLeanCorpus.Apps.IterativeRoleNames.flattenPermissions r
      for k in (_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values flattenPermissions_6)) do
        keys := (TsLean.JsSet.add keys (TsLean.JsKey.str k))
    return keys
def roleNames (self : TsLeanCorpus.Apps.IterativeRoleNames.Record_Role__str) : TsLean.JsResult TsLean.TslValue TsLean.JsSet :=
  do
    let mut names := (TsLean.JsSet.ofValues [])
    let mut stack := (TsLean.List.ofArray [self])
    let (_, loop_7_st) ← TsLean.Loop.run (ε := TsLean.TslValue) (ρ := TsLean.JsSet) (fun (loop_7 : type_of% (names, stack)) => do
        let mut names := loop_7.1
        let mut stack := loop_7.2
        let gt_8 ← TsLean.JsNum.gt (TsLean.Array.length stack) (TsLean.JsNum.int 0)
        if !gt_8 then
          return (TsLean.Loop.Step.done .normal (names, stack))
        let current := (_root_.List.getLast? stack)
        stack := (_root_.List.dropLast stack)
        if (current).isNone then
          return (TsLean.Loop.Step.next (names, stack))
        let current_some_9 ← current.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        names := (TsLean.JsSet.add names (TsLean.JsKey.str current_some_9.name))
        let current_some_10 ← current.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        for parent in current_some_10.inherits do
          stack := (TsLean.Array.concat stack (TsLean.List.ofArray [parent]))
        pure (TsLean.Loop.Step.next (names, stack))
      ) (names, stack)
    names := loop_7_st.1
    stack := loop_7_st.2
    return names
end TsLeanCorpus.Apps.IterativeRoleNames

namespace TsLeanCorpus.Apps.IterativeRoleNames
-- extern signatures for apps/iterative-role-names.ts (T-P2-07 regeneration)
-- extern x:es/Array#prototype.pop
-- extern x:es/Set#prototype.add
-- extern x:es/Array#prototype.push
end TsLeanCorpus.Apps.IterativeRoleNames
