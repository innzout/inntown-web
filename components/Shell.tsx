"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { post, type Hotel } from "@/lib/api";
import { fmtTime } from "@/lib/format";
import { locationMessage } from "@/lib/location";
import { useApp } from "@/lib/store";
import { Icon } from "./Icon";

/** The API's reason when the hotel is open but no delivery partner is near (hotels/hotels.go accepting). */
const NO_PARTNER = "No delivery partner nearby right now";
import { Logo, Modal, Switch, Wordmark } from "./ui";

export type NavItem = [href: string, label: string, icon: string];

export const HOTEL_NAV: NavItem[] = [
  ["/orders", "Live orders", "orders"],
  ["/menu", "Menu", "menu"],
  ["/history", "Order history", "hist"],
  ["/earnings", "Earnings", "chart"],
  ["/reviews", "Reviews", "star"],
  ["/commission", "Commission", "card"],
  ["/settings", "Store settings", "gear"],
  ["/help", "Help", "help"],
];

/** Sidebar + top bar. Hotel owners get the Open switch; ops staff get a plain header. */
export function Shell({ children, nav = HOTEL_NAV, title, subtitle, foot }: { children: ReactNode; nav?: NavItem[]; title?: string; subtitle?: string; foot?: string }) {
  const { user, hotel, setHotel, orders, notices, unread, markRead, sound, setSound, beep, toast, run, signOut } = useApp();
  const path = usePathname().replace(/\/$/, "") || "/";
  const router = useRouter();
  const [open, setNav] = useState(false);
  const [pop, setPop] = useState<"bell" | "acct" | null>(null);

  /** "New order #12" → the order: on the live board while active, otherwise in History. */
  const openNotice = (n: { title: string }) => {
    setPop(null);
    const no = n.title.match(/#(\d+)/)?.[1];
    if (!no) return router.push(n.title.toLowerCase().includes("review") ? "/reviews" : "/orders");
    const live = orders.some((o) => String(o.no) === no);
    router.push(live ? "/orders" : `/history?q=${no}`);
  };
  const [confirm, setConfirm] = useState<"close" | "logout" | null>(null);
  const waiting = orders.filter((o) => o.status === "placed").length;
  const isHotel = user?.role === "hotel" && !!hotel;
  const locMsg = isHotel ? locationMessage(hotel) : null;
  // Approved and with a checked pin: the hotel may open and sell.
  const sellable = isHotel && hotel.status === "active" && hotel.location_status === "approved";

  useEffect(() => setNav(false), [path]);
  useEffect(() => {
    if (!pop) return;
    const h = (e: MouseEvent) => !(e.target as HTMLElement).closest(".pop,.popbtn") && setPop(null);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [pop]);

  // The switch moves at once; the server's answer follows. If it refuses (run shows why), it moves back.
  const setOpen = async (on: boolean) => {
    if (!hotel) return;
    const before = hotel;
    setConfirm(null);
    setHotel({ ...hotel, is_open: on });
    const h = await run(post<Hotel>("/v1/hotel/me/open", { open: on }), on ? "Store is open. You can get orders now" : "Store is closed");
    setHotel(h ?? before);
  };
  const toggleSound = () => {
    setSound(!sound);
    if (!sound) setTimeout(beep, 50);
    toast(!sound ? "Order sound is on" : "Order sound is off");
  };

  return (
    <div className="app">
      <aside className={`side ${open ? "open" : ""}`}>
        <div className="logo"><Logo height={40} /><Wordmark size={20} onDark /></div>
        <nav aria-label="Main">
          {nav.map(([href, label, icon]) => {
            const on = path === href || (href !== "/admin" && path.startsWith(href + "/"));
            return (
              <Link key={href} href={href} className={`nv ${on ? "on" : ""}`} aria-current={on ? "page" : undefined}>
                <Icon name={icon} size={21} />{label}
                {href === "/orders" && waiting > 0 && <span className="bd">{waiting}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="foot">{foot ?? "Hotel web app"}{isHotel && hotel.area ? <><br />{hotel.area}</> : null}</div>
      </aside>
      {open && <div className="scrim" onClick={() => setNav(false)} />}

      <div className="main">
        <header className="top">
          <button className="ib ham" onClick={() => setNav(!open)} aria-label="Open menu"><Icon name="burger" /></button>
          <div className="grow">
            <div className="hn">{title ?? hotel?.name}</div>
            <div className="xs muted">
              {subtitle ?? (hotel ? (hotel.accepting ? "Taking orders now" : hotel.why ?? "Closed") : "")}
            </div>
          </div>
          {isHotel && (
            <div className="row" style={{ gap: 8, fontWeight: 700 }}>
              <span className="hide-s" style={{ color: hotel.is_open ? "var(--leaf)" : "var(--danger)" }}>{hotel.is_open ? "Open" : "Closed"}</span>
              <Switch on={hotel.is_open} label="Store open"
                onChange={() => (hotel.is_open ? setConfirm("close") : sellable ? setOpen(true) : toast(locMsg?.text ?? "Your hotel is not active yet. InnZout will contact you."))} />
            </div>
          )}
          <button className="ib" onClick={toggleSound} aria-label={`Order sound ${sound ? "on" : "off"}`} title="Order sound"><Icon name={sound ? "vol" : "mute"} /></button>
          <div style={{ position: "relative" }}>
            <button className="ib popbtn" onClick={() => setPop(pop === "bell" ? null : "bell")} aria-label="Notifications" aria-expanded={pop === "bell"}>
              <Icon name="bell" />{unread > 0 && <span className="dot">{unread}</span>}
            </button>
            {pop === "bell" && (
              <div className="pop">
                <div className="row sb" style={{ padding: "8px 10px" }}>
                  <b className="bh" style={{ fontSize: 17 }}>Notifications</b>
                  <button className="btn g s" onClick={markRead}>Mark all read</button>
                </div>
                {notices.length ? notices.slice(0, 10).map((n) => (
                  <button className="ni" key={n.id} onClick={() => openNotice(n)} style={{ width: "100%", textAlign: "left", background: "none", border: 0, cursor: "pointer", font: "inherit", color: "inherit" }}>
                    <span className="nic"><Icon name={n.icon} size={18} color="var(--leaf)" /></span>
                    <div><b style={{ fontWeight: n.read ? 400 : 600 }}>{n.title}</b><div className="xs muted">{n.body} · {fmtTime(n.at)}</div></div>
                  </button>
                )) : <div className="empty">No notifications</div>}
              </div>
            )}
          </div>
          <div style={{ position: "relative" }}>
            <button className="ib popbtn" onClick={() => setPop(pop === "acct" ? null : "acct")} aria-label="Account" aria-expanded={pop === "acct"}><Icon name="user" /></button>
            {pop === "acct" && (
              <div className="pop" style={{ width: 230 }}>
                <div style={{ padding: 10 }}><b>{hotel?.name ?? user?.name ?? "InnZout admin"}</b><div className="xs muted">+91 {user?.phone}</div></div>
                {isHotel && <Link className="btn g full" href="/settings" style={{ justifyContent: "flex-start" }} onClick={() => setPop(null)}><Icon name="gear" /> Store settings</Link>}
                {user?.role === "ops" && <Link className="btn g full" href="/admin/password" style={{ justifyContent: "flex-start" }} onClick={() => setPop(null)}><Icon name="gear" /> Change password</Link>}
                <button className="btn g full" style={{ justifyContent: "flex-start", color: "var(--danger)" }} onClick={() => setConfirm("logout")}><Icon name="logout" /> Log out</button>
              </div>
            )}
          </div>
        </header>

        <main className="content">
          {/* What stands between the hotel and orders, most important first. */}
          {isHotel && locMsg && (
            <div className={`banner ${locMsg.tone}`}>
              <Icon name="alert" /><span>{locMsg.text}</span>
              {hotel.location_status === "rejected" && path !== "/settings" && <Link className="btn s" href="/settings">Fix the pin</Link>}
            </div>
          )}
          {isHotel && !locMsg && hotel.status !== "active" && (
            <div className="banner warn"><Icon name="alert" /><b>{hotel.status === "pending" ? "Waiting for InnTown approval." : `Your hotel is ${hotel.status}.`}</b> Customers cannot see you yet. Call support if this takes more than a day.</div>
          )}
          {isHotel && sellable && !hotel.is_open && path === "/orders" && (
            <div className="banner closed"><Icon name="alert" /><b>Your store is closed.</b> Customers cannot order from you now.<button className="btn s" onClick={() => setOpen(true)}>Open store</button></div>
          )}
          {isHotel && sellable && hotel.is_open && hotel.why === NO_PARTNER && path === "/orders" && (
            <div className="banner warn"><Icon name="bike" /><span><b>No delivery partner near your hotel right now.</b> Customers can order again as soon as a partner is on duty within 6 km of your hotel&apos;s map pin.</span></div>
          )}
          {children}
        </main>
      </div>

      {confirm === "close" && (
        <Modal onClose={() => setConfirm(null)}>
          <h2>Close your store?</h2>
          <p className="muted">Customers will not be able to order. Orders you already accepted are not affected.</p>
          <div className="row">
            <button className="btn o grow" onClick={() => setConfirm(null)}>Stay open</button>
            <button className="btn red grow" onClick={() => setOpen(false)}>Close store</button>
          </div>
        </Modal>
      )}
      {confirm === "logout" && (
        <Modal onClose={() => setConfirm(null)}>
          <h2>Log out?</h2>
          <p className="muted">You will not hear new order alerts after logging out.</p>
          <div className="row">
            <button className="btn o grow" onClick={() => setConfirm(null)}>Stay</button>
            <button className="btn red grow" onClick={() => { const ops = user?.role === "ops"; signOut(); router.replace(ops ? "/admin/login" : "/login"); toast("You have been logged out"); }}>Log out</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
