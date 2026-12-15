import type { Jira } from '../jira/client';
import { defaultIssueType, toAdf } from '../jira/project';

/** Created as the person clicking, so Jira applies their permissions and names them as the reporter. */
export async function createRemediation(
  jiraAsUser: Jira,
  projectKey: string,
  issueKey: string,
  findings: readonly string[]
): Promise<{ issueKey: string }> {
  const created = await jiraAsUser.request<{ key: string }>('POST', '/rest/api/3/issue', {
    fields: {
      project: { key: projectKey },
      issuetype: { id: await defaultIssueType(jiraAsUser, projectKey) },
      summary: `Fix the approval evidence for ${issueKey}`,
      description: toAdf(
        `VeriGraph found a problem with the approval of ${issueKey}.`,
        ...findings.map((finding) => `• ${finding}`),
        'To resolve it, ask someone independent to review the change and approve it again.'
      )
    }
  });
  await jiraAsUser.request('POST', '/rest/api/3/issueLink', {
    type: { name: 'Relates' },
    inwardIssue: { key: created.key },
    outwardIssue: { key: issueKey }
  });
  return { issueKey: created.key };
}
