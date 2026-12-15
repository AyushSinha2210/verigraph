# Set up VeriGraph

## Before you start

- A Jira Cloud site where you are an organization admin. Teamwork Graph scopes require it.
- Node.js 22.23.4 or later in version 22, 24.22.1 or later in version 24, or 26.12.1 or later. Forge CLI 16.1.0 refuses older versions. The tests need version 24 or later.
- An Atlassian API token for `forge login`.

## Deploy

```sh
npm install
npx forge login
npx forge register verigraph
npm run deploy
npx forge install
```

`forge register` replaces the placeholder `app.id` in `manifest.yml`. Commit that change. `forge install` asks for the product (Jira) and your site.

Open a project, choose **VeriGraph** in its navigation and press **Start with demo data**. The database takes about a minute to prepare after the first installation.

## Block releases without an independent approval

1. Give the workflow an **Approved** status before **Done**.
2. Edit the transition from Approved to Done and add the validator **VeriGraph independent approval**.
3. Publish the workflow.

Do not add the validator to the transition *into* Approved. No approval exists at that point, so nothing could ever pass.

The validator blocks when the last check failed, when VeriGraph has not checked the issue, and when the issue changed after the last check.

If the project has no Approved status, VeriGraph treats the move to Done as the approval. You can change this in **Settings**.

## Connect Teamwork Graph

Press **Connect Teamwork Graph** on the Overview tab and accept the consent screen. VeriGraph reads teams, pull requests, deployments and policy owners as you, and keeps them for 24 hours.

For the policy controls, open **Settings**, then **Controls**. Paste the Confluence page link for A.8.32-CUSTODY and enter the last review date for CC8.1-POLICY.

## Use the gate from an AI coding tool

1. As a site admin, open Atlassian Administration and select **Apps > Sites > your site > Connected apps > VeriGraph**.
2. Turn on the tools you want to expose.
3. Add the server to your client. The app UUID is the last part of `app.id` in `manifest.yml`:

```sh
claude mcp add --transport http verigraph https://mcp.atlassian.com/forge/<app-uuid>
```

Then ask: "Run gate-check for PAY-12."

## Check these on your site

The automated tests use a simulated Jira. Confirm these points once on a real site, because they depend on how Atlassian behaves:

| Check | Expected | If not |
| --- | --- | --- |
| Take a snapshot and open the ledger issue's history | One entry starting with `vg1` by the VeriGraph app | VeriGraph writes to the issue summary instead. Check that the history shows that entry |
| Try to edit **VeriGraph ledger anchor** by hand | Jira does not allow it | Report it: the anchor would not be independent |
| Approve a ticket, open its panel, move it to Done | The validator decides without saying that the issue changed | Writing the gate property updates the issue's timestamp. Compare with `issue.properties.updated('verigraph.gate')` instead |
| Approve a ticket with an automation rule | Unverified: an app or automation rule made the approval | Check `author.accountType` in the issue's changelog |
| Press **Connect Teamwork Graph** | A consent screen, then a count of lookups | The site may not have Teamwork Graph |

## Before 5 January 2027

Atlassian will require `app.rovo` metadata for apps with `rovo:mcp` or `rovo:skill`. Forge CLI 16.1.0 still rejects it, so the block is commented out at the top of `manifest.yml`. Upgrade `@forge/cli`, uncomment the block and run `npm run check:manifest`.
