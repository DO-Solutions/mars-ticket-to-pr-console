import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Liveness check for App Platform and scripts/deploy.sh. The only route that
 * needs no sign-in (see middleware.ts), so it returns nothing but a status.
 */
export function GET() {
  return NextResponse.json({ ok: true });
}
