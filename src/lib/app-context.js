"use client";

// One place that keeps the logged-in user and all their data in sync with Firestore.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection, doc, getDoc, getDocs, onSnapshot, setDoc, addDoc, deleteDoc, updateDoc, serverTimestamp,
} from "firebase/firestore";
import { auth, db, firebaseConfigured } from "./firebase";
import { mergeSchemes } from "./scheme-source";

const localSchemes = mergeSchemes([]);

const AppContext = createContext(null);

export const HOUSEHOLD_FIELDS = [
  "state", "district", "area", "category", "minority", "incomeRange", "rationCard", "ownsPuccaHouse",
  "familySize", "daughterUnder10", "taxPayerInFamily", "govtEmployeeInFamily",
];

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState(undefined); // undefined = loading, null = no profile yet
  const [family, setFamily] = useState([]);
  const [saved, setSaved] = useState([]);
  const [applications, setApplications] = useState([]);
  const [schemes, setSchemes] = useState(localSchemes); // show built-in schemes at once (no "0+" flash)
  const [schemesFromDb, setSchemesFromDb] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);

  // 1. Watch login state
  useEffect(() => {
    if (!firebaseConfigured) {
      setAuthLoading(false);
      return;
    }
    return onAuthStateChanged(auth(), (u) => {
      // FIX (returning user): on login, mark profile + admin check as "loading" in the SAME update as the user.
      // Earlier the old logged-out value (profile = null) was still there for one render, so the login page
      // thought "no profile" and sent returning users to the empty form.
      if (u) {
        setProfile(undefined);
        setAdminChecked(false);
      }
      setUser(u);
      setAuthLoading(false);
      if (!u) {
        setProfile(null);
        setFamily([]);
        setSaved([]);
        setApplications([]);
        setIsAdmin(false);
        setAdminChecked(true);
      }
    });
  }, []);

  // 2. Schemes: built-in schemes (data/schemes.json) + admin schemes from Firestore, merged.
  //    LIVE listener, so a scheme the admin adds shows up for users instantly.
  const applySchemeDocs = useCallback((docs) => {
    const fromDb = docs.map((d) => ({ id: d.id, ...d.data() }));
    setSchemes(mergeSchemes(fromDb));
    setSchemesFromDb(fromDb.length > 0);
  }, []);

  useEffect(() => {
    if (!firebaseConfigured) {
      setSchemes(localSchemes);
      return;
    }
    let unsub = () => {};
    try {
      unsub = onSnapshot(
        collection(db(), "schemes"),
        (snap) => applySchemeDocs(snap.docs),
        () => setSchemes(localSchemes)
      );
    } catch {
      setSchemes(localSchemes);
    }
    return () => unsub();
  }, [applySchemeDocs]);

  // Kept for older code: schemes are live now, this just reloads once.
  const loadSchemes = useCallback(async () => {
    if (!firebaseConfigured) return;
    try {
      const snap = await getDocs(collection(db(), "schemes"));
      applySchemeDocs(snap.docs);
    } catch {}
  }, [applySchemeDocs]);

  // 3. Live user data
  useEffect(() => {
    if (!user) return;
    const d = db();
    const uid = user.uid;
    const unsubs = [
      onSnapshot(doc(d, "users", uid), { includeMetadataChanges: true }, (s) => {
        // An empty answer from the local cache is not trusted (wait for the server), so a saved profile is never missed
        if (!s.exists() && s.metadata.fromCache) return;
        setProfile(s.exists() ? s.data() : null);
      }),
      onSnapshot(collection(d, "users", uid, "family"), (s) => setFamily(s.docs.map((x) => ({ id: x.id, ...x.data() })))),
      onSnapshot(collection(d, "users", uid, "saved"), (s) => setSaved(s.docs.map((x) => ({ id: x.id, ...x.data() })))),
      onSnapshot(collection(d, "users", uid, "applications"), (s) =>
        setApplications(s.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => (b.appliedOn || "").localeCompare(a.appliedOn || "")))
      ),
    ];
    setAdminChecked(false);
    isAdminUser(uid).then((yes) => {
      setIsAdmin(yes);
      setAdminChecked(true);
    });
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const actions = useMemo(() => {
    const uid = () => user?.uid;
    return {
      saveProfile: (data) => setDoc(doc(db(), "users", uid()), { ...data, updatedAt: serverTimestamp() }, { merge: true }),
      addMember: (data) => addDoc(collection(db(), "users", uid(), "family"), { ...data, createdAt: serverTimestamp() }),
      updateMember: (id, data) => setDoc(doc(db(), "users", uid(), "family", id), data, { merge: true }),
      deleteMember: (id) => deleteDoc(doc(db(), "users", uid(), "family", id)),
      toggleSaved: (schemeId) => {
        const ref = doc(db(), "users", uid(), "saved", schemeId);
        return saved.some((s) => s.id === schemeId) ? deleteDoc(ref) : setDoc(ref, { savedAt: serverTimestamp() });
      },
      addApplication: (data) => addDoc(collection(db(), "users", uid(), "applications"), { ...data, createdAt: serverTimestamp() }),
      updateApplication: (id, data) => updateDoc(doc(db(), "users", uid(), "applications", id), data),
      deleteApplication: (id) => deleteDoc(doc(db(), "users", uid(), "applications", id)),
      setDocReady: (docId, ready) => {
        const current = new Set(profile?.docsReady || []);
        ready ? current.add(docId) : current.delete(docId);
        return setDoc(doc(db(), "users", uid()), { docsReady: [...current] }, { merge: true });
      },
      logout: () => signOut(auth()),
    };
  }, [user, saved, profile]);

  // Everyone whose schemes we check: the user + family members.
  // Family members share the household details (state, income, ration card…) from the main profile.
  const people = useMemo(() => {
    if (!profile) return [];
    const household = {};
    HOUSEHOLD_FIELDS.forEach((f) => { if (profile[f] !== undefined) household[f] = profile[f]; });
    return [{ id: "self", relation: "self", ...profile }, ...family.map((m) => ({ ...household, ...m }))];
  }, [profile, family]);

  const value = {
    user, authLoading, profile, family, people, saved, applications, schemes, schemesFromDb, isAdmin, adminChecked,
    firebaseConfigured, loadSchemes, ...actions,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

/** True if this user has a document in the "admins" collection. */
export async function isAdminUser(uid) {
  try {
    const s = await getDoc(doc(db(), "admins", uid));
    return s.exists();
  } catch {
    return false;
  }
}

/** Firebase ID token, sent to our own API routes so only logged-in users can use the AI and translation keys. */
export async function getIdToken() {
  const u = auth().currentUser;
  return u ? u.getIdToken() : null;
}
