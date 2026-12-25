import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const TIMEOUT_MS = 5_000;
const MAX_URL_LENGTH = 500;

// Everything that is not a public unicast address on the Internet.
const privateV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.31.196.0", 24],
  ["192.52.193.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["192.175.48.0", 24],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  privateV4.addSubnet(network, prefix, "ipv4");
}

// Only 2000::/3 is public; this leaves out loopback, local and IPv4-mapped addresses.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
// Special ranges inside it: Teredo and other protocols, documentation, IPv4 tunnels.
const privateV6 = new BlockList();
privateV6.addSubnet("2001::", 23, "ipv6");
privateV6.addSubnet("2001:db8::", 32, "ipv6");
privateV6.addSubnet("2002::", 16, "ipv6");
privateV6.addSubnet("2620:4f:8000::", 48, "ipv6");
privateV6.addSubnet("3fff::", 20, "ipv6");

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !privateV4.check(address, "ipv4");
  if (version !== 6) return false;
  return publicV6.check(address, "ipv6") && !privateV6.check(address, "ipv6");
}

/** Accepts only https with a host name and the standard port, without a login. */
export function parseWebhookUrl(value: string): URL | null {
  if (value.length > MAX_URL_LENGTH || !URL.canParse(value)) return null;
  const url = new URL(value);
  const plain = url.protocol === "https:" && !url.port && !url.username && !url.password;
  // URL has already turned forms such as 0x7f.1 into a usual address.
  const isAddress = isIP(url.hostname) !== 0 || url.hostname.startsWith("[");
  return plain && !isAddress ? url : null;
}

class BlockedError extends Error {}

// The connection uses exactly the addresses checked here, so a DNS change cannot slip in.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (!addresses.length || !addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new BlockedError(), "", 0);
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Checks the host when an address is being saved; every request checks it again. */
export function checkHost(url: URL): Promise<"ok" | "blocked" | "not-found"> {
  return new Promise((resolve) => {
    setTimeout(() => resolve("not-found"), TIMEOUT_MS).unref();
    publicLookup(url.hostname, { all: true }, (error) => {
      if (!error) resolve("ok");
      else resolve(error instanceof BlockedError ? "blocked" : "not-found");
    });
  });
}

export type PostResult = { status: number } | { error: "timeout" | "network" | "blocked" };

type PostOptions = {
  headers: Record<string, string>;
  // Only for the built-in receiver, whose address comes from our own settings.
  trusted: boolean;
  timeoutMs?: number;
};

/** Sends JSON and reports only the status: redirects are not followed, the body is not read. */
export function postJson(url: URL, body: string, options: PostOptions): Promise<PostResult> {
  const { headers, trusted, timeoutMs = TIMEOUT_MS } = options;
  if (!trusted && !parseWebhookUrl(url.href)) return Promise.resolve({ error: "blocked" });

  return new Promise((resolve) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const request = (url.protocol === "http:" ? http : https).request(url, {
      method: "POST",
      signal,
      // A shared agent could reuse a connection opened before the check.
      agent: false,
      lookup: trusted ? undefined : publicLookup,
      headers: {
        ...headers,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
      },
    });
    request.on("response", (response) => {
      resolve({ status: response.statusCode ?? 0 });
      response.destroy();
    });
    request.on("error", (error) => {
      if (error instanceof BlockedError) resolve({ error: "blocked" });
      else resolve({ error: signal.aborted ? "timeout" : "network" });
    });
    // Some endings, such as an answer with 101, come without any other event.
    request.on("close", () => resolve({ error: "network" }));
    request.end(body);
  });
}
