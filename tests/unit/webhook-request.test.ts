import type { LookupAddress, LookupAllOptions } from "node:dns";
import http from "node:http";
import { isIP, type AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { checkHost, isPublicAddress, parseWebhookUrl, postJson } from "@/server/webhook-request";

const dns = vi.hoisted(() => ({ answer: undefined as LookupAddress[] | undefined }));
vi.mock("node:dns", async (load) => {
  const real = await load<typeof import("node:dns")>();
  const lookup = (host: string, options: LookupAllOptions, callback: LookupAllCallback) => {
    if (!dns.answer) return real.lookup(host, options, callback);
    callback(null, dns.answer);
    dns.answer = undefined;
  };
  return { ...real, default: real, lookup };
});
type LookupAllCallback = (error: NodeJS.ErrnoException | null, found: LookupAddress[]) => void;

/** The next lookup gives these addresses; later ones are real again. */
const resolvesTo = (...addresses: string[]) =>
  (dns.answer = addresses.map((address) => ({ address, family: isIP(address) })));

test.each(["1.1.1.1", "8.8.8.8", "100.128.0.1", "172.32.0.1", "192.167.1.1", "2606:4700::1111"])(
  "%s is public",
  (address) => expect(isPublicAddress(address)).toBe(true),
);

test.each([
  "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255",
  "192.168.1.1", "198.18.0.1", "224.0.0.1", "240.0.0.1", "255.255.255.255",
  "::", "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "::127.0.0.1", "64:ff9b::7f00:1", "fc00::1",
  "fd12::1", "fe80::1", "fe80::1%eth0", "ff02::1", "2001::1", "2001:db8::1", "2002:7f00:1::", "", "localhost",
])("%s is not public", (address) => expect(isPublicAddress(address)).toBe(false));

test.each([
  "https://crm.example/hooks?x=1",
  "https://crm.example:443/",
  "https://почта.рф/hook",
])("%s can be a webhook", (url) => expect(parseWebhookUrl(url)).toBeInstanceOf(URL));

test.each([
  "http://crm.example/", "https://crm.example:8443/", "https://user:pass@crm.example/", "https://user@crm.example/",
  "https://127.0.0.1/", "https://8.8.8.8/", "https://0x7f.1/", "https://2130706433/", "https://[::1]/",
  "https://[::ffff:7f00:1]/", "ftp://crm.example/", "javascript:alert(1)", "crm.example", "",
  `https://crm.example/${"a".repeat(500)}`,
])("%s cannot be a webhook", (url) => expect(parseWebhookUrl(url)).toBeNull());

describe("sending", () => {
  let connections = 0;
  let received: { body: string; headers: http.IncomingHttpHeaders } | undefined;
  const server = http.createServer((request, response) => {
    if (request.url === "/silent") return;
    if (request.url === "/drop") return request.socket.destroy();
    if (request.url === "/upgrade") {
      request.socket.end("HTTP/1.1 101 X\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n");
      return;
    }
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      received = { body, headers: request.headers };
      response.writeHead(Number(request.url!.slice(1)), { Location: "/200" });
      response.end("x".repeat(100_000));
    });
  });
  server.on("connection", () => connections++);
  let origin = "";

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  const post = (path: string) =>
    postJson(new URL(path, origin), '{"имя":"Анна"}', {
      headers: { "X-Test": "1" },
      trusted: true,
      timeoutMs: 300,
    });

  test("the body and headers arrive, and the answer is only its status", async () => {
    expect(await post("/200")).toEqual({ status: 200 });
    expect(received).toMatchObject({
      body: '{"имя":"Анна"}',
      headers: { "x-test": "1", "content-type": "application/json" },
    });
  });

  test.each([302, 404, 503])("status %i is reported, not followed", async (status) => {
    const before = connections;
    expect(await post(`/${status}`)).toEqual({ status });
    expect(connections).toBe(before + 1);
  });

  test("silence and a dropped connection are different errors", async () => {
    expect(await post("/silent")).toEqual({ error: "timeout" });
    expect(await post("/drop")).toEqual({ error: "network" });
    expect(await post("/upgrade")).toEqual({ error: "network" });
  });

  test("a name that points inside the network is blocked before connecting", async () => {
    const before = connections;
    const options = { headers: {}, trusted: false };
    expect(await postJson(new URL("https://localhost/"), "{}", options)).toEqual({ error: "blocked" });
    expect(await postJson(new URL(origin), "{}", options)).toEqual({ error: "blocked" });
    expect(await checkHost(new URL("https://localhost/"))).toBe("blocked");
    expect(connections).toBe(before);
  });

  test("one private address among public ones is enough to block", async () => {
    resolvesTo("8.8.8.8", "10.0.0.1");
    expect(await checkHost(new URL("https://mixed.example/"))).toBe("blocked");
    resolvesTo("10.0.0.1", "8.8.8.8");
    expect(await checkHost(new URL("https://mixed.example/"))).toBe("blocked");
    resolvesTo("8.8.8.8", "2606:4700::1111");
    expect(await checkHost(new URL("https://public.example/"))).toBe("ok");
  });

  test("each request has its own connection", async () => {
    const before = connections;
    await post("/200");
    await post("/200");
    expect(connections).toBe(before + 2);
  });

  test("an unknown name is a network error", async () => {
    const url = new URL("https://no-such-host.invalid/");
    expect(await checkHost(url)).toBe("not-found");
    expect(await postJson(url, "{}", { headers: {}, trusted: false })).toEqual({ error: "network" });
  });
});
