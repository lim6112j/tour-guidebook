import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assets } from "@/lib/db/schema";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { createAssetStore } from "@/lib/assets/store";
import { NotFoundError } from "@/lib/trips/errors";

type Context = { params: Promise<{ key: string[] }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { key: parts } = await context.params;
    const key = parts.join("/");
    const [asset] = await db.select().from(assets).where(eq(assets.key, key)).limit(1);
    if (!asset || asset.userId !== userId) throw new NotFoundError("에셋을 찾을 수 없습니다.");
    const body = await createAssetStore().get(key);
    const bytes = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": asset.contentType,
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
