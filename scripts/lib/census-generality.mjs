/**
 * Generality census (T-P6-02): the pure half of `tsl-census.mjs --corpus
 * generality`. No I/O and no child processes here (tests/census-generality.test.ts
 * runs it in the unit project): the runner in tsl-census.mjs measures each
 * vendored library through the real CLI (`ts-lean extract --json`) and the
 * real translator, then hands the measurements to {@link generalityCensus}.
 *
 * What it computes, per library and over the corpus:
 *   - the front-end outcomes (extracted / type-only / re-export / refused) and
 *     the TSL-C3 rate: extracted declarations over declaration outcomes, the
 *     qadi census's `extractionRate` definition (.plan/KPI-GATES.md TSL-C3);
 *   - the translation of what was extracted: emitted / refused by the
 *     translator, for values (functions and constants) and types;
 *   - the refusal-code ranking (declarations refused per code);
 *   - the construct-gap ranking: each refusal diagnostic is grouped by code,
 *     then by CONSTRUCT ({@link constructOf}: the diagnostic's detail with the
 *     program's own names taken out), and every group is classed as
 *       `consequence` — the refusal reports that ANOTHER declaration was
 *                       refused (TSL-E217, TSL-E507, a reference to a program
 *                       declaration that was not collected), never a construct;
 *       `idiom`       — the construct key is still project-specific after
 *                       placeholdering: it names one of the program's own
 *                       declarations ({@link projectNamesIn}). Growing the
 *                       extractor for it would match that project's names,
 *                       which ADR-EL-001 forbids;
 *       `construct`   — everything else: a TypeScript language construct, a
 *                       checker type shape or a built-in (ADR-EL-001 §Decision
 *                       names all three as the permitted growth).
 *     The number of libraries a group appears in is NOT the class: this corpus
 *     has one checked TypeScript library with types of its own (luxon is
 *     unchecked JavaScript, compare-versions 245 lines), so a library-count rule
 *     would class every type-level construct as an idiom. It is reported (the
 *     per-library columns) and breaks ties in the ranking.
 *     Only `construct` groups are task candidates (T-P6-02 Instructions 1).
 *
 * Determinism: no clock, no absolute path, every list sorted by a total order.
 */

export const GENERALITY_CENSUS_VERSION = "tsl-census-generality/0"

const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Codes that report the refusal of another declaration, never a construct of
 * the refused one: TSL-E217 (front end: uses a declaration that is not
 * extracted), TSL-E507 (translator: uses a declaration the translator
 * refused). TSL-E213 on a program name that was not collected and TSL-E244
 * (module state that unextracted code can change) are classed by message in
 * {@link isConsequence}. */
export const CONSEQUENCE_CODES = Object.freeze(["TSL-E217", "TSL-E507"])

/** Whether a refusal diagnostic reports another declaration's refusal. */
export function isConsequence(code, message) {
  if (CONSEQUENCE_CODES.includes(code)) return true
  // A reference to a program declaration that is not collected (it was refused,
  // or is a class/namespace the front end does not collect): an ambient name is
  // a built-in gap, and stays a construct.
  if (code === "TSL-E213") return !/ambient declaration/.test(message)
  // State written by code the model does not run: the unextracted code is a
  // refused declaration of the program.
  if (code === "TSL-E244") return true
  return false
}

const NAME = "[A-Za-z_$][\\w$]*"
// Backticked words that name a construct (a keyword, a type), not a program name.
const KEYWORDS = new Set([
  "any", "unknown", "never", "void", "null", "undefined", "symbol", "bigint", "object", "this",
  "var", "let", "const", "new", "in", "delete", "typeof", "instanceof", "yield", "await", "using",
  "arguments", "eval", "with", "switch", "case", "default", "break", "continue", "finally", "try", "catch",
  "===", "!==", "==", "!=", "+", "++", "--", "**", "?.", "??", "...", "Record<string, V>",
])

