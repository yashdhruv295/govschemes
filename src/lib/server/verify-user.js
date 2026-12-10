// SERVER ONLY. Checks the Firebase ID token sent by the browser, so only logged-in
// users of YOUR project can use the Gemini and Bhashini keys through our API routes.
// No service account needed: Google's public keys are enough.

import { createRemoteJWKSet, jwtVerify } from "jose";

const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

export async function verifyUser(request) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token || !projectId) return null;
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    return payload.sub ? { uid: payload.sub } : null;
  } catch {
    return null;
  }
}

// Very simple rate limit: max N requests per user per minute (resets when the server restarts).
const hits = new Map();
export function rateLimited(uid, max = 20) {
  const now = Date.now();
  const list = (hits.get(uid) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(uid, list);
  return list.length > max;
}
