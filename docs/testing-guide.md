# Testing guide

This takes about three minutes and needs no teams, repositories or Confluence.

## Install

1. Open the installation link as a Jira admin and choose your site. Teamwork Graph access needs an organization admin.
2. Use a test project. The demo adds 13 tickets, and you can remove them later.

No other setup is needed. The database takes about a minute to prepare after installing.

## Test

1. Open a Jira project where you are an admin and choose **VeriGraph**.
2. Press **Start with demo data**. Thirteen tickets appear: twelve with made-up people, and one real ticket assigned to you.
3. Open **Approval graph**. Two people approve each other's changes, and one approver signs off 75% of another person's work.
4. Go back to **Overview** and open your live ticket. Move it to the status named there, then open the VeriGraph panel in the column on the right. It reports that you approved your own work. This result comes from Jira's history, not from demo data.
5. Open **Evidence** and press **Verify**.
6. Open **Sampling**, press **Commit population**, then **Reveal sample**.

## See a blocked release (optional)

1. In **Project settings > Workflows**, edit the workflow. Add a status named **Approved** before **Done**, if there is none.
2. On the transition to **Done**, add the validator **VeriGraph independent approval**. Do not add it to the transition into Approved.
3. Publish the workflow. In VeriGraph, open **Settings**, tick **Approved** and save.
4. Approve your live ticket, then move it to **Done**. Jira refuses and names the reason.

## Expected results

| Ticket | Data | Result |
| --- | --- | --- |
| Your live ticket, after you approve it | Real | Fail: you did the work and approved it |
| Rotate the payment gateway keys | Demo | Fail: self-approval |
| Change the ledger rounding rule | Demo | Fail: reciprocal approvals |
| Raise the fraud score threshold | Demo | Fail: reciprocal approvals |
| Enable biometric login | Demo | Fail: one approver signs off most changes |
| Cache account balances in the app | Demo | Fail: one approver signs off most changes |
| Upgrade the push notification service | Demo | Fail: one approver signs off most changes |
| Shorten the session timeout | Demo | Fail: no attachment |
| Split the card settlement job | Demo | Fail: same team |
| Archive statements after seven years | Demo | Drift: policy review is too old |
| Patch the TLS library | Demo | Unverified: approved by automation |
| Add a spending insights screen | Demo | Pass |
| Add retries to the payout queue | Demo | Pass |

Demo tickets run through the same engine as real ones. Only the source of their evidence differs, and they never count towards your project's score.

## More to try

- **Tampering:** turn on the tamper demo in **Settings**. On **Evidence**, press **Alter a demo result**. Verification fails and names the altered result. Undo it afterwards.
- **Offline check:** press **Download audit pack**, unzip it, open `verify.html` and choose `pack.json`.
- **Erasure:** on **Approval graph**, erase a made-up person. Their name becomes a pseudonym, and **Verify** still succeeds.
- **Rovo:** ask the VeriGraph Auditor agent to "Find separation of duties violations in this project".

## If your site is missing something

Without Teamwork Graph consent, teams, pull requests or a linked policy, the affected checks show Unverified with the reason. That is the intended behavior. Without Rovo, everything except the agent and MCP tools works.

To clean up, open **Settings** and press **Delete demo tickets**.
