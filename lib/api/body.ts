import { PayloadTooLargeError, ValidationError } from "@/lib/trips/errors";

export async function readJsonBody(request: Request, maxBytes = 32_768): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxBytes) throw new PayloadTooLargeError();
  if (!request.body) throw new ValidationError("요청 본문이 비어 있습니다.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }

  try {
    return JSON.parse(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8"));
  } catch {
    throw new ValidationError("JSON 요청을 해석하지 못했습니다.");
  }
}
