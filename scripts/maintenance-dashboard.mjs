/**
 * DP-M13 — proof-maintenance dashboard (KPI-res-03, PSP-style Humphrey
 * measurement): reconstructs the per-commit proof ledger from git history.
 *
 * For every commit: theorems declared per proof file (the maintenance unit),
 * the delta against the parent, and contract-record (CCR) additions — the
 * breakage/restoration log the Document History narrates, measured.
 *
 * Deterministic per HEAD: a pure function of git history. ALCOA+
 * contemporaneous: every run re-derives from the VCS, never from notes.
 *
 * Usage: node scripts/maintenance-dashboard.mjs
 */
import { execSync } from "node:child_process"
import fs from "node:fs"
import { OLD, RECORDS, registerText } from "./lib/spec-changes.mjs"

const git = (args) => execSync(`git ${args}`, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] })

const log = git('log --reverse --date=short --format="%h|%ad|%s"')
  .trim()
  .split("\n")
  .map((l) => {
    const [hash, date, ...rest] = l.split("|")
    return { hash, date, subject: rest.join("|") }
  })

const CCR = /CCR-EL-\d+/g
const rows = []
let prevTheorems = 0
let prevCcrs = new Set()

for (const c of log) {
  let theorems = 0
  let files = 0
  try {
    const proofFiles = git(`ls-tree -r --name-only ${c.hash} proof/Proof`)
      .trim()
      .split("\n")
      .filter((f) => f.endsWith(".lean") && f !== "")
    files = proofFiles.length
    for (const f of proofFiles) {
      try {
        const text = git(`show ${c.hash}:"${f}"`)
        theorems += (text.match(/^\s*theorem \w+/gm) ?? []).length
      } catch { /* file vanished in that commit's tree */ }
    }
  } catch { /* no proof/ directory yet */ }

  let ccrSet = prevCcrs
  try {
    const names = git(`ls-tree -r --name-only ${c.hash} -- ${RECORDS}`).split("\n").filter(Boolean)
    const register = registerText((file) => (file === OLD && !names.includes(OLD) ? null : git(`show ${c.hash}:"${file}"`)), names)
    ccrSet = new Set(register.match(CCR) ?? [])
  } catch { /* README not yet present */ }
  const ccrsAdded = [...ccrSet].filter((id) => !prevCcrs.has(id))

  rows.push({
    hash: c.hash,
    date: c.date,
    subject: c.subject,
    theorems,
    delta: theorems - prevTheorems,
    proofFiles: files,
    ccrsAdded,
  })
  prevTheorems = theorems
  prevCcrs = ccrSet
}

const totals = {
  commits: rows.length,
  theorems: prevTheorems,
  proofFiles: rows.at(-1)?.proofFiles ?? 0,
  ccrEvents: rows.reduce((n, r) => n + r.ccrsAdded.length, 0),
  breakageEvents: rows.filter((r) => r.delta < 0),
  meanDeltaPerCommit: Number((rows.reduce((n, r) => n + Math.max(r.delta, 0), 0) / rows.length).toFixed(2)),
}

const out = { generatedAt: new Date().toISOString(), totals, commits: rows }
fs.mkdirSync(".reports/data", { recursive: true })
fs.writeFileSync(".reports/data/maintenance.json", JSON.stringify(out, null, 2) + "\n")

console.log(`maintenance-dashboard: ${totals.theorems} theorems over ${totals.commits} commits`)
console.log(`  proof files: ${totals.proofFiles} · CCR events: ${totals.ccrEvents}`)
console.log(`  breakage events (theorem count fell): ${totals.breakageEvents.length}`)
for (const b of totals.breakageEvents) {
  console.log(`    ${b.hash} ${b.date} ${b.delta} — ${b.subject.slice(0, 80)}`)
}
