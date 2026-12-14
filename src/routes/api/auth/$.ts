import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";
import { nativePreflightResponse, withNativeCors } from "@/lib/auth/native-cors";

/**
 * Better Auth handler. The standalone native app (origin
 * https://localhost) signs in cross-origin with a bearer token, so its
 * preflights are answered directly and its responses carry scoped CORS
 * headers (see native-cors). Every other origin is unchanged: no CORS
 * headers, and OPTIONS stays a 405 as before.
 */
async function handleAuth(request: Request): Promise<Response> {
  return withNativeCors(request, await auth.handler(request));
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleAuth(request),
      POST: ({ request }) => handleAuth(request),
      OPTIONS: ({ request }) =>
        nativePreflightResponse(request) ??
        new Response(null, { status: 405, headers: { Allow: "GET, POST" } }),
    },
  },
});
