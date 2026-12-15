# Architecture

```mermaid
flowchart TB
  subgraph APP["Runs as the app, nobody present"]
    EV["Issue events"]
    DAY["Daily scan and anchor"]
    Q["Job queue: seed, scan, migrate"]
  end
  subgraph USER["Runs while a person is present"]
    UI["Project page and issue panel"]
    RV["Rovo agent and MCP tools"]
    GC["Teamwork Graph client"]
  end
  ENG["Engine: extract, check, gate"]
  EV --> ENG
  DAY --> Q --> ENG
  UI --> ENG
  UI --> GC -- "facts, kept 24 h" --> SQL
  RV -- "stored results only" --> SQL
  ENG <--> SQL["Forge SQL"]
  ENG -- "gate property" --> ISSUE["Jira issue"]
  WF["Workflow validator"] -- "reads" --> ISSUE
  ENG -- "snapshot hash" --> LED["Audit Ledger issue history"]
```

## From an issue to a result

1. The Jira client reads issues and their changelogs in bulk.
2. The extractor finds the approval in force, rebuilds who was assigned at that moment and replaces every account ID with a pseudonym. Fixtures enter here too, in the same shape as Jira's data.
3. Approvals are stored as edges from implementer to approver. The database groups them, and the ring search looks for reciprocal pairs, cycles of three and concentration.
4. Each control runs its checks. The worst check decides the result.
5. A result is written only if the hash of its inputs changed. The gate property is written only if it differs from what the issue holds.

When a new approval completes or breaks a ring, the other changes in that ring are evaluated again in the same run.

## Results

| Result | Meaning |
| --- | --- |
| PASS | The evidence shows the control was met |
| FAIL | The evidence shows it was not |
| DRIFT | It was met, but something changed afterwards |
| UNVERIFIED | The evidence is missing, and the reason is recorded |

The release gate opens only when I1 is PASS and no control is FAIL. Missing graph data does not close it, because many sites have none.

## Integrity

| Step | Calculation |
| --- | --- |
| Record | RFC 8785 canonical JSON |
| Leaf | SHA-256(0x00 ‖ record) |
| Node | SHA-256(0x01 ‖ left ‖ right). An unpaired node moves up unchanged |
| Snapshot | SHA-256 of previous hash, number, project, time, Merkle root and engine version, separated by line feeds |
| Anchor | `vg1\|head\|number\|hash\|time` in the Audit Ledger issue's history |

Only history entries written by an app account count as anchors. The anchor field is read-only, so people cannot write to it. If the field is not available, the anchor goes into the issue summary, which every project has.

The Verify button and `verify.html` run the same code from `src/core/pack.ts`.

## Sampling

1. The population is fixed: control, date range and sorted issue keys.
2. Its hash is written to the ledger.
3. The seed is the history ID and timestamp of the *next* ledger entry. Jira assigns both. An auditor can instead supply a seed beforehand, and its hash is part of the commitment.
4. Issues are ranked by HMAC-SHA256(seed, issue key), and the first *n* are selected.

Samples that were committed but never revealed stay listed.

## Data

| Table | Holds |
| --- | --- |
| `controls`, `control_scopes` | Framework packs, and where each control applies |
| `actor_map`, `actor_tombstones` | Erasable identities, and the pseudonyms that must not be mapped again |
| `change_edges` | One row per approved change |
| `graph_facts` | Teamwork Graph answers with status and age |
| `evaluations`, `leaves` | Current results, and the records behind every hash |
| `snapshots`, `snapshot_leaves` | The chain, and the range of snapshots each record belongs to |
| `samples`, `fixtures` | Samples, and the registry of demo tickets |
| `project_settings`, `app_meta` | Settings, job status, locks and cached IDs |

`snapshot_leaves` stores ranges, so a snapshot costs only as many rows as results changed.

## Security

- The app reads Jira with its own access. Every UI call and every Rovo or MCP action first checks the person's own Jira permissions, using the account ID from Forge and never one from the request.
- Changing settings, seeding, anchoring, sampling and the tamper demo require project admin rights.
- A fixture is recognized by the app's own registry. Setting the `verigraph.fixture` property on a real issue does nothing.
- The app makes no requests outside Atlassian.
