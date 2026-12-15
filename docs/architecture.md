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
