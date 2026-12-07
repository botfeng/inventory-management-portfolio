import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "商用设备库存演示",
    short_name: "库存演示",
    description: "虚构商品与库存管理",
    start_url: "/admin",
    display: "standalone",
    background_color: "#f4f7f5",
    theme_color: "#0f5c4d",
    lang: "zh-CN",
    icons: [
      { src: "/brand/demo-mark.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
