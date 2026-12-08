export function resolveServerPort(rawPort: string | undefined, fallback = 3000): number {
  if (rawPort === undefined || rawPort.trim() === '') return fallback;

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`Invalid PORT value: ${rawPort}`);
  }
  return port;
}
