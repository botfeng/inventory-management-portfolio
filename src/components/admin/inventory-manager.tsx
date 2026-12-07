"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, Check, ClipboardCheck, History, Minus, Plus, ReceiptText, RotateCcw, Search, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Product = { id: string; sku: string; model: string; specification: string; status: string; quantity: number; lowStockThreshold: number; series: { id: string; name: string }; category: { name: string } };
type StockItem = { id: string; requestedQuantity: number; delta: number; beforeQuantity: number; afterQuantity: number; actualUnitPriceCents?: number; purchaseUnitPriceCents?: number; product: { id: string; model: string; sku: string } };
type Document = { id: string; number: string; type: string; reasonCode: string; reference: string | null; note: string | null; postedAt: string; createdBy: { displayName: string }; items: StockItem[]; reversal: { id: string; number: string } | null };
type WorkType = "IN" | "OUT" | "COUNT" | "ADJUST";

const defaultReasons: Record<WorkType, string> = { IN: "PURCHASE", OUT: "SALE", COUNT: "COUNT", ADJUST: "CORRECTION" };
const reasons = [["PURCHASE", "采购"], ["SALE", "销售"], ["CUSTOMER_RETURN", "客户退货"], ["SUPPLIER_RETURN", "退供应商"], ["DAMAGE", "报损"], ["SAMPLE", "样机"], ["INTERNAL_USE", "内部领用"], ["COUNT", "盘点"], ["CORRECTION", "纠错"], ["OTHER", "其他"]];
const reasonsByMode: Record<WorkType, string[]> = {
  IN: ["PURCHASE", "CUSTOMER_RETURN", "OTHER"],
  OUT: ["SALE", "SUPPLIER_RETURN", "DAMAGE", "SAMPLE", "INTERNAL_USE", "OTHER"],
  COUNT: ["COUNT"],
  ADJUST: ["CORRECTION", "OTHER"],
};

const modes: Array<{ value: WorkType; label: string; help: string; icon: typeof Plus }> = [
  { value: "IN", label: "入库", help: "增加库存", icon: ArrowDownToLine },
  { value: "OUT", label: "出库", help: "减少库存", icon: ArrowUpFromLine },
  { value: "COUNT", label: "盘点", help: "填写实盘数", icon: ClipboardCheck },
  { value: "ADJUST", label: "调整", help: "填写增减数", icon: ReceiptText },
];
const labels: Record<string, string> = { IN: "入库", OUT: "出库", COUNT: "盘点", ADJUST: "调整", REVERSAL: "撤回记录" };

