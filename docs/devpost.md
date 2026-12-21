# Devpost submission text

**Category:** Apps for Specialized Industries. **Primary bonus:** Teamwork Graph.

## Tagline

Prove your change approvals were independent, with evidence auditors can check themselves.

## The problem

Banks, fintechs and health companies must show auditors that nobody approved their own change. Jira records who approved each ticket, but not whether that person was independent. Two people can approve each other's work for months, and every ticket looks fine.

## What it does

- Reads approvals from Jira's own history and rejects those made by bots, by the implementer or by someone who held the ticket earlier.
- Draws the approval graph and finds trades, rings and approvers who sign off almost everything.
- Uses Teamwork Graph to check teams, pull request authors and policy owners.
- Blocks a release that has no independent approval, and says why.
- Links every result into a Merkle tree and records each snapshot's hash in Jira's history.
- Lets auditors verify results and re-draw samples offline.
- Deletes the identity of a closed account while every proof stays valid.

## How it is built

| Forge feature | Use |
| --- | --- |
| Custom UI project page and issue context | Results, approval graph, sampling and proofs |
| Forge SQL | Results, snapshots and an erasable identity table |
| Triggers, async events and a scheduled trigger | Checks within seconds, project scans and daily snapshots |
| Workflow validator with a Jira expression | Blocks a transition without calling the app |
| Read-only custom field | Ledger entries that people cannot write |
| Teamwork Graph curated queries | Teams, pull requests, deployments and policy owners |
| Rovo agent, skill and MCP server | Questions in chat, and a release gate for coding tools |
| Personal Data Reporting API | Erasure when an account closes |

Demo tickets run through the same engine as real ones. The live ticket proves it: the reader approves their own work and sees the result from Jira's real history.

## What was hard

- Jira records an app's changes as the app's own, so a seeder cannot fake human approvals. Demo people exist only in VeriGraph's tables and are always labeled.
- Missing Teamwork Graph permissions return empty results, not errors. Every fact stores how it was obtained, and unknown is never shown as a pass.
- An audit log must not change, but personal data must be erasable. Hashes contain pseudonyms, and the names live in a table that can be erased.

## Still to add before submitting

- Install link, video link and Marketplace review ticket
- The steps from [testing-guide.md](testing-guide.md) and the validator steps from [setup.md](setup.md)
