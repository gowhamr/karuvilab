/**
 * IPv4 / IPv6 Subnet, CIDR, Split & Converter Engine (Pure BigInt/uint32, zero deps)
 * Handles RFC 3021 /31 point-to-point, /32 host routes, and RFC 5952 IPv6 formatting.
 */

export interface Ipv4CidrInfo {
  cidr: string;
  ip: string;
  prefix: number;
  mask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  ipDecimal: string;
  ipBinary: string;
  isPrivate: boolean;
  isLoopback: boolean;
}

export interface Ipv6CidrInfo {
  cidr: string;
  expanded: string;
  compressed: string;
  prefix: number;
  network: string;
  lastAddress: string;
  totalAddresses: string;
}

export function parseIpv4(ip: string): number {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) {
    throw new Error(`Invalid IPv4 address: "${ip}"`);
  }
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      throw new Error(`Invalid IPv4 octet: "${part}"`);
    }
    const n = Number(part);
    if (n < 0 || n > 255) {
      throw new Error(`IPv4 octet out of range (0–255): "${part}"`);
    }
    result = ((result << 8) | n) >>> 0;
  }
  return result >>> 0;
}

export function formatIpv4(num: number): string {
  const u = num >>> 0;
  return `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
}

export function prefixToIpv4Mask(prefix: number): number {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error(`Invalid IPv4 prefix length: /${prefix} (expected 0–32)`);
  }
  if (prefix === 0) return 0;
  return (0xffffffff << (32 - prefix)) >>> 0;
}

export function analyzeIpv4Cidr(cidrInput: string): Ipv4CidrInfo {
  const trimmed = cidrInput.trim();
  const [ipPart, prefixPart] = trimmed.split('/');
  if (!ipPart || prefixPart === undefined || !/^\d{1,2}$/.test(prefixPart)) {
    throw new Error('Expected IPv4 CIDR notation like 192.168.1.10/24');
  }
  const ipNum = parseIpv4(ipPart);
  const prefix = Number(prefixPart);
  const maskNum = prefixToIpv4Mask(prefix);
  const wildcardNum = (~maskNum) >>> 0;
  const networkNum = (ipNum & maskNum) >>> 0;
  const broadcastNum = (networkNum | wildcardNum) >>> 0;
  const totalAddresses = 2 ** (32 - prefix);

  let usableHosts: number;
  let firstHostNum: number;
  let lastHostNum: number;
  if (prefix === 32) {
    usableHosts = 1;
    firstHostNum = networkNum;
    lastHostNum = networkNum;
  } else if (prefix === 31) {
    // RFC 3021 point-to-point link
    usableHosts = 2;
    firstHostNum = networkNum;
    lastHostNum = broadcastNum;
  } else {
    usableHosts = Math.max(0, totalAddresses - 2);
    firstHostNum = (networkNum + 1) >>> 0;
    lastHostNum = (broadcastNum - 1) >>> 0;
  }

  const o1 = (ipNum >>> 24) & 255;
  const o2 = (ipNum >>> 16) & 255;
  const isPrivate =
    o1 === 10 ||
    (o1 === 172 && o2 >= 16 && o2 <= 31) ||
    (o1 === 192 && o2 === 168);
  const isLoopback = o1 === 127;

  const ipBinary = [
    ((ipNum >>> 24) & 255).toString(2).padStart(8, '0'),
    ((ipNum >>> 16) & 255).toString(2).padStart(8, '0'),
    ((ipNum >>> 8) & 255).toString(2).padStart(8, '0'),
    (ipNum & 255).toString(2).padStart(8, '0'),
  ].join('.');

  return {
    cidr: `${formatIpv4(networkNum)}/${prefix}`,
    ip: formatIpv4(ipNum),
    prefix,
    mask: formatIpv4(maskNum),
    wildcard: formatIpv4(wildcardNum),
    network: formatIpv4(networkNum),
    broadcast: formatIpv4(broadcastNum),
    firstHost: formatIpv4(firstHostNum),
    lastHost: formatIpv4(lastHostNum),
    totalAddresses,
    usableHosts,
    ipDecimal: String(ipNum),
    ipBinary,
    isPrivate,
    isLoopback,
  };
}

export function splitIpv4Subnet(cidrInput: string, newPrefix: number, maxSubnets: number = 1024): string[] {
  const info = analyzeIpv4Cidr(cidrInput);
  if (!Number.isInteger(newPrefix) || newPrefix < info.prefix || newPrefix > 32) {
    throw new Error(`New prefix must be an integer between /${info.prefix} and /32.`);
  }
  const count = 2 ** (newPrefix - info.prefix);
  if (count > maxSubnets) {
    throw new Error(`Split would generate ${count} subnets (limit ${maxSubnets}).`);
  }
  const step = 2 ** (32 - newPrefix);
  const start = parseIpv4(info.network);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(`${formatIpv4((start + i * step) >>> 0)}/${newPrefix}`);
  }
  return out;
}

export function ipv4RangeToCidrs(startIp: string, endIp: string): string[] {
  let start = parseIpv4(startIp);
  const end = parseIpv4(endIp);
  if (start > end) {
    throw new Error('Start IP must be less than or equal to end IP.');
  }
  const cidrs: string[] = [];
  while (start <= end) {
    let maxSize = 32;
    while (maxSize > 0) {
      const mask = prefixToIpv4Mask(maxSize - 1);
      if ((start & mask) >>> 0 !== start) break;
      const last = (start | ((~mask) >>> 0)) >>> 0;
      if (last > end) break;
      maxSize--;
    }
    cidrs.push(`${formatIpv4(start)}/${maxSize}`);
    const blockSize = 2 ** (32 - maxSize);
    if (start + blockSize > 0xffffffff) break;
    start = (start + blockSize) >>> 0;
  }
  return cidrs;
}

export function parseIpv6(input: string): bigint {
  let cleaned = input.trim().toLowerCase();
  if (!cleaned) throw new Error('IPv6 address is empty.');
  const zoneIdx = cleaned.indexOf('%');
  if (zoneIdx !== -1) cleaned = cleaned.slice(0, zoneIdx);

  const doubleColonParts = cleaned.split('::');
  if (doubleColonParts.length > 2) {
    throw new Error(`Invalid IPv6 address (multiple "::"): "${input}"`);
  }

  let groups: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) {
      throw new Error(`Invalid IPv6 address length: "${input}"`);
    }
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = cleaned.split(':');
    if (groups.length !== 8) {
      throw new Error(`Invalid IPv6 address (expected 8 groups): "${input}"`);
    }
  }

  let result = BigInt(0);
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) {
      throw new Error(`Invalid IPv6 hextet: "${g}"`);
    }
    result = (result << BigInt(16)) | BigInt(parseInt(g, 16));
  }
  return result;
}

export function formatIpv6Expanded(value: bigint): string {
  const mask16 = BigInt(0xffff);
  const parts: string[] = [];
  for (let shift = 112; shift >= 0; shift -= 16) {
    parts.push(((value >> BigInt(shift)) & mask16).toString(16).padStart(4, '0'));
  }
  return parts.join(':');
}

export function formatIpv6Compressed(value: bigint): string {
  const mask16 = BigInt(0xffff);
  const parts: string[] = [];
  for (let shift = 112; shift >= 0; shift -= 16) {
    parts.push(((value >> BigInt(shift)) & mask16).toString(16));
  }

  // RFC 5952: compress the longest run of >= 2 zero hextets (leftmost wins ties)
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (parts[i] === '0') {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return parts.join(':');
  const left = parts.slice(0, bestStart).join(':');
  const right = parts.slice(bestStart + bestLen).join(':');
  return `${left}::${right}`;
}

export function analyzeIpv6Cidr(cidrInput: string): Ipv6CidrInfo {
  const trimmed = cidrInput.trim();
  const [ipPart, prefixPart] = trimmed.split('/');
  if (!ipPart || prefixPart === undefined || !/^\d{1,3}$/.test(prefixPart)) {
    throw new Error('Expected IPv6 CIDR notation like 2001:db8::/32');
  }
  const prefix = Number(prefixPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) {
    throw new Error(`Invalid IPv6 prefix length: /${prefix} (expected 0–128)`);
  }
  const value = parseIpv6(ipPart);
  const allOnes = (BigInt(1) << BigInt(128)) - BigInt(1);
  const hostBits = BigInt(128 - prefix);
  const hostMask = (BigInt(1) << hostBits) - BigInt(1);
  const netMask = allOnes ^ hostMask;
  const network = value & netMask;
  const last = network | hostMask;
  const total = BigInt(1) << hostBits;

  return {
    cidr: `${formatIpv6Compressed(network)}/${prefix}`,
    expanded: formatIpv6Expanded(value),
    compressed: formatIpv6Compressed(value),
    prefix,
    network: formatIpv6Compressed(network),
    lastAddress: formatIpv6Compressed(last),
    totalAddresses: total.toString(),
  };
}
