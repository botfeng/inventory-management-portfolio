"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BanknoteArrowDown, CalendarDays, Check, ChevronDown, CircleDollarSign, Plus, ReceiptText, Trash2, TrendingDown, TrendingUp, WalletCards } from "lucide-react";
import { apiRequest, yuanToCents } from "@/lib/client-api";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Period = "today" | "week" | "month" | "all";
type Summary = { revenueCents: number; costOfGoodsCents: number; grossProfitCents: number; expenseCents: number; netProfitCents: number };
type SaleEntry = { id: string; kind: "SALE"; status: "ACTIVE" | "REVERSED"; occurredAt: string; sourceNumber: string; model: string; sku: string; quantity: number; actualUnitPriceCents: number; purchaseUnitPriceCents: number; revenueCents: number; costOfGoodsCents: number; grossProfitCents: number; operator: string };
type ExpenseEntry = { id: string; kind: "EXPENSE"; status: "ACTIVE" | "DELETED"; occurredAt: string; category: string; categoryLabel: string; amountCents: number; note: string; operator: string; deletedBy: string | null; deletedAt: string | null };
type FinanceResult = { period: Period; summary: Summary; entries: Array<SaleEntry | ExpenseEntry> };

const periods: Array<{ value: Period; label: string }> = [
  { value: "today", label: "今日" },
  { value: "week", label: "本周" },
  { value: "month", label: "本月" },
  { value: "all", label: "全部" },
];
const categories = [
  ["LABOR", "人工"], ["FREIGHT", "运费"], ["WATER", "水费"],
  ["ELECTRICITY", "电费"], ["ACCIDENTAL_LOSS", "意外损耗"], ["OTHER", "其他"],
];

