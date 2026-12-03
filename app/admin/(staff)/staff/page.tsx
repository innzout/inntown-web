"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPicker, type Pin } from "@/components/MapPicker";
import { ConfirmModal, Modal, SkelRows } from "@/components/ui";
import { ApiError, staffApi, type StaffMember, type StaffRole, type StaffRoleInfo } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { findAddress } from "@/lib/googleMaps";
import { useApp } from "@/lib/store";
import { check, LIMITS, onlyDigits } from "@/lib/validate";

// What each role is for, in one line (the permissions themselves come from the API).
const ROLE_HELP: Record<StaffRole, string> = {
  super_admin: "Everything, including staff and settings.",
  ops_manager: "Runs the day: orders, approvals, blocking users, money. Not staff.",
  field_exec: "Visits hotels and partners: approves them and map pins in their zone only.",
  support: "Complaints: orders, customers, tickets. No approvals, no money.",
  finance: "Accounts: commission, payouts, ledgers. Read-only otherwise.",
};
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const NAME_MIN = 2, NAME_MAX = 60, ZONE_MIN = 1, ZONE_MAX = 200, ZONE_NAME_MAX = 60, DEFAULT_KM = 15;

interface Form { id?: string; name: string; username: string; phone: string; role: StaffRole; zoneName: string; km: string; pin: Pin | null }
const empty: Form = { name: "", username: "", phone: "", role: "support", zoneName: "", km: String(DEFAULT_KM), pin: null };

