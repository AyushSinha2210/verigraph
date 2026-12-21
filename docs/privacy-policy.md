# VeriGraph privacy policy

Last updated: 21 December 2026

VeriGraph is a Jira app that checks whether change approvals were independent. This page explains what data it stores and why.

## What VeriGraph stores

| Data | Purpose |
| --- | --- |
| Atlassian account IDs of assignees, approvers, pull request authors and policy owners | To compare the people involved in a change and to show their names in results |
| Pseudonyms calculated from those account IDs | To keep results verifiable without naming people |
| Issue keys and IDs, approval dates and check results | To show results and prove them later |
| IDs of teams, pull requests and deployments, and links to policy pages | To check independence. These come from Teamwork Graph and are used for up to 24 hours before they must be read again |
| Project settings | To run the checks you chose |

VeriGraph reads issue descriptions and attachments only to see whether they exist. It does not store their content. It looks up names when a page is shown and does not store them. It does not read comments.

## Where the data is

All data is stored in Atlassian Forge, on Atlassian's infrastructure. VeriGraph sends no data to other services and uses no analytics or advertising.

VeriGraph also writes to your Jira site: an approval status on each checked issue, an Audit Ledger issue with snapshot fingerprints, and any demo or remediation tickets you ask for.

If an error occurs, Forge keeps a technical log that the developer can read. It can contain issue keys.

## Who can see it

People see results only for projects and issues they can already see in Jira. An audit pack leaves Atlassian only when someone downloads it. It contains pseudonyms, not account IDs or names.

## How long it is kept

- **Closed accounts:** VeriGraph reports the account IDs it stores to Atlassian every seven days. When Atlassian says an account was closed, VeriGraph deletes that account ID. Pseudonyms remain, so that earlier results can still be verified.
- **Uninstalling:** Atlassian deletes the app's stored data under its own Forge data policies. Issues that VeriGraph created stay in your Jira site until you delete them.

## Your requests

To ask what is stored about you, or to have it deleted, use the support contact shown on the app's installation page.
