"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, Search, X } from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Log = { id: string; action: string; entityType: string; entityId: string | null; beforeJson: string | null; afterJson: string | null; note: string | null; ip: string | null; userAgent: string | null; createdAt: string; actor: { username: string; displayName: string } | null };

function formatJson(value: string | null) {
  if (!value) return "无";
  try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; }
}

export function AuditView() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<Log | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (q = "") => {
    setLoading(true); setError("");
    try { setLogs((await apiRequest<{ logs: Log[] }>(`/api/v1/admin/audit${q ? `?q=${encodeURIComponent(q)}` : ""}`)).logs); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "读取审计日志失败"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  if (loading && !logs.length) return <LoadingState label="正在读取审计日志" />;
  if (error && !logs.length) return <ErrorState message={error} retry={() => load(query)} />;
  return (
    <div className="admin-page">
      <div className="page-header"><div><span>操作留痕</span><h1>审计日志</h1><p>记录操作人、时间、IP 与修改前后内容</p></div></div>
      <form className="table-toolbar" onSubmit={(event) => { event.preventDefault(); void load(query); }}><label className="search-box"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索操作、实体或备注" /></label><button className="button button-secondary">筛选</button><span className="toolbar-count">最近 {logs.length} 条</span></form>
      <section className="plain-section"><div className="responsive-table"><table><thead><tr><th>时间</th><th>操作人</th><th>操作</th><th>对象</th><th>来源 IP</th><th>备注</th><th aria-label="详情" /></tr></thead><tbody>{logs.map((log) => <tr key={log.id}><td>{new Date(log.createdAt).toLocaleString("zh-CN")}</td><td><strong className="cell-main">{log.actor?.displayName || "系统任务"}</strong><small>{log.actor?.username || "-"}</small></td><td><span className="audit-action">{log.action}</span></td><td><strong className="cell-main">{log.entityType}</strong><small>{log.entityId || "-"}</small></td><td>{log.ip || "-"}</td><td>{log.note || "-"}</td><td><button className="icon-button" title="查看修改前后" onClick={() => setDetail(log)}><Eye /></button></td></tr>)}</tbody></table></div></section>
      {detail ? <div className="modal-backdrop"><section className="modal-panel audit-modal" role="dialog" aria-modal="true"><div className="modal-header"><div><span>{new Date(detail.createdAt).toLocaleString("zh-CN")}</span><h2>{detail.action}</h2></div><button className="icon-button" onClick={() => setDetail(null)}><X /></button></div><div className="audit-detail-meta"><span><strong>操作人</strong>{detail.actor?.displayName || "系统任务"}</span><span><strong>对象</strong>{detail.entityType}</span><span><strong>IP</strong>{detail.ip || "-"}</span></div><div className="audit-json-grid"><div><h3>修改前</h3><pre>{formatJson(detail.beforeJson)}</pre></div><div><h3>修改后</h3><pre>{formatJson(detail.afterJson)}</pre></div></div></section></div> : null}
    </div>
  );
}
