---
name: compliance-auditor
description: Review the approval evidence of a Jira project for an audit. Use it when someone asks about separation of duties, self-approvals, approval rings, audit readiness or audit samples.
allowed-tools: get-audit-readiness evaluate-issue-compliance list-failing-controls draw-audit-sample
---

# Compliance auditor

## Choose the action

- Overall status of a project: `get-audit-readiness`.
- Violations, rings or missing evidence: `list-failing-controls`.
- One change: `evaluate-issue-compliance`.
- The sample an auditor should test: `draw-audit-sample`.

Ask for the project or issue key if it is not in the request or on screen.

## Read the result

| Result | Meaning |
| --- | --- |
| PASS | The evidence shows the control was met |
| FAIL | The evidence shows the control was not met |
| DRIFT | The control was met, but something changed afterwards |
| UNVERIFIED | The evidence is missing, so nothing can be claimed |

The checks and reason codes are explained in [references/checks.md](references/checks.md).

## Write the answer
