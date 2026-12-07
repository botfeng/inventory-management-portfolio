"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Boxes,
  CalendarClock,
  Check,
  CircleDollarSign,
  Download,
  FileSpreadsheet,
  ImageIcon,
  LoaderCircle,
  RefreshCw,
  Save,
  Upload,
} from "lucide-react";
import { apiRequest } from "@/lib/client-api";

type DailyConfig = {
  enabled: boolean;
  includePurchasePrice: boolean;
  includeWholesalePrice: boolean;
  includeRetailPrice: boolean;
  includeInventory: boolean;
  retentionDays: 3 | 7 | 30;
};

type DailyFile = { name: string; size: number; createdAt: string };

const defaultDailyConfig: DailyConfig = {
  enabled: true,
  includePurchasePrice: true,
  includeWholesalePrice: true,
  includeRetailPrice: true,
  includeInventory: true,
  retentionDays: 7,
};

export function ExcelPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [replaceImages, setReplaceImages] = useState(false);
  const [exportFields, setExportFields] = useState({ purchase: true, wholesale: true, retail: true, inventory: false });
  const [dailyConfig, setDailyConfig] = useState<DailyConfig>(defaultDailyConfig);
  const [dailyFiles, setDailyFiles] = useState<DailyFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [dailyBusy, setDailyBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ rows: number; created: number; updated: number; images: number } | null>(null);

  const loadDailyLogs = useCallback(async () => {
    try {
      const response = await apiRequest<{ config: DailyConfig; files: DailyFile[] }>("/api/v1/admin/excel/daily-logs");
      setDailyConfig(response.config);
      setDailyFiles(response.files);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "读取每日库存日志失败");
    }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => void loadDailyLogs(), 0); return () => window.clearTimeout(timer); }, [loadDailyLogs]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setLoading(true); setError(""); setResult(null);
    const data = new FormData();
    data.append("file", file);
    data.append("replaceImages", String(replaceImages));
    try { setResult(await apiRequest("/api/v1/admin/excel/import", { method: "POST", body: data })); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "导入失败"); }
    finally { setLoading(false); }
  }

  async function saveDailySettings() {
    setDailyBusy(true); setError(""); setMessage("");
    try {
      const response = await apiRequest<{ config: DailyConfig; files: DailyFile[] }>("/api/v1/admin/excel/daily-logs", {
        method: "PUT",
        body: JSON.stringify(dailyConfig),
      });
      setDailyConfig(response.config);
      setDailyFiles(response.files);
      setMessage("每日库存日志设置已保存");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "保存设置失败"); }
    finally { setDailyBusy(false); }
  }

  async function generateDailyLog() {
    setDailyBusy(true); setError(""); setMessage("");
    try {
      const response = await apiRequest<{ files: DailyFile[] }>("/api/v1/admin/excel/daily-logs", { method: "POST", body: JSON.stringify(dailyConfig) });
      setDailyFiles(response.files);
      setMessage("每日库存日志已生成");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "生成日志失败"); }
    finally { setDailyBusy(false); }
  }

  const exportHref = `/api/v1/admin/excel/export?${new URLSearchParams({
    purchase: exportFields.purchase ? "1" : "0",
    wholesale: exportFields.wholesale ? "1" : "0",
    retail: exportFields.retail ? "1" : "0",
    inventory: exportFields.inventory ? "1" : "0",
  })}`;

  return (
    <div className="admin-page">
      <div className="page-header"><div><span>批量数据</span><h1>Excel 导入导出</h1><p>数据库是唯一数据源，Excel 用于批量维护与库存日志</p></div></div>
      {result ? <div className="notice success"><Check />导入完成：读取 {result.rows} 行，新增 {result.created} 个，更新 {result.updated} 个，识别 {result.images} 张类别图片。</div> : null}
      {message ? <div className="notice success"><Check />{message}</div> : null}
      {error ? <div className="notice error">{error}<button onClick={() => setError("")}>关闭</button></div> : null}

      <div className="excel-layout">
        <section className="excel-section"><div className="excel-icon green"><Download /></div><div><h2>导出原版价格表</h2><p>按原始价格表版式生成，每个系列对应一个 Sheet，类别图片只出现一次。</p><div className="export-options"><label className="checkbox-row compact"><input type="checkbox" checked={exportFields.purchase} onChange={(event) => setExportFields((value) => ({ ...value, purchase: event.target.checked }))} /><CircleDollarSign /><span><strong>进货价</strong></span></label><label className="checkbox-row compact"><input type="checkbox" checked={exportFields.wholesale} onChange={(event) => setExportFields((value) => ({ ...value, wholesale: event.target.checked }))} /><CircleDollarSign /><span><strong>批发价</strong></span></label><label className="checkbox-row compact"><input type="checkbox" checked={exportFields.retail} onChange={(event) => setExportFields((value) => ({ ...value, retail: event.target.checked }))} /><CircleDollarSign /><span><strong>建议零售价</strong></span></label><label className="checkbox-row compact"><input type="checkbox" checked={exportFields.inventory} onChange={(event) => setExportFields((value) => ({ ...value, inventory: event.target.checked }))} /><Boxes /><span><strong>库存数量</strong></span></label></div><p className="export-hint">需要重新导入商品和价格时，请保留“进货价”。</p><a className="button button-primary" href={exportHref}><Download size={18} /> 生成并下载</a></div></section>
        <section className="excel-section"><div className="excel-icon blue"><Upload /></div><div><h2>导入商品与价格</h2><p>支持系统导出模板重新导入；同一系列出现重复型号时会整批拒绝。</p><form className="excel-upload-form" onSubmit={submit}><label className="file-drop"><FileSpreadsheet /><span>{file ? file.name : "选择 .xlsx 文件"}</span><small>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : "不超过 80MB"}</small><input type="file" accept=".xlsx" hidden onChange={(event) => setFile(event.target.files?.[0] || null)} /></label><label className="checkbox-row"><input type="checkbox" checked={replaceImages} onChange={(event) => setReplaceImages(event.target.checked)} /><ImageIcon /><span><strong>同时替换类别图片</strong><small>Excel 中的图片按类别归属，不会逐型号建立图片。</small></span></label><button className="button button-primary" disabled={!file || loading}>{loading ? <LoaderCircle className="spin" /> : <Upload />}{loading ? "正在导入" : "开始校验并导入"}</button></form></div></section>
      </div>

      <section className="plain-section daily-excel-section">
        <div className="section-heading"><div><h2><CalendarClock size={20} /> 每日库存日志</h2><p>每天北京时间 08:00 自动保存 Excel，可随时手动生成并下载。</p></div><div className="daily-actions"><button className="button button-secondary" onClick={() => void generateDailyLog()} disabled={dailyBusy}>{dailyBusy ? <LoaderCircle className="spin" /> : <RefreshCw />}立即生成</button><button className="button button-primary" onClick={() => void saveDailySettings()} disabled={dailyBusy}><Save />保存设置</button></div></div>
        <div className="daily-settings">
          <label className="checkbox-row"><input type="checkbox" checked={dailyConfig.enabled} onChange={(event) => setDailyConfig((value) => ({ ...value, enabled: event.target.checked }))} /><CalendarClock /><span><strong>每天 08:00 自动保存</strong><small>{dailyConfig.enabled ? "已启用" : "已暂停，不影响手动生成"}</small></span></label>
          <label className="checkbox-row compact"><input type="checkbox" checked={dailyConfig.includePurchasePrice} onChange={(event) => setDailyConfig((value) => ({ ...value, includePurchasePrice: event.target.checked }))} /><CircleDollarSign /><span><strong>进货价</strong></span></label>
          <label className="checkbox-row compact"><input type="checkbox" checked={dailyConfig.includeWholesalePrice} onChange={(event) => setDailyConfig((value) => ({ ...value, includeWholesalePrice: event.target.checked }))} /><CircleDollarSign /><span><strong>批发价</strong></span></label>
          <label className="checkbox-row compact"><input type="checkbox" checked={dailyConfig.includeRetailPrice} onChange={(event) => setDailyConfig((value) => ({ ...value, includeRetailPrice: event.target.checked }))} /><CircleDollarSign /><span><strong>建议零售价</strong></span></label>
          <label className="checkbox-row compact"><input type="checkbox" checked={dailyConfig.includeInventory} onChange={(event) => setDailyConfig((value) => ({ ...value, includeInventory: event.target.checked }))} /><Boxes /><span><strong>库存数量</strong></span></label>
          <label className="retention-field"><span>文件保留时间</span><select value={dailyConfig.retentionDays} onChange={(event) => setDailyConfig((value) => ({ ...value, retentionDays: Number(event.target.value) as 3 | 7 | 30 }))}><option value={3}>保留 3 天</option><option value={7}>保留 7 天</option><option value={30}>保留 30 天</option></select></label>
        </div>
        <div className="daily-log-list">
          <div className="daily-log-heading"><strong>已保存文件</strong><span>{dailyFiles.length} 份</span></div>
          {dailyFiles.length ? dailyFiles.map((item) => <div className="daily-log-row" key={item.name}><FileSpreadsheet /><div><strong>{new Date(item.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}</strong><small>{(item.size / 1024 / 1024).toFixed(1)} MB</small></div><a className="icon-button" title="下载" href={`/api/v1/admin/excel/daily-logs/${encodeURIComponent(item.name)}`}><Download /></a></div>) : <div className="list-empty">还没有每日库存日志</div>}
        </div>
      </section>

      <section className="plain-section import-rules"><div className="section-heading"><div><h2>导入规则</h2><p>库存数量不会通过商品表直接覆盖</p></div></div><div className="rule-grid"><div><strong>商品资料</strong><span>系列、产品子系列、类别、型号、规格、温度范围和三档价格可批量新增或更新。</span></div><div><strong>库存余额</strong><span>导入表中的准确库存仅供核对；期初数量请在“库存作业”选择盘点录入。</span></div><div><strong>类别图片</strong><span>图片归属类别，启用替换后会更新该类别下全部型号的共用图片。</span></div><div><strong>安全校验</strong><span>导入前校验格式与重复型号，失败时不会部分写入商品数据。</span></div></div></section>
    </div>
  );
}
