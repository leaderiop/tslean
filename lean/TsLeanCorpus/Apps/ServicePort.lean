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
/-- `ServicesAuditDatabase`: the canonical shape `Shape_Audit_Database_ddf5517c` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesAuditDatabase := TsLeanCorpus.Shapes.Shape_Audit_Database_ddf5517c
/-- `ServicesDatabase`: the canonical shape `Shape_Database_c0e64d95` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesDatabase := TsLeanCorpus.Shapes.Shape_Database_c0e64d95
/-- `ServicesAudit`: the canonical shape `Shape_Audit_a1fc5fe7` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesAudit := TsLeanCorpus.Shapes.Shape_Audit_a1fc5fe7
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort
-- generated from apps/service-port.ts — do not edit
def inactiveUser : TsLean.JsString := (TsLean.JsString.ofUtf16 "InactiveUser")
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort
-- extern signatures for apps/service-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.ServicePort
