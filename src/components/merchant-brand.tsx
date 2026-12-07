import Link from "next/link";
import Image from "next/image";

type MerchantBrandProps = {
  className?: string;
  href?: string;
  subtitle?: string;
  variant?: "compact" | "hero" | "inline";
};

const STORE_NAME = "商用设备库存 · 演示";

export function MerchantBrand({
  className = "",
  href,
  subtitle = "商用设备目录与库存",
  variant = "compact",
}: MerchantBrandProps) {
  const content = (
    <>
      <Image className="merchant-brand-mark" src="/brand/demo-mark.svg" alt="" width={104} height={104} priority={variant === "hero"} />
      <span className="merchant-brand-copy">
        {variant === "hero" ? <span className="merchant-brand-kicker">INVENTORY PORTFOLIO</span> : null}
        <strong>
          <b className="merchant-name-primary">商用设备库存</b>
          <i aria-hidden="true">丨</i>
          <b className="merchant-name-secondary">演示</b>
        </strong>
        {variant !== "inline" ? <small>{subtitle}</small> : null}
      </span>
    </>
  );

  const classes = `merchant-brand merchant-brand-${variant} ${className}`.trim();
  return href ? <Link href={href} className={classes} aria-label={STORE_NAME}>{content}</Link> : <div className={classes}>{content}</div>;
}
