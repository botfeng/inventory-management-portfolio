"use client";

import Image from "next/image";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CircleDollarSign,
  Edit3,
  ImageIcon,
  MoveRight,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest, centsToYuan, yuanToCents } from "@/lib/client-api";
import { formatYuan } from "@/lib/pricing";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Category = {
  id: string;
  name: string;
  seriesId: string;
  subseriesId: string | null;
  status: string;
  sortOrder: number;
  images: Array<{ url: string }>;
};
type Series = {
  id: string;
  name: string;
  status: string;
  subseries: Array<{ id: string; name: string }>;
  categories: Category[];
};
type Product = {
  id: string;
  sku: string;
  model: string;
  specification: string;
  refrigeratedRange: string;
  frozenRange: string;
  highTemperatureRange: string;
  purchasePriceCents: number;
  wholesalePriceCents: number;
  retailPriceCents: number;
  wholesaleOverridden: boolean;
  retailOverridden: boolean;
  lowStockThreshold: number;
  status: string;
  sortOrder: number;
  quantity: number;
  seriesId: string;
  subseriesId: string | null;
  categoryId: string;
  series: { id: string; name: string };
  subseries: { id: string; name: string } | null;
  category: { id: string; name: string; images: Array<{ url: string }> };
};

type FormState = {
  sku: string;
  model: string;
  seriesId: string;
  subseriesId: string;
  categoryId: string;
  specification: string;
  refrigeratedRange: string;
  frozenRange: string;
  highTemperatureRange: string;
  purchase: string;
  wholesale: string;
  retail: string;
  wholesaleOverridden: boolean;
  retailOverridden: boolean;
  lowStockThreshold: number;
  status: string;
  sortOrder: number;
  reason: string;
};
type MoveForm = {
  seriesId: string;
  subseriesId: string;
  categoryId: string;
};

function blankForm(series?: Series): FormState {
  const subseriesId = series?.subseries[0]?.id || "";
  const category = series?.categories.find(
    (item) => item.subseriesId === subseriesId && item.status !== "HIDDEN",
  );
  return {
    sku: "",
    model: "",
    seriesId: series?.id || "",
    subseriesId,
    categoryId: category?.id || "",
    specification: "",
    refrigeratedRange: "",
    frozenRange: "",
    highTemperatureRange: "",
    purchase: "0",
    wholesale: "0",
    retail: "0",
    wholesaleOverridden: false,
    retailOverridden: false,
    lowStockThreshold: 2,
    status: "ACTIVE",
    sortOrder: 0,
    reason: "",
  };
}

function productForm(product: Product): FormState {
  return {
    sku: product.sku,
    model: product.model,
    seriesId: product.seriesId,
    subseriesId: product.subseriesId || "",
    categoryId: product.categoryId,
    specification: product.specification,
    refrigeratedRange: product.refrigeratedRange,
    frozenRange: product.frozenRange,
    highTemperatureRange: product.highTemperatureRange,
    purchase: centsToYuan(product.purchasePriceCents),
    wholesale: centsToYuan(product.wholesalePriceCents),
    retail: centsToYuan(product.retailPriceCents),
    wholesaleOverridden: product.wholesaleOverridden,
    retailOverridden: product.retailOverridden,
    lowStockThreshold: product.lowStockThreshold,
    status: product.status === "ARCHIVED" ? "ACTIVE" : product.status,
    sortOrder: product.sortOrder,
    reason: "",
  };
}

function suggested(amount: string, markup: number) {
  return String(Math.ceil((Number(amount || 0) * (1 + markup)) / 50) * 50);
}
function withCelsius(value: string) {
  const temperature = value.trim().replace(/[°℃]+$/u, "");
  return temperature ? `${temperature}℃` : "";
}

