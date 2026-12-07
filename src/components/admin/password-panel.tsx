"use client";

import { FormEvent, useState } from "react";
import { Check, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { apiRequest } from "@/lib/client-api";

export function PasswordPanel() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const next = String(form.get("newPassword") || "");
    if (next !== form.get("confirmPassword")) { setError("两次输入的新密码不一致"); setLoading(false); return; }
    try { await apiRequest("/api/v1/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: form.get("currentPassword"), newPassword: next }) }); setMessage("密码已修改"); event.currentTarget.reset(); setTimeout(() => window.location.reload(), 600); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "修改失败"); }
    finally { setLoading(false); }
  }
  return (
    <div className="admin-page profile-page"><div className="page-header"><div><span>账号安全</span><h1>账号设置</h1><p>修改当前管理员登录密码</p></div></div>{message ? <div className="notice success"><Check />{message}</div> : null}{error ? <div className="notice error">{error}</div> : null}<section className="password-section"><div className="password-intro"><span className="metric-icon green"><ShieldCheck /></span><div><h2>登录密码</h2><p>密码至少 8 位。初始管理员首次登录后必须修改。</p></div></div><form onSubmit={submit} className="password-form"><label><span>当前密码</span><input name="currentPassword" type="password" minLength={8} autoComplete="current-password" required /></label><label><span>新密码</span><input name="newPassword" type="password" minLength={8} autoComplete="new-password" required /></label><label><span>确认新密码</span><input name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required /></label><button className="button button-primary" disabled={loading}>{loading ? <LoaderCircle className="spin" /> : <KeyRound />}{loading ? "正在修改" : "修改密码"}</button></form></section></div>
  );
}
