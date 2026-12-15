import type { Db } from '../data/db';
import type { Jira } from '../jira/client';

/** Everything a service needs from the outside. `jira` always acts as the app. */
export interface Ctx {
  db: Db;
  jira: Jira;
  salt: string;
  now: () => number;
}

/** An error whose message is written for the person using the app. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}
