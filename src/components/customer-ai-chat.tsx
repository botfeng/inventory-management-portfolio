"use client";

import Link from "next/link";
import { Bot, Send, X } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/client-api";

type Message = { role: "user" | "assistant"; text: string; recommendations?: Array<{ id: string; model: string; specification: string; retailPriceCents: number; stockStatus: string }> };

export function CustomerAiChat() {
  const [status, setStatus] = useState<{ enabled: boolean; model: string; filingNumber: string } | null>(null);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [text, setText] = useState(""); const [conversationId, setConversationId] = useState<string>();
  const [leadOpen, setLeadOpen] = useState(false); const [contact, setContact] = useState(""); const [consent, setConsent] = useState(false); const [leadSent, setLeadSent] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", text: "您好，请告诉我您经营的餐饮类型、设备用途和所需温区。" }]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { fetch("/api/v1/ai/customer/status").then((r) => r.json()).then(setStatus).catch(() => setStatus(null)); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);
  if (!status?.enabled) return null;

  async function submit(event: FormEvent) {
    event.preventDefault(); const message = text.trim(); if (!message || busy) return;
    setText(""); setMessages((v) => [...v, { role: "user", text: message }]); setBusy(true);
    try {
      const result = await apiRequest<{ conversationId: string; message: string; recommendations: Message["recommendations"] }>("/api/v1/ai/customer/chat", { method: "POST", body: JSON.stringify({ conversationId, message }) });
      setConversationId(result.conversationId); setMessages((v) => [...v, { role: "assistant", text: result.message, recommendations: result.recommendations }]);
    } catch (error) { setMessages((v) => [...v, { role: "assistant", text: error instanceof Error ? error.message : "服务暂时不可用" }]); }
    finally { setBusy(false); }
  }

  async function submitLead(event: FormEvent) {
    event.preventDefault(); if (!contact.trim() || !consent) return; setBusy(true);
    try { await apiRequest("/api/v1/ai/customer/leads", { method: "POST", body: JSON.stringify({ conversationId, contactType: "WECHAT", contact, requirementSummary: messages.filter((m) => m.role === "user").map((m) => m.text).join("；").slice(0, 1000), consent: true }) }); setLeadSent(true); }
    finally { setBusy(false); }
  }

  return <>
    <button className="customer-ai-button" onClick={() => setOpen(true)} aria-label="打开AI智能客服"><Bot size={22} /></button>
    {open ? <section className="customer-ai-panel" aria-label="AI智能客服">
      <header><div><strong>智能选型</strong><small>AI智能客服，内容由人工智能生成</small></div><button className="icon-button" onClick={() => setOpen(false)} aria-label="关闭"><X /></button></header>
      <div className="ai-messages">{messages.map((m, i) => <div key={i} className={`ai-message ${m.role}`}><p>{m.text}</p>{m.recommendations?.map((p) => <Link className="ai-product" href={`/products/${p.id}`} key={p.id}><strong>{p.model}</strong><span>{p.specification}</span><b>¥{(p.retailPriceCents / 100).toFixed(0)} · {p.stockStatus}</b></Link>)}</div>)}{busy ? <div className="ai-message assistant"><p>正在查询真实商品...</p></div> : null}<div ref={end} /></div>
      {leadOpen ? <form className="ai-lead-form" onSubmit={submitLead}>{leadSent ? <strong>已提交，管理员会人工跟进。</strong> : <><input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="自愿填写电话或微信" /><label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> 同意保存联系方式用于人工跟进</label><button className="button button-primary" disabled={!consent || !contact.trim()}>提交联系方式</button></>}</form> : null}
      <form className="ai-composer" onSubmit={submit}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="描述店铺和设备需求" maxLength={1000} /><button disabled={busy || !text.trim()} aria-label="发送"><Send /></button></form>
      <footer>模型：{status.model}{status.filingNumber ? ` · ${status.filingNumber}` : ""} · <Link href="/privacy">隐私说明</Link></footer>
      <button className="ai-lead-toggle" onClick={() => setLeadOpen((v) => !v)}>{leadSent ? "已提交联系方式" : "需要人工联系"}</button>
    </section> : null}
  </>;
}
