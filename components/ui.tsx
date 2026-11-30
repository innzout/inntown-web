"use client";

import { useEffect, useId, useRef, type ReactNode, useState } from "react";
import { StarIcon } from "./Icon";
import type { FoodType, PayMethod } from "@/lib/api";

/** App icon from inntown-mobile/design/logos: map pin with a doorway and turmeric step. */
/** Brand colours of the approved logo (Logo Preview v2, inntown-mobile/design/logos/inntown-mark-v3.svg). */
const BRAND = { green: "#1F6B47", deep: "#103F27", road: "#2A8559", yellow: "#F2B01E" };

/**
 * The InnTown mark: pin with the ring road, shop, home and the yellow rider. Same geometry as the apps
 * (inntown-mobile/tools/render_brand.mjs). [height] is the pin's height; it is 0.65× as wide.
 */
export function Logo({ height = 40 }: { height?: number }) {
  const grad = `pin${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const badge = { r: 52, fill: "#fff", stroke: BRAND.green, strokeWidth: 9 };
  return (
    <svg width={(height * 614) / 950} height={height} viewBox="205 30 614 950" aria-hidden="true">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={BRAND.green} />
          <stop offset="1" stopColor={BRAND.deep} />
        </linearGradient>
      </defs>
      <path d="M512 960 L767 488.4 A290 290 0 1 0 257 488.4 Z" fill={`url(#${grad})`} stroke={`url(#${grad})`} strokeWidth="14" strokeLinejoin="round" />
      <circle cx="512" cy="350" r="228" fill="#fff" />
      <circle cx="512" cy="350" r="150" fill="none" stroke={BRAND.road} strokeWidth="58" />
      <circle cx="512" cy="350" r="150" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="22 20" opacity=".9" />
      <g transform="translate(437 479.9)">
        <circle r="42" fill={BRAND.yellow} stroke="#fff" strokeWidth="10" />
        <circle r="12" fill="#fff" />
      </g>
      <g transform="translate(437 220.1)">
        <circle {...badge} />
        <path d="M-27 -10 L-22 -27 H22 L27 -10 Z" fill={BRAND.yellow} />
        <rect x="-23" y="-8" width="46" height="31" rx="3" fill={BRAND.green} />
        <rect x="-9" y="5" width="18" height="18" rx="2" fill="#fff" />
      </g>
      <g transform="translate(662 350)">
        <circle {...badge} />
        <path d="M0 -29 L30 -3 H21 V24 H-21 V-3 H-30 Z" fill={BRAND.green} stroke={BRAND.green} strokeWidth="4" strokeLinejoin="round" />
        <rect x="-8" y="6" width="16" height="18" rx="2" fill="#fff" />
      </g>
    </svg>
  );
}

/** A grey block that pulses while data loads; shape it like what is coming. */
export function Skel({ w = "100%", h = 14, r = 8 }: { w?: number | string; h?: number; r?: number }) {
  return <span className="skel" style={{ width: w, height: h, borderRadius: r }} aria-hidden="true" />;
}

/** Table rows of skeleton cells, for a table's body while its rows load. */
export function SkelRows({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} aria-hidden="true">
          {Array.from({ length: cols }, (_, j) => (
            <td key={j}><Skel w={j === 0 ? "70%" : "50%"} /></td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** A page's stat tiles and a content card, for dashboards while their numbers load. */
export function SkelPage({ stats = 4 }: { stats?: number }) {
  return (
    <div role="status" aria-label="Loading">
      <div className="stats">
        {Array.from({ length: stats }, (_, i) => (
          <div className="card" key={i}><Skel w="45%" h={26} /><div style={{ height: 8 }} /><Skel w="70%" h={12} /></div>
        ))}
      </div>
      <div className="card"><Skel w="35%" h={18} /><div style={{ height: 14 }} /><Skel h={120} r={12} /></div>
    </div>
  );
}

/** INN TOWN in Poppins Bold: INN green (cream on dark grounds), TOWN yellow. */
export function Wordmark({ size = 22, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <span className={`wm ${onDark ? "dark" : ""}`} style={{ fontSize: size }} aria-label="InnTown">
      INN<span>TOWN</span>
    </span>
  );
}

export function VegMark({ t }: { t?: FoodType | "v" | "n" }) {
  const veg = t === "veg" || t === "v";
  return (
    <span className="vm" style={{ color: veg ? "var(--leaf)" : "var(--danger)" }} role="img" aria-label={veg ? "Veg" : "Non-veg"}>
      <i />
    </span>
  );
}

export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span role="img" aria-label={`${n} out of 5 stars`} className="row" style={{ gap: 1, display: "inline-flex" }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} on={i <= n} size={size} />
      ))}
    </span>
  );
}

