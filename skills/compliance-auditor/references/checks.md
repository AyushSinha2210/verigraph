# Checks and reasons

| Check | Question it answers |
| --- | --- |
| I1 | Did a person other than the implementer approve the change? |
| I2 | Did the approver write any linked pull request? |
| I3 | Is the approver on one of the implementer's teams? |
| I4 | Is the approval part of a trade, a ring or a monopoly? |
| I5 | Does someone other than the implementer own the policy? |
| GATES | Is the required evidence attached? |
| POLICY_AGE | Was the policy reviewed recently enough? |

## Failures

| Reason | In plain words |
| --- | --- |
| `approver_is_implementer` | The person who did the work also approved it |
| `approver_is_pr_author` | The approver wrote a linked pull request |
| `done_without_approval` | The work was finished without an approval |
| `reciprocal_approvals` | Two people approve each other's changes |
| `approval_cycle` | Three people approve each other's changes in a circle |
| `approver_concentration` | One approver signs off most of a person's changes |
| `same_team` | The approver and the implementer share a team |
| `implementer_owns_policy` | The implementer owns the policy they had to follow |
| `missing_evidence` | A description or an attachment is missing |
