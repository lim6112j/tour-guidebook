import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { retryJobForOwner } from "@/lib/trips/service";

type Context = { params: Promise<{ jobId: string }> };

export async function POST(_request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { jobId } = await context.params;
    return NextResponse.json(await retryJobForOwner(userId, jobId));
  } catch (error) {
    return apiError(error);
  }
}
