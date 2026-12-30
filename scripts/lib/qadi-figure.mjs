/**
 * The published number of qadi (T-P6-584): one sentence, made from `.reports/tsl/census/qadi-e2e.json`, in every live document that
 * says how much of qadi ts-lean takes. It is the whole core as one project, as a user opens it, and it says what is counted.
 *
 * A document has the sentence between two marks. `node scripts/tsl-census.mjs --translate` fills them in with the file,
 * `--translate --check` compares them (check-step 88-qadi-e2e-fresh), and `typedFigures` finds a number that somebody typed
 * beside them (tests/qadi-figure-guard.test.ts). Nobody edits what is between the marks.
 */
import fs from "node:fs"
import path from "node:path"

export const FIGURE_FILE = ".reports/tsl/census/qadi-e2e.json"
export const OPEN = "<!-- qadi-figure: made by `node scripts/tsl-census.mjs --translate`, do not edit -->"
export const CLOSE = "<!-- /qadi-figure -->"

/** The documents that have the sentence. */
export const FIGURE_DOCUMENTS = Object.freeze([".github/README.md", ".plan/KPI-GATES.md"])

/** The sentence, wrapped at 80 columns. */
export function figureText(census) {
  const { declarations, reexport, typeOnly, extracted, refused, values, types, proven } = census.summary
  const { sha, project } = census.qadi
  const text =
    `qadi at commit \`${sha.slice(0, 8)}\`, its core opened as one project (\`${project}\`): of ${declarations} declarations, ` +
    `${extracted} functions and values are extracted, ${values.translated} of them translated to Lean and ${values.leanChecked} accepted by Lean, ` +
    `${proven === 0 ? "and nothing is proven about them, because no proof was written" : `and ${proven} theorems about them are proven`}. ` +
    `${refused} declarations are refused. The others are ${typeOnly} types, ${types.leanChecked} of them accepted by Lean, and ${reexport} re-exports.`
  const lines = [""]
  for (const word of text.split(" ")) {
    const last = lines.at(-1)
    if (last !== "" && last.length + 1 + word.length > 80) lines.push(word)
    else lines[lines.length - 1] = last === "" ? word : `${last} ${word}`
  }
  return lines.join("\n")
}

/** `document` with `sentence` between its marks. Throws unless it has them exactly once, in order. */
export function withFigure(document, sentence, name) {
  const [before, rest, ...more] = document.split(OPEN)
  const parts = rest?.split(CLOSE)
  if (more.length > 0 || parts?.length !== 2) throw new Error(`${name} must have the marks of the number of qadi once: ${OPEN} … ${CLOSE}`)
  return `${before}${OPEN}\n${sentence}\n${CLOSE}${parts[1]}`
}

/** What stands between the marks of each document below `root`; null for one that is not there or whose marks are not as they should be. */
export const figuresIn = (root) =>
  FIGURE_DOCUMENTS.map((name) => {
    const file = path.join(root, name)
    const parts = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(OPEN) : []
    const inside = parts[1]?.split(CLOSE)
    return parts.length === 2 && inside.length === 2 ? inside[0] : null
  })

/** The documents below `root` whose sentence is not the one of `census`, with their right text. */
export function staleDocuments(root, census) {
  const sentence = figureText(census)
  return FIGURE_DOCUMENTS.flatMap((name) => {
    const document = fs.readFileSync(path.join(root, name), "utf8")
    const text = withFigure(document, sentence, name)
    return text === document ? [] : [{ name, text }]
  })
}

/** What speaks of qadi's number. */
const SUBJECT = /\bqadi\b|TSL-C1\b|real-code extraction/i
/** `112 of 986`, `112/986`, `112 out of 986`, and a measured percentage (`11.4 %`). A target (`60 %`) and an id (`018/019`) are none. */
const FIGURE = /(?<![\d/.-])\d+ ?(?:\/|of|out of) ?(?:the |its )?[1-9]\d{2,3}(?![\d/])|\d+\.\d+ ?%/g

/** The numbers of qadi that `document` has outside the marks. @param {string} document @returns {{ line: number, figure: string }[]} */
export function typedFigures(document) {
  let inside = false
  return document.split("\n").flatMap((line, i) => {
    if (line.includes(OPEN)) inside = true
    const found = inside || !SUBJECT.test(line) ? [] : [...line.matchAll(FIGURE)].map(([figure]) => ({ line: i + 1, figure }))
    if (line.includes(CLOSE)) inside = false
    return found
  })
}
