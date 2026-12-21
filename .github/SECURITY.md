# Security policy

## Reporting a vulnerability

Please do not report security problems in public issues.

Use GitHub's private vulnerability reporting instead: open the
[Security tab](https://github.com/leaderiop/tslean/security) of this
repository and choose **Report a vulnerability**. Only the maintainers can
see the report.

Include what you found, how to reproduce it, and what an attacker could do
with it.

## What counts

ts-lean is a verification tool, so a security problem is anything that
makes it report something false. For example:

- a theorem reported PROVEN when the kernel never checked it, or when it
  depends on an axiom, `sorry` or code outside the audit;
- a translation that is silently wrong in a way the differential testing
  cannot see;
- running `ts-lean` on an untrusted project executing that project's code,
  or writing outside the folders the command names.

Bugs in the translation that drt or the SMT analyzer can report are ordinary
bugs: please open an issue for those.

## Supported versions

ts-lean has no releases yet. Fixes go to the `main` branch.
