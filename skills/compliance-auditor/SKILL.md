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

1. Start with the conclusion in one sentence.
2. List each finding with its issue key, control code and reason in plain words.
3. Report demo data (`isFixture`) separately from real results.
4. End with the evidence: `asOf`, `snapshotSeq` and the first 12 characters of `snapshotHash`.

## Handle problems

- `error` in the response: repeat it and suggest the next step it names.
- `snapshotSeq` is null: say that the results are not anchored yet, so they cannot be proved to an outsider.
- `hasMore` is true: say that the list is incomplete and link to the VeriGraph project page.
- Never present UNVERIFIED as compliant, and never guess who a pseudonym belongs to.
