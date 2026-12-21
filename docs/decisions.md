# Decisions

The build follows the *Architecture & Build Plan v2*. This page lists where it differs and what still has to be done by a person.

## Differences from the plan

| Plan | Build | Reason |
| --- | --- | --- |
| I2 reads pull request authors from Jira dev info as the app | I2 uses Teamwork Graph only, and is UNVERIFIED without it | Jira's public REST API does not return pull request authors. The endpoint behind the development panel is internal and unsupported |
| Policy age comes from the policy page | An admin enters the last review date | The graph's curated queries return a page's owners and contributors, not the page. A review date is also what auditors ask for, since editing a page is not reviewing it |
| Ledger anchors go to a custom field an admin sets up | A read-only field that ships with the app, with the issue summary as fallback | No setup step, and people cannot write to the field |
| Approval means moving to Approved | If the workflow has no such status, moving to Done counts | New projects have no Approved status, and the live demo step must work on an empty site |
| The checks appear in an issue panel | They appear in the issue's right column | Jira hides an issue panel until someone clicks the app's icon, so a first-time visitor would miss the result |
| Teams are colored in the approval graph | Approvals inside one team are dashed | Color already shows rings and concentration. One dash pattern stays readable with any number of teams |
| Fixtures are recognized by an issue property | They are recognized by a table | Any editor can set a property, which would let a real change pass as demo data |
| `schema_version` table | Forge's own migration table plus a marker in `app_meta` | The Forge migration runner already records each migration |
| Snapshots keep a list of leaves | Each leaf keeps its range of snapshots | With 5,000 changes, full lists would add 40,000 rows a day |

## Added beyond the plan

- An approver who was assigned to the ticket earlier is UNVERIFIED. Handing a ticket over just before approving it would otherwise hide a self-approval.
- Moving a change back to an earlier status withdraws its approval.
- A tombstone stops an erased person from being mapped again when old changes are rescanned.
- `npm run preview` runs the app without an Atlassian site.

## Facts confirmed in Atlassian's documentation on 15 December 2026

- Teamwork Graph can only be called as a user.
- Curated queries return at most 25 rows per page.
- Issue events can arrive up to three minutes late.
- Apps that store account IDs must report them every seven days.
- Expression validators can read issue properties and can return their own message.

## Confirmed in the official contest rules on 21 December 2026

- Submissions close on 22 December 2026 at 12:00 Pacific Time, which is 23 December at 01:30 IST.
- One submission can win at most one grand prize and one bonus prize.
- Judges must be able to install the app from an installation link, and the instructions must cover every configuration step.
- The video must be public on YouTube, shorter than five minutes, show the app working, and contain no third-party trademarks or music without permission.
- The Marketplace bonus accepts a link to the review ticket. A finished listing is not needed.
- The rules do not ask for access to the source code and do not mention AI tools. The entry must be the entrant's original work, and winners' role in creating it is verified.

## Still open

- Deploy to production and create the installation link.
- Record the video and complete the Devpost form.
- Optional: submit a listing from a second registration of the app. Atlassian's documentation says that an app submitted to the Marketplace can no longer be shared through an installation link, so the app that judges install must stay unlisted.
