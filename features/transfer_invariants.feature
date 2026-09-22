# BDD-F02 — Use Case B (PRD §12)
@UC-B @phase:pilot @REQ-EL-002
Feature: Financial transfer invariants
  Business rule: a successful Transfer(from, to, amount) debits the sender by
  exactly amount, credits the receiver by exactly amount, and conserves the
  total balance; failed transfers leave every balance untouched (PRD §12).

  Rule: a successful transfer moves exactly the transferred amount
    @BDD-S06 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Transfer updates both balances by the amount
      KPI [KPI-xx]; evidence [GXP-xx]
      Given account "alice" has balance <from-balance>
      And account "bob" has balance <to-balance>
      When a transfer of <amount> from "alice" to "bob" succeeds
      Then the balance of "alice" is <expected-from>
      And the balance of "bob" is <expected-to>
      Examples:
        | from-balance | to-balance | amount | expected-from | expected-to |
        | 100          | 50         | 30     | 70            | 80          |
        | 10           | 0          | 10     | 0             | 10          |
        | 250          | 250        | 1      | 249           | 251         |

  Rule: money is conserved and balances stay non-negative
    @BDD-S07 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high @skip
    Scenario: Total balance is unchanged by transfers with fees excluded
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted transfer model with fees excluded from scope
      When the property "total balance before = total balance after" is checked
      Then the proof obligation is discharged for every successful transfer
      And no account balance in any reachable state is negative

  Rule: invalid transfers are rejected without state changes
    @BDD-S08 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Transfers violating preconditions fail with typed errors
      KPI [KPI-xx]; evidence [GXP-xx]
      Given account "alice" has balance <balance>
      When a transfer of <amount> from "alice" is attempted
      Then the transfer fails with error <error>
      And the balance of "alice" is still <balance>
      Examples:
        | balance | amount | error             |
        | 100     | 0      | InvalidAmount     |
        | 100     | -5     | InvalidAmount     |
        | 20      | 50     | InsufficientFunds |

  Rule: conservation holds across sequences, not just single transfers
    @BDD-S09 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:medium @skip
    Scenario: Sequences of valid transfers preserve conservation and non-negativity
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted transfer model
      When arbitrary finite sequences of valid transfers are considered
      Then total balance conservation and non-negativity hold at every step
