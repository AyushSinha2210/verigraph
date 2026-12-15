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

It also checks that required evidence is attached and that the policy was reviewed recently. Eight controls map these checks to SOC 2 CC8.1 and ISO 27001:2022 A.5.3 and A.8.32.

Every result is PASS, FAIL, DRIFT or UNVERIFIED, with a reason. Missing evidence is never counted as a pass. Approvals made by apps or automation rules never pass either.

## Why an auditor can trust it

- **Tamper-evident:** each result is a leaf in a Merkle tree, and each snapshot is linked to the one before it.
- **Witnessed by Jira:** the hash of each snapshot is written to an Audit Ledger issue, where Jira's own history records it.
- **Samples nobody can steer:** the list of changes is fixed and recorded first. Jira's next history entry then decides the seed.
- **Checkable offline:** the audit pack contains `verify.html`, which repeats every calculation without a network connection.
- **Erasable:** hashes contain pseudonyms. When someone closes their account, their identity is deleted and every proof still verifies.

## Try it without an Atlassian site

You need Node.js 24 or later.

```sh
npm install
npm run preview
```

Open <http://127.0.0.1:5199/project.html>. The preview runs the real handlers, engine and SQL against an in-memory Jira.

## Install it on a site

Follow [docs/setup.md](docs/setup.md). To judge or test an installed copy, follow [docs/testing-guide.md](docs/testing-guide.md).

## Development

| Command | What it does |
| --- | --- |
| `npm run check` | Type check, tests, UI build and manifest validation |
| `npm test` | Tests only |
| `npm run preview` | Local preview |
| `npm run deploy` | Runs all checks, then `forge deploy` |

| Folder | Contents |
| --- | --- |
| `src/core` | Hashing, Merkle tree, chain, sampling and pack verification. Shared with the browser |
| `src/engine` | Evidence extraction, the checks, the approval graph and the release gate |
| `src/data` | Forge SQL tables and queries |
| `src/jira`, `src/graph` | Clients for Jira and Teamwork Graph |
| `src/services` | Scans, snapshots, samples, demo data and privacy |
| `src/handlers` | Entry points for the UI, events, queue, Rovo and MCP |
| `static/ui` | Project page, issue panel and offline verifier |
| `preview` | Local stand-ins for the Forge SDK |

[docs/architecture.md](docs/architecture.md) explains how the parts work together. [docs/decisions.md](docs/decisions.md) records where the build differs from the original plan, and why.

## Honest limits
