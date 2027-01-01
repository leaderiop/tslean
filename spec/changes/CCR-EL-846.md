---
date: 2027-01-01
task: T-P6-816
---

CCR-EL-846 — T-P6-816: what is behind the wall ends with its call, gets nothing that its caller has open, and AArch64 has a wall again. Until now a `verify` that was interrupted, or whose `--lake-timeout` had expired, could leave the code of a proof library running: on Ubuntu 26.04 at any time, because its AppArmor profile for `bwrap` takes the signal away by which the program should have ended, and on Fedora 44 while the wall was being made (the component said so since 305e0adbb, which had no record of its own). Now the wall is made in an outer namespace that the system ends with the call. Until now a file or folder that the program which starts `verify` had left open, under some of the numbers above 15, was open behind the wall too: the code of the library could read and change it, and reach what lies in such a folder. Now every such descriptor is replaced and closed, and the code is not started where anything but an empty input and two outputs is open. CCR-EL-828 had taken the wall from AArch64 until somebody had run the programs of the trial there; they were run on a runner of GitHub.

## spec/components/013-tsl-report.md

§1.2: what ends with the call and how, what is open behind the wall, and the machines that have one.
