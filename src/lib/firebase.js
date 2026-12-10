"use client";

// Firebase is started only in the browser, and only when first needed.
// The config values come from .env.local (NEXT_PUBLIC_FIREBASE_*).

import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let app;
function getApp() {
  if (!firebaseConfigured) {
    throw new Error("Firebase is not configured. Fill in NEXT_PUBLIC_FIREBASE_* in .env.local and restart the server.");
  }
  if (!app) app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return app;
}

export function auth() {
  return getAuth(getApp());
}

export function db() {
  return getFirestore(getApp());
}
