"use client";

import { FormEvent, useState } from "react";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";
import { apiRequest } from "@/lib/client-api";

export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      window.location.href = "/admin";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="login-form" onSubmit={submit}>
      <label><span>管理员账号</span><div className="input-with-icon"><UserRound size={18} /><input name="username" autoComplete="username" required autoFocus placeholder="请输入账号" /></div></label>
      <label><span>密码</span><div className="input-with-icon"><LockKeyhole size={18} /><input name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" minLength={8} required placeholder="请输入密码" /><button type="button" className="input-action" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "隐藏密码" : "显示密码"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
      {error ? <p className="form-error">{error}</p> : null}
      <button className="button button-primary login-submit" disabled={loading}>{loading ? <LoaderCircle size={18} className="spin" /> : null}{loading ? "正在登录" : "登录"}</button>
    </form>
  );
}
