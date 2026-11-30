"use client";

import { useState } from "react";
import { MapPicker, type Pin } from "@/components/MapPicker";
import { Switch } from "@/components/ui";
import { findMe, locationMessage } from "@/lib/location";
import { findAddress } from "@/lib/googleMaps";
import { patch, put, type Hotel, type Hours } from "@/lib/api";
import { DAYS } from "@/lib/content";
import { check, LIMITS, onlyDigits, rupees } from "@/lib/validate";
import { useApp } from "@/lib/store";

// Monday first, like a printed timetable.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

const FOOD_TYPE: Record<Hotel["food_type"], string> = { veg: "Pure veg", nonveg: "Non-veg", both: "Both" };

// The form starts from the saved hotel (and again on Cancel).
const formOf = (h: Hotel) => ({
  name: h.name, phone: h.phone, address: h.address, area: h.area, fssai: h.fssai,
  food_type: h.food_type, prep_min: h.prep_min, pack_fee: h.pack_fee, upi: h.upi,
});
const hoursOf = (h: Hotel): Hours[] => WEEK.map((d) => h.hours.find((x) => x.dow === d) ?? { dow: d, is_open: true, opens: "10:30", closes: "22:30" });
// The pin shown: a moved one still waiting for InnZout's check, else the checked one.
const pinOf = (h: Hotel): Pin => (h.new_lat != null ? { lat: h.new_lat, lng: h.new_lng! } : { lat: h.lat, lng: h.lng });

