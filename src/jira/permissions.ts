import type { Jira } from './client';

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ForbiddenError';
  }
}

type Permission = 'BROWSE_PROJECTS' | 'ADMINISTER_PROJECTS';
