/**
 * What a gate says at its end of the test files that ran without a key (T-P6-885): each runs again in the next gate, whatever changed, and is green all the same. On 2027-01-02 40 files
 * of cli did so in three gates, for a module of Lean that a broken build had left, and somebody saw it by chance.
 */
import { stripVTControlCharacters } from "node:util"

/** A reason that is none of the file's own: the same file has a key when the worktree and the machine are as they should be. */
const CHANCE = /^(?:looks behind mounts at a file whose place here is not known \(.*\)|read a build of Lean that is not made from the sources(?: \(.*\))?|.* changed while it ran)$/
/** Are all the reasons in `none`, the text of a record without a key, such ones? One of its own stays when the others are gone. */
export const isChance = (none) => none.split("; ").every((reason) => CHANCE.test(reason))

/** More files than this with a key lost by chance are no chance. */
export const FEW = 5

/** The files that ran alone without a key, by the log of their check: `scripts/lib/test-reuse.mjs` writes the lines. */
export const withoutKey = (log) =>
  [...stripVTControlCharacters(log).matchAll(/^ ✓ \|[\w-]+\| (\S+) \(\d+ tests?\) (\d+)ms alone.*?, no key: (.*?)(?: \(\d+ runs in a row have lost it for such a reason\))?$/gm)].map(([, file, ms, none]) => ({ file, ms: Number(ms), none }))

const seconds = (files) => `${Math.round(files.reduce((sum, { ms }) => sum + ms, 0) / 1000).toLocaleString("en")} s`
/** The reason that most of `files` have. Two that differ in what they name are one. */
function mostOf(files) {
  const reasons = Map.groupBy(files.flatMap((each) => [...new Set(each.none.split("; ").map((reason) => reason.replace(/ \(.*$/, "")))].map((reason) => ({ ...each, reason }))), ({ reason }) => reason)
  const [reason, those] = [...reasons].sort(([, a], [, b]) => b.length - a.length)[0]
  const named = those[0].none.split("; ").find((each) => each.startsWith(reason))
  return `most often: ${those.length === files.length || named === reason ? named : reason} (${those.length} files, ${seconds(those)})`
}

/**
 * The lines for the files of a whole gate. The second one is there when more than `FEW` have lost a key that they could have.
 * @param {{ file: string, ms: number, none: string }[]} files
 * @returns {string[]}
 */
export function keylessLines(files) {
  if (files.length === 0) return []
  const lost = files.filter(({ none }) => isChance(none))
  return [
    `without a key: ${files.length} test file(s) that ran, ${seconds(files)}; they run again in every gate, whatever changed; ${mostOf(files)}`,
    ...(lost.length <= FEW ? [] : [`KEYS LOST: ${lost.length} test files could have a key and have none, ${seconds(lost)}: something is wrong with this worktree or the machine, not with them. Find it before the next gate; ${mostOf(lost)}`]),
  ]
}