export function PayTag({ pay }: { pay: PayMethod }) {
  const cod = pay === "cod";
  return (
    <span className={`tag ${cod ? "t-warn" : "t-info"}`}>{cod ? "Cash on delivery" : pay === "upi" ? "Paid · UPI" : "Paid · Card"}</span>
  );
}

export const STATUS_WORDS: Record<string, string> = {
  placed: "New", preparing: "Preparing", ready: "Ready for pickup", picked: "On the way",
  delivered: "Delivered", rejected: "Rejected", expired: "Not accepted", cancelled: "Cancelled",
};

export function StatusTag({ status }: { status: string }) {
  const cls = status === "delivered" ? "t-ok" : ["rejected", "cancelled", "expired"].includes(status) ? "t-bad" : "t-info";
  return <span className={`tag ${cls}`}>{STATUS_WORDS[status] ?? status}</span>;
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" className={`sw ${on ? "on" : ""}`} onClick={onChange} role="switch" aria-checked={on} aria-label={label}>
      <i />
    </button>
  );
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <div className="card stat row">
      <span className="ic">{icon}</span>
      <div>
        <div className="v">{value}</div>
        <div className="l">{label}</div>
      </div>
    </div>
  );
}

export function Modal({ children, onClose, wide }: { children: ReactNode; onClose: () => void; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // Callers pass a new onClose on every render; keep the latest in a ref so the effects below
  // run once. (Re-running them on each keystroke moved the cursor back to the first field.)
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input,textarea,select,button.btn:not(.o)")?.focus();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  return (
    <div className="mbg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`mdl ${wide ? "lg" : ""}`} role="dialog" aria-modal="true" ref={box}>
        {children}
      </div>
    </div>
  );
}

/** Ask before a destructive or hard-to-undo action. The confirm button shows progress and cannot be pressed twice. */
export function ConfirmModal({ title, message, confirmLabel, cancelLabel = "Keep", onConfirm, onClose }: {
  title: string; message: string; confirmLabel: string; cancelLabel?: string; onConfirm: () => Promise<unknown> | void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal onClose={() => !busy && onClose()}>
      <h2>{title}</h2>
      <p className="muted">{message}</p>
      <div className="row">
        <button className="btn o grow" disabled={busy} onClick={onClose}>{cancelLabel}</button>
        <button className="btn red grow" disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); onClose(); } }}>
          {busy ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/** Single-digit boxes for a numeric code (4 for pickup/delivery, 6 for sign-in). */
export function OtpInput({ value, onChange, bad, onEnter, length = 4 }: { value: string; onChange: (v: string) => void; bad?: boolean; onEnter?: () => void; length?: number }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => refs.current[0]?.focus(), []);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");
  const set = (i: number, c: string) => {
    const next = digits.slice();
    next[i] = c;
    onChange(next.join(""));
  };
  return (
    <div className={`otp ${bad ? "bad" : ""}`} onPaste={(e) => {
      const t = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
      if (t) { e.preventDefault(); onChange(t); refs.current[Math.min(t.length, length - 1)]?.focus(); }
    }}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} inputMode="numeric" maxLength={1} aria-label={`Digit ${i + 1}`} value={d}
          onChange={(e) => { const c = e.target.value.replace(/\D/g, "").slice(-1); set(i, c); if (c) refs.current[i + 1]?.focus(); }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !d) refs.current[i - 1]?.focus();
            if (e.key === "Enter" && value.length === length) onEnter?.();
          }} />
      ))}
    </div>
  );
}