/** Split a type text at its top-level `sep` (outside <>, (), [], {} and quotes). */
function splitTop(text, sep) {
  const parts = []
  let depth = 0
  let quote = null
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quote !== null) {
      if (c === quote) quote = null
      continue
    }
    if (c === '"' || c === "'") quote = c
    else if ("<([{".includes(c)) depth += 1
    else if (">)]}".includes(c) && text[i - 1] !== "=") depth = Math.max(0, depth - 1)
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(text.slice(start).trim())
  return parts.filter((p) => p !== "")
}

/** A type text (`string | number`, `undefined | null | …`, `A & { … }`) by the
 * kinds of its members, so one construct is one key whatever the program's types. */
function typeShape(text) {
  const members = splitTop(text, "|")
  const primitive = /^(string|number|boolean|bigint|symbol|true|false|"[^"]*"|'[^']*'|`[^`]*`|-?\d[\d.e+-]*)$/
  const kindOf = (m) => {
    if (m === "null") return "null"
    if (m === "undefined" || m === "void") return "undefined"
    if (primitive.test(m)) return "primitive"
    if (splitTop(m, "&").length > 1) return "intersection"
    if (/\[\]$/.test(m) || /^(readonly )?\[/.test(m) || /^(Readonly)?Array</.test(m)) return "array"
    if (/=>/.test(m)) return "function"
    return "object"
  }
  if (members.length < 2) return members.length === 1 && kindOf(members[0]) === "intersection" ? "intersection type" : null
  return `union of ${[...new Set(members.map(kindOf))].sort(byString).join(", ")} members`
}

// Words that follow `class`, `type`, … in a detail and are not a program name.
const NOT_NAMES = new Set(["parameter", "parameters", "is", "does", "not", "has", "member", "members", "declaration", "alias", "argument", "arguments", "of", "with", "that", "names", "reads", "body"])

/**
 * The construct a refusal diagnostic names: the code's detail clause (the text
 * after the code's own title), cut at its explanation, with the program's own
 * names (declaration ids, identifiers, union member types) replaced by
 * placeholders. Built-in names stay (an ambient `parseInt`, `new TypeError`):
 * the built-in is the construct.
 */
export function constructOf(code, message) {
  let text = String(message).replace(/\s+/g, " ").trim()
  // A field refusal wraps the field type's diagnostic: the construct is the field type's.
  const field = new RegExp(`^(?:interface|type|class) ${NAME} is refused, field ${NAME}: (.*)$`).exec(text)
  if (field !== null) text = field[1]
  // The code's title is the text before the first ": "; the detail follows.
  const colon = text.indexOf(": ")
  let detail = colon >= 0 ? text.slice(colon + 2) : text
  // A detail that is a type text (`string | number`, `undefined | null | …`, `A & { … }`): its member kinds.
  const typeText = detail.split(" — ")[0]
  if (/^\S+ \| /.test(typeText) || (/^TSL-E1\d\d$/.test(code) && / [|&] /.test(typeText))) {
    const shape = typeShape(typeText)
    if (shape !== null) return shape
  }
  // Cut the explanation: " — …", a parenthesised aside, a further ": …".
  for (const sep of [" — ", " (", ": ", "; "]) {
    const at = detail.indexOf(sep)
    if (at > 0) detail = detail.slice(0, at)
  }
  detail = detail.trim()
  const ambient = /names an ambient declaration/.test(detail)
  detail = detail
    .replace(/v:[^\s,;)]+/g, "<decl>")
    .replace(/`([^`]*)`/g, (_m, inner) => {
      // A keyword or a built-in member (`Map#clear`, `RegExp#test`) is the construct; a keyword
      // before a program name (`let x`) keeps the keyword.
      if (KEYWORDS.has(inner) || new RegExp(`^${NAME}#${NAME}$`).test(inner)) return `\`${inner}\``
      const lead = new RegExp(`^(${NAME}) ${NAME}$`).exec(inner)
      return lead !== null && KEYWORDS.has(lead[1]) ? `\`${lead[1]} <name>\`` : "`<name>`"
    })
  if (!ambient) {
    detail = detail
      .replace(new RegExp(`\\b(class|callee|identifier|namespace|function|parameter of|the initializer of|the function|enum|interface|type) (${NAME}(?:\\.${NAME})*)`, "g"), (m, kw, name) => (NOT_NAMES.has(name) ? m : `${kw} <name>`))
      .replace(new RegExp(`^(${NAME}) (holds|is generic|is mutable)`), "<name> $2")
      .replace(new RegExp(`^module-level (${NAME})\\b`), "module-level <name>")
  }
  return detail === "" ? text : detail
}

