"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Boxes,
  Bot,
  ClipboardList,
  ContactRound,
  FileSpreadsheet,
  Gauge,
  History,
  Layers3,
  LogOut,
  Menu,
  PackageSearch,
  Settings,
  Store,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { MerchantBrand } from "@/components/merchant-brand";
import { SiteFiling } from "@/components/site-filing";
import { PERMISSIONS } from "@/lib/permissions";

type User = {
  displayName: string;
  username: string;
  mustChangePassword: boolean;
  permissions: string[];
  roles: Array<{ key: string; name: string }>;
};

const nav = [
  { href: "/admin/ai", label: "智能助手", icon: Bot, permission: PERMISSIONS.INVENTORY_READ },
  { href: "/admin/leads", label: "客户线索", icon: ContactRound, permission: PERMISSIONS.CATALOG_READ },
  { href: "/admin/recommendation", label: "推荐资料", icon: Layers3, permission: PERMISSIONS.CATALOG_READ },
  { href: "/admin", label: "库存总览", icon: Gauge, permission: PERMISSIONS.INVENTORY_READ },
  { href: "/admin/inventory", label: "库存作业", icon: Boxes, permission: PERMISSIONS.INVENTORY_READ },
  { href: "/admin/finance", label: "记账财务", icon: WalletCards, permission: PERMISSIONS.FINANCE_READ },
  { href: "/admin/products", label: "商品与价格", icon: PackageSearch, permission: PERMISSIONS.CATALOG_READ },
  { href: "/admin/series", label: "系列与大类", icon: Layers3, permission: PERMISSIONS.CATALOG_READ },
  { href: "/admin/excel", label: "Excel 导入导出", icon: FileSpreadsheet, permission: PERMISSIONS.EXCEL_EXPORT },
  { href: "/admin/users", label: "账号与角色", icon: Users, permission: PERMISSIONS.USER_MANAGE },
  { href: "/admin/audit", label: "审计日志", icon: History, permission: PERMISSIONS.AUDIT_READ },
  { href: "/admin/profile", label: "账号设置", icon: Settings },
];

export function AdminShell({ user, children }: { user: User; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const allowed = nav.filter((item) => !item.permission || user.permissions.includes(item.permission));

  async function logout() {
    await apiRequest("/api/v1/auth/logout", { method: "POST", body: "{}" });
    window.location.href = "/admin/login";
  }

  return (
    <div className="admin-app">
      <header className="admin-mobile-header">
        <button className="icon-button" onClick={() => setOpen(true)} aria-label="打开导航"><Menu /></button>
        <MerchantBrand href="/admin" className="admin-mobile-brand" variant="inline" />
        <Link href="/" className="icon-button" aria-label="查看顾客目录"><Store /></Link>
      </header>
      {open ? <button className="nav-backdrop" onClick={() => setOpen(false)} aria-label="关闭导航" /> : null}
      <aside className={`admin-sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-brand">
          <MerchantBrand href="/admin" subtitle="库存管理系统" />
          <button className="icon-button sidebar-close" onClick={() => setOpen(false)} aria-label="关闭导航"><X /></button>
        </div>
        <nav className="admin-nav">
          {allowed.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href);
            return <Link key={item.href} href={item.href} className={active ? "active" : ""} onClick={() => setOpen(false)}><Icon size={19} />{item.label}</Link>;
          })}
        </nav>
        <div className="sidebar-footer">
          <Link href="/" className="sidebar-public"><Store size={18} /> 顾客商品目录</Link>
          <div className="sidebar-user">
            <span>{user.displayName.slice(0, 1)}</span>
            <div><strong>{user.displayName}</strong><small>{user.roles.map((role) => role.name).join("、")}</small></div>
            <button className="icon-button" onClick={logout} title="退出登录" aria-label="退出登录"><LogOut size={18} /></button>
          </div>
        </div>
      </aside>
      <div className="admin-main">
        {user.mustChangePassword && pathname !== "/admin/profile" ? (
          <Link href="/admin/profile" className="password-banner"><ClipboardList size={17} /> 当前使用初始密码，请先修改后再继续日常操作。</Link>
        ) : null}
        {children}
        <SiteFiling className="admin-filing" />
      </div>
    </div>
  );
}
