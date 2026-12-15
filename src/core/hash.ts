import { toHex, utf8 } from './encoding';
import { hmacSha256, sha256 } from './sha256';

export function sha256Hex(text: string): string {
  return toHex(sha256(utf8(text)));
}

export function hmacHex(key: string, message: string): string {
  return toHex(hmacSha256(utf8(key), utf8(message)));
}
