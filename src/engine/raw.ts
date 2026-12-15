/** The parts of Jira's REST responses that the extractor reads. Fixtures use the same shapes. */
export interface RawUser {
  accountId: string;
  accountType?: string;
}

export interface RawIssue {
  id: string;
  key: string;
  fields: {
    assignee?: RawUser | null;
    issuetype?: { name: string };
    status?: { name: string; statusCategory?: { key: string } };
    updated?: string | number;
    description?: unknown;
    attachment?: unknown[];
    issuelinks?: unknown[];
    fixVersions?: unknown[];
    [field: string]: unknown;
  };
}

export interface RawChangeItem {
  field: string;
  from?: string | null;
  to?: string | null;
  fromString?: string | null;
  toString?: unknown;
}

export interface RawHistory {
  id: string;
  created: string | number;
  author?: RawUser | null;
  items: RawChangeItem[];
}
