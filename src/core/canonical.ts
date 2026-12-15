export type Json = null | boolean | number | string | Json[] | { [key: string]: Json | undefined };

/**
 * RFC 8785 canonical JSON. ECMAScript already serialises numbers and strings the way
 * the RFC requires, so only key order and unsupported values need handling here.
 */
export function canonicalize(value: Json): string {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error('Canonical JSON cannot represent a non-finite number');
  }
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;

  const members: string[] = [];
  for (const key of Object.keys(value).sort()) {
    const member = value[key];
    if (member !== undefined) members.push(`${JSON.stringify(key)}:${canonicalize(member)}`);
  }
  return `{${members.join(',')}}`;
}