/** The program's own declaration names, from its outcome ids
 * (`v:src/a.ts#parse`, `t:src/c.ts#C`, `v:src/c.ts#C.m` → `parse`, `C`): the
 * top-level name of every declaration it defines (a re-export defines none). */
export function programNames(outcomes) {
  const names = new Set()
  for (const o of outcomes) {
    if (o.status === "reexport") continue
    const hash = String(o.decl).indexOf("#")
    if (hash < 0) continue
    const top = String(o.decl).slice(hash + 1).split(".")[0]
    if (new RegExp(`^${NAME}$`).test(top)) names.add(top)
  }
  return names
}

/**
 * The program declaration names a construct key still holds after
 * placeholdering, sorted: the key is then project-specific, one project's
 * idiom (ADR-EL-001). Only CODE slots are read (a backticked text, the name
 * after `new`, `callee`, `identifier`, `class`, `type`, … and the receiver of
 * a built-in member `X#y`), never the key's English words: zod declares
 * `string`, `literal`, `union`, which are also words of construct keys. A
 * keyword is never a program name.
 */
export function projectNamesIn(construct, names) {
  const slots = []
  const key = String(construct).replace(/<[^<>]*>/g, " ")
  // In a backticked text a built-in member `X#y` counts by its receiver only.
  for (const m of key.matchAll(/`([^`]*)`/g)) slots.push(...m[1].replace(new RegExp(`(${NAME})#${NAME}`, "g"), "$1").split(/[^\w$]+/))
  for (const m of key.matchAll(new RegExp(`\\b(?:new|callee|identifier|class|type|interface|enum|namespace|function|module-level) (${NAME}(?:\\.${NAME})*)`, "g"))) slots.push(...m[1].split("."))
  for (const m of key.matchAll(new RegExp(`(${NAME})#${NAME}`, "g"))) slots.push(m[1])
  return [...new Set(slots.filter((w) => w !== "" && !KEYWORDS.has(w) && !NOT_NAMES.has(w) && names.has(w)))].sort(byString)
}

/** The refused outcome a diagnostic belongs to: the refused declaration of the
 * same file whose span holds the diagnostic's start (the innermost when spans
 * nest). `null` when none holds it (a diagnostic outside every declaration). */
function ownerOf(diagnostic, refusedByFile) {
  const rows = refusedByFile.get(diagnostic.span?.file) ?? []
  let best = null
  for (const o of rows) {
    if (o.span.start <= diagnostic.span.start && diagnostic.span.start < Math.max(o.span.end, o.span.start + 1)) {
      if (best === null || o.span.end - o.span.start < best.span.end - best.span.start) best = o
    }
  }
  return best
}

const rate = (n, d) => (d === 0 ? 0 : Number((n / d).toFixed(4)))

/**
 * The census document from the measurements (pure).
 *
 * @param {object} input
 * @param {readonly {
 *   name: string,                       // the vendored directory name, `<lib>@<sha>`
 *   project: string,                    // the tsconfig, relative to the repository
 *   problem: string | null,             // the project was refused (extract exit 2): the stable reason; nothing measured
 *   outcomes: readonly {decl: string, status: string, codes: readonly string[], span: {file: string, start: number, end: number}}[],
 *   diagnostics: readonly {code: string, category: string, message: string, span: {file: string, start: number}}[],
 *   translation: readonly {id: string, kind: string, status: "emitted" | "refused", code?: string, detail?: string}[] | null,
 * }[]} input.libraries
 * @param {object} input.header  identification fields copied to the document
 */
