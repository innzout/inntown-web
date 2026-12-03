"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Shell, type NavItem } from "@/components/Shell";
import { useApp } from "@/lib/store";
import { SkelPage } from "@/components/ui";

/** Each page and the permission it needs (the API checks the same rule on every request). */
const PAGES: { item: NavItem; perm: string }[] = [
  { item: ["/admin", "Overview", "chart"], perm: "overview.view" },
  { item: ["/admin/orders", "Orders", "orders"], perm: "orders.view" },
  { item: ["/admin/hotels", "Hotels", "menu"], perm: "hotels.view" },
  { item: ["/admin/locations", "Location checks", "pin"], perm: "locations.approve" },
  { item: ["/admin/partners", "Partners", "bike"], perm: "partners.view" },
  { item: ["/admin/customers", "Customers", "user"], perm: "customers.view" },
  { item: ["/admin/staff", "Staff", "gear"], perm: "staff.manage" },
  { item: ["/admin/audit", "Audit log", "hist"], perm: "audit.view" },
];

/** The page's permission, matching /admin/x and anything under it. */
function permFor(path: string): string | undefined {
  const p = path.replace(/\/$/, "") || "/admin";
  const hit = [...PAGES].sort((a, b) => b.item[0].length - a.item[0].length).find(({ item: [href] }) => p === href || p.startsWith(href + "/"));
  return hit?.perm;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { ready, user, staff, can } = useApp();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!ready) return;
    if (user?.role !== "ops") router.replace("/admin/login");
    else if (staff?.must_change_password) router.replace("/admin/password");
  }, [ready, user, staff, router]);
  if (!ready || user?.role !== "ops" || !staff || staff.must_change_password) return <div style={{ padding: 24 }}><SkelPage /></div>;

  const nav = PAGES.filter((p) => can(p.perm)).map((p) => p.item);
  const need = permFor(path);
  const allowed = !need || can(need);
  return (
    <Shell nav={nav} title="InnZout admin" subtitle={`${staff.name || staff.username} · ${staff.role_label}${staff.zone ? ` · ${staff.zone.name || "zone"} ${staff.zone.km} km` : ""}`} foot={staff.role_label}>
      {allowed ? children : (
        <div className="card" role="alert">
          <h2>Not available for your role</h2>
          <p className="muted">{staff.role_label}s cannot open this page. Ask a super admin if you need it.</p>
        </div>
      )}
    </Shell>
  );
}
