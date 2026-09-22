# 073 — Byron Cook

**Cluster:** C9 — Automated reasoning & semantics-derived tooling
**Roster role:** temporal properties & verification at scale
**PRD anchors:** §34 obligations, §41 CI

## Why this engineer
Cook drove temporal-property verification into industrial practice (Terminator at Microsoft, automated reasoning at AWS). His scaling lessons — which properties to target, how to keep proof times CI-compatible — map directly onto obligation triage and the PRD's 'no CI bottleneck' requirement.

## References for Effect Lean
**Key works**
- [Terminator: Beyond Safety](https://link.springer.com/chapter/10.1007/11817963_37) — CAV 2006 (Cook, Podelski, Rybalchenko), LNCS 4144, 2006. CEGAR-style termination proofs via disjunctively well-founded ranking relations synthesized against counterexamples — template for automating a class of obligations Lean tactic batteries alone won't close.
- [Proving Program Termination](https://cacm.acm.org/research/proving-program-termination/) — Communications of the ACM 54(5), 2011. Accessible summary of the Terminator method and its industrial deployment; the reference to hand teammates explaining what 'automated obligation closure' can realistically achieve.
- **Ramsey vs. Lexicographic Ordering Termination Analyses** — VMCAI 2007 (Cook, See, Zuleger), 2007. Refines ranking-function synthesis choices (lexicographic vs. Ramsey-based) — practical guidance if Effect Lean needs a dedicated termination-obligation tactic.
- [AWS Automated Reasoning Group (industry lineage)](https://aws.amazon.com/blogs/security/automated-reasoning-aws-iam-access-analyzer/) — industry. Cook leads automated reasoning for IAM Access Analyzer, Zelkova, Kani/Prover at AWS — the clearest industrial example of obligations scaled to huge real codebases, informing Effect Lean's engineering priorities.
