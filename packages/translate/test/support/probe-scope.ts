import { programFlowContext } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import type { FacadeLean } from "../../src/facade.ts"
import type { LeanNames } from "../../src/lean-names.ts"
import type { ProgramIndex } from "../../src/program.ts"
import { EMITTERS } from "../../src/emitters.ts"
import { declarationScope } from "../../src/scope.ts"
import type { DeclarationScope } from "../../src/scope.ts"

/** The scope of the declaration `id` of `program`, from the translator's one scope constructor (`scope.ts`
 * `declarationScope`, D-05 Decision 6, T-FLOW-37): every field is derived from the program and the declaration, as
 * `funs.ts` derives it before an emission, so a test that reads a scope (a conversion, a lens) never builds one by
 * hand. It takes the declaration's names (`lean.forDeclaration(id)`, once per declaration) and hands out no fresh name. */
export function probeScope(program: ProgramIndex, lean: LeanNames, id: string): DeclarationScope {
  return declarationScope(lean.forDeclaration(id), program, lean, programFlowContext(program.modules), EMITTERS)
}

/** The first name a declaration's fresh supply hands out for `base` (`r` → `r_1`, `fresh-names.ts`). */
const firstFresh = (base: string): string => `${base}_1`

/** A `FacadeLean` port (`facade.ts`) for a facade row's unit tests: types are spelled by `type`, a record field is
 * projected under its own name, and every fresh binder is the first one a declaration's supply hands out. In
 * production the port is filled from the declaration's scope (`expr.ts`); a row reads nothing else of it. */
export function facadeLeanFor(type: (t: TsirType) => string): FacadeLean {
  return { type, field: (name) => name, fresh: firstFresh }
}
