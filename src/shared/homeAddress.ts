/**
 * True for addresses on this device or the home network, which have no secure version to move to:
 * localhost, private IP ranges, IPv6 localhost, and names ending in .local such as a Mac's.
 */
export const isHomeAddress = (hostname: string) =>
  /^(localhost|\[::1\]|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
    hostname,
  ) || hostname.endsWith('.local')
