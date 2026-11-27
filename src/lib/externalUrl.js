// Optional "External website URL" on News and Events. Only absolute http(s) addresses are accepted (https preferred); javascript:, data:, file:,
// custom app schemes, credentials in the address and malformed text are rejected. Empty is valid (the field is optional).
// The mobile app validates the same rules again before opening anything (utils/externalLink.js in XploreSoweto).
const MAX_LENGTH = 2048

/** @returns {{ ok: boolean, value: string, error?: string, insecure?: boolean }} `value` is the trimmed text to store ('' when empty). */
export function validateExternalUrl(raw) {
  if (raw == null) return { ok: true, value: '' }
  if (typeof raw !== 'string') return { ok: false, value: '', error: 'Enter the website address as text.' }
  const value = raw.trim()
  if (!value) return { ok: true, value: '' }
  if (value.length > MAX_LENGTH) return { ok: false, value, error: 'This address is too long.' }
  if (/\s/.test(value) || [...value].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) return { ok: false, value, error: 'The address cannot contain spaces.' }
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)
  if (!scheme) return { ok: false, value, error: 'Start the address with https:// (for example https://example.com).' }
  const proto = scheme[1].toLowerCase()
  if (proto !== 'http' && proto !== 'https') return { ok: false, value, error: 'Only http:// or https:// website addresses are allowed.' }
  let u
  try { u = new URL(value) } catch { return { ok: false, value, error: 'This is not a valid website address.' } }
  if (!/^https?:\/\/[^/?#\s]+/i.test(value) || !u.hostname) return { ok: false, value, error: 'This is not a valid website address.' }
  if (u.username || u.password) return { ok: false, value, error: 'Remove the user name or password from the address.' }
  if (u.hostname !== 'localhost' && !u.hostname.includes('.') && !u.hostname.includes(':')) return { ok: false, value, error: 'This is not a valid website address.' }
  return { ok: true, value, insecure: proto === 'http' }
}