function todayInShanghai() {
  const parts = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function money(cents: number) {
  const sign = cents < 0 ? "-" : "";
  return `${sign}¥${(Math.abs(cents) / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function chinaTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

export function FinanceManager() {
  const [period, setPeriod] = useState<Period>("month");
  const [result, setResult] = useState<FinanceResult | null>(null);
  const [canWrite, setCanWrite] = useState(false);
  const [category, setCategory] = useState("FREIGHT");
  const [amount, setAmount] = useState("");
  const [occurredDate, setOccurredDate] = useState(todayInShanghai);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [finance, auth] = await Promise.all([
        apiRequest<FinanceResult>(`/api/v1/admin/finance?period=${period}`),
        apiRequest<{ user: { permissions: string[] } }>("/api/v1/auth/me"),
      ]);
      setResult(finance);
      setCanWrite(auth.user.permissions.includes("finance.write"));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "读取财务数据失败"); }
    finally { setLoading(false); }
  }, [period]);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const activeCount = useMemo(() => result?.entries.filter((entry) => entry.status === "ACTIVE").length || 0, [result]);

  async function createExpense(event: React.FormEvent) {
    event.preventDefault();
    if (!amount || Number(amount) <= 0) { setError("请输入大于零的成本金额"); return; }
    if (category === "OTHER" && !note.trim()) { setError("其他成本必须填写备注"); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      await apiRequest("/api/v1/admin/finance/expenses", { method: "POST", body: JSON.stringify({ category, amountCents: yuanToCents(amount), occurredDate, note }) });
      setAmount(""); setNote(""); setMessage("成本记录已计入财务流水"); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "新增成本失败"); }
    finally { setSaving(false); }
  }

  async function removeExpense(entry: ExpenseEntry) {
    if (!window.confirm(`确认删除“${entry.categoryLabel} ${money(entry.amountCents)}”吗？删除后不再计入盈亏，原记录仍会保留。`)) return;
    setError(""); setMessage("");
    try {
      await apiRequest(`/api/v1/admin/finance/expenses/${entry.id}`, { method: "DELETE" });
      setMessage("成本记录已删除，并从盈亏汇总中排除"); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "删除成本失败"); }
  }

  if (loading && !result) return <LoadingState label="正在计算营收与利润" />;
  if (error && !result) return <ErrorState message={error} retry={load} />;
  const summary = result?.summary || { revenueCents: 0, costOfGoodsCents: 0, grossProfitCents: 0, expenseCents: 0, netProfitCents: 0 };

  return <main className="admin-page finance-page">
    <div className="page-header"><div><span>经营账本</span><h1>记账财务</h1><p>销售毛利润来自真实出库，净利润同时扣除日常经营成本</p></div><div className="view-switch finance-periods">{periods.map((item) => <button key={item.value} className={period === item.value ? "active" : ""} onClick={() => setPeriod(item.value)}>{item.label}</button>)}</div></div>
    {message ? <div className="notice success"><Check size={18} />{message}</div> : null}
    {error ? <div className="notice error">{error}<button onClick={() => setError("")}>关闭</button></div> : null}

    <section className="finance-statement" aria-label="盈亏汇总">
      <div><span><CircleDollarSign />营收</span><strong>{money(summary.revenueCents)}</strong><small>实际成交金额</small></div>
      <div><span><BanknoteArrowDown />销售成本</span><strong>{money(summary.costOfGoodsCents)}</strong><small>出库时进货价</small></div>
      <div><span><TrendingUp />毛利润</span><strong className={summary.grossProfitCents < 0 ? "negative" : "positive"}>{money(summary.grossProfitCents)}</strong><small>营收减销售成本</small></div>
      <div><span><ReceiptText />其他成本</span><strong>{money(summary.expenseCents)}</strong><small>人工、运费等</small></div>
      <div className="finance-net"><span>{summary.netProfitCents < 0 ? <TrendingDown /> : <WalletCards />}{summary.netProfitCents < 0 ? "净亏损" : "净利润"}</span><strong className={summary.netProfitCents < 0 ? "negative" : "positive"}>{money(summary.netProfitCents)}</strong><small>毛利润减其他成本</small></div>
    </section>

    {canWrite ? <details className="expense-entry-panel">
      <summary><span><Plus />新增成本</span><small>人工、运费、水电及其他经营支出</small><ChevronDown /></summary>
      <form onSubmit={createExpense}>
        <label><span>成本分类</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label><span>金额</span><div className="money-input"><b>¥</b><input type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></div></label>
        <label><span>发生日期</span><input type="date" value={occurredDate} onChange={(event) => setOccurredDate(event.target.value)} /></label>
        <label className="expense-note"><span>备注{category === "OTHER" ? "（必填）" : "（可选）"}</span><input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder={category === "OTHER" ? "说明这笔成本的用途" : "付款对象或用途"} /></label>
        <button className="button button-primary" disabled={saving}>{saving ? "正在保存" : "计入成本"}</button>
      </form>
    </details> : null}

    <section className="plain-section finance-ledger">
      <div className="section-heading"><div><h2><CalendarDays size={20} /> 财务流水</h2><p>{activeCount} 笔有效记录；已撤回销售和已删除成本保留备查</p></div></div>
      <div className="responsive-table"><table><thead><tr><th>日期</th><th>来源</th><th>内容</th><th>营收</th><th>成本</th><th>利润影响</th><th>操作人</th><th>状态</th><th aria-label="操作" /></tr></thead><tbody>{result?.entries.length ? result.entries.map((entry) => entry.kind === "SALE" ? <tr key={entry.id} className={entry.status !== "ACTIVE" ? "voided-row" : ""}><td>{chinaTime(entry.occurredAt)}</td><td><strong>{entry.sourceNumber}</strong><small>销售出库</small></td><td><strong>{entry.model}</strong><small>{entry.quantity} 台 · 单价 {money(entry.actualUnitPriceCents)}</small></td><td>{money(entry.revenueCents)}</td><td>{money(entry.costOfGoodsCents)}</td><td className={entry.grossProfitCents < 0 ? "negative" : "positive"}>{money(entry.grossProfitCents)}</td><td>{entry.operator}</td><td>{entry.status === "REVERSED" ? <span className="status-tag muted">已撤回</span> : <span className="status-tag active">有效</span>}</td><td /></tr> : <tr key={entry.id} className={entry.status !== "ACTIVE" ? "voided-row" : ""}><td>{chinaTime(entry.occurredAt)}</td><td><strong>{entry.categoryLabel}</strong><small>手工成本</small></td><td><strong>{entry.note || entry.categoryLabel}</strong><small>{money(entry.amountCents)}</small></td><td>-</td><td>{money(entry.amountCents)}</td><td className="negative">-{money(entry.amountCents)}</td><td>{entry.operator}</td><td>{entry.status === "DELETED" ? <span className="status-tag muted">已删除</span> : <span className="status-tag active">有效</span>}</td><td>{canWrite && entry.status === "ACTIVE" ? <button className="icon-button danger" title="删除成本" aria-label={`删除${entry.categoryLabel}成本`} onClick={() => void removeExpense(entry)}><Trash2 size={16} /></button> : null}</td></tr>) : <tr><td colSpan={9}><div className="list-empty">当前期间还没有财务流水</div></td></tr>}</tbody></table></div>
    </section>
  </main>;
}
