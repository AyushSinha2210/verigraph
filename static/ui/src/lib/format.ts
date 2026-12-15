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

/** Date inputs work in local days, so both ends are built from local midnight. */
export const toDateInput = (epoch: number) => {
  const date = new Date(epoch);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const fromDateInput = (value: string, endOfDay = false) =>
  value ? new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00'}`).getTime() : null;
