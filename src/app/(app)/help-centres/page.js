"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import Icon from "@/components/Icon";
import { PageTitle } from "@/components/ui";
import { db } from "@/lib/firebase";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="h-[340px] rounded-2xl bg-line" /> });

function distanceKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export default function HelpCentresPage() {
  const { t } = useLang();
  const { profile } = useApp();
  const [centers, setCenters] = useState([]);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const snap = await getDocs(collection(db(), "helpCenters"));
        setCenters(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.lat && c.lng));
      } catch {
        setCenters([]);
      }
    }
    load();
  }, []);

  const locate = () => {
    if (!navigator.geolocation) return setError(t("help.locationDenied"));
    navigator.geolocation.getCurrentPosition(
      (pos) => { setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setError(""); },
      () => setError(t("help.locationDenied")),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const list = useMemo(() => {
    let l = centers;
    if (!me && profile.district) {
      const inDistrict = centers.filter((c) => c.district === profile.district);
      if (inDistrict.length) l = inDistrict;
    }
    return l
      .map((c) => ({ ...c, km: me ? distanceKm(me, c) : null }))
      .sort((a, b) => (a.km ?? 0) - (b.km ?? 0))
      .slice(0, 20);
  }, [centers, me, profile.district]);

  const mapsSearch = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `Common Service Centre ${profile.district || ""} ${profile.state || ""}`.trim()
  )}`;

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("help.title")} sub={t("help.sub")} />

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={locate}><Icon name="pin" size={18} /> {t("help.useLocation")}</button>
        <a className="btn" href={mapsSearch} target="_blank" rel="noopener noreferrer">{t("help.searchMaps")} <Icon name="external" size={16} /></a>
      </div>
      {error && <p className="text-sm font-semibold text-bad">{error}</p>}

      <MapView centers={list} me={me} />

      {list.length === 0 ? (
        <p className="card text-muted">{t("help.none")}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((c) => (
            <section key={c.id} className="card flex flex-col gap-1.5">
              <h2 className="font-bold">{c.name}</h2>
              <p className="text-sm text-muted">{c.type}{c.km != null ? ` · ${t("help.km", { n: c.km.toFixed(1) })}` : ""}</p>
              <p className="text-sm">{c.address}</p>
              {c.timings && <p className="text-sm text-muted">{c.timings}</p>}
              <div className="mt-1 flex flex-wrap gap-2">
                <a className="btn" href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`} target="_blank" rel="noopener noreferrer">
                  {t("help.directions")}
                </a>
                {c.phone && <a className="btn" href={`tel:${c.phone}`}>{c.phone}</a>}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
