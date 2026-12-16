import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.ServicePort
-- generated from apps/service-port.ts — do not edit
/-- `User`: the canonical shape `Shape_active_id_name_69775fb3` (structural identity, T-P2-09-F4). -/
abbrev Record_User := TsLeanCorpus.Shapes.Shape_active_id_name_69775fb3
/-- `DatabaseService`: the canonical shape `Shape_findUser_9267f284` (structural identity, T-P2-09-F4). -/
abbrev Record_DatabaseService := TsLeanCorpus.Shapes.Shape_findUser_9267f284
/-- `AuditService`: the canonical shape `Shape_record_51b4a430` (structural identity, T-P2-09-F4). -/
abbrev Record_AuditService := TsLeanCorpus.Shapes.Shape_record_51b4a430
/-- `ServicesAuditDatabase-5ba0254e660d`: the canonical shape `Shape_Audit_Database_cbec654e` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesAuditDatabaseᵤ002D5ba0254e660d := TsLeanCorpus.Shapes.Shape_Audit_Database_cbec654e
/-- `ServicesDatabase-bb36a52372b5`: the canonical shape `Shape_Database_6c1d036c` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesDatabaseᵤ002Dbb36a52372b5 := TsLeanCorpus.Shapes.Shape_Database_6c1d036c
/-- `ServicesAudit-5e9d267232aa`: the canonical shape `Shape_Audit_89037d8b` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesAuditᵤ002D5e9d267232aa := TsLeanCorpus.Shapes.Shape_Audit_89037d8b
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort.Codec
  -- codecs of apps/service-port.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for DatabaseService: field findUser: a function value cannot cross the oracle boundary
  -- no codec for AuditService: field record: a function value cannot cross the oracle boundary
  -- no codec for ServicesAuditDatabase-5ba0254e660d: field Audit: type AuditService has no codec: field record: a function value cannot cross the oracle boundary
  -- no codec for ServicesDatabase-bb36a52372b5: field Database: type DatabaseService has no codec: field findUser: a function value cannot cross the oracle boundary
  -- no codec for ServicesAudit-5e9d267232aa: field Audit: type AuditService has no codec: field record: a function value cannot cross the oracle boundary
  /-- `User` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_User (x : TsLeanCorpus.Apps.ServicePort.Record_User) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("id", TsLean.Oracle.encStr x.id)] ++ [("name", TsLean.Oracle.encStr x.name)] ++ [("active", TsLean.Oracle.encBool x.active)])
  /-- `{rec}` → `User`: declared fields only, required fields present. -/
  def dec_Record_User (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.ServicePort.Record_User := do
    let fields ← TsLean.Oracle.recFields ["id", "name", "active"] v
    let f0 ← TsLean.Oracle.reqField fields "id" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "active" TsLean.Oracle.decBool
    pure ({ id := f0, name := f1, active := f2 } : TsLeanCorpus.Apps.ServicePort.Record_User)
end TsLeanCorpus.Apps.ServicePort.Codec

namespace TsLeanCorpus.Apps.ServicePort
-- generated from apps/service-port.ts — do not edit
def inactiveUser : TsLean.JsString := (TsLean.JsString.ofUtf16 "InactiveUser")
def activate (id : TsLean.JsString) : TsLean.JsResult TsLean.TslValue (TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ServicePort.Record_ServicesAuditDatabaseᵤ002D5ba0254e660d TsLean.JsString TsLeanCorpus.Apps.ServicePort.Record_User) :=
  do
    return ((fun (svc_1 : TsLeanCorpus.Apps.ServicePort.Record_ServicesAuditDatabaseᵤ002D5ba0254e660d) => do
        let db := svc_1.Database
        let op_2 ← TsLean.Lib.Effect.liftJs (db.findUser id)
        let yielded_3 ← (TsLean.Lib.Effect.embed (fun _ => ()) (fun x => _root_.Empty.elim x) op_2) svc_1
        let user := yielded_3
        if (user.active == false) then
          let yielded_4 ← (TsLean.Lib.Effect.embed (fun _ => ()) (fun x => x) (TsLean.Lib.Effect.fail TsLeanCorpus.Apps.ServicePort.inactiveUser : (TsLean.Lib.Effect.EffM Unit TsLean.JsString _root_.Empty))) svc_1
          return (_root_.Empty.elim yielded_4)
        let audit := svc_1.Audit
        let op_5 ← TsLean.Lib.Effect.liftJs (audit.record (TsLean.JsString.append (TsLean.JsString.ofUtf16 "activated:") user.name))
        let yielded_6 ← (TsLean.Lib.Effect.embed (fun _ => ()) (fun x => _root_.Empty.elim x) op_5) svc_1
        let stamped := yielded_6
        if (stamped == false) then
          let yielded_7 ← (TsLean.Lib.Effect.embed (fun _ => ()) (fun x => x) (TsLean.Lib.Effect.fail TsLeanCorpus.Apps.ServicePort.inactiveUser : (TsLean.Lib.Effect.EffM Unit TsLean.JsString _root_.Empty))) svc_1
          return (_root_.Empty.elim yielded_7)
        return user) : TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ServicePort.Record_ServicesAuditDatabaseᵤ002D5ba0254e660d TsLean.JsString TsLeanCorpus.Apps.ServicePort.Record_User)
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort
-- extern signatures for apps/service-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.ServicePort
