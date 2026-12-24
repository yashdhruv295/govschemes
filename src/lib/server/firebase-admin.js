// SERVER ONLY. Firebase Admin SDK, used by the daily AI scheme bot.
// The bot runs with no user logged in, so it needs a service account to write to Firestore.
//
// Setup (once):
//   Firebase Console -> Project settings -> Service accounts -> "Generate new private key" -> a .json file downloads.
//   Turn it into one line of base64:
//     Windows PowerShell:  [Convert]::ToBase64String([IO.File]::ReadAllBytes("key.json")) | Set-Clipboard
//     Mac / Linux:         base64 -i key.json | tr -d '\n'
//   Paste it as FIREBASE_SERVICE_ACCOUNT_BASE64 in .env.local AND in Vercel -> Settings -> Environment Variables.
//   NEVER commit the .json file or this value to GitHub.

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

let cached = null;

export function adminConfigured() {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64);
}

export function adminDb() {
  if (cached) return cached;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!b64) throw Object.assign(new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 is missing. See src/lib/server/firebase-admin.js"), { status: 500 });
  let account;
  try {
    account = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  } catch {
    throw Object.assign(new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 is not valid base64 JSON."), { status: 500 });
  }
  const app = getApps()[0] || initializeApp({ credential: cert(account), projectId: account.project_id });
  cached = getFirestore(app);
  return cached;
}

/** true if this uid has a document in the "admins" collection */
export async function isAdminUid(uid) {
  if (!uid) return false;
  const snap = await adminDb().doc(`admins/${uid}`).get();
  return snap.exists;
}
