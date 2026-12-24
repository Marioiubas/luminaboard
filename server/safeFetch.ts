import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

/**
 * Fetching a URL a user typed in, without letting it reach the server's own network
 * (server-side request forgery). Every hop of a redirect is checked again, the address the
 * connection actually uses is checked (not just a lookup done beforehand, which DNS could
 * answer differently a moment later), and the body is cut off at a size limit while it streams.
 */

/** True for addresses that are not on the public internet. Unparseable input counts as private. */
export function isPrivateIp(ip: string): boolean {
  const addr = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(addr)) {
    const [a, b] = addr.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0) return true; // 192.0.0.0/24 and 192.0.2.0/24
    if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a >= 224) return true; // multicast, reserved, broadcast
    return false;
  }
  if (net.isIPv6(addr)) {
    if (addr === '::1' || addr === '::') return true;
    if (/^f[cd]/.test(addr) || /^fe[89ab]/.test(addr) || addr.startsWith('ff')) return true;
    if (addr.startsWith('64:ff9b:')) return true; // NAT64 can map to private IPv4
    const mapped = addr.match(/^::ffff:(.+)$/);
    if (mapped) {
      const rest = mapped[1];
      if (net.isIPv4(rest)) return isPrivateIp(rest);
      // ::ffff:7f00:1 is 127.0.0.1 written in hex.
      const hex = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (!hex) return true;
      const hi = parseInt(hex[1], 16);
      const lo = parseInt(hex[2], 16);
      return isPrivateIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return false;
  }
  return true;
}

/** Checks a URL's form and host name; throws a message a teacher can read. */
export function assertPublicUrlShape(rawUrl: string | URL, isBlocked: (ip: string) => boolean = isPrivateIp): URL {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl).trim());
  } catch {
    throw new Error('This is not a web address. It must begin with https:// or http://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with a user name or password are not allowed.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isBlocked(host)) throw new Error('Private IP addresses are blocked.');
    return parsed;
  }
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    !host.includes('.')
  ) {
    throw new Error('Local or private network URLs are blocked.');
  }
  return parsed;
}

/** A DNS lookup for the connection itself: refuses names that resolve to a private address. */
export function publicOnlyLookup(
  hostname: string,
  options: dns.LookupOptions,
  callback: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void
): void {
  dns.lookup(hostname, { ...options, all: true }, (err, records) => {
    if (err) return callback(err, '');
    const list = records as dns.LookupAddress[];
    if (list.length === 0 || list.some((r) => isPrivateIp(r.address))) {
      const blocked = new Error('URL resolves to a private or unreachable network address.') as NodeJS.ErrnoException;
      blocked.code = 'EPRIVATEADDR';
      return callback(blocked, '');
    }
    if (options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

export interface SafeFetchResult {
  status: number;
  /** The URL the body came from, after redirects. */
  url: string;
  contentType: string;
  body: string;
  /** True when the body was longer than the limit and was cut. */
  truncated: boolean;
}

export interface SafeFetchOptions {
  headers?: Record<string, string>;
  maxBytes?: number;
  maxRedirects?: number;
  timeoutMs?: number;
  /** Tests only: which IP literals count as private (default: isPrivateIp). */
  isBlocked?: (ip: string) => boolean;
}

function requestOnce(
  url: URL,
  headers: Record<string, string>,
  maxBytes: number,
  signal: AbortSignal
): Promise<{ status: number; location?: string; contentType: string; body: Buffer; truncated: boolean }> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.get(
      url,
      { headers, lookup: publicOnlyLookup as unknown as net.LookupFunction, signal, agent: false },
      (res) => {
        const status = res.statusCode || 0;
        const contentType = String(res.headers['content-type'] || '');
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          resolve({ status, location: String(res.headers.location), contentType, body: Buffer.alloc(0), truncated: false });
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        res.on('data', (chunk: Buffer) => {
          if (truncated) return;
          const room = maxBytes - size;
          if (chunk.length >= room) {
            chunks.push(chunk.subarray(0, room));
            size = maxBytes;
            truncated = true;
            res.destroy();
            resolve({ status, contentType, body: Buffer.concat(chunks), truncated });
            return;
          }
          chunks.push(chunk);
          size += chunk.length;
        });
        res.on('end', () => resolve({ status, contentType, body: Buffer.concat(chunks), truncated }));
        res.on('error', (err) => {
          if (!truncated) reject(err);
        });
      }
    );
    req.on('error', reject);
  });
}

/** GETs a public URL as text, following at most `maxRedirects` redirects, each one checked. */
export async function safeFetchText(rawUrl: string | URL, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const maxBytes = opts.maxBytes ?? 2_000_000;
  const maxRedirects = opts.maxRedirects ?? 5;
  const signal = AbortSignal.timeout(opts.timeoutMs ?? 10_000);
  const isBlocked = opts.isBlocked ?? isPrivateIp;
  let url = assertPublicUrlShape(rawUrl, isBlocked);
  for (let hop = 0; ; hop++) {
    let res;
    try {
      res = await requestOnce(url, opts.headers || {}, maxBytes, signal);
    } catch (err) {
      const e = err as NodeJS.ErrnoException;
      if (e?.code === 'EPRIVATEADDR') throw new Error(e.message);
      if (e?.name === 'AbortError' || e?.name === 'TimeoutError') throw new Error('The page took too long to answer.');
      if (e?.code === 'ENOTFOUND') throw new Error(`Could not resolve hostname "${url.hostname}".`);
      throw new Error(`Could not fetch the URL (${e?.code || e?.message || 'network error'}).`);
    }
    if (res.location !== undefined) {
      if (hop >= maxRedirects) throw new Error('Too many redirects.');
      url = assertPublicUrlShape(new URL(res.location, url), isBlocked);
      continue;
    }
    return {
      status: res.status,
      url: url.toString(),
      contentType: res.contentType,
      body: res.body.toString('utf8'),
      truncated: res.truncated,
    };
  }
}
