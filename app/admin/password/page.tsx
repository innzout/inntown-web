"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/ui";
import { ApiError, staffApi } from "@/lib/api";
import { useApp } from "@/lib/store";

const MIN = 10;
const MAX = 128;

/** Set your own password: required after a new account or a reset, and open any time from the menu. */
export default function AdminPassword() {
  const router = useRouter();
  const { ready, user, staff, signIn, toast } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (ready && user?.role !== "ops") router.replace("/admin/login");
  }, [ready, user, router]);
  if (!ready || !staff) return null;

  const forced = staff.must_change_password;
  // Shown as the person types, so the button is never a guessing game.
  const problem =
    next.length > 0 && next.length < MIN ? `Use at least ${MIN} characters.`
    : next !== next.trim() ? "Remove the spaces at the start or end."
    : next && next.toLowerCase().includes(staff.username) ? "Do not use your username in the password."
    : next && next === current ? "Choose a password different from the current one."
    : again && again !== next ? "The two new passwords do not match."
    : "";
  const ok = current.length > 0 && next.length >= MIN && again === next && !problem;

  const submit = async () => {
    if (busy || !ok) return;
    setBusy(true);
    setErr("");
    try {
      const r = await staffApi.changePassword(current, next);
      await signIn(r.token, r.refresh_token, r.user, r.staff); // other devices are signed out
      toast("Password changed");
      router.replace("/admin");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not change the password. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const field = (id: string, label: string, v: string, set: (s: string) => void, auto: string) => (
    <>
      <label className="fl" htmlFor={id} style={{ marginTop: 12 }}>{label}</label>
      <input className="fld" id={id} type="password" autoComplete={auto} maxLength={MAX} value={v} onChange={(e) => { set(e.target.value); setErr(""); }} />
    </>
  );

  return (
    <div style={{ maxWidth: 440, margin: "0 auto", padding: "40px 16px" }}>
      <Logo height={44} />
      <h1 style={{ fontSize: 26, marginTop: 16 }}>{forced ? "Set your own password" : "Change password"}</h1>
      <p className="muted">
        {forced ? "You signed in with a one-time password. Choose your own to continue." : "Your other devices will be signed out."}
      </p>
      <form className="card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {field("pc", forced ? "One-time password" : "Current password", current, setCurrent, "current-password")}
        {field("pn", "New password", next, setNext, "new-password")}
        {field("pa", "New password again", again, setAgain, "new-password")}
        <div className="xs muted" style={{ marginTop: 6 }}>At least {MIN} characters, not your username.</div>
        {(problem || err) && <div className="err" role="alert">{problem || err}</div>}
        <button className="btn full" style={{ marginTop: 16 }} disabled={!ok || busy}>{busy ? "Saving…" : "Save password"}</button>
        {!forced && <button type="button" className="btn g full" style={{ marginTop: 6 }} onClick={() => router.back()}>Cancel</button>}
      </form>
    </div>
  );
}
