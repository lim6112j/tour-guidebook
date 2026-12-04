import { describe, expect, it, vi } from "vitest";
import { safeFetchImage } from "@/lib/assets/safe-image";

const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nKsAAAAASUVORK5CYII=";
const pngBytes = new Uint8Array(Buffer.from(pngBase64, "base64"));

function pngResponse() {
  return new Response(pngBytes, { status: 200, headers: { "content-type": "image/png", "content-length": String(pngBytes.length) } });
}

describe("safeFetchImage", () => {
  it("rejects non-HTTPS URLs", async () => {
    await expect(safeFetchImage("http://example.com/a.png", new AbortController().signal, { resolveHost: async () => ["93.184.216.34"], fetchImpl: vi.fn() })).rejects.toThrow();
  });

  it("rejects private and link-local destinations", async () => {
    await expect(safeFetchImage("https://127.0.0.1/a.png", new AbortController().signal, { resolveHost: async () => ["127.0.0.1"], fetchImpl: vi.fn() })).rejects.toThrow();
    await expect(safeFetchImage("https://example.com/a.png", new AbortController().signal, { resolveHost: async () => ["169.254.169.254"], fetchImpl: vi.fn() })).rejects.toThrow();
  });

  it("revalidates redirect destinations", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://127.0.0.1/internal" } }));
    await expect(safeFetchImage("https://example.com/a.png", new AbortController().signal, { resolveHost: async () => ["93.184.216.34"], fetchImpl })).rejects.toThrow();
  });

  it("rejects oversized responses before reading the body", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 200, headers: { "content-type": "image/png", "content-length": String(6 * 1024 * 1024) } }));
    await expect(safeFetchImage("https://example.com/a.png", new AbortController().signal, { resolveHost: async () => ["93.184.216.34"], fetchImpl })).rejects.toThrow();
  });

  it("rejects non-image MIME types", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("hello", { status: 200, headers: { "content-type": "text/html" } }));
    await expect(safeFetchImage("https://example.com/a.png", new AbortController().signal, { resolveHost: async () => ["93.184.216.34"], fetchImpl })).rejects.toThrow();
  });

  it("downloads a valid public PNG", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(pngResponse());
    const result = await safeFetchImage("https://example.com/a.png", new AbortController().signal, { resolveHost: async () => ["93.184.216.34"], fetchImpl });
    expect(result.contentType).toBe("image/png");
    expect(Array.from(result.body)).toEqual(Array.from(pngBytes));
  });
});