export function generalityCensus({ libraries, header }) {
  const libs = [...libraries].sort((a, b) => byString(a.name, b.name))
  const groups = new Map()
  const group = (stage, code, construct, consequence) => {
    const key = `${stage}\u0000${code}\u0000${construct}`
    if (!groups.has(key)) groups.set(key, { stage, code, construct, consequence, diagnostics: 0, decls: new Map(), examples: new Map() })
    return groups.get(key)
  }
  const codeRows = new Map()
  const libraryRows = []
  const namesByLib = new Map()
  const totals = { declarations: 0, extracted: 0, typeOnly: 0, reexport: 0, refused: 0, values: { extracted: 0, emitted: 0, refused: 0 }, types: { typeOnly: 0, emitted: 0, refused: 0 } }

  for (const lib of libs) {
    if (lib.problem !== null) {
      libraryRows.push({ name: lib.name, project: lib.project, problem: lib.problem })
      continue
    }
    namesByLib.set(lib.name, programNames(lib.outcomes))
    const count = (s) => lib.outcomes.filter((o) => o.status === s).length
    const refusedRows = lib.outcomes.filter((o) => o.status === "refused")
    const refusedByFile = new Map()
    for (const o of refusedRows) {
      if (!refusedByFile.has(o.span.file)) refusedByFile.set(o.span.file, [])
      refusedByFile.get(o.span.file).push(o)
    }
    // Front-end refusals: every error diagnostic, grouped by code then construct.
    let unattributed = 0
    for (const d of lib.diagnostics) {
      if (d.category !== "error") continue
      const owner = ownerOf(d, refusedByFile)
      if (owner === null) unattributed += 1
      const g = group("extract", d.code, constructOf(d.code, d.message), isConsequence(d.code, d.message))
      g.diagnostics += 1
      if (!g.decls.has(lib.name)) g.decls.set(lib.name, new Set())
      const declId = owner?.decl ?? `${d.span.file}@${d.span.start}`
      g.decls.get(lib.name).add(declId)
      const ex = g.examples.get(lib.name)
      const exNew = { decl: declId, message: d.message }
      if (ex === undefined || byString(`${exNew.decl}\u0000${exNew.message}`, `${ex.decl}\u0000${ex.message}`) < 0) g.examples.set(lib.name, exNew)
    }
    for (const o of refusedRows) {
      for (const code of new Set(o.codes)) {
        if (!codeRows.has(code)) codeRows.set(code, new Map())
        const m = codeRows.get(code)
        m.set(lib.name, (m.get(lib.name) ?? 0) + 1)
      }
    }
    // Translation of what was extracted.
    const tr = lib.translation ?? []
    const trById = new Map(tr.map((t) => [t.id, t]))
    const valueIds = lib.outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)
    const typeIds = lib.outcomes.filter((o) => o.status === "typeOnly").map((o) => o.decl)
    const tally = (ids) => {
      const uniq = [...new Set(ids)]
      return { emitted: uniq.filter((id) => trById.get(id)?.status === "emitted").length, refused: uniq.filter((id) => trById.get(id)?.status === "refused").length }
    }
    const values = { extracted: valueIds.length, ...tally(valueIds) }
    const types = { typeOnly: typeIds.length, ...tally(typeIds) }
    for (const t of [...tr].sort((a, b) => byString(a.id, b.id))) {
      if (t.status !== "refused") continue
      const g = group("translate", t.code, constructOf(t.code, t.detail ?? ""), isConsequence(t.code, t.detail ?? ""))
      g.diagnostics += 1
      if (!g.decls.has(lib.name)) g.decls.set(lib.name, new Set())
      g.decls.get(lib.name).add(t.id)
      if (!g.examples.has(lib.name)) g.examples.set(lib.name, { decl: t.id, message: t.detail ?? "" })
      if (!codeRows.has(t.code)) codeRows.set(t.code, new Map())
      codeRows.get(t.code).set(lib.name, (codeRows.get(t.code).get(lib.name) ?? 0) + 1)
    }
    const row = {
      name: lib.name,
      project: lib.project,
      problem: null,
      declarations: lib.outcomes.length,
      extracted: count("extracted"),
      typeOnly: count("typeOnly"),
      reexport: count("reexport"),
      refused: refusedRows.length,
      extractionRate: rate(count("extracted"), lib.outcomes.length),
      errorDiagnostics: lib.diagnostics.filter((d) => d.category === "error").length,
      unattributedDiagnostics: unattributed,
      translation: lib.translation === null ? null : { values, types, valueRate: rate(values.emitted, values.extracted) },
    }
    libraryRows.push(row)
    totals.declarations += row.declarations
    totals.extracted += row.extracted
    totals.typeOnly += row.typeOnly
    totals.reexport += row.reexport
    totals.refused += row.refused
    totals.values.extracted += values.extracted
    totals.values.emitted += values.emitted
    totals.values.refused += values.refused
    totals.types.typeOnly += types.typeOnly
    totals.types.emitted += types.emitted
    totals.types.refused += types.refused
  }

  const codeRanking = [...codeRows.entries()]
    .map(([code, m]) => ({ code, declarations: [...m.values()].reduce((a, b) => a + b, 0), libraries: Object.fromEntries([...m.entries()].sort((a, b) => byString(a[0], b[0]))) }))
    .sort((a, b) => b.declarations - a.declarations || byString(a.code, b.code))

  const gapRows = [...groups.values()].map((g) => {
    const perLib = [...g.decls.entries()].sort((a, b) => byString(a[0], b[0]))
    // Project-specific: the key names a declaration of a library the group appears in.
    const projectNames = [...new Set(perLib.flatMap(([name]) => projectNamesIn(g.construct, namesByLib.get(name) ?? new Set())))].sort(byString)
    const cls = g.consequence ? "consequence" : projectNames.length > 0 ? "idiom" : "construct"
    return {
      stage: g.stage,
      code: g.code,
      construct: g.construct,
      class: cls,
      ...(projectNames.length > 0 ? { projectNames } : {}),
      declarations: perLib.reduce((n, [, s]) => n + s.size, 0),
      diagnostics: g.diagnostics,
      libraries: Object.fromEntries(perLib.map(([name, s]) => [name, s.size])),
      examples: Object.fromEntries([...g.examples.entries()].sort((a, b) => byString(a[0], b[0]))),
    }
  })
  const rank = (a, b) =>
    b.declarations - a.declarations ||
    Object.keys(b.libraries).length - Object.keys(a.libraries).length ||
    b.diagnostics - a.diagnostics ||
    byString(a.code, b.code) ||
    byString(a.construct, b.construct) ||
    byString(a.stage, b.stage)
  gapRows.sort(rank)
  let n = 0
  for (const g of gapRows) if (g.class === "construct") g.rank = ++n

  return {
    censusVersion: GENERALITY_CENSUS_VERSION,
    corpus: "generality",
    ...header,
    constructRule: `a construct group is a task candidate when it is not a consequence of another refusal (${CONSEQUENCE_CODES.join(", ")}, TSL-E244, TSL-E213 on a program name) and its construct key, after placeholdering, names none of the program's own declarations; a key that still names one is that project's idiom (ADR-EL-001: an idiom is a recognizer for one project's names, statement sequence or algorithm; a language construct, checker type shape or built-in is not one, in however many libraries it appears). The library count is reported and breaks ties, never the class`,
    libraries: libraryRows,
    summary: {
      libraries: libraryRows.length,
      measured: libraryRows.filter((l) => l.problem === null).length,
      ...totals,
      extractionRate: rate(totals.extracted, totals.declarations),
      valueTranslationRate: rate(totals.values.emitted, totals.values.extracted),
      codeRanking,
    },
    gaps: gapRows,
  }
}

