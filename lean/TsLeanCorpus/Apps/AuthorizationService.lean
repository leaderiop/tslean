import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.AuthorizationService
-- generated from apps/authorization-service.ts — do not edit
/-- `Grant`: the canonical shape `Shape_permission_user_00653eea` (structural identity, T-P2-09-F4). -/
abbrev Record_Grant := TsLeanCorpus.Shapes.Shape_permission_user_00653eea
/-- `Execution`: the canonical shape `Shape_permission_user_00653eea` (structural identity, T-P2-09-F4). -/
abbrev Record_Execution := TsLeanCorpus.Shapes.Shape_permission_user_00653eea
/-- `RecordPermissionUser-a289df7a718b`: the canonical shape `Shape_permission_user_00653eea` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordPermissionUserᵤ002Da289df7a718b := TsLeanCorpus.Shapes.Shape_permission_user_00653eea
end TsLeanCorpus.Apps.AuthorizationService

namespace TsLeanCorpus.Apps.AuthorizationService.Codec
  -- codecs of apps/authorization-service.ts's records and unions (T-VAL-05) — do not edit
  /-- `Grant` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Grant (x : TsLeanCorpus.Apps.AuthorizationService.Record_Grant) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("user", TsLean.Oracle.encStr x.user)] ++ [("permission", TsLean.Oracle.encStr x.permission)])
  /-- `{rec}` → `Grant`: declared fields only, required fields present. -/
  def dec_Record_Grant (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.AuthorizationService.Record_Grant := do
    let fields ← TsLean.Oracle.recFields ["user", "permission"] v
    let f0 ← TsLean.Oracle.reqField fields "user" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "permission" TsLean.Oracle.decStr
    pure ({ user := f0, permission := f1 } : TsLeanCorpus.Apps.AuthorizationService.Record_Grant)
  /-- `Execution` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Execution (x : TsLeanCorpus.Apps.AuthorizationService.Record_Execution) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("user", TsLean.Oracle.encStr x.user)] ++ [("permission", TsLean.Oracle.encStr x.permission)])
  /-- `{rec}` → `Execution`: declared fields only, required fields present. -/
  def dec_Record_Execution (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.AuthorizationService.Record_Execution := do
    let fields ← TsLean.Oracle.recFields ["user", "permission"] v
    let f0 ← TsLean.Oracle.reqField fields "user" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "permission" TsLean.Oracle.decStr
    pure ({ user := f0, permission := f1 } : TsLeanCorpus.Apps.AuthorizationService.Record_Execution)
  /-- `RecordPermissionUser-a289df7a718b` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordPermissionUserᵤ002Da289df7a718b (x : TsLeanCorpus.Apps.AuthorizationService.Record_RecordPermissionUserᵤ002Da289df7a718b) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("user", TsLean.Oracle.encStr x.user)] ++ [("permission", TsLean.Oracle.encStr x.permission)])
  /-- `{rec}` → `RecordPermissionUser-a289df7a718b`: declared fields only, required fields present. -/
  def dec_Record_RecordPermissionUserᵤ002Da289df7a718b (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.AuthorizationService.Record_RecordPermissionUserᵤ002Da289df7a718b := do
    let fields ← TsLean.Oracle.recFields ["user", "permission"] v
    let f0 ← TsLean.Oracle.reqField fields "user" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "permission" TsLean.Oracle.decStr
    pure ({ user := f0, permission := f1 } : TsLeanCorpus.Apps.AuthorizationService.Record_RecordPermissionUserᵤ002Da289df7a718b)
end TsLeanCorpus.Apps.AuthorizationService.Codec

namespace TsLeanCorpus.Apps.AuthorizationService
-- generated from apps/authorization-service.ts — do not edit
def authorizationDenied : TsLean.JsString := (TsLean.JsString.ofUtf16 "AuthorizationDenied")
def authorize {ε : Type} (grants : (List TsLeanCorpus.Apps.AuthorizationService.Record_Grant)) (user : TsLean.JsString) (permission : TsLean.JsString) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLean.JsString TsLeanCorpus.Apps.AuthorizationService.Record_Execution) :=
  do
    return ((fun (svc_1 : Unit) => do
        let findM_2 ← TsLean.Array.findM (fun (g : TsLeanCorpus.Apps.AuthorizationService.Record_Grant) => do
            pure ((g.user == user) && (g.permission == permission))) grants
        let hit := findM_2
        if (hit).isNone then
          let yielded_3 ← (TsLean.Lib.Effect.fail TsLeanCorpus.Apps.AuthorizationService.authorizationDenied : (TsLean.Lib.Effect.EffM Unit TsLean.JsString _root_.Empty)) svc_1
          return (_root_.Empty.elim yielded_3)
        return ({ user := user, permission := permission } : TsLeanCorpus.Apps.AuthorizationService.Record_RecordPermissionUserᵤ002Da289df7a718b)) : TsLean.Lib.Effect.EffM Unit TsLean.JsString TsLeanCorpus.Apps.AuthorizationService.Record_RecordPermissionUserᵤ002Da289df7a718b)
end TsLeanCorpus.Apps.AuthorizationService

namespace TsLeanCorpus.Apps.AuthorizationService
-- extern signatures for apps/authorization-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.AuthorizationService
