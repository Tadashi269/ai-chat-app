/** Post-login target, limited to this site: "//evil.com" and "/\evil.com" also start with "/". */
export function safeNext(next: string | null) {
  return next && /^\/(?![/\\])/.test(next) && !/[\t\r\n]/.test(next) ? next : "/";
}