/** The top `n` construct gaps of a census document, in rank order. */
export function topConstructGaps(census, n = 10) {
  return census.gaps.filter((g) => g.class === "construct").slice(0, n)
}

/**
 * The `--check` comparison (pure): which of the generated `files` (path →
 * text) differ from what `readFile(path)` returns (`null` for a missing file),
 * sorted, and the exit code (0 fresh, 1 stale).
 */
export function censusCheck(files, readFile) {
  const stale = Object.keys(files)
    .sort(byString)
    .filter((rel) => readFile(rel) !== files[rel])
  return { stale, exitCode: stale.length === 0 ? 0 : 1 }
}

const pct = (r) => `${(r * 100).toFixed(2)} %`
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ")

/** The human-readable report (Markdown), rendered from the document alone. */
export function renderGeneralityReport(census) {
  const out = []
  const s = census.summary
  out.push("# Generality census (TSL-C3)")
  out.push("")
  out.push(`> Generated by \`node scripts/tsl-census.mjs --corpus generality\` (${census.censusVersion}); do not edit. Data: [census.json](census.json). Checked by \`--check\`.`)
  out.push("")
  out.push(`**TSL-C3 extraction rate: ${pct(s.extractionRate)}** (${s.extracted} extracted / ${s.declarations} declaration outcomes across ${s.measured} of ${s.libraries} libraries). Translation of extracted values: ${s.values.emitted}/${s.values.extracted} emitted (${pct(s.valueTranslationRate)}), ${s.values.refused} refused by the translator; types: ${s.types.emitted}/${s.types.typeOnly} emitted.`)
  out.push("")
  out.push("## Per library")
  out.push("")
  out.push("| Library | Declarations | Extracted | Type-only | Re-export | Refused | TSL-C3 | Values translated | Types translated |")
  out.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
  for (const l of census.libraries) {
    if (l.problem !== null) {
      out.push(`| ${cell(l.name)} | project refused: ${cell(l.problem)} | | | | | | | |`)
      continue
    }
    const t = l.translation
    out.push(`| ${cell(l.name)} | ${l.declarations} | ${l.extracted} | ${l.typeOnly} | ${l.reexport} | ${l.refused} | ${pct(l.extractionRate)} | ${t === null ? "—" : `${t.values.emitted}/${t.values.extracted} (${t.values.refused} refused)`} | ${t === null ? "—" : `${t.types.emitted}/${t.types.typeOnly}`} |`)
  }
  out.push("")
  out.push("## Refusal codes (declarations refused per code)")
  out.push("")
  const names = census.libraries.map((l) => l.name)
  out.push(`| Code | Declarations | ${names.map(cell).join(" | ")} |`)
  out.push(`|---|---:|${names.map(() => "---:").join("|")}|`)
  for (const c of s.codeRanking) out.push(`| ${c.code} | ${c.declarations} | ${names.map((nm) => c.libraries[nm] ?? 0).join(" | ")} |`)
  out.push("")
  out.push("## Construct gaps")
  out.push("")
  out.push(`Rule: ${census.constructRule}. Declarations are counted once per group (a declaration with several refusals counts in each of its groups).`)
  out.push("")
  const table = (rows, ranked) => {
    if (rows.length === 0) {
      out.push("None.")
      out.push("")
      return
    }
    out.push(`| ${ranked ? "Rank | " : ""}Stage | Code | Construct | Declarations | Diagnostics | Libraries | ${names.map(cell).join(" | ")} |`)
    out.push(`|${ranked ? "---:|" : ""}---|---|---|---:|---:|---:|${names.map(() => "---:").join("|")}|`)
    for (const g of rows) out.push(`| ${ranked ? `${g.rank} | ` : ""}${g.stage} | ${g.code} | ${cell(g.construct)}${g.projectNames === undefined ? "" : ` (names ${g.projectNames.map((n) => `\`${n}\``).join(", ")})`} | ${g.declarations} | ${g.diagnostics} | ${Object.keys(g.libraries).length} | ${names.map((nm) => g.libraries[nm] ?? 0).join(" | ")} |`)
    out.push("")
  }
  out.push("### Construct-shaped (task candidates, ranked)")
  out.push("")
  table(census.gaps.filter((g) => g.class === "construct"), true)
  out.push("### Idiom-shaped (the key names the program's own declarations; not a task, ADR-EL-001)")
  out.push("")
  table(census.gaps.filter((g) => g.class === "idiom"), false)
  out.push("### Consequences (another declaration's refusal)")
  out.push("")
  table(census.gaps.filter((g) => g.class === "consequence"), false)
  return out.join("\n") + "\n"
}
