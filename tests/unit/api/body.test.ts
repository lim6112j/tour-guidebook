import { describe, expect, it } from "vitest";
import { readJsonBody } from "@/lib/api/body";
import { PayloadTooLargeError, ValidationError } from "@/lib/trips/errors";

describe("readJsonBody", () => {
  it("parses a small JSON body", async () => {
    const request = new Request("http://localhost", { method: "POST", body: JSON.stringify({ ok: true }) });
    await expect(readJsonBody(request)).resolves.toEqual({ ok: true });
  });

  it("rejects an oversized content-length before reading", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "{}", headers: { "content-length": "1000" } });
    await expect(readJsonBody(request, 10)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it("rejects an oversized streamed body", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "x".repeat(100) });
    await expect(readJsonBody(request, 10)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it("maps malformed JSON to ValidationError", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "{bad" });
    await expect(readJsonBody(request)).rejects.toBeInstanceOf(ValidationError);
  });
});