/** Super admins: create staff with a role (and a zone for field executives), reset passwords, turn accounts off. */
export default function StaffPage() {
  const { staff: me, run, toast } = useApp();
  const [rows, setRows] = useState<StaffMember[] | null>(null);
  const [roles, setRoles] = useState<StaffRoleInfo[]>([]);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [finding, setFinding] = useState(false);
  const [secret, setSecret] = useState<{ who: StaffMember; temp: string } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "off" | "reset"; who: StaffMember } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await staffApi.list();
      setRows(r.items);
      setRoles(r.roles);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => (f ? { ...f, [k]: v } : f)); setFormErr(""); };

  // Field checks, shown as the admin types; Save stays off until they pass.
  const errs = form ? {
    name: form.name.trim().length < NAME_MIN ? `Name is ${NAME_MIN} to ${NAME_MAX} characters.` : "",
    username: form.id ? "" : !USERNAME.test(form.username) ? "3 to 32: small letters, numbers, dot, dash or underscore." : "",
    phone: form.id ? "" : check.phone(form.phone),
    zone: form.role !== "field_exec" ? ""
      : !form.pin ? "Put the zone's centre on the map."
      : !(Number(form.km) >= ZONE_MIN && Number(form.km) <= ZONE_MAX) ? `Radius is ${ZONE_MIN} to ${ZONE_MAX} km.` : "",
  } : { name: "", username: "", phone: "", zone: "" };
  const formOk = !!form && !Object.values(errs).some(Boolean);

  const save = async () => {
    if (!form || busy || !formOk) return;
    setBusy(true);
    setFormErr("");
    const zone = form.role === "field_exec" && form.pin ? { lat: form.pin.lat, lng: form.pin.lng, km: Number(form.km), name: form.zoneName.trim() } : undefined;
    try {
      if (form.id) {
        await staffApi.update(form.id, { name: form.name.trim(), role: form.role, zone });
        toast("Staff member updated");
      } else {
        const r = await staffApi.create({ name: form.name.trim(), username: form.username, phone: form.phone, role: form.role, zone });
        setSecret({ who: r.member, temp: r.temp_password });
      }
      setForm(null);
      void load();
    } catch (e) {
      setFormErr(e instanceof ApiError ? e.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async (who: StaffMember) => {
    const r = await run(staffApi.resetPassword(who.id));
    if (r) { setSecret({ who: r.member, temp: r.temp_password }); void load(); }
  };
  const setActive = async (who: StaffMember, active: boolean) => {
    if (await run(staffApi.setActive(who.id, active), active ? "Turned on" : "Turned off")) void load();
  };

  const findZone = async () => {
    if (!form?.zoneName.trim()) return;
    setFinding(true);
    try { set("pin", await findAddress(form.zoneName.trim())); } catch (e) { setFormErr((e as Error).message); } finally { setFinding(false); }
  };

  const edit = (x: StaffMember) => setForm({
    id: x.id, name: x.name, username: x.username, phone: x.phone, role: x.role,
    zoneName: x.zone?.name ?? "", km: String(x.zone?.km ?? DEFAULT_KM), pin: x.zone ? { lat: x.zone.lat, lng: x.zone.lng } : null,
  });

  return (
    <>
      <div className="ph">
        <div><h1>Staff</h1><div className="muted sm">Everyone at InnZout who uses this panel, and what their role lets them do.</div></div>
        <button className="btn" onClick={() => { setForm({ ...empty }); setFormErr(""); }}>Add staff</button>
      </div>

      {failed ? (
        <div className="card"><p>Could not load the staff list.</p><button className="btn o" onClick={() => void load()}>Try again</button></div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="tw">
            <table>
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Zone</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows === null ? <SkelRows cols={7} /> : rows.length === 0 ? (
                  <tr><td colSpan={7} className="empty">No staff yet. Add your team with &ldquo;Add staff&rdquo;.</td></tr>
                ) : rows.map((x) => (
                  <tr key={x.id} style={x.active ? undefined : { opacity: 0.55 }}>
                    <td><b>{x.name}</b><div className="xs muted">+91 {x.phone}</div></td>
                    <td>{x.username}{x.must_change_password && <div className="xs muted">Has a one-time password</div>}</td>
                    <td>{x.role_label}</td>
                    <td>{x.zone ? `${x.zone.name || "Zone"} · ${x.zone.km} km` : <span className="muted">—</span>}</td>
                    <td>{x.last_login_at ? fmtDate(x.last_login_at) : <span className="muted">Never</span>}</td>
                    <td>{x.active ? "On" : "Off"}</td>
                    <td className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      <button className="btn g s" onClick={() => edit(x)} disabled={x.id === me?.id}>Edit</button>
                      <button className="btn g s" onClick={() => setConfirm({ kind: "reset", who: x })}>Reset password</button>
                      {x.id !== me?.id && (x.active
                        ? <button className="btn g s" style={{ color: "var(--danger)" }} onClick={() => setConfirm({ kind: "off", who: x })}>Turn off</button>
                        : <button className="btn g s" onClick={() => void setActive(x, true)}>Turn on</button>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid2" style={{ marginTop: 16 }}>
        {roles.map((r) => (
          <div className="card" key={r.role}>
            <b>{r.label}</b>
            <div className="muted sm">{ROLE_HELP[r.role]}</div>
          </div>
        ))}
      </div>

      {form && (
        <Modal onClose={() => !busy && setForm(null)} wide>
          <h2>{form.id ? `Edit ${form.name}` : "Add staff"}</h2>
          <form className="col" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div>
              <label className="fl" htmlFor="sn">Name</label>
              <input className="fld" id="sn" maxLength={NAME_MAX} value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
              {form.name && errs.name && <div className="err">{errs.name}</div>}
            </div>
            {!form.id && (
              <div className="grid2" style={{ gap: 12 }}>
                <div>
                  <label className="fl" htmlFor="su">Username</label>
                  <input className="fld" id="su" maxLength={32} autoCapitalize="none" spellCheck={false} value={form.username}
                    onChange={(e) => set("username", e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))} />
                  {form.username && errs.username && <div className="err">{errs.username}</div>}
                </div>
                <div>
                  <label className="fl" htmlFor="sp">Mobile number</label>
                  <input className="fld" id="sp" type="tel" inputMode="numeric" value={form.phone} onChange={(e) => set("phone", onlyDigits(e.target.value, LIMITS.phone))} />
                  {form.phone.length === LIMITS.phone && errs.phone && <div className="err">{errs.phone}</div>}
                </div>
              </div>
            )}
            <div>
              <label className="fl" htmlFor="sr">Role</label>
              <select className="fld" id="sr" value={form.role} onChange={(e) => set("role", e.target.value as StaffRole)}>
                {roles.map((r) => <option key={r.role} value={r.role}>{r.label}</option>)}
              </select>
              <div className="xs muted" style={{ marginTop: 4 }}>{ROLE_HELP[form.role]}</div>
            </div>
            {form.role === "field_exec" && (
              <div className="col" style={{ gap: 8 }}>
                <div className="grid2" style={{ gap: 12 }}>
                  <div>
                    <label className="fl" htmlFor="sz">Zone name (town or area)</label>
                    <div className="row" style={{ gap: 6 }}>
                      <input className="fld" id="sz" maxLength={ZONE_NAME_MAX} value={form.zoneName} placeholder="For example, Thuraiyur" onChange={(e) => set("zoneName", e.target.value)} />
                      <button type="button" className="btn o s" disabled={finding || !form.zoneName.trim()} onClick={() => void findZone()}>{finding ? "Finding…" : "Find"}</button>
                    </div>
                  </div>
                  <div>
                    <label className="fl" htmlFor="sk">Radius (km)</label>
                    <input className="fld" id="sk" inputMode="numeric" maxLength={3} value={form.km} onChange={(e) => set("km", onlyDigits(e.target.value, 3))} />
                  </div>
                </div>
                <MapPicker value={form.pin} onChange={(p) => set("pin", p)} height={220} label="Zone centre" />
                <div className="xs muted">Tap the map for the zone&apos;s centre. They approve hotels, partners and pins within {form.km || "?"} km of it.</div>
                {errs.zone && <div className="err">{errs.zone}</div>}
              </div>
            )}
            {!form.id && <div className="banner info sm">A one-time password is made for them. You will see it once, to share in person or by call; they choose their own at first sign-in.</div>}
            {formErr && <div className="err" role="alert">{formErr}</div>}
            <div className="row">
              <button type="button" className="btn o grow" onClick={() => setForm(null)} disabled={busy}>Cancel</button>
              <button className="btn grow" disabled={!formOk || busy}>{busy ? "Saving…" : form.id ? "Save changes" : "Add staff"}</button>
            </div>
          </form>
        </Modal>
      )}

      {secret && (
        <Modal onClose={() => setSecret(null)}>
          <h2>One-time password for {secret.who.name}</h2>
          <p className="muted">Username <b>{secret.who.username}</b>. Share this password in person or by call, not in a group chat. It is shown only now; they will choose their own when they first sign in.</p>
          <div className="row" style={{ gap: 8, margin: "12px 0" }}>
            <code style={{ fontSize: 22, letterSpacing: 2, padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 10 }}>{secret.temp}</code>
            <button className="btn o s" onClick={() => { void navigator.clipboard?.writeText(secret.temp).then(() => toast("Copied")); }}>Copy</button>
          </div>
          <button className="btn full" onClick={() => setSecret(null)}>Done</button>
        </Modal>
      )}

      {confirm?.kind === "off" && (
        <ConfirmModal
          title={`Turn off ${confirm.who.name}?`}
          message="They are signed out everywhere at once and cannot sign in until you turn them on again."
          confirmLabel="Turn off"
          onConfirm={() => setActive(confirm.who, false)}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "reset" && (
        <ConfirmModal
          title={`Reset ${confirm.who.name}'s password?`}
          message="Their current password stops working and they are signed out. You get a one-time password to give them."
          confirmLabel="Reset password"
          onConfirm={() => reset(confirm.who)}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
