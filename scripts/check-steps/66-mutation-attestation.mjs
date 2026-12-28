// The mutation attestations (T-P2-96, D-15 decisions 5 and 6): reads the latest attestation of each package from the
// orphan branch `mutation-ledger` (`git show mutation-ledger:<path>`, by commit and input hash), re-runs the verifier
// of scripts/mutation-ledger.mjs on its stored evidence (never trusting the manifest's verdict), and reports it as
// "≥ 80 attested at <sha> (<date>)" or why not. Nothing is written: not to `main`, not to the ledger.
//
// Enforcement is T-P2-108, so a refused or red attestation, or a package with no attestation, is reported and does not
// fail the step; without a ledger branch the step reports "no attestation" and passes. The step fails only when the
// ledger itself is broken: a manifest or blob that is missing, unparsable, or does not hash to what the manifest says.
import { PACKAGES, formatScore } from "../../stryker.config.gate.mjs"
import { LEDGER_BRANCH, latestAttestations, readAttestation } from "../mutation-ledger.mjs"

export const title = "mutation attestations (mutation-ledger, D-15)"
export const lane = "beside-builds"

/** One report line for a package's latest attestation. */
export function attestationLine(pkg, { manifest, result, integrity }) {
  if (integrity.length > 0) return `mutation attestation: ${pkg}: the ledger entry is broken: ${integrity.join("; ")}`
  const at = `${manifest.commit.slice(0, 12)} (${manifest.date})`
  if (result.verdict === "refused") return `mutation attestation: ${pkg}: refused at ${at}: ${result.failures.join(" | ")}`
  const { counts } = result.score
  const claim = result.verdict === "green" ? `>= 80 attested at ${at}` : `red (below 80) at ${at}`
  const disagreement = manifest.verdict !== result.verdict ? `; the manifest says ${manifest.verdict}` : ""
  return `mutation attestation: ${pkg}: ${claim}, strict full-denominator ${formatScore(result.score.strict)} % (${counts.detected}/${counts.total}), input hash ${manifest.inputHash.slice(0, 12)}${disagreement}`
}

/** The step. `root` is the repository (tests pass a throwaway one); `log` and `error` print. */
export function run({ root = process.cwd(), log = console.log, error = console.error, verifyOptions = {} } = {}) {
  const latest = latestAttestations(root)
  if (latest.size === 0) {
    log(`mutation attestation: no attestation (no ${LEDGER_BRANCH} branch, or it holds none); enforcement is T-P2-108`)
    return 0
  }
  let status = 0
  for (const pkg of [...new Set([...PACKAGES, ...latest.keys()])]) {
    const entry = latest.get(pkg)
    if (entry === undefined) {
      log(`mutation attestation: ${pkg}: no attestation`)
      continue
    }
    const attestation = readAttestation(root, entry.dir, verifyOptions)
    const line = attestationLine(pkg, attestation)
    if (attestation.integrity.length > 0) {
      error(line)
      status = 1
    } else log(line)
  }
  return status
}
