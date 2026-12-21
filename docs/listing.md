# Marketplace listing

Do not submit the listing for the app that judges install. Atlassian disables installation links for apps submitted to the Marketplace. Register a second copy with `forge register`, deploy it and list that one.

## Name

VeriGraph: Independent Approvals

## Tagline

Prove your change approvals were independent.

## Summary

VeriGraph reads who approved each change from Jira's own history. It finds self-approvals, people who approve each other's work, approvers who sign off almost everything, and approvals made by bots. Each result is stored with proof that an auditor can check offline.

## Highlights

1. **See who approves whom.** The approval graph shows trades, rings and concentration that a ticket-by-ticket review misses.
2. **Block releases without an independent approval.** A workflow validator stops the transition and says why.
3. **Hand over evidence that stands on its own.** Auditors verify every result and re-draw every sample without access to your site.

## Privacy and security

| Question | Answer |
| --- | --- |
| Does the app store personal data? | Yes: Atlassian account IDs, to name people in results |
| Where is it stored? | In Forge SQL and Forge storage, on Atlassian infrastructure |
| Does data leave Atlassian? | No. The app makes no external requests. An audit pack leaves only when a person downloads it, and it contains pseudonyms |
| How are closed accounts handled? | Accounts are reported to Atlassian every seven days. The account ID of a closed account is deleted |
| What can the app change in Jira? | It creates demo, ledger and remediation issues, writes its own issue property and its own custom field, and deletes demo issues on request |
| Are comments or descriptions stored? | No. The app only records whether a description exists |

## Scopes

| Scope | Used for |
| --- | --- |
| `read:jira-work` | Issues, changelogs, statuses and permission checks |
| `write:jira-work` | Gate property, demo tickets, ledger issue and remediation tickets |
| `read:jira-user` | Telling people from apps, and showing names |
| `write:app-data:jira` | The app's read-only ledger field |
| `storage:app` | Forge SQL and the secret salt |
| `report:personal-data` | Reporting stored accounts to Atlassian |
| `read:graph:*` | Teams, pull requests, deployments and policy owners |
