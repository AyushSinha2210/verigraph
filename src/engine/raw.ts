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

/** The bulk changelog endpoint sends epoch values, the single-issue endpoint sends ISO strings. */
export function toEpoch(value: string | number | undefined | null): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  return /^\d+$/.test(value) ? Number(value) : Date.parse(value);
}

/** `item.toString` falls through to Object.prototype when Jira omits it, so only accept real strings. */
export function toLabel(item: RawChangeItem): string {
  return typeof item.toString === 'string' ? item.toString : '';
}
