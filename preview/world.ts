import { FakeJira, createEmptyDb, person } from '../tests/support';

/** One shared in-memory Jira and database, kept for as long as the preview server runs. */
export const jira = new FakeJira();
export const database = createEmptyDb();
export const ACCOUNT = 'acc-you';

const HOUR = 3_600_000;
