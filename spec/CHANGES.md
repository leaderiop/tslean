# Changes of the specification

One row for each record in [changes/](changes/), the newest first, in the order in which they reached `main`. The landing writes this file
(`scripts/spec-changes.mjs --write`); a branch never does. The number is for the eye: nothing cites it, a text names the CCR. A row stays when its
change is taken back, and then names the record that did it.

The history until 1.467, as it was written by hand in each document, is in [changes/before-records.md](changes/before-records.md)
(sha256 `afd9e94097d3209f4219ccf01da4f536bffbb6ca8b6018c0312474b93b04ecf9`).

| Number | Date | Change | Task | Documents | Taken back |
| --- | --- | --- | --- | --- | --- |
| 1.694 | 2027-01-02 | [CCR-EL-867](changes/CCR-EL-867.md) | T-P6-844 | components/007-ownership-tier1, components/008-tsl-diagnostics, components/009-drt-encoding, components/011-effect-adapter, components/013-tsl-report | |
| 1.693 | 2027-01-02 | [CCR-EL-866](changes/CCR-EL-866.md) | T-P6-846 | behaviors/004-tier1-ownership, behaviors/007-p5-library-adapters, components/005-tsir-v0, components/007-ownership-tier1, components/009-drt-encoding, components/013-tsl-report, invariants | |
| 1.692 | 2027-01-01 | [CCR-EL-862](changes/CCR-EL-862.md) | T-P6-862 | components/007-ownership-tier1 | |
| 1.691 | 2027-01-01 | [CCR-EL-853](changes/CCR-EL-853.md) | T-P6-847 | components/005-tsir-v0, components/007-ownership-tier1 | |
| 1.690 | 2027-01-02 | [CCR-EL-870](changes/CCR-EL-870.md) | T-P6-871 | components/009-drt-encoding | |
| 1.689 | 2027-01-02 | [CCR-EL-869](changes/CCR-EL-869.md) | T-P6-868 | components/009-drt-encoding | |
| 1.688 | 2027-01-02 | [CCR-EL-868](changes/CCR-EL-868.md) | T-P6-867 | components/008-tsl-diagnostics, components/009-drt-encoding | |
| 1.687 | 2027-01-01 | [CCR-EL-854](changes/CCR-EL-854.md) | T-P6-848 | components/013-tsl-report | |
| 1.686 | 2027-01-01 | [CCR-EL-859](changes/CCR-EL-859.md) | T-P6-859 | components/011-effect-adapter | |
| 1.685 | 2027-01-01 | [CCR-EL-860](changes/CCR-EL-860.md) | T-P6-860 | components/008-tsl-diagnostics | |
| 1.684 | 2027-01-01 | [CCR-EL-855](changes/CCR-EL-855.md) | T-P6-852 | components/006-jsnum-semantics, components/007-ownership-tier1, behaviors/004-tier1-ownership, components/005-tsir-v0 | |
| 1.683 | 2027-01-01 | [CCR-EL-851](changes/CCR-EL-851.md) | T-P6-843 | components/007-ownership-tier1, components/008-tsl-diagnostics, components/009-drt-encoding, components/013-tsl-report | |
| 1.682 | 2027-01-01 | [CCR-EL-499](changes/CCR-EL-499.md) | T-P6-474 | components/013-tsl-report | |
| 1.681 | 2027-01-01 | [CCR-EL-848](changes/CCR-EL-848.md) | T-P6-839 | components/007-ownership-tier1, components/009-drt-encoding, components/013-tsl-report | |
| 1.680 | 2027-01-01 | [CCR-EL-844](changes/CCR-EL-844.md) | T-P6-831 | components/009-drt-encoding, behaviors/006-p4-drt | |
| 1.679 | 2027-01-01 | [CCR-EL-850](changes/CCR-EL-850.md) | T-P6-842 | components/005-tsir-v0, components/008-tsl-diagnostics | |
| 1.678 | 2027-01-01 | [CCR-EL-847](changes/CCR-EL-847.md) | T-P6-835 | components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.677 | 2027-01-01 | [CCR-EL-845](changes/CCR-EL-845.md) | T-P6-826 | components/008-tsl-diagnostics | |
| 1.676 | 2027-01-01 | [CCR-EL-840](changes/CCR-EL-840.md) | T-P6-827 | components/011-effect-adapter, behaviors/007-p5-library-adapters, invariants | |
| 1.675 | 2027-01-01 | [CCR-EL-833](changes/CCR-EL-833.md) | T-P6-450 | components/008-tsl-diagnostics, components/016-construct-coverage | |
| 1.674 | 2027-01-01 | [CCR-EL-846](changes/CCR-EL-846.md) | T-P6-816 | components/013-tsl-report | |
| 1.673 | 2027-01-01 | [CCR-EL-843](changes/CCR-EL-843.md) | T-P6-830 | components/008-tsl-diagnostics, components/006-jsnum-semantics | |
| 1.672 | 2027-01-01 | [CCR-EL-838](changes/CCR-EL-838.md) | T-P6-821 | components/008-tsl-diagnostics | |
| 1.671 | 2027-01-01 | [CCR-EL-837](changes/CCR-EL-837.md) | T-P6-825 | components/011-effect-adapter, components/009-discriminated-unions, components/008-tsl-diagnostics | |
| 1.670 | 2027-01-01 | [CCR-EL-842](changes/CCR-EL-842.md) | T-P6-821 | components/008-tsl-diagnostics | |
| 1.669 | 2027-01-01 | [CCR-EL-839](changes/CCR-EL-839.md) | T-P6-821 | components/008-tsl-diagnostics | |
| 1.668 | 2027-01-01 | [CCR-EL-835](changes/CCR-EL-835.md) | T-P6-820 | components/008-tsl-diagnostics | |
| 1.667 | 2027-01-01 | [CCR-EL-828](changes/CCR-EL-828.md) | T-P6-575 | components/013-tsl-report | |
| 1.666 | 2027-01-01 | [CCR-EL-836](changes/CCR-EL-836.md) | T-P6-819 | components/011-effect-adapter, components/001-effect-adapter-matrix | |
| 1.665 | 2027-01-01 | [CCR-EL-834](changes/CCR-EL-834.md) | T-P6-821 | components/008-tsl-diagnostics | |
| 1.664 | 2027-01-01 | [CCR-EL-831](changes/CCR-EL-831.md) | T-P6-818 | components/015-jscollections-semantics, components/008-tsl-diagnostics | |
| 1.663 | 2027-01-01 | [CCR-EL-830](changes/CCR-EL-830.md) | T-P6-814 | components/015-jscollections-semantics | |
| 1.662 | 2027-01-01 | [CCR-EL-832](changes/CCR-EL-832.md) | T-P6-813 | components/007-ownership-tier1 | |
| 1.661 | 2027-01-01 | [CCR-EL-823](changes/CCR-EL-823.md) | T-P6-673 | components/005-tsir-v0, components/008-tsl-diagnostics | |
| 1.660 | 2027-01-01 | [CCR-EL-815](changes/CCR-EL-815.md) | T-P6-805 | components/011-effect-adapter, components/001-effect-adapter-matrix | |
| 1.659 | 2027-01-01 | [CCR-EL-817](changes/CCR-EL-817.md) | T-P6-236 | components/008-tsl-diagnostics | |
| 1.658 | 2027-01-01 | [CCR-EL-816](changes/CCR-EL-816.md) | T-P6-230 | components/008-tsl-diagnostics | |
| 1.657 | 2027-01-01 | [CCR-EL-827](changes/CCR-EL-827.md) | T-P6-502 | process/definitions-of-done | |
| 1.656 | 2027-01-01 | [CCR-EL-825](changes/CCR-EL-825.md) | T-P6-487 | components/008-tsl-diagnostics | |
| 1.655 | 2027-01-01 | [CCR-EL-824](changes/CCR-EL-824.md) | T-P6-342 | components/005-tsir-v0, components/007-ownership-tier1, components/011-effect-adapter | |
| 1.654 | 2027-01-01 | [CCR-EL-822](changes/CCR-EL-822.md) | T-P6-810 | components/011-effect-adapter | |
| 1.653 | 2027-01-01 | [CCR-EL-821](changes/CCR-EL-821.md) | T-P6-809 | components/011-effect-adapter | |
| 1.652 | 2027-01-01 | [CCR-EL-829](changes/CCR-EL-829.md) | T-P6-812 | components/007-ownership-tier1 | |
| 1.651 | 2027-01-01 | [CCR-EL-826](changes/CCR-EL-826.md) | T-P6-811 | components/007-ownership-tier1 | |
| 1.650 | 2027-01-01 | [CCR-EL-814](changes/CCR-EL-814.md) | T-P6-804 | components/001-effect-adapter-matrix, components/005-tsir-v0, components/011-effect-adapter, components/013-tsl-report, behaviors/007-p5-library-adapters | |
| 1.649 | 2027-01-01 | [CCR-EL-808](changes/CCR-EL-808.md) | T-P6-511 | components/007-ownership-tier1 | |
| 1.648 | 2027-01-01 | [CCR-EL-818](changes/CCR-EL-818.md) | T-P6-806 | components/011-effect-adapter | |
| 1.647 | 2027-01-01 | [CCR-EL-820](changes/CCR-EL-820.md) | T-P6-807 | components/011-effect-adapter, behaviors/007-p5-library-adapters, invariants | |
| 1.646 | 2027-01-01 | [CCR-EL-810](changes/CCR-EL-810.md) | T-P6-802 | components/011-effect-adapter | |
| 1.645 | 2027-01-01 | [CCR-EL-819](changes/CCR-EL-819.md) | T-P6-803 | behaviors/007-p5-library-adapters, invariants, traceability | |
| 1.644 | 2027-01-01 | [CCR-EL-813](changes/CCR-EL-813.md) | T-P6-803 | components/013-tsl-report, behaviors/007-p5-library-adapters, invariants, traceability | |
| 1.643 | 2027-01-01 | [CCR-EL-811](changes/CCR-EL-811.md) | T-P6-269 | components/008-tsl-diagnostics | |
| 1.642 | 2026-12-31 | [CCR-EL-792](changes/CCR-EL-792.md) | T-P6-330 | components/008-tsl-diagnostics | |
| 1.641 | 2027-01-01 | [CCR-EL-807](changes/CCR-EL-807.md) | T-P6-339 | components/007-ownership-tier1, components/011-effect-adapter | |
| 1.640 | 2027-01-01 | [CCR-EL-812](changes/CCR-EL-812.md) | T-P6-793 | behaviors/007-p5-library-adapters, invariants, traceability | |
| 1.639 | 2027-01-01 | [CCR-EL-798](changes/CCR-EL-798.md) | T-P6-793 | components/013-tsl-report, behaviors/007-p5-library-adapters, invariants, traceability | |
| 1.638 | 2027-01-01 | [CCR-EL-802](changes/CCR-EL-802.md) | T-P6-796 | components/007-ownership-tier1 | |
| 1.637 | 2027-01-01 | [CCR-EL-809](changes/CCR-EL-809.md) | T-P6-801 | components/011-effect-adapter | |
| 1.636 | 2027-01-01 | [CCR-EL-804](changes/CCR-EL-804.md) | T-P6-261 | components/014-jsarray-semantics | |
| 1.635 | 2026-12-31 | [CCR-EL-788](changes/CCR-EL-788.md) | T-P6-325 | components/008-tsl-diagnostics, components/013-tsl-report, components/016-construct-coverage | |
| 1.634 | 2027-01-01 | [CCR-EL-806](changes/CCR-EL-806.md) | T-P6-288 | components/011-effect-adapter, components/009-discriminated-unions | |
| 1.633 | 2027-01-01 | [CCR-EL-803](changes/CCR-EL-803.md) | T-P6-249 | components/005-tsir-v0, components/011-effect-adapter | |
| 1.632 | 2026-12-31 | [CCR-EL-800](changes/CCR-EL-800.md) | T-P6-347 | components/007-ownership-tier1 | |
| 1.631 | 2026-12-31 | [CCR-EL-799](changes/CCR-EL-799.md) | T-P6-346 | components/005-tsir-v0, components/016-construct-coverage, process/definitions-of-done | |
| 1.630 | 2026-12-31 | [CCR-EL-780](changes/CCR-EL-780.md) | T-P6-312 | components/007-ownership-tier1, components/013-tsl-report | |
| 1.629 | 2027-01-01 | [CCR-EL-805](changes/CCR-EL-805.md) | T-P6-355 | components/007-ownership-tier1, components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.628 | 2026-12-31 | [CCR-EL-795](changes/CCR-EL-795.md) | T-P6-792 | components/008-tsl-diagnostics, components/015-jscollections-semantics | |
| 1.627 | 2026-12-31 | [CCR-EL-801](changes/CCR-EL-801.md) | T-P6-356 | components/007-ownership-tier1, components/012-jsstring-semantics | |
| 1.626 | 2026-12-31 | [CCR-EL-797](changes/CCR-EL-797.md) | T-P6-596 | components/013-tsl-report | |
| 1.625 | 2026-12-31 | [CCR-EL-785](changes/CCR-EL-785.md) | T-P6-782 | components/010-smt-analyzer | |
| 1.624 | 2026-12-31 | [CCR-EL-796](changes/CCR-EL-796.md) | T-P6-338 | components/008-tsl-diagnostics | |
| 1.623 | 2026-12-31 | [CCR-EL-793](changes/CCR-EL-793.md) | T-P6-790 | components/005-tsir-v0, components/016-construct-coverage | |
| 1.622 | 2026-12-31 | [CCR-EL-791](changes/CCR-EL-791.md) | T-P6-786 | components/007-ownership-tier1, components/015-jscollections-semantics, components/016-construct-coverage | |
| 1.621 | 2026-12-31 | [CCR-EL-789](changes/CCR-EL-789.md) | T-P6-327 | components/008-tsl-diagnostics | |
| 1.620 | 2026-12-31 | [CCR-EL-794](changes/CCR-EL-794.md) | T-P6-343 | components/011-effect-adapter | |
| 1.619 | 2026-12-31 | [CCR-EL-790](changes/CCR-EL-790.md) | T-P6-323 | components/008-tsl-diagnostics, components/016-construct-coverage | |
| 1.618 | 2026-12-31 | [CCR-EL-786](changes/CCR-EL-786.md) | T-P6-265 | components/008-tsl-diagnostics | |
| 1.617 | 2026-12-31 | [CCR-EL-787](changes/CCR-EL-787.md) | T-P6-328 | components/006-jsnum-semantics, components/015-jscollections-semantics, components/013-tsl-report | |
| 1.616 | 2026-12-31 | [CCR-EL-784](changes/CCR-EL-784.md) | T-P6-320 | components/013-tsl-report, components/005-tsir-v0 | |
| 1.615 | 2026-12-31 | [CCR-EL-766](changes/CCR-EL-766.md) | T-P6-766 | components/005-tsir-v0, components/008-tsl-diagnostics, components/009-discriminated-unions, components/016-construct-coverage | |
| 1.614 | 2026-12-31 | [CCR-EL-783](changes/CCR-EL-783.md) | T-P6-780 | behaviors/006-p4-drt, components/009-drt-encoding | |
| 1.613 | 2026-12-31 | [CCR-EL-782](changes/CCR-EL-782.md) | T-P6-630 | process/definitions-of-done | |
| 1.612 | 2026-12-31 | [CCR-EL-778](changes/CCR-EL-778.md) | T-P6-637 | components/010-smt-analyzer | |
| 1.611 | 2026-12-31 | [CCR-EL-781](changes/CCR-EL-781.md) | T-P6-778 | components/007-ownership-tier1 | |
| 1.610 | 2026-12-31 | [CCR-EL-776](changes/CCR-EL-776.md) | T-P6-631 | components/016-construct-coverage | |
| 1.609 | 2026-12-31 | [CCR-EL-716](changes/CCR-EL-716.md) | T-P6-716 | components/013-tsl-report | |
| 1.608 | 2026-12-31 | [CCR-EL-775](changes/CCR-EL-775.md) | T-P6-318 | components/013-tsl-report | |
| 1.607 | 2026-12-31 | [CCR-EL-772](changes/CCR-EL-772.md) | T-P6-772 | components/008-tsl-diagnostics | |
| 1.606 | 2026-12-31 | [CCR-EL-770](changes/CCR-EL-770.md) | T-P6-770 | components/008-tsl-diagnostics | |
| 1.605 | 2026-12-31 | [CCR-EL-741](changes/CCR-EL-741.md) | T-P6-757 | components/013-tsl-report | |
| 1.604 | 2026-12-30 | [CCR-EL-689](changes/CCR-EL-689.md) | T-P6-514 | components/007-ownership-tier1, components/013-tsl-report, behaviors/004-tier1-ownership, invariants | |
| 1.603 | 2026-12-31 | [CCR-EL-648](changes/CCR-EL-648.md) | T-P6-659 | components/005-tsir-v0, components/009-drt-encoding | |
| 1.602 | 2026-12-31 | [CCR-EL-762](changes/CCR-EL-762.md) | T-P6-762 | components/008-tsl-diagnostics | |
| 1.601 | 2026-12-31 | [CCR-EL-765](changes/CCR-EL-765.md) | T-P6-267 | components/011-effect-adapter | |
| 1.600 | 2026-12-31 | [CCR-EL-764](changes/CCR-EL-764.md) | T-P6-764 | components/013-tsl-report, components/014-jsarray-semantics | |
| 1.599 | 2026-12-31 | [CCR-EL-627](changes/CCR-EL-627.md) | T-P6-627 | components/009-drt-encoding | |
| 1.598 | 2026-12-28 | [CCR-EL-501](changes/CCR-EL-501.md) | T-P6-456 | .harness/04-behavior-testing/README, .harness/20-appendices/templates | |
| 1.597 | 2026-12-31 | [CCR-EL-740](changes/CCR-EL-740.md) | T-P6-753 | process/definitions-of-done | |
| 1.596 | 2026-12-30 | [CCR-EL-683](changes/CCR-EL-683.md) | T-P6-683 | components/006-jsnum-semantics, components/009-drt-encoding, components/010-smt-analyzer, components/013-tsl-report, components/011-effect-adapter, components/014-jsarray-semantics, components/015-jscollections-semantics, decisions/007-jsresult-carrier, decisions/008-jsnum-checked-safe-integers, decisions/019-binary64-numbers, behaviors/001-tslean-foundation | |
| 1.595 | 2026-12-30 | [CCR-EL-739](changes/CCR-EL-739.md) | T-P6-739 | components/008-tsl-diagnostics | |
| 1.594 | 2026-12-30 | [CCR-EL-685](changes/CCR-EL-685.md) | T-P6-685 | components/008-tsl-diagnostics | |
| 1.593 | 2026-12-30 | [CCR-EL-733](changes/CCR-EL-733.md) | T-P6-742 | components/007-ownership-tier1 | |
| 1.592 | 2026-12-30 | [CCR-EL-732](changes/CCR-EL-732.md) | T-P6-732 | components/008-tsl-diagnostics | |
| 1.591 | 2026-12-30 | [CCR-EL-721](changes/CCR-EL-721.md) | T-P6-721 | components/008-tsl-diagnostics | |
| 1.590 | 2026-12-30 | [CCR-EL-687](changes/CCR-EL-687.md) | T-P6-687 | components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.589 | 2026-12-30 | [CCR-EL-694](changes/CCR-EL-694.md) | T-P6-696 | components/009-drt-encoding | |
| 1.588 | 2026-12-30 | [CCR-EL-692](changes/CCR-EL-692.md) | T-P6-354 | components/009-drt-encoding | |
| 1.587 | 2026-12-30 | [CCR-EL-680](changes/CCR-EL-680.md) | T-P6-680 | components/006-jsnum-semantics, components/009-drt-encoding, components/013-tsl-report, decisions/019-binary64-numbers | |
| 1.586 | 2026-12-30 | [CCR-EL-690](changes/CCR-EL-690.md) | T-P6-697 | components/008-tsl-diagnostics, components/010-smt-analyzer, components/013-tsl-report | |
| 1.585 | 2026-12-30 | [CCR-EL-693](changes/CCR-EL-693.md) | T-P6-713 | process/definitions-of-done | |
| 1.584 | 2026-12-30 | [CCR-EL-682](changes/CCR-EL-682.md) | T-P6-682 | components/008-tsl-diagnostics | |
| 1.583 | 2026-12-30 | [CCR-EL-679](changes/CCR-EL-679.md) | T-P6-679 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.582 | 2026-12-30 | [CCR-EL-649](changes/CCR-EL-649.md) | T-P6-311 | components/013-tsl-report | |
| 1.581 | 2026-12-30 | [CCR-EL-688](changes/CCR-EL-688.md) | T-P6-336 | components/005-tsir-v0 | |
| 1.580 | 2026-12-30 | [CCR-EL-672](changes/CCR-EL-672.md) | T-P6-672 | components/005-tsir-v0, components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.579 | 2026-12-30 | [CCR-EL-663](changes/CCR-EL-663.md) | T-P6-663 | components/007-ownership-tier1 | |
| 1.578 | 2026-12-28 | [CCR-EL-437](changes/CCR-EL-437.md) | T-P6-371 | behaviors/007-p5-library-adapters, invariants, traceability | |
| 1.577 | 2026-12-28 | [CCR-EL-484](changes/CCR-EL-484.md) | T-P6-458 | components/009-discriminated-unions, components/013-tsl-report | |
| 1.576 | 2026-12-30 | [CCR-EL-681](changes/CCR-EL-681.md) | T-P6-681 | components/010-smt-analyzer, components/008-tsl-diagnostics, components/007-ownership-tier1 | |
| 1.575 | 2026-12-30 | [CCR-EL-513](changes/CCR-EL-513.md) | T-P6-521 | components/005-tsir-v0, components/007-ownership-tier1, components/013-tsl-report | |
| 1.574 | 2026-12-30 | [CCR-EL-667](changes/CCR-EL-667.md) | T-P6-678 | components/010-smt-analyzer, components/009-drt-encoding | |
| 1.573 | 2026-12-29 | [CCR-EL-554](changes/CCR-EL-554.md) | T-P6-554 | components/007-ownership-tier1, components/013-tsl-report, components/005-tsir-v0, subset/002-supported-subset-v1 | |
| 1.572 | 2026-12-29 | [CCR-EL-640](changes/CCR-EL-640.md) | T-P6-640 | components/007-ownership-tier1, components/013-tsl-report, components/008-tsl-diagnostics, components/005-tsir-v0 | |
| 1.571 | 2026-12-30 | [CCR-EL-650](changes/CCR-EL-650.md) | T-P6-648 | components/010-smt-analyzer | |
| 1.570 | 2026-12-30 | [CCR-EL-666](changes/CCR-EL-666.md) | T-P6-644 | components/009-drt-encoding, components/011-effect-adapter | |
| 1.569 | 2026-12-30 | [CCR-EL-626](changes/CCR-EL-626.md) | T-P6-626 | components/005-tsir-v0, components/009-drt-encoding | |
| 1.568 | 2026-12-30 | [CCR-EL-665](changes/CCR-EL-665.md) | T-P6-665 | components/005-tsir-v0 | |
| 1.567 | 2026-12-29 | [CCR-EL-644](changes/CCR-EL-644.md) | T-P6-647 | components/010-smt-analyzer | |
| 1.566 | 2026-12-29 | [CCR-EL-646](changes/CCR-EL-646.md) | T-P6-653 | components/007-ownership-tier1 | |
| 1.565 | 2026-12-29 | [CCR-EL-645](changes/CCR-EL-645.md) | T-P6-646 | components/007-ownership-tier1 | |
| 1.564 | 2026-12-29 | [CCR-EL-574](changes/CCR-EL-574.md) | T-P6-574 | components/005-tsir-v0, components/007-ownership-tier1, components/013-tsl-report | |
| 1.563 | 2026-12-29 | [CCR-EL-632](changes/CCR-EL-632.md) | T-P6-287 | components/016-construct-coverage | |
| 1.562 | 2026-12-29 | [CCR-EL-631](changes/CCR-EL-631.md) | T-P6-283 | components/005-tsir-v0 | |
| 1.561 | 2026-12-29 | [CCR-EL-628](changes/CCR-EL-628.md) | T-P6-329 | components/016-construct-coverage, components/006-jsnum-semantics, components/007-ownership-tier1, components/012-jsstring-semantics, decisions/010-loop-lowering, process/definitions-of-done | |
| 1.560 | 2026-12-29 | [CCR-EL-636](changes/CCR-EL-636.md) | T-P6-632 | components/007-ownership-tier1, components/008-tsl-diagnostics, components/009-drt-encoding | |
| 1.559 | 2026-12-29 | [CCR-EL-633](changes/CCR-EL-633.md) | T-P6-314 | components/009-drt-encoding, process/definitions-of-done | |
| 1.558 | 2026-12-29 | [CCR-EL-643](changes/CCR-EL-643.md) | T-P6-256 | components/008-tsl-diagnostics | |
| 1.557 | 2026-12-29 | [CCR-EL-647](changes/CCR-EL-647.md) | T-P6-657 | components/009-drt-encoding | |
| 1.556 | 2026-12-29 | [CCR-EL-609](changes/CCR-EL-609.md) | T-P6-609 | components/005-tsir-v0, components/007-ownership-tier1, components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.555 | 2026-12-29 | [CCR-EL-637](changes/CCR-EL-637.md) | T-P6-636 | components/013-tsl-report, components/010-smt-analyzer | |
| 1.554 | 2026-12-29 | [CCR-EL-635](changes/CCR-EL-635.md) | T-P6-635 | components/013-tsl-report, components/004-source-maps, behaviors/003-claim-levels | |
| 1.553 | 2026-12-29 | [CCR-EL-642](changes/CCR-EL-642.md) | T-P6-639 | components/010-smt-analyzer | |
| 1.552 | 2026-12-29 | [CCR-EL-641](changes/CCR-EL-641.md) | T-P6-643 | components/005-tsir-v0, components/009-drt-encoding, components/010-smt-analyzer | |
| 1.551 | 2026-12-29 | [CCR-EL-634](changes/CCR-EL-634.md) | T-P6-628 | components/010-smt-analyzer | |
| 1.550 | 2026-12-29 | [CCR-EL-610](changes/CCR-EL-610.md) | T-P6-610 | components/009-drt-encoding, behaviors/006-p4-drt, behaviors/007-p5-library-adapters, decisions/014-differential-random-testing-gate | |
| 1.549 | 2026-12-29 | [CCR-EL-630](changes/CCR-EL-630.md) | T-P6-571 | components/005-tsir-v0 | |
| 1.548 | 2026-12-29 | [CCR-EL-629](changes/CCR-EL-629.md) | T-P6-615 | components/013-tsl-report | |
| 1.547 | 2026-12-29 | [CCR-EL-614](changes/CCR-EL-614.md) | T-P6-614 | components/013-tsl-report | |
| 1.546 | 2026-12-29 | [CCR-EL-616](changes/CCR-EL-616.md) | T-P6-616 | components/009-drt-encoding | |
| 1.545 | 2026-12-28 | [CCR-EL-548](changes/CCR-EL-548.md) | T-P6-533 | components/005-tsir-v0, components/007-ownership-tier1 | |
| 1.544 | 2026-12-28 | [CCR-EL-504](changes/CCR-EL-504.md) | T-P6-490 | components/005-tsir-v0, components/007-ownership-tier1, components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.543 | 2026-12-29 | [CCR-EL-573](changes/CCR-EL-573.md) | T-P6-584 | process/definitions-of-done | |
| 1.542 | 2026-12-29 | [CCR-EL-512](changes/CCR-EL-512.md) | T-P6-517 | components/013-tsl-report | |
| 1.541 | 2026-12-29 | [CCR-EL-566](changes/CCR-EL-566.md) | T-P6-566 | process/definitions-of-done | |
| 1.540 | 2026-12-29 | [CCR-EL-607](changes/CCR-EL-607.md) | T-P6-607 | components/013-tsl-report | |
| 1.539 | 2026-12-29 | [CCR-EL-604](changes/CCR-EL-604.md) | T-P6-604 | components/009-drt-encoding | |
| 1.538 | 2026-12-29 | [CCR-EL-613](changes/CCR-EL-613.md) | T-P6-313 | components/009-drt-encoding, behaviors/006-p4-drt, decisions/014-differential-random-testing-gate | |
| 1.537 | 2026-12-29 | [CCR-EL-593](changes/CCR-EL-593.md) | T-P6-593 | components/013-tsl-report | |
| 1.536 | 2026-12-29 | [CCR-EL-598](changes/CCR-EL-598.md) | T-P6-598 | components/009-drt-encoding, behaviors/006-p4-drt | |
| 1.535 | 2026-12-28 | [CCR-EL-543](changes/CCR-EL-543.md) | T-P6-543 | components/005-tsir-v0, components/008-tsl-diagnostics | |
| 1.534 | 2026-12-29 | [CCR-EL-592](changes/CCR-EL-592.md) | T-P6-592 | components/013-tsl-report | |
| 1.533 | 2026-12-28 | [CCR-EL-547](changes/CCR-EL-547.md) | T-P6-560 | components/005-tsir-v0, components/013-tsl-report | |
| 1.532 | 2026-12-29 | [CCR-EL-588](changes/CCR-EL-588.md) | T-P6-585 | components/005-tsir-v0 | |
| 1.531 | 2026-12-29 | [CCR-EL-612](changes/CCR-EL-612.md) | T-P6-612 | components/013-tsl-report | |
| 1.530 | 2026-12-28 | [CCR-EL-509](changes/CCR-EL-509.md) | T-P6-498 | components/005-tsir-v0 | |
| 1.529 | 2026-12-28 | [CCR-EL-508](changes/CCR-EL-508.md) | T-P6-498 | components/005-tsir-v0, components/013-tsl-report | |
| 1.528 | 2026-12-28 | [CCR-EL-507](changes/CCR-EL-507.md) | T-P6-497 | components/005-tsir-v0 | |
| 1.527 | 2026-12-28 | [CCR-EL-486](changes/CCR-EL-486.md) | T-P6-461 | components/005-tsir-v0 | |
| 1.526 | 2026-12-29 | [CCR-EL-576](changes/CCR-EL-576.md) | T-P6-576 | components/008-tsl-diagnostics, components/009-discriminated-unions | |
| 1.525 | 2026-12-29 | [CCR-EL-587](changes/CCR-EL-587.md) | T-P6-496 | components/009-drt-encoding | |
| 1.524 | 2026-12-28 | [CCR-EL-529](changes/CCR-EL-529.md) | T-P6-529 | components/009-discriminated-unions | |
| 1.523 | 2026-12-28 | [CCR-EL-515](changes/CCR-EL-515.md) | T-P6-504 | components/009-discriminated-unions, components/015-jscollections-semantics | |
| 1.522 | 2026-12-28 | [CCR-EL-571](changes/CCR-EL-571.md) | T-P6-567 | components/013-tsl-report | |
| 1.521 | 2026-12-29 | [CCR-EL-505](changes/CCR-EL-505.md) | T-P6-491 | components/010-smt-analyzer, components/013-tsl-report | |
| 1.520 | 2026-12-28 | [CCR-EL-498](changes/CCR-EL-498.md) | T-P6-472 | components/013-tsl-report | |
| 1.519 | 2026-12-28 | [CCR-EL-541](changes/CCR-EL-541.md) | T-P6-539 | components/005-tsir-v0 | |
| 1.518 | 2026-12-28 | [CCR-EL-553](changes/CCR-EL-553.md) | T-P6-553 | components/008-tsl-diagnostics | |
| 1.517 | 2026-12-28 | [CCR-EL-570](changes/CCR-EL-570.md) | T-P6-570 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.516 | 2026-12-28 | [CCR-EL-563](changes/CCR-EL-563.md) | T-P6-563 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.515 | 2026-12-28 | [CCR-EL-546](changes/CCR-EL-546.md) | T-P6-546 | components/008-tsl-diagnostics, components/013-tsl-report, subset/002-supported-subset-v1 | |
| 1.514 | 2026-12-28 | [CCR-EL-511](changes/CCR-EL-511.md) | T-P6-515 | components/013-tsl-report, process/definitions-of-done | |
| 1.513 | 2026-12-29 | [CCR-EL-572](changes/CCR-EL-572.md) | T-P6-572 | components/009-discriminated-unions | |
| 1.512 | 2026-12-27 | [CCR-EL-465](changes/CCR-EL-465.md) | T-P6-351 | components/008-tsl-diagnostics | |
| 1.511 | 2026-12-27 | [CCR-EL-464](changes/CCR-EL-464.md) | T-P6-350 | components/008-tsl-diagnostics | |
| 1.510 | 2026-12-28 | [CCR-EL-561](changes/CCR-EL-561.md) | T-P6-561 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.509 | 2026-12-28 | [CCR-EL-544](changes/CCR-EL-544.md) | T-P6-544 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.508 | 2026-12-28 | [CCR-EL-545](changes/CCR-EL-545.md) | T-P6-548 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.507 | 2026-12-28 | [CCR-EL-542](changes/CCR-EL-542.md) | T-P6-545 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.506 | 2026-12-28 | [CCR-EL-502](changes/CCR-EL-502.md) | T-P6-473 | components/013-tsl-report | |
| 1.505 | 2026-12-28 | [CCR-EL-540](changes/CCR-EL-540.md) | T-P6-540 | components/009-drt-encoding | |
| 1.504 | 2026-12-28 | [CCR-EL-527](changes/CCR-EL-527.md) | T-P6-527 | components/009-drt-encoding | |
| 1.503 | 2026-12-28 | [CCR-EL-490](changes/CCR-EL-490.md) | T-P6-463 | components/010-smt-analyzer | |
| 1.502 | 2026-12-28 | [CCR-EL-479](changes/CCR-EL-479.md) | T-P6-448 | components/008-tsl-diagnostics, components/009-drt-encoding, components/010-smt-analyzer, components/013-tsl-report | |
| 1.501 | 2026-12-28 | [CCR-EL-514](changes/CCR-EL-514.md) | T-P6-522 | components/005-tsir-v0, components/008-tsl-diagnostics | |
| 1.500 | 2026-12-28 | [CCR-EL-531](changes/CCR-EL-531.md) | T-P6-542 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.499 | 2026-12-28 | [CCR-EL-530](changes/CCR-EL-530.md) | T-P6-541 | components/008-tsl-diagnostics, subset/002-supported-subset-v1 | |
| 1.498 | 2026-12-28 | [CCR-EL-528](changes/CCR-EL-528.md) | T-P6-538 | components/008-tsl-diagnostics, subset/002-supported-subset-v1, decisions/006-type-valid-input-only | |
| 1.497 | 2026-12-28 | [CCR-EL-496](changes/CCR-EL-496.md) | T-P6-469 | components/005-tsir-v0, components/013-tsl-report | |
| 1.496 | 2026-12-28 | [CCR-EL-510](changes/CCR-EL-510.md) | T-P6-513 | components/013-tsl-report | |
| 1.495 | 2026-12-28 | [CCR-EL-500](changes/CCR-EL-500.md) | T-P6-476 | components/009-drt-encoding | |
| 1.494 | 2026-12-28 | [CCR-EL-491](changes/CCR-EL-491.md) | T-P6-464 | components/008-tsl-diagnostics, components/010-smt-analyzer | |
| 1.493 | 2026-12-28 | [CCR-EL-495](changes/CCR-EL-495.md) | T-P6-468 | components/005-tsir-v0 | |
| 1.492 | 2026-12-28 | [CCR-EL-494](changes/CCR-EL-494.md) | T-P6-467 | components/005-tsir-v0, components/007-ownership-tier1, behaviors/007-p5-library-adapters, invariants, traceability | |
| 1.491 | 2026-12-28 | [CCR-EL-473](changes/CCR-EL-473.md) | T-P6-428 | process/definitions-of-done | |
| 1.490 | 2026-12-28 | [CCR-EL-503](changes/CCR-EL-503.md) | T-P6-488 | components/005-tsir-v0 | |
| 1.489 | 2026-12-28 | [CCR-EL-485](changes/CCR-EL-485.md) | T-P6-459 | components/010-smt-analyzer, components/013-tsl-report | |
| 1.488 | 2026-12-28 | [CCR-EL-497](changes/CCR-EL-497.md) | T-P6-292 | components/009-drt-encoding | |
| 1.487 | 2026-12-27 | [CCR-EL-466](changes/CCR-EL-466.md) | T-P6-395 | components/007-ownership-tier1 | |
| 1.486 | 2026-12-27 | [CCR-EL-453](changes/CCR-EL-453.md) | T-P6-298 | components/007-ownership-tier1, components/008-tsl-diagnostics | |
| 1.485 | 2026-12-27 | [CCR-EL-438](changes/CCR-EL-438.md) | T-P6-382 | components/005-tsir-v0 | |
| 1.484 | 2026-12-27 | [CCR-EL-448](changes/CCR-EL-448.md) | T-P6-303 | components/008-tsl-diagnostics, components/013-tsl-report | |
| 1.483 | 2026-12-28 | [CCR-EL-489](changes/CCR-EL-489.md) | T-P6-489 | components/005-tsir-v0 | |
| 1.482 | 2026-12-27 | [CCR-EL-463](changes/CCR-EL-463.md) | T-P6-426 | components/007-ownership-tier1 | |
| 1.481 | 2026-12-28 | [CCR-EL-488](changes/CCR-EL-488.md) | T-P6-424 | components/013-tsl-report | |
| 1.480 | 2026-12-28 | [CCR-EL-492](changes/CCR-EL-492.md) | T-P6-465 | components/013-tsl-report | |
| 1.479 | 2026-12-28 | [CCR-EL-461](changes/CCR-EL-461.md) | T-P6-419 | components/013-tsl-report, process/definitions-of-done | |
| 1.478 | 2026-12-27 | [CCR-EL-457](changes/CCR-EL-457.md) | T-P6-415 | process/definitions-of-done | |
| 1.477 | 2026-12-28 | [CCR-EL-487](changes/CCR-EL-487.md) | T-P6-462 | components/008-tsl-diagnostics, components/016-construct-coverage | |
| 1.476 | 2026-12-28 | [CCR-EL-469](changes/CCR-EL-469.md) | T-P6-438 | components/016-construct-coverage | |
| 1.475 | 2026-12-27 | [CCR-EL-451](changes/CCR-EL-451.md) | T-P6-306, T-P6-334 | components/007-ownership-tier1 | |
| 1.474 | 2026-12-27 | [CCR-EL-445](changes/CCR-EL-445.md) | T-P6-386, T-P6-396 | components/007-ownership-tier1, components/015-jscollections-semantics | |
| 1.473 | 2026-12-27 | [CCR-EL-443](changes/CCR-EL-443.md) | T-P6-407 | components/011-effect-adapter, components/013-tsl-report | |
| 1.472 | 2026-12-27 | [CCR-EL-444](changes/CCR-EL-444.md) | T-P6-401 | components/007-ownership-tier1 | |
| 1.471 | 2026-12-27 | [CCR-EL-442](changes/CCR-EL-442.md) | T-P6-406 | components/007-ownership-tier1 | |
| 1.470 | 2026-12-27 | [CCR-EL-441](changes/CCR-EL-441.md) | T-P6-308, T-P6-384 | components/008-tsl-diagnostics, components/016-construct-coverage | |
| 1.469 | 2026-12-28 | [CCR-EL-480.2](changes/CCR-EL-480.2.md) | T-P6-453 | .harness/02-spec-writing/README, .harness/10-cross-cutting/change-control | |
| 1.468 | 2026-12-28 | [CCR-EL-480](changes/CCR-EL-480.md) | T-P6-453 | README, process/definitions-of-done, process/requirement-id-scheme | |
