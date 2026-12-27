"use client";

// Admin area layout. Separate from the user area: admins don't need a user profile.
// Only logged-in accounts that have a document in the Firestore "admins" collection can see it.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Icon from "@/components/Icon";
import ThemeToggle from "@/components/ThemeToggle";
import { Loading } from "@/components/ui";
import { useApp } from "@/lib/app-context";

export default function AdminLayout({ children }) {
  const { user, authLoading, isAdmin, adminChecked, logout, firebaseConfigured } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && (!firebaseConfigured || !user)) router.replace("/login?admin=1");
  }, [authLoading, user, router, firebaseConfigured]);

  if (authLoading || !user || !adminChecked) return <Loading />;

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <div className="card flex flex-col gap-3">
          <h1 className="text-xl font-bold">Admin access needed</h1>
          <p>You are logged in, but this account is not an admin.</p>
          <p>Your UID: <code className="break-all rounded bg-page px-2 py-1">{user.uid}</code></p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Firebase Console → Firestore → Start collection <b>admins</b></li>
            <li>Document ID = the UID above → add a field <code>role</code> = <code>admin</code> → Save</li>
            <li>Reload this page</li>
          </ol>
          <div className="flex gap-2">
            <button className="btn" onClick={() => window.location.reload()}>Reload</button>
            <button className="btn" onClick={async () => { await logout(); router.replace("/login?admin=1"); }}>Log out</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="glass sticky top-0 z-20 border-b border-line/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <div className="hero-gradient flex h-10 w-10 items-center justify-center rounded-2xl text-white"><Icon name="settings" size={22} /></div>
            <div>
              <div className="font-bold leading-tight">Admin panel</div>
              <div className="text-xs text-muted">{user.email || user.phoneNumber}</div>
            </div>
          </Link>
          <div className="ml-auto flex flex-wrap gap-2">
            <ThemeToggle />
            <Link href="/schemes" className="btn" target="_blank">View website <Icon name="external" size={16} /></Link>
            <button className="btn" onClick={async () => { await logout(); router.replace("/login?admin=1"); }}>
              <Icon name="logout" size={18} /> Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
