import { NextResponse, type NextRequest } from 'next/server';
import { safeEqual } from '@/lib/auth';

/**
 * Every page and API route needs a sign-in.
 *
 * The run feed shows what the agents did, and an agent's sandbox holds real
 * credentials, so nothing here is safe to serve anonymously. A person signs in
 * with HTTP Basic auth (CONSOLE_USERNAME / CONSOLE_PASSWORD). The agents call
 * two routes from inside their sandbox and present AGENT_CALLBACK_TOKEN as a
 * bearer token instead.
 *
 * Fails closed: unless both CONSOLE_USERNAME and CONSOLE_PASSWORD are set,
 * nothing is served.
 */

/** A value that is unset or still the app spec's placeholder. */
const missing = (v: string | undefined): v is undefined => !v || v === 'REPLACE_ME';

/** Routes an agent may call with its bearer token. */
function agentMayCall(req: NextRequest): boolean {
  const { pathname } = req.nextUrl;
  if (req.method === 'POST' && pathname === '/api/agent/callback') return true;
  if (req.method === 'GET' && /^\/api\/tickets\/[^/]+$/.test(pathname)) return true;
  return false;
}

function bearerOk(req: NextRequest): boolean {
  const expected = process.env.AGENT_CALLBACK_TOKEN;
  const header = req.headers.get('authorization') ?? '';
  if (missing(expected) || !/^Bearer\s+/i.test(header)) return false;
  return safeEqual(header.replace(/^Bearer\s+/i, ''), expected);
}

function basicOk(req: NextRequest, username: string, password: string): boolean {
  const header = req.headers.get('authorization') ?? '';
  if (!/^Basic\s+/i.test(header)) return false;
  let decoded = '';
  try {
    decoded = atob(header.replace(/^Basic\s+/i, ''));
  } catch {
    return false;
  }
  const i = decoded.indexOf(':');
  if (i < 0) return false;
  // Check both, always, so the response time does not reveal which was wrong.
  const userOk = safeEqual(decoded.slice(0, i), username);
  const passOk = safeEqual(decoded.slice(i + 1), password);
  return userOk && passOk;
}

export function middleware(req: NextRequest) {
  // The health check returns only `{ ok: true }`, and App Platform cannot sign in.
  if (req.nextUrl.pathname === '/api/health') return NextResponse.next();
  if (agentMayCall(req) && bearerOk(req)) return NextResponse.next();

  const username = process.env.CONSOLE_USERNAME;
  const password = process.env.CONSOLE_PASSWORD;
  if (missing(username) || missing(password)) {
    return new NextResponse(
      'This console is locked: set CONSOLE_USERNAME and CONSOLE_PASSWORD on the app to enable sign-in.\n',
      { status: 503, headers: { 'Content-Type': 'text/plain' } },
    );
  }

  if (basicOk(req, username, password)) return NextResponse.next();

  return new NextResponse('Sign-in required.\n', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="MARS ticket-to-PR console", charset="UTF-8"',
      'Content-Type': 'text/plain',
    },
  });
}

export const config = {
  // Everything except Next's own static build output.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
