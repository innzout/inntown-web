"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Logo, Wordmark } from "@/components/ui";
import { ApiError, staffApi } from "@/lib/api";
import { useApp } from "@/lib/store";

const MAX_USERNAME = 32;
const MAX_PASSWORD = 128;

/** InnZout staff sign in with the username and password their super admin gave them. */
export default function AdminLogin() {
  const router = useRouter();
  const { signIn } = useApp();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ready = username.trim().length >= 3 && password.length > 0;

  const submit = async () => {
    if (busy || !ready) return; // no double submit
    setBusy(true);
    setErr("");
    try {
      const r = await staffApi.login(username.trim().toLowerCase(), password);
      await signIn(r.token, r.refresh_token, r.user, r.staff);
      // A new account or a reset password: set your own before anything else.
      router.replace(r.staff.must_change_password ? "/admin/password" : "/admin");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not sign in. Try again.");
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="l">
        <div className="row" style={{ gap: 12 }}>
          <Logo height={64} />
          <Wordmark size={32} onDark />
        </div>
        <h1 style={{ fontSize: 38, maxWidth: 460 }}>InnZout admin</h1>
        <div className="col" style={{ gap: 12, marginTop: 8 }}>
          {["Everything happening on InnTown, live", "Approve hotels, partners and map pins", "Each role sees only what it needs"].map((t) => (
            <div className="ft" key={t}><i><Icon name="check" size={18} color="#F2B21B" stroke={2.6} /></i>{t}</div>
          ))}
        </div>
      </div>
      <div className="r">
        <div className="box">
          <h2 style={{ fontSize: 28 }}>Staff sign in</h2>
          <p className="muted">Use the username and password from your InnZout super admin.</p>
          <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <label className="fl" htmlFor="au">Username</label>
            <input className="fld" id="au" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus maxLength={MAX_USERNAME}
              value={username} onChange={(e) => { setUsername(e.target.value.replace(/\s/g, "")); setErr(""); }} />
            <label className="fl" htmlFor="ap" style={{ marginTop: 12 }}>Password</label>
            <div className="row" style={{ gap: 6 }}>
              <input className="fld" id="ap" type={show ? "text" : "password"} autoComplete="current-password" maxLength={MAX_PASSWORD}
                value={password} onChange={(e) => { setPassword(e.target.value); setErr(""); }} aria-invalid={!!err} />
              <button type="button" className="btn g s" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
            </div>
            {err && <div className="err" role="alert">{err}</div>}
            <button className="btn full" style={{ marginTop: 16 }} disabled={!ready || busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <p className="xs muted" style={{ marginTop: 14 }}>Forgot your password? Ask a super admin to reset it.</p>
        </div>
      </div>
    </div>
  );
}
