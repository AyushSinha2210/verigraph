# Testing guide

This takes about three minutes and needs no teams, repositories or Confluence.

1. Open a Jira project where you are an admin and choose **VeriGraph**.
2. Press **Start with demo data**. Thirteen tickets appear: twelve with made-up people, and one real ticket assigned to you.
3. Open **Approval graph**. Two people approve each other's changes, and one approver signs off 75% of another person's work.
4. Go back to **Overview** and open your live ticket. Move it to the status named there, then open its VeriGraph panel. It reports that you approved your own work. This result comes from Jira's history, not from demo data.
5. Open **Evidence** and press **Verify**.
6. Open **Sampling**, press **Commit population**, then **Reveal sample**.

Optional: to see a blocked release, add the workflow validator as described in [setup.md](setup.md) and try to move your live ticket to Done.

## Expected results
