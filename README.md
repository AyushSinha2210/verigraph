# VeriGraph

VeriGraph proves that change approvals in Jira were *independent*, not just signed by a different account. It gives auditors evidence they can check without trusting VeriGraph, Jira admins or you.

It is a Forge app for Jira Cloud, built for Codegeist 2026 (Apps for Specialized Industries).

## What it finds

| Check | Question | Evidence |
| --- | --- | --- |
| I1 | Did a person other than the implementer approve the change? | Jira changelog |
| I2 | Did the approver write any linked pull request? | Teamwork Graph |
| I3 | Is the approver on one of the implementer's teams? | Teamwork Graph |
| I4 | Is the approval part of a trade, a ring or a monopoly? | Jira changelog |
| I5 | Does someone other than the implementer own the policy? | Teamwork Graph |
