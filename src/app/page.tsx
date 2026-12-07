import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Search, ShieldCheck, Snowflake } from "lucide-react";
import { MerchantBrand } from "@/components/merchant-brand";
import { listPublicProducts, listPublicSeries } from "@/lib/catalog";
import { formatYuan } from "@/lib/pricing";
import { CustomerAiChat } from "@/components/customer-ai-chat";
import { SiteFiling } from "@/components/site-filing";

export const metadata: Metadata = { title: "商品目录" };

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; series?: string }>;
}) {
  const filters = await searchParams;
  const [series, result] = await Promise.all([
    listPublicSeries(),
    listPublicProducts({ query: filters.q, series: filters.series, pageSize: 120 }),
  ]);
  const categories = new Map<
    string,
    { name: string; description: string; images: string[]; seriesName: string; products: typeof result.products }
  >();
  for (const product of result.products) {
    const current = categories.get(product.category.id);
    if (current) current.products.push(product);
    else {
      categories.set(product.category.id, {
        name: product.category.name,
        description: product.category.description,
        images: product.category.images,
        seriesName: product.series.name,
        products: [product],
      });
    }
  }

  return (
    <main className="catalog-page">
      <header className="catalog-header">
        <div className="catalog-header-inner">
          <MerchantBrand href="/" subtitle="商品目录" />
          <Link href="/admin" className="quiet-link"><ShieldCheck size={17} /> 管理后台</Link>
        </div>
      </header>

      <section className="catalog-tools" aria-label="商品筛选">
        <div className="catalog-intro">
          <MerchantBrand variant="hero" />
          <p>按系列查看在售型号、规格与建议零售价</p>
        </div>
        <form className="catalog-search" action="/">
          <label className="search-box">
            <Search size={19} aria-hidden="true" />
            <input name="q" defaultValue={filters.q || ""} placeholder="搜索型号或规格" aria-label="搜索型号或规格" />
          </label>
          {filters.series ? <input type="hidden" name="series" value={filters.series} /> : null}
          <button type="submit" className="button button-primary">搜索</button>
        </form>
        <nav className="series-tabs" aria-label="系列">
          <Link href={filters.q ? `/?q=${encodeURIComponent(filters.q)}` : "/"} className={!filters.series ? "active" : ""}>全部</Link>
          {series.map((item) => (
            <Link
              key={item.id}
              href={`/?series=${item.slug}${filters.q ? `&q=${encodeURIComponent(filters.q)}` : ""}`}
              className={filters.series === item.slug ? "active" : ""}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      </section>

      <section className="catalog-results">
        <div className="result-heading">
          <h1>{filters.series ? series.find((item) => item.slug === filters.series)?.name || "商品目录" : "在售型号"}</h1>
          <span>{result.total} 个型号</span>
        </div>
        {categories.size ? (
          <div className="category-list">
            {[...categories.entries()].map(([id, category], categoryIndex) => (
              <article className="category-block" key={id}>
                <div className="category-media">
                  {category.images[0] ? (
                    <Image src={category.images[0]} alt={category.name} fill sizes="(max-width: 720px) 100vw, 280px" className="object-contain" priority={categoryIndex === 0} unoptimized />
                  ) : (
                    <Snowflake size={42} aria-hidden="true" />
                  )}
                </div>
                <div className="category-content">
                  <div className="category-title-row">
                    <div><span>{category.seriesName}</span><h2>{category.name}</h2></div>
                    <small>{category.products.length} 个型号</small>
                  </div>
                  <div className="public-model-list">
                    {category.products.map((product) => (
                      <Link href={`/products/${product.id}`} className="public-model-row" key={product.id}>
                        <div><strong>{product.model}</strong><span>{product.specification || "标准规格"}</span></div>
                        <div className="model-price"><strong>{formatYuan(product.retailPriceCents)}</strong><span className={product.stockStatus === "IN_STOCK" ? "stock-in" : "stock-out"}>{product.stockStatus === "IN_STOCK" ? "有货" : "缺货"}</span></div>
                      </Link>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state"><Search size={30} /><strong>没有找到匹配型号</strong><span>请更换关键词或系列。</span></div>
        )}
      </section>
      <SiteFiling />
      <CustomerAiChat />
    </main>
  );
}
