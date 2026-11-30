"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPicker } from "@/components/MapPicker";
import { Modal, Skel } from "@/components/ui";
import { get, post, type LocationCheck } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { useApp } from "@/lib/store";

const MAX_NOTE = 300;

/** InnZout's queue: new hotels and moved pins, oldest first. A hotel sells only once its pin is approved. */
export default function OpsLocations() {
  const { run } = useApp();
  const [rows, setRows] = useState<LocationCheck[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [rejecting, setRejecting] = useState<LocationCheck | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    const r = await run(get<LocationCheck[]>("/v1/ops/locations"));
    if (r) setRows(r); else setFailed(true);
  }, [run]);
  useEffect(() => { void load(); }, [load]);

  const decide = async (row: LocationCheck, approve: boolean, why = "") => {
    if (busy) return; // one decision at a time
    setBusy(row.id);
    // Optimistic: the card leaves the queue at once; a refusal brings it back.
    setRows((rs) => rs?.filter((x) => x.id !== row.id) ?? rs);
    const ok = await run(post(`/v1/ops/hotels/${row.id}/location`, { approve, note: why }).then(() => true),
      approve ? `${row.name}: location approved` : `${row.name}: sent back to the hotel`);
    if (!ok) void load();
    setBusy(null);
    setRejecting(null);
    setNote("");
  };

  return (
    <>
      <div className="ph"><div><h1>Location checks</h1><div className="muted sm">Check each pin is really the hotel before it is listed. Moved pins wait here too; the hotel keeps selling from its checked place meanwhile.</div></div></div>
      {!rows && !failed && (
        <div className="grid2">{[0, 1].map((i) => <div className="card" key={i}><Skel w="50%" h={18} /><div style={{ height: 10 }} /><Skel h={220} r={12} /></div>)}</div>
      )}
      {failed && <div className="card empty">Could not load the queue. <button className="btn s" onClick={() => void load()}>Try again</button></div>}
      {rows && rows.length === 0 && <div className="card empty">Nothing to check. New hotels and moved pins show up here.</div>}
      {rows && rows.length > 0 && (
        <div className="grid2">
          {rows.map((r) => {
            const moving = r.new_lat != null;
            const pin = moving ? { lat: r.new_lat!, lng: r.new_lng! } : { lat: r.lat, lng: r.lng };
            return (
              <div className="card col" key={r.id} style={{ gap: 10 }}>
                <div className="row sb wrap">
                  <div><b>{r.name}</b><div className="xs muted">{moving ? "Moved pin (grey = current checked place)" : r.location_status === "rejected" ? "Sent back before" : "New hotel"} · since {fmtDate(r.registered_at)}</div></div>
                  <a className="btn g s" href={`https://www.google.com/maps?q=${pin.lat},${pin.lng}`} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
                </div>
                <MapPicker value={pin} other={moving ? { lat: r.lat, lng: r.lng } : null} readOnly height={220} label={`Pin of ${r.name}`} />
                <div className="sm">{[r.address, r.area].filter(Boolean).join(", ") || "No address given"}</div>
                <div className="xs muted">Phone {r.phone || "—"} · FSSAI {r.fssai || "not given"} · {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}</div>
                <div className="row">
                  <button className="btn o grow" disabled={!!busy} onClick={() => { setRejecting(r); setNote(""); }}>Send back</button>
                  <button className="btn grow" disabled={!!busy} onClick={() => void decide(r, true)}>{busy === r.id ? "Saving…" : "Approve location"}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {rejecting && (
        <Modal onClose={() => setRejecting(null)}>
          <h2 style={{ marginBottom: 12 }}>Send back {rejecting.name}</h2>
          <label className="fl" htmlFor="rej_note">What should the hotel fix?</label>
          <textarea className="fld" id="rej_note" rows={3} maxLength={MAX_NOTE} placeholder="For example: the pin is on the main road, not at the shop entrance."
            value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="xs muted" style={{ textAlign: "right" }}>{note.length}/{MAX_NOTE}</div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn o grow" onClick={() => setRejecting(null)}>Cancel</button>
            <button className="btn red grow" disabled={!note.trim() || !!busy} onClick={() => void decide(rejecting, false, note.trim())}>Send back</button>
          </div>
        </Modal>
      )}
    </>
  );
}
