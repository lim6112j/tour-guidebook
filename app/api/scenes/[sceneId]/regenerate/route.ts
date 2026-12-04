import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/body";
import { regenerateScene } from "@/lib/trips/service";

type Context = { params: Promise<{ sceneId: string }> };

export async function POST(request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { sceneId } = await context.params;
    const body = z.object({ reason: z.string() }).parse(await readJsonBody(request));
    const result = await regenerateScene(userId, sceneId, body.reason);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
