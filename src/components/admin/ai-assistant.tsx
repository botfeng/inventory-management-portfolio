"use client";

import { Check, LoaderCircle, Mic, Send, X } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/client-api";

type Draft = { draftId: string; type: string; reasonCode: string; status?: string; expiresAt: string; items: Array<{ productId: string; model: string; quantity: number; currentQuantity: number; afterQuantity: number }> };
type Choice = { model: string; label: string; specification: string; category: string; quantity: number; value: string };
type Message = { role: "user" | "assistant"; text: string; draft?: Draft; choices?: Choice[] };
type Usage = { enabled: boolean; model: string; usedCents: number; budgetCents: number };
type History = { conversationId: string | null; messages: Message[]; drafts: Draft[] };
type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type SpeechError = { error: string };
type SpeechRecognitionApi = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechError) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionApi;

export function AiAssistant() {
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", text: "可以查询库存、销售记录，或为入库、出库、盘点、调整生成待确认草案。" }]);
  const [draftPrices, setDraftPrices] = useState<Record<string, string>>({});
  const [conversationId, setConversationId] = useState<string>(); const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [usage, setUsage] = useState<Usage | null>(null); const [listening, setListening] = useState(false); const [voiceError, setVoiceError] = useState(""); const end = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null); const speech = useRef<SpeechRecognitionApi | null>(null);
  useEffect(() => { apiRequest<Usage>("/api/v1/admin/ai/usage").then(setUsage).catch(() => null); }, []);
  useEffect(() => {
    apiRequest<History>("/api/v1/admin/ai/chat").then((history) => {
      if (history.conversationId) setConversationId(history.conversationId);
      if (history.messages.length || history.drafts.length) {
        setMessages([
          ...history.messages,
          ...history.drafts.map((draft) => ({ role: "assistant" as const, text: "这里还有一张尚未处理的库存草案。", draft })),
        ]);
      }
    }).catch(() => null);
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);
  useEffect(() => {
    return () => {
      speech.current?.stop();
    };
  }, []);
  function toggleVoice() {
    if (listening) {
      speech.current?.stop();
      return;
    }
    setVoiceError("");
    if (!window.isSecureContext) {
      setVoiceError("当前地址未启用 HTTPS，浏览器不允许使用麦克风。配置域名和 HTTPS 后即可使用语音输入。");
      return;
    }
    const browserWindow = window as typeof window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };
    const Recognition = browserWindow.SpeechRecognition || browserWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError("当前浏览器不支持语音识别，请使用最新版 Chrome 或 Edge。");
      return;
    }
    const recognition = new Recognition();
    const originalText = text.trim();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index++) transcript += event.results[index][0].transcript;
      setText(`${originalText}${originalText && transcript ? " " : ""}${transcript}`);
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      setVoiceError(event.error === "not-allowed" ? "请在浏览器地址栏中允许本站使用麦克风。" : event.error === "no-speech" ? "没有听清，请靠近麦克风后重试。" : "语音识别失败，请稍后重试。");
    };
    recognition.onend = () => {
      setListening(false);
      speech.current = null;
    };
    speech.current = recognition;
    setListening(true);
    recognition.start();
  }
  async function submitMessage(message: string) { const value = message.trim(); if (!value || busy) return; setText(""); setMessages((m) => [...m, { role: "user", text: value }]); setBusy(true); try { const result = await apiRequest<{ conversationId: string; message: string; draft?: Draft; choices?: Choice[] }>("/api/v1/admin/ai/chat", { method: "POST", body: JSON.stringify({ conversationId, message: value }) }); setConversationId(result.conversationId); setMessages((m) => [...m, { role: "assistant", text: result.message, draft: result.draft, choices: result.choices }]); } catch (error) { setMessages((m) => [...m, { role: "assistant", text: error instanceof Error ? error.message : "请求失败" }]); } finally { setBusy(false); } }
  async function send(event: FormEvent) { event.preventDefault(); await submitMessage(text); }
  async function action(draft: Draft, verb: "confirm" | "cancel") { const isSale = draft.type === "OUT" && draft.reasonCode === "SALE"; const prices = isSale ? draft.items.map((item) => ({ productId: item.productId, actualUnitPriceCents: Math.round(Number(draftPrices[`${draft.draftId}:${item.productId}`] || 0) * 100) })) : []; if (verb === "confirm" && isSale && prices.some((price) => price.actualUnitPriceCents <= 0)) { setMessages((m) => [...m, { role: "assistant", text: "请先为销售草案中的每个型号填写实际成交单价。" }]); return; } setBusy(true); try { const result = await apiRequest<{ message: string }>(`/api/v1/admin/ai/actions/${draft.draftId}/${verb}`, { method: "POST", body: JSON.stringify({ prices }) }); setMessages((m) => [...m.map((message) => message.draft?.draftId === draft.draftId ? { ...message, draft: { ...message.draft, status: verb === "confirm" ? "CONFIRMED" : "CANCELLED" } } : message), { role: "assistant", text: result.message }]); } catch (error) { setMessages((m) => [...m, { role: "assistant", text: error instanceof Error ? error.message : "操作失败" }]); } finally { setBusy(false); } }
  return <main className="admin-page ai-admin-page"><div className="page-header"><div><span>库存自动化</span><h1>智能助手</h1><p>查询不会改变库存；库存草案必须由您再次确认。</p></div>{usage ? <div className="ai-usage"><strong>{usage.enabled ? usage.model : "尚未启用"}</strong><span>本月约 ¥{(usage.usedCents / 100).toFixed(2)} / ¥{(usage.budgetCents / 100).toFixed(0)}</span></div> : null}</div>
    <section className="admin-ai-chat"><div className="ai-messages">{messages.map((m, i) => <div className={`ai-message ${m.role}`} key={i}><p>{m.text}</p>{m.choices?.length ? <div className="ai-choices">{m.choices.map((choice) => <button type="button" key={choice.model} onClick={() => submitMessage(choice.value)} disabled={busy}>{choice.label}</button>)}<button type="button" className="none" onClick={() => { setText(""); input.current?.focus(); }} disabled={busy}>都不是</button></div> : null}{m.draft ? <div className="ai-draft"><strong>{m.draft.type === "REVERSE" ? "待确认撤回草案" : "待确认库存草案"}</strong>{m.draft.items.map((item) => <div className={m.draft!.type === "OUT" && m.draft!.reasonCode === "SALE" ? "ai-draft-sale-line" : ""} key={item.productId || item.model}><span>{item.model} × {item.quantity}</span><b>{item.currentQuantity} → {item.afterQuantity}</b>{m.draft!.type === "OUT" && m.draft!.reasonCode === "SALE" && (!m.draft!.status || m.draft!.status === "PENDING") ? <label><span>实际单价</span><div><b>¥</b><input type="number" min="0.01" step="0.01" inputMode="decimal" value={draftPrices[`${m.draft!.draftId}:${item.productId}`] || ""} onChange={(event) => setDraftPrices((current) => ({ ...current, [`${m.draft!.draftId}:${item.productId}`]: event.target.value }))} placeholder="必填" /></div></label> : null}</div>)}<small>{m.draft.status && m.draft.status !== "PENDING" ? (m.draft.status === "CONFIRMED" ? "已由当前账号确认生效" : "已取消，库存未改变") : m.draft.type === "OUT" && m.draft.reasonCode === "SALE" ? "填写实际成交单价后确认；10分钟内有效。" : "10分钟内有效，确认时会重新检查库存。"}</small>{!m.draft.status || m.draft.status === "PENDING" ? <div><button className="button button-secondary" onClick={() => action(m.draft!, "cancel")}><X />取消</button><button className="button button-primary" onClick={() => action(m.draft!, "confirm")}><Check />确认生效</button></div> : null}</div> : null}</div>)}{busy ? <div className="ai-message assistant"><p><LoaderCircle className="spin" /> 正在处理...</p></div> : null}<div ref={end} /></div>
      <form className="ai-composer" onSubmit={send}><input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="例如：BXQ-40N还有多少台？或今天卖了哪些设备？" maxLength={2000} /><button type="button" className={`voice-button${listening ? " listening" : ""}`} onClick={toggleVoice} disabled={busy} aria-label={listening ? "停止语音输入" : "开始语音输入"} title={listening ? "停止语音输入" : "语音输入"}><Mic /></button><button type="submit" disabled={busy || !text.trim()} aria-label="发送"><Send /></button>{voiceError ? <span className="ai-voice-error">{voiceError}</span> : null}</form></section>
  </main>;
}