export function ProductManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [series, setSeries] = useState<Series[]>([]);
  const [query, setQuery] = useState("");
  const [seriesId, setSeriesId] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [editing, setEditing] = useState<Product | null | "new">(null);
  const [moving, setMoving] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(blankForm());
  const [moveForm, setMoveForm] = useState<MoveForm>({
    seriesId: "",
    subseriesId: "",
    categoryId: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [productResult, seriesResult] = await Promise.all([
        apiRequest<{ products: Product[] }>("/api/v1/admin/products"),
        apiRequest<{ series: Series[] }>("/api/v1/admin/series"),
      ]);
      setProducts(productResult.products);
      setSeries(seriesResult.series);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "读取商品失败");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return products.filter(
      (product) =>
        (!seriesId || product.seriesId === seriesId) &&
        (!status || product.status === status) &&
        (!keyword ||
          `${product.model} ${product.sku} ${product.category.name} ${product.specification}`
            .toLowerCase()
            .includes(keyword)),
    );
  }, [products, query, seriesId, status]);
  const selectedSeries = series.find((item) => item.id === form.seriesId);
  const subseries = selectedSeries?.subseries || [];
  const categories =
    selectedSeries?.categories.filter(
      (category) =>
        category.status !== "HIDDEN" &&
        category.subseriesId === form.subseriesId,
    ) || [];
  const moveSeries = series.find((item) => item.id === moveForm.seriesId);
  const moveSubseries = moveSeries?.subseries || [];
  const moveCategories =
    moveSeries?.categories.filter(
      (category) =>
        category.status === "ACTIVE" &&
        category.subseriesId === moveForm.subseriesId &&
        category.id !== moving?.categoryId,
    ) || [];

  function openCreate() {
    const next = blankForm(series[0]);
    next.sku = `XC-${Date.now().toString().slice(-8)}`;
    setForm(next);
    setEditing("new");
    setError("");
  }
  function openEdit(product: Product) {
    setForm(productForm(product));
    setEditing(product);
    setError("");
  }
  function openMove(product: Product) {
    const candidates = series
      .filter((item) => item.status === "ACTIVE")
      .flatMap((item) =>
        item.categories
          .filter(
            (category) =>
              category.status === "ACTIVE" &&
              category.subseriesId &&
              category.id !== product.categoryId,
          )
          .map((category) => ({ series: item, category })),
      )
      .sort((left, right) =>
        left.series.id === product.seriesId
          ? -1
          : right.series.id === product.seriesId
            ? 1
            : 0,
      );
    const target = candidates[0];
    setMoving(product);
    setMoveForm({
      seriesId: target?.series.id || "",
      subseriesId: target?.category.subseriesId || "",
      categoryId: target?.category.id || "",
    });
    setError("");
  }
  function changeMoveSeries(id: string) {
    const targetSeries = series.find((item) => item.id === id);
    const targetSubseries = targetSeries?.subseries[0];
    const targetCategory = targetSeries?.categories.find(
      (item) =>
        item.status === "ACTIVE" &&
        item.subseriesId === targetSubseries?.id &&
        item.id !== moving?.categoryId,
    );
    setMoveForm({
      seriesId: id,
      subseriesId: targetSubseries?.id || "",
      categoryId: targetCategory?.id || "",
    });
  }
  function changeMoveSubseries(id: string) {
    const targetCategory = moveSeries?.categories.find(
      (item) =>
        item.status === "ACTIVE" &&
        item.subseriesId === id &&
        item.id !== moving?.categoryId,
    );
    setMoveForm((current) => ({
      ...current,
      subseriesId: id,
      categoryId: targetCategory?.id || "",
    }));
  }
  function changeMoveCategory(id: string) {
    setMoveForm((current) => ({
      ...current,
      categoryId: id,
    }));
  }

  async function submitMove(event: FormEvent) {
    event.preventDefault();
    if (!moving || !moveSeries) return;
    const category = moveSeries.categories.find(
      (item) => item.id === moveForm.categoryId,
    );
    const subseries = moveSeries.subseries.find(
      (item) => item.id === moveForm.subseriesId,
    );
    if (!category || !subseries) return;
    if (
      !window.confirm(
        `确认将型号“${moving.model}”转移到“${moveSeries.name} / ${subseries.name} / ${category.name}”？\n\n库存、流水和价格历史保持不变。原目录不会自动删除。`,
      )
    )
      return;
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/v1/admin/products/${moving.id}/move`, {
        method: "POST",
        body: JSON.stringify({
          targetCategoryId: category.id,
        }),
      });
      setMessage(`型号“${moving.model}”已转移`);
      setMoving(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "转移失败");
    } finally {
      setSaving(false);
    }
  }
  function changePurchase(value: string) {
    setForm((current) => ({
      ...current,
      purchase: value,
      wholesale: current.wholesaleOverridden
        ? current.wholesale
        : suggested(value, 0.1),
      retail: current.retailOverridden
        ? current.retail
        : suggested(value, 0.25),
    }));
  }
  function changeSeries(id: string) {
    const chosen = series.find((item) => item.id === id);
    const subseriesId = chosen?.subseries[0]?.id || "";
    const category = chosen?.categories.find(
      (item) => item.status !== "HIDDEN" && item.subseriesId === subseriesId,
    );
    setForm((current) => ({
      ...current,
      seriesId: id,
      subseriesId,
      categoryId: category?.id || "",
    }));
  }
  function changeSubseries(id: string) {
    const category = selectedSeries?.categories.find(
      (item) => item.status !== "HIDDEN" && item.subseriesId === id,
    );
    setForm((current) => ({
      ...current,
      subseriesId: id,
      categoryId: category?.id || "",
    }));
  }
  function changeCategory(id: string) {
    setForm((current) => ({ ...current, categoryId: id }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    const body = {
      sku: form.sku,
      seriesId: form.seriesId,
      subseriesId: form.subseriesId || undefined,
      categoryId: form.categoryId,
      model: form.model,
      specification: form.specification,
      refrigeratedRange: form.refrigeratedRange,
      frozenRange: form.frozenRange,
      highTemperatureRange: form.highTemperatureRange,
      purchasePriceCents: yuanToCents(form.purchase),
      wholesalePriceCents: yuanToCents(form.wholesale),
      retailPriceCents: yuanToCents(form.retail),
      wholesaleOverridden: form.wholesaleOverridden,
      retailOverridden: form.retailOverridden,
      lowStockThreshold: form.lowStockThreshold,
      status: form.status,
      sortOrder: form.sortOrder,
      reason: form.reason,
    };
    try {
      if (editing === "new")
        await apiRequest("/api/v1/admin/products", {
          method: "POST",
          body: JSON.stringify(body),
        });
      else if (editing)
        await apiRequest(`/api/v1/admin/products/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      setMessage(editing === "new" ? "型号已新增" : "商品与价格已保存");
      setEditing(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function remove(product: Product) {
    if (!window.confirm(`确认删除型号 ${product.model}？此操作无法撤销。`))
      return;
    try {
      await apiRequest(`/api/v1/admin/products/${product.id}`, {
        method: "DELETE",
      });
      setMessage(`${product.model} 已删除`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除失败");
    }
  }

  if (loading) return <LoadingState label="正在读取商品与价格" />;
  if (error && !products.length)
    return <ErrorState message={error} retry={load} />;
  return (
    <div className="admin-page">
      <div className="page-header">
        <div>
          <span>商品资料</span>
          <h1>商品与价格</h1>
          <p>型号共用所属大类图片，价格可自动建议后人工覆盖</p>
        </div>
        <button className="button button-primary" onClick={openCreate}>
          <Plus size={18} /> 新增型号
        </button>
      </div>
      {message ? (
        <div className="notice success">
          <Check size={18} />
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="notice error">
          {error}
          <button onClick={() => setError("")}>关闭</button>
        </div>
      ) : null}
      <section className="table-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索型号、货号或大类"
          />
        </label>
        <select
          value={seriesId}
          onChange={(event) => setSeriesId(event.target.value)}
        >
          <option value="">全部系列</option>
          {series.map((item) => (
            <option value={item.id} key={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <div className="small-segmented">
          <button
            className={status === "ACTIVE" ? "active" : ""}
            onClick={() => setStatus("ACTIVE")}
          >
            在售
          </button>
          <button
            className={status === "DRAFT" ? "active" : ""}
            onClick={() => setStatus("DRAFT")}
          >
            草稿
          </button>
          <button
            className={status === "" ? "active" : ""}
            onClick={() => setStatus("")}
          >
            全部
          </button>
        </div>
        <span className="toolbar-count">{filtered.length} 个型号</span>
      </section>
      <section className="plain-section product-table-section">
        <div className="responsive-table">
          <table>
            <thead>
              <tr>
                <th>型号</th>
                <th>系列 / 大类</th>
                <th>进货价</th>
                <th>批发价</th>
                <th>建议零售价</th>
                <th>库存</th>
                <th>状态</th>
                <th aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="product-cell">
                      {product.category.images[0] ? (
                        <span className="table-thumb">
                          <Image
                            src={product.category.images[0].url}
                            alt=""
                            fill
                            className="object-contain"
                            unoptimized
                          />
                        </span>
                      ) : (
                        <span className="table-thumb empty">
                          <ImageIcon />
                        </span>
                      )}
                      <div>
                        <strong>{product.model}</strong>
                        <small>{product.specification || product.sku}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong className="cell-main">{product.series.name}</strong>
                    <small>{product.category.name}</small>
                  </td>
                  <td>{formatYuan(product.purchasePriceCents)}</td>
                  <td>
                    {formatYuan(product.wholesalePriceCents)}
                    {product.wholesaleOverridden ? <small>人工价</small> : null}
                  </td>
                  <td>
                    <strong className="retail-price">
                      {formatYuan(product.retailPriceCents)}
                    </strong>
                    {product.retailOverridden ? <small>人工价</small> : null}
                  </td>
                  <td>
                    <span
                      className={
                        product.quantity <= product.lowStockThreshold
                          ? "qty low"
                          : "qty"
                      }
                    >
                      {product.quantity} 台
                    </span>
                  </td>
                  <td>
                    <span
                      className={`status-tag ${product.status.toLowerCase()}`}
                    >
                      {product.status === "ACTIVE"
                        ? "在售"
                        : product.status === "DRAFT"
                          ? "草稿"
                          : "历史归档"}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="icon-button"
                        title="编辑"
                        onClick={() => openEdit(product)}
                      >
                        <Edit3 />
                      </button>
                      <button
                        className="icon-button"
                        title="转移型号"
                        onClick={() => openMove(product)}
                      >
                        <MoveRight />
                      </button>
                      <button
                        className="icon-button danger"
                        title="删除"
                        onClick={() => remove(product)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length ? (
          <div className="list-empty large">没有匹配型号</div>
        ) : null}
      </section>

      {editing ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditing(null);
          }}
        >
          <section
            className="modal-panel product-modal"
            role="dialog"
            aria-modal="true"
            aria-label={editing === "new" ? "新增型号" : "编辑型号"}
          >
            <div className="modal-header">
              <div>
                <span>{editing === "new" ? "创建商品" : "编辑商品"}</span>
                <h2>{editing === "new" ? "新增型号" : form.model}</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setEditing(null)}
                aria-label="关闭"
              >
                <X />
              </button>
            </div>
            <form onSubmit={submit} className="modal-form">
              <div className="form-section">
                <h3>归属与型号</h3>
                <div className="form-grid">
                  {editing === "new" ? (
                    <>
                      <label>
                        <span>系列</span>
                        <select
                          value={form.seriesId}
                          onChange={(event) => changeSeries(event.target.value)}
                          required
                        >
                          {series.map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>产品子系列</span>
                        <select
                          value={form.subseriesId}
                          onChange={(event) =>
                            changeSubseries(event.target.value)
                          }
                          required
                        >
                          <option value="" disabled>
                            请选择产品子系列
                          </option>
                          {subseries.map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>类别</span>
                        <select
                          value={form.categoryId}
                          onChange={(event) =>
                            changeCategory(event.target.value)
                          }
                          required
                        >
                          <option value="" disabled>
                            请选择类别
                          </option>
                          {categories.map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                        <small>该大类图片会自动用于此型号</small>
                      </label>
                    </>
                  ) : (
                    <div className="hierarchy-readonly wide">
                      <span>当前归属</span>
                      <strong>
                        {editing.series.name} /{" "}
                        {editing.subseries?.name || "未归类"} /{" "}
                        {editing.category.name}
                      </strong>
                      <small>如需更改归属，请关闭窗口后使用“转移型号”。</small>
                    </div>
                  )}
                  <label>
                    <span>型号</span>
                    <input
                      value={form.model}
                      onChange={(event) =>
                        setForm({ ...form, model: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    <span>货号 SKU</span>
                    <input
                      value={form.sku}
                      onChange={(event) =>
                        setForm({ ...form, sku: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label className="wide">
                    <span>规格</span>
                    <input
                      value={form.specification}
                      onChange={(event) =>
                        setForm({ ...form, specification: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    <span>冷藏温度</span>
                    <input
                      value={form.refrigeratedRange}
                      placeholder="例如 0～10℃"
                      onChange={(event) =>
                        setForm({
                          ...form,
                          refrigeratedRange: event.target.value,
                        })
                      }
                      onBlur={() =>
                        setForm((current) => ({
                          ...current,
                          refrigeratedRange: withCelsius(
                            current.refrigeratedRange,
                          ),
                        }))
                      }
                    />
                  </label>
                  <label>
                    <span>冷冻温度</span>
                    <input
                      value={form.frozenRange}
                      placeholder="例如 ≤-18℃"
                      onChange={(event) =>
                        setForm({ ...form, frozenRange: event.target.value })
                      }
                      onBlur={() =>
                        setForm((current) => ({
                          ...current,
                          frozenRange: withCelsius(current.frozenRange),
                        }))
                      }
                    />
                  </label>
                  <label>
                    <span>高温温度</span>
                    <input
                      value={form.highTemperatureRange}
                      placeholder="例如 ≥125℃"
                      onChange={(event) =>
                        setForm({
                          ...form,
                          highTemperatureRange: event.target.value,
                        })
                      }
                      onBlur={() =>
                        setForm((current) => ({
                          ...current,
                          highTemperatureRange: withCelsius(
                            current.highTemperatureRange,
                          ),
                        }))
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="form-section price-section">
                <h3>
                  <CircleDollarSign size={18} /> 三档价格
                </h3>
                <div className="form-grid price-grid">
                  <label>
                    <span>进货价（元）</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.purchase}
                      onChange={(event) => changePurchase(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    <span>批发价（元）</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.wholesale}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          wholesale: event.target.value,
                          wholesaleOverridden: true,
                        })
                      }
                      required
                    />
                    <small>默认进货价 +10%，向上取整到 50 元</small>
                  </label>
                  <label>
                    <span>建议零售价（元）</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.retail}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          retail: event.target.value,
                          retailOverridden: true,
                        })
                      }
                      required
                    />
                    <small>默认进货价 +25%，向上取整到 50 元</small>
                  </label>
                </div>
              </div>
              <div className="form-section">
                <h3>库存与状态</h3>
                <div className="form-grid">
                  <label>
                    <span>低库存预警值</span>
                    <input
                      type="number"
                      min="0"
                      value={form.lowStockThreshold}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          lowStockThreshold: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>商品状态</span>
                    <select
                      value={form.status}
                      onChange={(event) =>
                        setForm({ ...form, status: event.target.value })
                      }
                    >
                      <option value="ACTIVE">在售</option>
                      <option value="DRAFT">草稿</option>
                    </select>
                  </label>
                  <label>
                    <span>排序</span>
                    <input
                      type="number"
                      min="0"
                      value={form.sortOrder}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          sortOrder: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="wide">
                    <span>修改备注</span>
                    <input
                      value={form.reason}
                      onChange={(event) =>
                        setForm({ ...form, reason: event.target.value })
                      }
                      placeholder="价格或资料修改原因"
                    />
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setEditing(null)}
                >
                  取消
                </button>
                <button className="button button-primary" disabled={saving}>
                  {saving ? "正在保存" : "保存商品"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {moving ? (
        <div className="modal-backdrop">
          <section
            className="modal-panel small-modal"
            role="dialog"
            aria-modal="true"
            aria-label="转移型号"
          >
            <div className="modal-header">
              <div>
                <span>转移型号</span>
                <h2>{moving.model}</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setMoving(null)}
                aria-label="关闭"
              >
                <X />
              </button>
            </div>
            <form className="modal-form" onSubmit={submitMove}>
              <div className="transfer-summary">
                <strong>当前归属</strong>
                <span>
                  {moving.series.name} / {moving.subseries?.name || "未归类"} /{" "}
                  {moving.category.name}
                </span>
                <small>库存、流水、价格和历史记录不会改变。</small>
              </div>
              <div className="form-grid single">
                <label>
                  <span>目标大系列</span>
                  <select
                    value={moveForm.seriesId}
                    onChange={(event) => changeMoveSeries(event.target.value)}
                    required
                  >
                    <option value="">请选择目标大系列</option>
                    {series
                      .filter((item) => item.status === "ACTIVE")
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  <span>目标产品子系列</span>
                  <select
                    value={moveForm.subseriesId}
                    onChange={(event) =>
                      changeMoveSubseries(event.target.value)
                    }
                    required
                  >
                    <option value="">请选择目标产品子系列</option>
                    {moveSubseries.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>目标类别</span>
                  <select
                    value={moveForm.categoryId}
                    onChange={(event) => changeMoveCategory(event.target.value)}
                    required
                  >
                    <option value="">请选择目标类别</option>
                    {moveCategories.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <small>转移后自动排在目标类别末尾。</small>
              </div>
              <div className="notice warning compact">
                转移后原目录会保留，如不再需要请手动删除。此操作会记录到审计日志。
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setMoving(null)}
                >
                  取消
                </button>
                <button
                  className="button button-primary"
                  disabled={saving || !moveForm.categoryId}
                >
                  {saving ? "正在转移" : "确认转移"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}
