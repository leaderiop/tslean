# Contracts — the verified/unverified boundary (DP-M09, §59)

A contract records a boundary the verified model DELEGATES to the outside
world: an external system whose behavior the proofs assume but do not prove.
Library discipline (Butler): versioned, reviewed, small, and consumed —
a contract without a citing proof or fixture is dead weight and gets removed.

## Format

`contract/0`: name, version, reviewed (who/when), boundary statement,
operations (with the gateway-side assumption each carries), the verified-side
property that relies on it, and consumers.

## Rules

1. A contract is REQUIRED for every external system a corpus model abstracts.
2. The citing proof files must reference the contract path + version in their
   header (DoD 16 resolves citations).
3. Version bumps are controlled changes: CCR + re-review by the stakeholder.
4. `el-report/0` externalContracts must resolve to files on disk (DoD 16).
