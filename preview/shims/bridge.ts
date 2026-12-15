const params = new URLSearchParams(location.search);

export async function invoke(name: string, payload: unknown): Promise<unknown> {
  const response = await fetch('/preview-api', {
    method: 'POST',
    body: JSON.stringify({ name, payload, issue: params.get('issue') })
  });
  return response.json();
}

export const view = { theme: { enable: async () => {} } };
export const router = {
  open: async (path: string) => {
    const issue = /\/browse\/([A-Z]+-\d+)/.exec(path)?.[1];
    if (issue) location.href = `/panel.html?issue=${issue}`;
  }
};
