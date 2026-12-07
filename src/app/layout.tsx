import type { Metadata } from "next";
import "./globals.css";
import "./design-system.css";

export const metadata: Metadata = {
  title: {
    default: "商用设备库存演示",
    template: "%s | 商用设备库存演示",
  },
  description: "虚构商品目录与库存管理演示",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "库存演示" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
