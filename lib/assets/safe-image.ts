import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

interface SafeImageDependencies {
  resolveHost?: (hostname: string) => Promise<string[]>;
  fetchImpl?: typeof fetch;
}

function isPrivateIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && parts[2] === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
  if (normalized.startsWith("ff")) return true;
  if (normalized.startsWith("::ffff:")) {
    const ipv4 = normalized.slice(7);
    if (isIP(ipv4) === 4) return isPrivateIpv4(ipv4);
  }
  return false;
}

function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return isPrivateIpv4(address);
  if (family === 6) return isPrivateIpv6(address);
  return true;
}

async function assertPublicUrl(url: URL, resolveHost: (hostname: string) => Promise<string[]>): Promise<void> {
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Only public HTTPS image URLs are allowed");
  if (url.port && url.port !== "443") throw new Error("Only HTTPS port 443 is allowed");
  const addresses = await resolveHost(url.hostname);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new Error("Private network image URLs are blocked");
}

export function validateImageBytes(bytes: Uint8Array, contentType: string): void {
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("Image exceeds the 5 MB limit");
  const normalized = contentType.toLowerCase();
  if (!ALLOWED_MIME.has(normalized)) throw new Error("Unsupported image content type");
  if (!matchesMagic(bytes, normalized)) throw new Error("Image content does not match its MIME type");
}

function matchesMagic(bytes: Uint8Array, contentType: string): boolean {
  if (contentType === "image/png") {
    return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  }
  if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === "image/gif") {
    const header = Buffer.from(bytes.slice(0, 6)).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (contentType === "image/webp") {
    return bytes.length >= 12 && Buffer.from(bytes.slice(0, 4)).toString("ascii") === "RIFF" && Buffer.from(bytes.slice(8, 12)).toString("ascii") === "WEBP";
  }
  return false;
}

async function readLimited(response: Response): Promise<Uint8Array> {
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_IMAGE_BYTES) throw new Error("Image exceeds the 5 MB limit");
  if (!response.body) throw new Error("Image response has no body");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("Image exceeds the 5 MB limit");
    }
    chunks.push(value);
  }
  return new Uint8Array(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))));
}

export async function safeFetchImage(
  input: string,
  signal: AbortSignal,
  dependencies: SafeImageDependencies = {},
): Promise<{ body: Uint8Array; contentType: string }> {
  const resolveHost =
    dependencies.resolveHost ??
    (async (hostname: string) => (await lookup(hostname, { all: true })).map((entry) => entry.address));
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  let current = new URL(input);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  const abortFromExternal = () => controller.abort();
  signal.addEventListener("abort", abortFromExternal, { once: true });

  try {
    for (let redirects = 0; redirects <= 3; redirects += 1) {
      await assertPublicUrl(current, resolveHost);
      const response = await fetchImpl(current, { redirect: "manual", signal: controller.signal });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || redirects === 3) throw new Error("Invalid image redirect");
        current = new URL(location, current);
        continue;
      }
      if (!response.ok) throw new Error(`Image download failed: ${response.status}`);
      const contentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
      if (!ALLOWED_MIME.has(contentType)) throw new Error("Unsupported image content type");
      const body = await readLimited(response);
      validateImageBytes(body, contentType);
      return { body, contentType };
    }
    throw new Error("Too many image redirects");
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abortFromExternal);
  }
}
