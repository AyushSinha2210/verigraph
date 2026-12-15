const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export const formatDateTime = (epoch: number) => dateTime.format(epoch);
export const formatDate = (epoch: number) => day.format(epoch);

export const shortHash = (hash: string) => hash.slice(0, 12);

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** An erased person keeps a pseudonym, which is all that is left to show. */
export function nameOf(names: Record<string, string>, pseudonym: string): string {
  return names[pseudonym] ?? `Erased person ${pseudonym.slice(2, 8)}`;
}
