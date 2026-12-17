// POSIX and Windows account names without spaces, quotes or shell syntax; ssh gets it via -l.
const SSH_USER_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/

export function isValidSshUser(value: string): boolean {
  return SSH_USER_RE.test(value)
}
