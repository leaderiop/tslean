/** What a row of rows.mjs names and is not there: such a row would be green, or red, for nothing. One line for each. */
import fs from "node:fs"
import path from "node:path"
const text = (...file) => { const f = path.join(import.meta.dirname, ...file); return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : undefined }
/** `decl` is `v:<file>#<name>`; `dir` is the folder of its project or its set. */
const noDecl = (dir, decl) => {
  const [, file, name] = /^v:(.+)#(\w+)$/.exec(decl) ?? []
  const source = file === undefined ? undefined : text(dir, file)
  if (source === undefined) return [`${dir}: no file for ${decl}`]
  return new RegExp(`\\b(?:const|let|function|function\\*|class)\\s+${name}\\b`).test(source) ? [] : [`${dir}: ${file} has no ${name}`]
}
const noTheorem = (project, name) => new RegExp(`^(?:theorem|lemma) ${name}\\b`, "m").test(text("theorems", project, "proofs/P.lean") ?? "") ? [] : [`theorems/${project}: no theorem ${name}`]
/** @typedef {{ project: string, theorem: string }} Row */
/** @param {{ OPEN?: readonly (Row & { decl: string, value?: { set: string, decl: string } })[], NAMED?: readonly (Row & { decl?: string })[], EXCLUDED?: readonly Row[],
 *   REFUSED?: readonly { project: string, decl: string, theorem?: string }[], CORRECTED?: readonly (Row & { value: { set: string, decl: string } })[],
 *   TURNED_DOWN?: Readonly<Record<string, unknown>>, EXCEPTIONS?: readonly { set: string, decl: string }[] }} rows */
export const notThere = ({ OPEN = [], NAMED = [], EXCLUDED = [], REFUSED = [], CORRECTED = [], TURNED_DOWN = {}, EXCEPTIONS = [] }) => [
  ...[...OPEN, ...NAMED, ...EXCLUDED, ...REFUSED, ...CORRECTED].flatMap((row) => row.theorem === undefined ? [] : noTheorem(row.project, row.theorem)),
  ...[...OPEN, ...NAMED, ...REFUSED].flatMap((row) => row.decl === undefined ? [] : noDecl(`theorems/${row.project}`, row.decl)),
  ...[...OPEN, ...CORRECTED].flatMap((row) => row.value === undefined ? [] : noDecl(row.value.set, row.value.decl)),
  ...Object.keys(TURNED_DOWN).flatMap((project) => text("theorems", project, "proofs/P.lean") === undefined ? [`theorems/${project}: no proof file`] : []),
  ...EXCEPTIONS.flatMap((row) => noDecl(row.set, row.decl)),
]
