import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.ClassServicePort
-- generated from apps/class-service-port.ts — do not edit
/-- `User`: the canonical shape `Shape_id_name_3fd87da5` (structural identity, T-P2-09-F4). -/
abbrev Record_User := TsLeanCorpus.Shapes.Shape_id_name_3fd87da5
/-- `DirectoryShape`: the canonical shape `Shape_findUser_93db6179` (structural identity, T-P2-09-F4). -/
abbrev Record_DirectoryShape := TsLeanCorpus.Shapes.Shape_findUser_93db6179
/-- `ServicesQadi_Directory-4831b4de3c9d`: the canonical shape `Shape_qadiDirectory_ac6dbb39` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d := TsLeanCorpus.Shapes.Shape_qadiDirectory_ac6dbb39
end TsLeanCorpus.Apps.ClassServicePort

namespace TsLeanCorpus.Apps.ClassServicePort.Codec
  -- codecs of apps/class-service-port.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for DirectoryShape: field findUser: a function value cannot cross the oracle boundary
  -- no codec for ServicesQadi_Directory-4831b4de3c9d: field qadi/Directory: type DirectoryShape has no codec: field findUser: a function value cannot cross the oracle boundary
  /-- `User` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_User (x : TsLeanCorpus.Apps.ClassServicePort.Record_User) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("id", TsLean.Oracle.encStr x.id)] ++ [("name", TsLean.Oracle.encStr x.name)])
  /-- `{rec}` → `User`: declared fields only, required fields present. -/
  def dec_Record_User (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.ClassServicePort.Record_User := do
    let fields ← TsLean.Oracle.recFields ["id", "name"] v
    let f0 ← TsLean.Oracle.reqField fields "id" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
    pure ({ id := f0, name := f1 } : TsLeanCorpus.Apps.ClassServicePort.Record_User)
end TsLeanCorpus.Apps.ClassServicePort.Codec

namespace TsLeanCorpus.Apps.ClassServicePort
-- generated from apps/class-service-port.ts — do not edit
def «Directory.findUser» (id : TsLean.JsString) : TsLean.JsResult TsLean.TslValue (TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d TsLean.JsString TsLeanCorpus.Apps.ClassServicePort.Record_User) :=
  do
    return (TsLean.Lib.Effect.flatMapM (fun (r : TsLeanCorpus.Apps.ClassServicePort.Record_DirectoryShape) => ((fun (svc_1 : TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d) => do
        let op_2 ← TsLean.Lib.Effect.liftJs (r.findUser id)
        (TsLean.Lib.Effect.embed (fun _ => ()) (fun x => x) op_2) svc_1) : TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d TsLean.JsString TsLeanCorpus.Apps.ClassServicePort.Record_User)) (TsLean.Lib.Effect.embed (fun x => x) (fun x => _root_.Empty.elim x) (TsLean.Lib.Effect.service (fun o => o.«qadi/Directory») : (TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d _root_.Empty TsLeanCorpus.Apps.ClassServicePort.Record_DirectoryShape))) : (TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d TsLean.JsString TsLeanCorpus.Apps.ClassServicePort.Record_User))
def lookupName (id : TsLean.JsString) : TsLean.JsResult TsLean.TslValue (TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d TsLean.JsString TsLean.JsString) :=
  do
    return ((fun (svc_3 : TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d) => do
        let Directory_findUser_4 ← TsLean.Lib.Effect.liftJs (TsLeanCorpus.Apps.ClassServicePort.«Directory.findUser» id)
        let yielded_5 ← Directory_findUser_4 svc_3
        let user := yielded_5
        return user.name) : TsLean.Lib.Effect.EffM TsLeanCorpus.Apps.ClassServicePort.Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d TsLean.JsString TsLean.JsString)
end TsLeanCorpus.Apps.ClassServicePort

namespace TsLeanCorpus.Apps.ClassServicePort
-- extern signatures for apps/class-service-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.ClassServicePort