export default function SettingsPage() {
  const { hotel, setHotel, sound, setSound, beep, run, toast } = useApp();
  // Read-only until "Edit details": nothing changes by a stray click. Edits are a copy until Save.
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState(() => formOf(hotel!));
  const [hours, setHours] = useState<Hours[]>(() => hoursOf(hotel!));
  const shownPin = pinOf(hotel!);
  const [pin, setPin] = useState<Pin>(shownPin);
  const [locating, setLocating] = useState(false);
  const [finding, setFinding] = useState(false);
  const [busy, setBusy] = useState(false);
  const moved = pin.lat !== shownPin.lat || pin.lng !== shownPin.lng;
  const locate = async () => {
    setLocating(true);
    try { setPin(await findMe()); } catch (e) { toast((e as Error).message); } finally { setLocating(false); }
  };
  const findOnMap = async () => {
    setFinding(true);
    try {
      setPin(await findAddress([f.address, f.area].map((x) => x.trim()).filter(Boolean).join(", ")));
      toast("Pin placed at your address. Drag it onto the hotel's entrance.");
    } catch (e) { toast((e as Error).message); } finally { setFinding(false); }
  };
  const reset = () => { setF(formOf(hotel!)); setHours(hoursOf(hotel!)); setPin(pinOf(hotel!)); };
  const startEdit = () => { reset(); setEditing(true); };
  const cancel = () => { reset(); setEditing(false); };
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const setHour = (dow: number, p: Partial<Hours>) => setHours((hs) => hs.map((h) => (h.dow === dow ? { ...h, ...p } : h)));

  const save = async () => {
    if (busy) return; // no double submit
    if (f.prep_min < 5) return toast("Preparation time is 5 to 90 minutes");
    const bad = check.required(f.name, "the hotel name") || check.phone(f.phone) || check.fssai(f.fssai) || check.upi(f.upi);
    if (bad) return toast(bad);
    if (hours.some((h) => h.is_open && h.opens >= h.closes)) return toast("Each open day must open before it closes");
    setBusy(true);
    // The pin goes only when it moved: a new pin waits for InnZout's check before it counts.
    const h = await run(patch<Hotel>("/v1/hotel/me", { ...f, name: f.name.trim(), ...(moved ? pin : {}) }));
    const hs = h && (await run(put<Hours[]>("/v1/hotel/me/hours", hours)));
    setBusy(false);
    if (h && hs) {
      setHotel({ ...h, hours: hs });
      setEditing(false);
      toast(moved ? "Saved. InnZout will check your new location." : "Store settings saved");
    }
  };

  // Per-field limits and filters, so a value can never be longer or stranger than the API accepts.
  const FIELD = {
    name: { max: LIMITS.name, digits: false, err: () => check.required(f.name, "the hotel name") },
    phone: { max: LIMITS.phone, digits: true, err: () => (f.phone.length === LIMITS.phone || !f.phone ? check.phone(f.phone) : "") },
    address: { max: LIMITS.address, digits: false, err: () => "" },
    area: { max: LIMITS.area, digits: false, err: () => "" },
    fssai: { max: LIMITS.fssai, digits: true, err: () => (f.fssai.length === LIMITS.fssai ? check.fssai(f.fssai) : "") },
    upi: { max: LIMITS.upi, digits: false, err: () => (f.upi.includes("@") ? check.upi(f.upi) : "") },
  } as const;
  // Read-only: the saved value as text (an empty one says so instead of a blank).
  const shown = (label: string, value: string) => (
    <div><div className="fl">{label}</div><div className="ro">{value || <span className="muted">Not added</span>}</div></div>
  );
  const text = (label: string, k: keyof typeof FIELD, type = "text") => {
    if (!editing) return shown(label, String(f[k]));
    const { max, digits, err } = FIELD[k];
    const msg = err();
    return (
      <div>
        <label className="fl" htmlFor={`s_${k}`}>{label}</label>
        <input className="fld" id={`s_${k}`} type={type} maxLength={max} inputMode={digits ? "numeric" : undefined} aria-invalid={!!msg}
          value={f[k]} onChange={(e) => set(k, digits ? onlyDigits(e.target.value, max) : e.target.value)} />
        {msg && <div className="err">{msg}</div>}
      </div>
    );
  };

  return (
    <>
      <div className="ph">
        <div><h1>Store settings</h1><div className="muted sm">Your hotel details, opening hours and order settings.</div></div>
        {editing ? (
          <div className="row" style={{ gap: 8 }}>
            <button className="btn g" onClick={cancel} disabled={busy}>Cancel</button>
            <button className="btn" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          </div>
        ) : (
          <button className="btn o" onClick={startEdit}>Edit details</button>
        )}
      </div>
      <div className="grid2">
        <div className="col" style={{ gap: 16 }}>
          <div className="card">
            <div className="bh" style={{ fontSize: 18, marginBottom: 12 }}>Hotel details</div>
            <div className="col" style={{ gap: 12 }}>
              {text("Hotel name", "name")}
              {text("Phone number", "phone", "tel")}
              {text("Address", "address")}
              {text("Area", "area")}
              {text("FSSAI licence number", "fssai")}
              {editing ? (
                <div>
                  <label className="fl" htmlFor="s_type">Food type</label>
                  <select className="fld" id="s_type" value={f.food_type} onChange={(e) => set("food_type", e.target.value as Hotel["food_type"])}>
                    <option value="veg">Pure veg</option><option value="nonveg">Non-veg</option><option value="both">Both</option>
                  </select>
                </div>
              ) : shown("Food type", FOOD_TYPE[f.food_type])}
            </div>
          </div>
          <div className="card">
            <div className="row sb wrap" style={{ marginBottom: 12 }}>
              <div className="bh" style={{ fontSize: 18 }}>Location</div>
              {editing && (
                <div className="row wrap" style={{ gap: 8 }}>
                  <button className="btn o s" onClick={findOnMap} disabled={finding || !f.address.trim()}>{finding ? "Finding…" : "Find address on map"}</button>
                  <button className="btn g s" onClick={locate} disabled={locating}>{locating ? "Finding you…" : "Use my location"}</button>
                </div>
              )}
            </div>
            {(() => { const m = locationMessage(hotel!); return m ? <div className={`banner ${m.tone === "warn" ? "warn" : "info"} sm`} style={{ marginBottom: 10 }}>{m.text}</div> : null; })()}
            {/* Rebuilt when editing starts or stops: the pin can be dragged only while editing. */}
            <MapPicker key={editing ? "edit" : "view"} value={pin} onChange={setPin} readOnly={!editing} />
            <div className="xs muted" style={{ marginTop: 6 }}>
              {!editing ? "Edit details to move the pin." : moved ? "Save to send the new pin to InnZout. Orders keep coming at your checked location until it is approved." : "Find your address or tap the map, then drag the pin onto your hotel's entrance."}
            </div>
          </div>
          <div className="card">
            <div className="bh" style={{ fontSize: 18, marginBottom: 12 }}>Orders</div>
            <div className="col" style={{ gap: 12 }}>
              {editing ? (
                <>
              <div><label className="fl" htmlFor="s_prep">Usual preparation time (minutes)</label><input className="fld" id="s_prep" inputMode="numeric" maxLength={2} value={f.prep_min || ""} onChange={(e) => set("prep_min", rupees(e.target.value, 90))} aria-invalid={f.prep_min < 5} />{f.prep_min < 5 && <div className="err">Between 5 and 90 minutes.</div>}</div>
              <div><label className="fl" htmlFor="s_pack">Packaging charge per order (₹)</label><input className="fld" id="s_pack" inputMode="numeric" maxLength={2} value={f.pack_fee} onChange={(e) => set("pack_fee", rupees(e.target.value, LIMITS.packFeeMax))} /><div className="xs muted">₹0 to ₹{LIMITS.packFeeMax}</div></div>
                </>
              ) : (
                <>
                  {shown("Usual preparation time", `${f.prep_min} minutes`)}
                  {shown("Packaging charge per order", `₹${f.pack_fee}`)}
                </>
              )}
              <div className="row sb">
                <div><b>Order alert sound</b><div className="xs muted">Plays on this device when a new order arrives</div></div>
                <Switch on={sound} label="Order sound" onChange={() => { setSound(!sound); if (!sound) setTimeout(beep, 50); }} />
              </div>
            </div>
          </div>
          <div className="card">
            <div className="bh" style={{ fontSize: 18, marginBottom: 12 }}>Payout details</div>
            {text("UPI ID", "upi")}
            <div className="xs muted" style={{ marginTop: 8 }}>To add or change a bank account, contact InnTown support.</div>
          </div>
        </div>
        <div className="card" style={{ alignSelf: "start" }}>
          <div className="bh" style={{ fontSize: 18, marginBottom: 4 }}>Opening hours</div>
          <div className="xs muted" style={{ marginBottom: 10 }}>Customers can only order during these hours when your store is switched to Open.</div>
          {!editing && hours.map((h) => (
            <div className="row hours" key={h.dow}>
              <b style={{ width: 44 }}>{DAYS[h.dow]}</b>
              <span className={h.is_open ? "" : "muted"}>{h.is_open ? `${h.opens} to ${h.closes}` : "Closed all day"}</span>
            </div>
          ))}
          {editing && hours.map((h) => (
            <div className="row hours" key={h.dow}>
              <b style={{ width: 44 }}>{DAYS[h.dow]}</b>
              <Switch on={h.is_open} label={`${DAYS[h.dow]} open`} onChange={() => setHour(h.dow, { is_open: !h.is_open })} />
              {h.is_open ? (
                <>
                  <input className="fld" type="time" value={h.opens} aria-label={`${DAYS[h.dow]} opens`} onChange={(e) => setHour(h.dow, { opens: e.target.value })} />
                  <span className="muted">to</span>
                  <input className="fld" type="time" value={h.closes} aria-label={`${DAYS[h.dow]} closes`} onChange={(e) => setHour(h.dow, { closes: e.target.value })} />
                </>
              ) : <span className="muted sm">Closed all day</span>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
