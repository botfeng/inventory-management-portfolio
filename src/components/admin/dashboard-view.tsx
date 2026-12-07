"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, CircleAlert, ClipboardCheck, Package, ReceiptText, RotateCcw, WalletCards } from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { formatYuan } from "@/lib/pricing";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Dashboard = {
  productCount: number;
  totalQuantity: number;
  lowStockCount: number;
  inventoryValueCents: number;
  documents: Array<{
    id: string;
    number: string;
    type: string;
    postedAt: string;
    createdBy: { displayName: string };
    items: Array<{ id: string; delta: number; product: { model: string; sku: string } }>;
  }>;
  audits: Array<{ id: string; action: string; createdAt: string; actor: { displayName: string } | null }>;
};

const documentTypes: Record<string, string> = { IN: "入库", OUT: "出库", COUNT: "盘点", ADJUST: "调整", REVERSAL: "冲销" };

export function DashboardView() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [reversingId, setReversingId] = useState("");
  const load = useCallback(async () => {
    setError("");
    try { setData(await apiRequest<Dashboard>("/api/v1/admin/dashboard")); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "读取失败"); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  async function reverse(document: Dashboard["documents"][number]) {
    if (!window.confirm(`确认撤回 ${document.number}？库存会恢复到操作前，完整记录仍会保留。`)) return;
    setReversingId(document.id); setError("");
    try {
      await apiRequest(`/api/v1/admin/stock-documents/${document.id}/reverse`, { method: "POST", body: JSON.stringify({ note: `后台撤回 ${document.number}` }) });
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "撤回失败"); }
    finally { setReversingId(""); }
  }
  if (error) return <ErrorState message={error} retry={load} />;
  if (!data) return <LoadingState label="正在汇总库存" />;

  return (
    <div className="admin-page">
      <div className="page-header"><div><span>库存工作台</span><h1>库存总览</h1><p>当前库存余额、预警与最近流水</p></div><Link href="/admin/inventory" className="button button-primary"><Boxes size={18} /> 开始库存作业</Link></div>
      <section className="metric-grid">
        <div className="metric"><span className="metric-icon green"><Package /></span><div><small>在管型号</small><strong>{data.productCount}</strong><span>个型号</span></div></div>
        <div className="metric"><span className="metric-icon blue"><Boxes /></span><div><small>当前库存</small><strong>{data.totalQuantity}</strong><span>台</span></div></div>
        <div className="metric"><span className="metric-icon amber"><CircleAlert /></span><div><small>低库存预警</small><strong>{data.lowStockCount}</strong><span>个型号</span></div></div>
        <div className="metric"><span className="metric-icon red"><WalletCards /></span><div><small>库存进货价值</small><strong>{formatYuan(data.inventoryValueCents)}</strong><span>按当前进货价</span></div></div>
      </section>
      <section className="operation-strip" aria-label="快捷库存作业">
        <Link href="/admin/inventory?type=IN"><ArrowDownToLine /> <span><strong>入库</strong><small>采购到货、期初入库</small></span></Link>
        <Link href="/admin/inventory?type=OUT"><ArrowUpFromLine /> <span><strong>出库</strong><small>销售出库、领用</small></span></Link>
        <Link href="/admin/inventory?type=COUNT"><ClipboardCheck /> <span><strong>盘点</strong><small>录入实盘数量</small></span></Link>
        <Link href="/admin/inventory?type=ADJUST"><ReceiptText /> <span><strong>调整</strong><small>报损或差异修正</small></span></Link>
      </section>
      <div className="dashboard-columns">
        <section className="plain-section"><div className="section-heading"><div><h2>最近库存流水</h2><p>已生效单据不可修改，只能冲销</p></div><Link href="/admin/inventory">查看全部</Link></div>
          <div className="compact-list">{data.documents.length ? data.documents.map((document) => <div key={document.id}><span className={`doc-type ${document.type.toLowerCase()}`}>{documentTypes[document.type] || document.type}</span><div><Link href="/admin/inventory?view=history"><strong>{document.number}</strong></Link><small className="document-item-preview">{document.items.slice(0, 2).map((item) => `${item.product.model} ${item.delta > 0 ? "+" : ""}${item.delta}`).join(" · ")}{document.items.length > 2 ? ` · 另 ${document.items.length - 2} 项` : ""}</small><small className="document-meta"><span>{document.createdBy.displayName}</span><button onClick={() => reverse(document)} disabled={reversingId === document.id}><RotateCcw size={12} />{reversingId === document.id ? "撤回中" : "撤回"}</button></small></div><time>{new Date(document.postedAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</time></div>) : <div className="list-empty">暂无有效库存流水</div>}</div>
        </section>
        <section className="plain-section"><div className="section-heading"><div><h2>最近操作记录</h2><p>关键修改均留痕</p></div><Link href="/admin/audit">查看日志</Link></div>
          <div className="compact-list audit-list">{data.audits.length ? data.audits.map((audit) => <div key={audit.id}><span className="audit-dot" /><div><strong>{audit.action}</strong><small>{audit.actor?.displayName || "系统任务"}</small></div><time>{new Date(audit.createdAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</time></div>) : <div className="list-empty">暂无操作记录</div>}</div>
        </section>
      </div>
    </div>
  );
}
