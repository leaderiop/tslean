---
date: 2026-12-29
task: T-P6-604
---

CCR-EL-604 — T-P6-604 (TSL-S3; EL-COMP-009 §8.3): a runner fault belongs to the function of the call that it comes from, not to the one that ran when it surfaced; where no call is known, no function of the module counts as agreeing. A module with a timer that throws from its top level had one function refuted and every other one reported as TESTED, because the worker sent 64 faults of a module and dropped the rest, and a late fault of one function was blamed on the next. The limits now keep the first fault of each call, and a throw that a Node 22 without its start-up snapshot reports twice is one fault. A worker that is stopped in a call takes the timers of earlier calls with it: the functions whose they can be are not judged, where a function that throws late passed when an endless one was called after it.

## spec/components/009-drt-encoding.md

CCR-EL-604 — T-P6-604: §8.3: whose fault it is; faults of no known call leave the module's other functions not judged; the limits are per call; one throw is one fault; what a stopped worker held.
