import { NextResponse } from "next/server";

interface ApiMeta {
  requestId: string;
  page?: {
    limit: number;
    nextCursor: string | null;
  };
}

export function successResponse<T>(
  data: T,
  requestId: string,
  init?: ResponseInit,
): NextResponse {
  return NextResponse.json(
    { data, meta: { requestId } satisfies ApiMeta },
    init,
  );
}

export function errorResponse(
  code: string,
  message: string,
  requestId: string,
  status: number,
  details: Array<{ field?: string; issue: string }> = [],
): NextResponse {
  return NextResponse.json(
    {
      error: { code, message, details },
      meta: { requestId },
    },
    { status },
  );
}
