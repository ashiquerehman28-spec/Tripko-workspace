// Current time, read once per request by server components.
export function nowMs() {
  return Date.now();
}
