import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { restoreTripVersion } from "@/lib/trips/service";

type Context = { params: Promise<{ tripId: string; versionId: string }> };

export async function POST(_request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { tripId, versionId } = await context.params;
    await restoreTripVersion(userId, tripId, versionId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error);
  }
}
