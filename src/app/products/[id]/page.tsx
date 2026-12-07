import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Snowflake, Thermometer } from "lucide-react";
import { notFound } from "next/navigation";
import { getPublicProduct } from "@/lib/catalog";
import { formatYuan } from "@/lib/pricing";
import { MerchantBrand } from "@/components/merchant-brand";
import { SiteFiling } from "@/components/site-filing";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const product = await getPublicProduct((await params).id);
  return { title: product ? product.model : "商品不存在" };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const product = await getPublicProduct((await params).id);
  if (!product) notFound();
  return (
    <main className="product-detail-page">
      <div className="detail-topbar">
        <Link href="/" className="icon-text-link"><ArrowLeft size={18} /> 返回商品目录</Link>
        <MerchantBrand variant="inline" />
      </div>
      <article className="product-detail">
        <div className="detail-gallery">
          {product.category.images.length ? product.category.images.map((url, index) => (
            <div className="detail-image" key={url}>
              <Image src={url} alt={`${product.category.name}${index + 1}`} fill sizes="(max-width: 800px) 100vw, 50vw" className="object-contain" unoptimized priority={index === 0} />
            </div>
          )) : <div className="detail-image detail-image-empty"><Snowflake size={52} /></div>}
        </div>
        <div className="detail-info">
          <span className="detail-series">{product.series.name} / {product.category.name}</span>
          <h1>{product.model}</h1>
          <p>{product.specification || "标准规格"}</p>
          <div className="detail-price"><small>建议零售价</small><strong>{formatYuan(product.retailPriceCents)}</strong></div>
          <div className="detail-status"><span className={product.stockStatus === "IN_STOCK" ? "stock-in" : "stock-out"}>{product.stockStatus === "IN_STOCK" ? "有货" : "缺货"}</span></div>
          <dl className="detail-specs">
            {product.refrigeratedRange ? <div><dt><Thermometer size={17} /> 冷藏温度</dt><dd>{product.refrigeratedRange}</dd></div> : null}
            {product.frozenRange ? <div><dt><Thermometer size={17} /> 冷冻温度</dt><dd>{product.frozenRange}</dd></div> : null}
            {product.highTemperatureRange ? <div><dt><Thermometer size={17} /> 高温温度</dt><dd>{product.highTemperatureRange}</dd></div> : null}
            <div><dt>规格</dt><dd>{product.specification || "-"}</dd></div>
            <div><dt>货号</dt><dd>{product.sku}</dd></div>
          </dl>
        </div>
      </article>
      <SiteFiling />
    </main>
  );
}
