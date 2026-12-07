import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { MerchantBrand } from "@/components/merchant-brand";
import { SiteFiling } from "@/components/site-filing";

export const metadata: Metadata = { title: "管理员登录" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/admin");
  return (
    <main className="login-page">
      <Link href="/" className="login-back"><ArrowLeft size={18} /> 返回顾客目录</Link>
      <div className="login-showcase" aria-label="作品集演示">
        <MerchantBrand variant="hero" />
      </div>
      <section className="login-panel">
        <MerchantBrand className="login-brand" subtitle="库存管理系统" />
        <div className="login-heading"><h1>管理员登录</h1><p>登录后进行库存、商品与价格管理</p></div>
        <LoginForm />
      </section>
      <SiteFiling className="login-filing" />
    </main>
  );
}
