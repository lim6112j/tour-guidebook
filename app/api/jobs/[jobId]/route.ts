import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { getJobForOwner } from "@/lib/trips/service";

type Context = { params: Promise<{ jobId: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { jobId } = await context.params;
    return NextResponse.json(await getJobForOwner(userId, jobId));
  } catch (error) {
    return apiError(error);
  }
}
