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
/** @param {{ OPEN?: readonly { project: string, theorem: string, decl: string, value?: { set: string, decl: string } }[], NAMED?: readonly { project: string, theorem: string }[],
 *   REFUSED?: readonly { project: string, decl: string }[], TURNED_DOWN?: Readonly<Record<string, unknown>>, EXCEPTIONS?: readonly { set: string, decl: string }[] }} rows */
export const notThere = ({ OPEN = [], NAMED = [], REFUSED = [], TURNED_DOWN = {}, EXCEPTIONS = [] }) => [
  ...[...OPEN, ...NAMED].flatMap((row) => noTheorem(row.project, row.theorem)),
  ...[...OPEN, ...REFUSED].flatMap((row) => noDecl(`theorems/${row.project}`, row.decl)),
  ...OPEN.flatMap((row) => row.value === undefined ? [] : noDecl(row.value.set, row.value.decl)),
  ...Object.keys(TURNED_DOWN).flatMap((project) => text("theorems", project, "proofs/P.lean") === undefined ? [`theorems/${project}: no proof file`] : []),
  ...EXCEPTIONS.flatMap((row) => noDecl(row.set, row.decl)),
]
