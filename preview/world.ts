import { FakeJira, createEmptyDb, person } from '../tests/support';

/** One shared in-memory Jira and database, kept for as long as the preview server runs. */
export const jira = new FakeJira();
export const database = createEmptyDb();
export const ACCOUNT = 'acc-Alex';

const HOUR = 3_600_000;

/** A little real history, so that the "Your project" view has something to show. */
function addHistory(): void {
  jira.clock = Date.now();
  const changes: [implementer: string, approver: string, daysAgo: number][] = [
    ['Nora', 'Tomas', 20],
    ['Nora', 'Ines', 14],
    ['Tomas', 'Ines', 9],
    ['Ines', 'Tomas', 4]
  ];
  for (const [implementer, approver, daysAgo] of changes) {
    const issue = jira.create({ assignee: person(implementer), description: 'A real change', attachment: [{}] });
    jira.move(issue.key, 'In Review', person(implementer), Date.now() - (daysAgo * 24 + 2) * HOUR);
    jira.move(issue.key, 'Approved', person(approver), Date.now() - daysAgo * 24 * HOUR);
  }
}

addHistory();
