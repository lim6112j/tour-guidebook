import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { deleteTripForOwner, getTripForOwner } from "@/lib/trips/service";
import { NotFoundError } from "@/lib/trips/errors";

type Context = { params: Promise<{ tripId: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { tripId } = await context.params;
    const trip = await getTripForOwner(userId, tripId);
    if (!trip) throw new NotFoundError("완성된 여행 화첩을 찾을 수 없습니다.");
    return NextResponse.json(trip);
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const userId = await requireUserId();
    const { tripId } = await context.params;
    await deleteTripForOwner(userId, tripId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error);
  }
}
