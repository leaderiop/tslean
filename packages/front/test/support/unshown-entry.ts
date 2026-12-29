/**
 * The entry of a program for the writes whose target the source does not show (EL-COMP-007 §10, T-P6-574), read back: the program has one, and each
 * declaration that rests on it a short one of its own.
 */
import type { TsirProgram } from "@ts-lean/tsir"

type Note = { readonly id: string; readonly k: string; readonly note: string }
const PROGRAM = "a:realm.1.unshown"
/** The entries of realm.1, that of the program set behind each that names it. Every module with one that names it has the same entry, and no other module any. */
export function realmEntries(program: TsirProgram): readonly Note[] {
  const of = new Set(program.modules.flatMap((m) => m.assumptions.flatMap((a) => (a.id === PROGRAM ? [(a as Note).note] : []))))
  if (of.size > 1) throw new Error(`the modules do not agree on ${PROGRAM}`)
  return program.modules.flatMap((module) => {
    const notes = module.assumptions as readonly Note[]
    const naming = notes.filter(({ note }) => note.includes(PROGRAM))
    if (notes.filter(({ id }) => id === PROGRAM).length !== (naming.length > 0 ? 1 : 0)) throw new Error(`${module.path}: ${naming.length} entries name ${PROGRAM}`)
    return notes.filter(({ id }) => /^a:realm\.1\../.test(id) && id !== PROGRAM).map(({ id, k, note }) => ({ id, k, note: naming.some((one) => one.id === id) ? `${note} | ${[...of][0]!}` : note }))
  })
}

const SHARED = "the source does not show which object, or which member of it, some places write to, and it is assumed to be none of the library (a key can also be `constructor` or `__proto__`) (spec 007 §10). "
const PLACES = "The places, with the number of declarations that use what each could change: "
/** What `realmEntries` gives for `decl`, which `uses` something that these places could change. */
export const noteOf = (decl: string, uses: string, ...places: readonly string[]): string => `${decl} ${uses}, which a place in ${PROGRAM} could change (spec 007 §10) | ${SHARED}${PLACES}${places.join("; ")}`
const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** The same for `v:a.ts#f` and any places in `b.ts`. */
export const NOTE_OF_F = new RegExp(`^v:a\\.ts#f (?:uses .* in line \\d+|holds or reads module state), which a place in ${escaped(PROGRAM)} could change \\(spec 007 §10\\) \\| ${escaped(SHARED)}(?:Only the type says that these keys are numbers, and \`Number\\(…\\)\` around one would show it: \`\\w+\` \\(b\\.ts:\\d+:\\d+\\)(?:, \`\\w+\` \\(b\\.ts:\\d+:\\d+\\))*\\. )?${escaped(PLACES)}[ab]\\.ts:\\d+:\\d+ \\((?:in \`\\w+\`, )?reaches \\d+\\)(?:; [ab]\\.ts:\\d+:\\d+ \\((?:in \`\\w+\`, )?reaches \\d+\\))*$`)
