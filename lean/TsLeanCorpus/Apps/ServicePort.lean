import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.ServicePort
-- generated from apps/service-port.ts — do not edit
/-- `User`: the canonical shape `Shape_active_id_name_69775fb3` (structural identity, T-P2-09-F4). -/
abbrev Record_User := TsLeanCorpus.Shapes.Shape_active_id_name_69775fb3
/-- `DatabaseService`: the canonical shape `Shape_findUser_bfa2ca86` (structural identity, T-P2-09-F4). -/
abbrev Record_DatabaseService := TsLeanCorpus.Shapes.Shape_findUser_bfa2ca86
/-- `AuditService`: the canonical shape `Shape_record_c5b397be` (structural identity, T-P2-09-F4). -/
abbrev Record_AuditService := TsLeanCorpus.Shapes.Shape_record_c5b397be
/-- `ServicesAuditDatabase-5ba0254e660d`: the canonical shape `Shape_Audit_Database_ddf5517c` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesAuditDatabaseᵤ002D5ba0254e660d := TsLeanCorpus.Shapes.Shape_Audit_Database_ddf5517c
/-- `ServicesDatabase-bb36a52372b5`: the canonical shape `Shape_Database_c0e64d95` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesDatabaseᵤ002Dbb36a52372b5 := TsLeanCorpus.Shapes.Shape_Database_c0e64d95
/-- `ServicesAudit-5e9d267232aa`: the canonical shape `Shape_Audit_a1fc5fe7` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesAuditᵤ002D5e9d267232aa := TsLeanCorpus.Shapes.Shape_Audit_a1fc5fe7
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
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort
-- extern signatures for apps/service-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.ServicePort