export function InventoryManager() {
  const searchParams = useSearchParams();
  const requestedType = searchParams.get("type") as WorkType | null;
  const requestedView = searchParams.get("view");
  const initialMode: WorkType = modes.some((item) => item.value === requestedType) ? requestedType! : "IN";
  const [mode, setMode] = useState<WorkType>(initialMode);
  const [products, setProducts] = useState<Product[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [items, setItems] = useState<Array<{ product: Product; quantity: number; actualPrice: string }>>([]);
  const [query, setQuery] = useState("");
  const [seriesId, setSeriesId] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [reasonCode, setReasonCode] = useState(defaultReasons[initialMode]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [view, setView] = useState<"work" | "history">(requestedView === "history" ? "history" : "work");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [productResult, documentResult] = await Promise.all([
        apiRequest<{ products: Product[] }>("/api/v1/admin/products"),
        apiRequest<{ documents: Document[] }>("/api/v1/admin/stock-documents"),
      ]);
      setProducts(productResult.products.filter((product) => product.status === "ACTIVE"));
      setDocuments(documentResult.documents);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "读取库存失败"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const seriesOptions = useMemo(() => {
    const seen = new Map<string, string>();
    products.forEach((product) => {
      if (!seen.has(product.series.id)) seen.set(product.series.id, product.series.name);
    });
    return Array.from(seen, ([id, name]) => ({ id, name }));
  }, [products]);

  const matches = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return products.filter((product) => {
      if (seriesId && product.series.id !== seriesId) return false;
      return !keyword || `${product.model} ${product.sku} ${product.category.name} ${product.series.name}`.toLowerCase().includes(keyword);
    }).slice(0, 60);
  }, [products, query, seriesId]);

  function add(product: Product) {
    setItems((current) => current.some((item) => item.product.id === product.id) ? current : [...current, { product, quantity: mode === "COUNT" ? product.quantity : mode === "ADJUST" ? 0 : 1, actualPrice: "" }]);
  }
  function changeMode(value: WorkType) {
    setMode(value);
    setReasonCode(defaultReasons[value]);
    setItems((current) => current.map((item) => ({ ...item, quantity: value === "COUNT" ? item.product.quantity : value === "ADJUST" ? 0 : 1 })));
    setMessage("");
  }
  function updateQuantity(productId: string, quantity: number) { setItems((current) => current.map((item) => item.product.id === productId ? { ...item, quantity } : item)); }
  function updateActualPrice(productId: string, actualPrice: string) { setItems((current) => current.map((item) => item.product.id === productId ? { ...item, actualPrice } : item)); }
  function remove(productId: string) { setItems((current) => current.filter((item) => item.product.id !== productId)); }

  const isSale = mode === "OUT" && reasonCode === "SALE";
  const saleRevenueCents = isSale ? items.reduce((sum, item) => sum + Math.round(Number(item.actualPrice || 0) * 100) * item.quantity, 0) : 0;

  async function submit() {
    if (!items.length) { setError("请先添加至少一个型号"); return; }
    if (isSale && items.some((item) => !item.actualPrice || Number(item.actualPrice) <= 0)) { setError("请为每个型号填写实际成交单价"); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await apiRequest<{ document: Document }>("/api/v1/admin/stock-documents", {
        method: "POST",
        body: JSON.stringify({ type: mode, reasonCode, reference: reference || undefined, note: note || undefined, items: items.map((item) => ({ productId: item.product.id, quantity: item.quantity, ...(isSale ? { actualUnitPriceCents: Math.round(Number(item.actualPrice) * 100) } : {}) })) }),
      });
      setMessage(`${labels[mode]}单 ${result.document.number} 已生效`);
      setItems([]); setReference(""); setNote("");
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "提交失败"); }
    finally { setSaving(false); }
  }

  async function reverse(document: Document) {
    if (!window.confirm(`确认撤回单据 ${document.number}？库存会恢复到操作前，完整记录仍会保留。`)) return;
    try {
      await apiRequest(`/api/v1/admin/stock-documents/${document.id}/reverse`, { method: "POST", body: JSON.stringify({ note: `后台撤回 ${document.number}` }) });
      setMessage(`${document.number} 已撤回`); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "撤回失败"); }
  }

  if (loading) return <LoadingState label="正在读取型号与库存余额" />;
  if (error && !products.length) return <ErrorState message={error} retry={load} />;
  return (
    <div className="admin-page inventory-page">
      <div className="page-header"><div><span>核心作业</span><h1>库存作业</h1><p>按型号执行入库、出库、盘点、调整和冲销</p></div><div className="view-switch"><button className={view === "work" ? "active" : ""} onClick={() => setView("work")}><ReceiptText size={17} /> 新建单据</button><button className={view === "history" ? "active" : ""} onClick={() => setView("history")}><History size={17} /> 流水记录</button></div></div>
      {message ? <div className="notice success"><Check size={18} />{message}</div> : null}
      {error ? <div className="notice error">{error}<button onClick={() => setError("")}>关闭</button></div> : null}
      {view === "work" ? <>
        <label className="stock-reason-field"><span>业务原因</span><select value={reasonCode} onChange={(event) => setReasonCode(event.target.value)}>{reasons.filter(([value]) => reasonsByMode[mode].includes(value)).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <div className="mode-segmented">{modes.map((item) => { const Icon = item.icon; return <button key={item.value} className={mode === item.value ? "active" : ""} onClick={() => changeMode(item.value)}><Icon /><span><strong>{item.label}</strong><small>{item.help}</small></span></button>; })}</div>
        <div className="inventory-workspace">
          <section className="product-picker">
            <div className="workspace-heading"><div><h2>选择型号</h2><p>点击型号加入本次单据</p></div><span>{products.length} 个在管型号</span></div>
            <div className="picker-controls">
              <select value={seriesId} onChange={(event) => setSeriesId(event.target.value)} aria-label="按系列筛选型号">
                <option value="">全部系列</option>
                {seriesOptions.map((series) => <option value={series.id} key={series.id}>{series.name}</option>)}
              </select>
              <label className="search-box"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索型号、大类或货号" /></label>
            </div>
            <div className="picker-list">{matches.map((product) => { const selected = items.some((item) => item.product.id === product.id); return <button key={product.id} className={selected ? "selected" : ""} onClick={() => add(product)} disabled={selected}><div><strong>{product.model}</strong><span>{product.series.name} · {product.category.name} · {product.specification || product.sku}</span></div><span className={product.quantity <= product.lowStockThreshold ? "qty low" : "qty"}>库存 {product.quantity}</span>{selected ? <Check size={18} /> : <Plus size={18} />}</button>; })}{!matches.length ? <div className="list-empty">没有匹配型号</div> : null}</div>
          </section>
          <section className="document-editor">
            <div className="workspace-heading"><div><h2>{labels[mode]}单明细</h2><p>{mode === "COUNT" ? "数量填写盘点后的实际库存" : mode === "ADJUST" ? "正数增加、负数减少" : "数量必须大于零"}</p></div><span>{items.length} 项</span></div>
            <div className="document-fields"><label><span>外部单号</span><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="可选" /></label><label><span>备注</span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="采购、客户或调整原因" /></label></div>
            <div className="document-lines">{items.length ? items.map((item) => <div className={`document-line${isSale ? " sale-line" : ""}`} key={item.product.id}><div className="document-product"><strong>{item.product.model}</strong><span>当前库存 {item.product.quantity} · {item.product.category.name}</span></div><div className="quantity-stepper"><button onClick={() => updateQuantity(item.product.id, item.quantity - 1)} aria-label="减少数量"><Minus /></button><input type="number" value={item.quantity} min={mode === "COUNT" ? 0 : undefined} onChange={(event) => updateQuantity(item.product.id, Number(event.target.value))} aria-label={`${item.product.model}数量`} /><button onClick={() => updateQuantity(item.product.id, item.quantity + 1)} aria-label="增加数量"><Plus /></button></div>{isSale ? <label className="sale-price-field"><span>实际成交单价</span><div><b>¥</b><input type="number" min="0.01" step="0.01" inputMode="decimal" value={item.actualPrice} onChange={(event) => updateActualPrice(item.product.id, event.target.value)} placeholder="必填" aria-label={`${item.product.model}实际成交单价`} /></div><small>本行 ¥{(Number(item.actualPrice || 0) * item.quantity).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</small></label> : null}<button className="icon-button danger" onClick={() => remove(item.product.id)} aria-label={`移除${item.product.model}`}><Trash2 /></button></div>) : <div className="editor-empty"><Boxes size={34} /><strong>尚未添加型号</strong><span>从左侧或上方型号列表选择</span></div>}</div>
            <div className="editor-submit"><div><span>本单共</span><strong>{items.length}</strong><span>个型号</span>{isSale ? <><i /><span>预计营收</span><strong>¥{(saleRevenueCents / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2 })}</strong></> : null}</div><button className="button button-primary" onClick={submit} disabled={saving || !items.length}>{saving ? "正在提交" : `确认${labels[mode]}并生效`}</button></div>
          </section>
        </div>
      </> : <section className="plain-section history-section"><div className="section-heading"><div><h2>库存流水</h2><p>最近 200 张单据，撤回记录保留备查</p></div></div><div className="responsive-table"><table><thead><tr><th>单号</th><th>类型</th><th>型号与变动</th><th>销售金额</th><th>操作人</th><th>时间</th><th>状态</th><th aria-label="操作" /></tr></thead><tbody>{documents.map((document) => <tr key={document.id}><td><strong>{document.number}</strong><small>{document.reference || document.note || "-"}</small></td><td><span className={`doc-type ${document.type.toLowerCase()}`}>{labels[document.type] || document.type}</span></td><td><div className="line-summary">{document.items.slice(0, 2).map((item) => <span key={item.id}>{item.product.model} <b>{item.delta > 0 ? "+" : ""}{item.delta}</b></span>)}{document.items.length > 2 ? <small>另 {document.items.length - 2} 项</small> : null}</div></td><td>{document.items.some((item) => item.actualUnitPriceCents) ? <div className="line-summary">{document.items.slice(0, 2).map((item) => item.actualUnitPriceCents ? <span key={item.id}>¥{(item.actualUnitPriceCents / 100).toLocaleString("zh-CN")} × {Math.abs(item.delta)}</span> : null)}{document.items.length > 2 ? <small>财务页查看完整利润</small> : null}</div> : <span className="table-muted">-</span>}</td><td>{document.createdBy.displayName}</td><td>{new Date(document.postedAt).toLocaleString("zh-CN")}</td><td>{document.reversal ? <span className="status-tag muted">已撤回</span> : document.type === "REVERSAL" ? <span className="status-tag muted">撤回记录</span> : <span className="status-tag active">已生效</span>}</td><td>{document.type !== "REVERSAL" && !document.reversal ? <button className="button button-secondary table-undo" title="撤回单据" onClick={() => reverse(document)}><RotateCcw size={14} /> 撤回</button> : null}</td></tr>)}</tbody></table></div></section>}
    </div>
  );
}
