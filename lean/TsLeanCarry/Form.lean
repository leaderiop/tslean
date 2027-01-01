import Lean.Data.Name

/-! What the giver and the taker have in common, and nothing else (the form is described in `TsLeanCarry.lean`). -/

namespace TsLeanCarry

/-- How the data begins: the form with its version. -/
def form : String := "tsl-carry 1\n"

/-- The name of a module, or of an extension, whose parts are between the dots. -/
def moduleName (text : String) : Lean.Name := (text.splitOn ".").foldl .str .anonymous

end TsLeanCarry
