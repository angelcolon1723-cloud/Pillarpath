import { createFileRoute } from "@tanstack/react-router";
import { handleNativeRequest } from "@/lib/native/native-api.server";

/**
 * Native API v1 catch-all — see `@/lib/native/native-api.server` for the
 * endpoint table, bearer auth, and scoped CORS contract.
 */
export const Route = createFileRoute("/api/native/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleNativeRequest(request),
      POST: ({ request }) => handleNativeRequest(request),
      PUT: ({ request }) => handleNativeRequest(request),
      OPTIONS: ({ request }) => handleNativeRequest(request),
      // So unsupported methods get the JSON 405, not the SPA shell.
      DELETE: ({ request }) => handleNativeRequest(request),
      PATCH: ({ request }) => handleNativeRequest(request),
    },
  },
});
