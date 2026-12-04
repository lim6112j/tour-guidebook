import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/body";
import { regenerateTrip } from "@/lib/trips/service";

type Context = { params: Promise<{ tripId: string }> };

export async function POST(request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { tripId } = await context.params;
    const body = z.object({ reason: z.string() }).parse(await readJsonBody(request));
    const result = await regenerateTrip(userId, tripId, body.reason);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
