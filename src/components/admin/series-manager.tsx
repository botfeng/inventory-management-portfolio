"use client";

import Image from "next/image";
import {
  type DragEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Archive,
  Check,
  Edit3,
  ImagePlus,
  Images,
  Layers3,
  MoveRight,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Category = {
  id: string;
  code: string;
  name: string;
  description: string;
  seriesId: string;
  subseriesId: string | null;
  sortOrder: number;
  status: string;
  images: Array<{ id: string; url: string }>;
  _count: { products: number };
};
type Subseries = {
  id: string;
  name: string;
  sortOrder: number;
  _count: { categories: number; products: number };
};
type Series = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  status: string;
  subseries: Subseries[];
  categories: Category[];
  _count: { products: number };
};

type SeriesForm = {
  name: string;
  slug: string;
  sortOrder: number;
  status: string;
};
type CategoryForm = {
  code: string;
  name: string;
  description: string;
  seriesId: string;
  subseriesId: string;
  sortOrder: number;
  status: string;
  imageUrls: string[];
};
type TransferState =
  | { type: "subseries"; item: Subseries }
  | { type: "category"; item: Category };

function slugValue(name: string) {
  return `series-${Array.from(name)
    .map((char) => char.codePointAt(0)?.toString(16))
    .join("")
    .slice(0, 36)
    .toLowerCase()}`;
}

export function SeriesManager() {
  const [series, setSeries] = useState<Series[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedSubseriesId, setSelectedSubseriesId] = useState("");
  const [seriesEdit, setSeriesEdit] = useState<Series | "new" | null>(null);
  const [seriesForm, setSeriesForm] = useState<SeriesForm>({
    name: "",
    slug: "",
    sortOrder: 0,
    status: "ACTIVE",
  });
  const [subseriesEdit, setSubseriesEdit] = useState<Subseries | "new" | null>(
    null,
  );
  const [subseriesName, setSubseriesName] = useState("");
  const [subseriesSortOrder, setSubseriesSortOrder] = useState(0);
  const [categoryEdit, setCategoryEdit] = useState<Category | "new" | null>(
    null,
  );
  const [transfer, setTransfer] = useState<TransferState | null>(null);
  const [transferSeriesId, setTransferSeriesId] = useState("");
  const [transferSubseriesId, setTransferSubseriesId] = useState("");
  const [categoryForm, setCategoryForm] = useState<CategoryForm>({
    code: "",
    name: "",
    description: "",
    seriesId: "",
    subseriesId: "",
    sortOrder: 0,
    status: "ACTIVE",
    imageUrls: [],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const dragDepth = useRef(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest<{ series: Series[] }>(
        "/api/v1/admin/series",
      );
      setSeries(result.series);
      setSelectedId((current) => current || result.series[0]?.id || "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "读取系列失败");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const selected = useMemo(
    () => series.find((item) => item.id === selectedId) || series[0],
    [series, selectedId],
  );
  useEffect(() => {
    if (!selected) return;
    const validSelection =
      selected.subseries.some((item) => item.id === selectedSubseriesId) ||
      (selectedSubseriesId === "UNASSIGNED" &&
        selected.categories.some((category) => !category.subseriesId));
    if (validSelection) return;
    const timer = window.setTimeout(
      () =>
        setSelectedSubseriesId(
          selected.subseries[0]?.id ||
            (selected.categories.some((category) => !category.subseriesId)
              ? "UNASSIGNED"
              : ""),
        ),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [selected, selectedSubseriesId]);
  const visibleCategories = useMemo(
    () =>
      selected?.categories.filter((category) =>
        selectedSubseriesId === "UNASSIGNED"
          ? !category.subseriesId
          : category.subseriesId === selectedSubseriesId,
      ) || [],
    [selected, selectedSubseriesId],
  );
  const transferSeries = series.find((item) => item.id === transferSeriesId);
  const transferSubseries = transferSeries?.subseries.find(
    (item) => item.id === transferSubseriesId,
  );

  function newSeries() {
    setSeriesForm({
      name: "",
      slug: "",
      sortOrder: series.length,
      status: "ACTIVE",
    });
    setSeriesEdit("new");
  }
  function editSeries(item: Series) {
    setSeriesForm({
      name: item.name,
      slug: item.slug,
      sortOrder: item.sortOrder,
      status: item.status,
    });
    setSeriesEdit(item);
  }
  function newSubseries() {
    if (!selected) return;
    setSubseriesName("");
    setSubseriesSortOrder(selected.subseries.length + 1);
    setSubseriesEdit("new");
  }
  function editSubseries(item: Subseries) {
    setSubseriesName(item.name);
    const position = selected?.subseries.findIndex(
      (candidate) => candidate.id === item.id,
    );
    setSubseriesSortOrder((position ?? -1) + 1);
    setSubseriesEdit(item);
  }
  function newCategory() {
    if (!selected) return;
    if (!selected.subseries.some((item) => item.id === selectedSubseriesId)) {
      setError("请先新增并选择产品子系列");
      return;
    }
    setCategoryForm({
      code: `CAT-${Date.now().toString().slice(-8)}`,
      name: "",
      description: "",
      seriesId: selected.id,
      subseriesId: selectedSubseriesId,
      sortOrder: visibleCategories.length,
      status: "ACTIVE",
      imageUrls: [],
    });
    setCategoryEdit("new");
  }
  function editCategory(item: Category) {
    setCategoryForm({
      code: item.code,
      name: item.name,
      description: item.description,
      seriesId: item.seriesId,
      subseriesId: item.subseriesId || "",
      sortOrder: item.sortOrder,
      status: "ACTIVE",
      imageUrls: item.images.map((image) => image.url),
    });
    setCategoryEdit(item);
  }
  function openSubseriesTransfer(item: Subseries) {
    if (!selected) return;
    const target = series.find(
      (candidate) =>
        candidate.status === "ACTIVE" && candidate.id !== selected.id,
    );
    setTransfer({ type: "subseries", item });
    setTransferSeriesId(target?.id || "");
    setTransferSubseriesId("");
    setError("");
  }
  function openCategoryTransfer(item: Category) {
    const options = series
      .filter((candidate) => candidate.status === "ACTIVE")
      .flatMap((candidate) =>
        candidate.subseries
          .filter((subseries) => subseries.id !== item.subseriesId)
          .map((subseries) => ({ series: candidate, subseries })),
      );
    const target = options[0];
    setTransfer({ type: "category", item });
    setTransferSeriesId(target?.series.id || "");
    setTransferSubseriesId(target?.subseries.id || "");
    setError("");
  }
  function changeTransferSeries(id: string) {
    const target = series.find((item) => item.id === id);
    setTransferSeriesId(id);
    if (transfer?.type === "subseries") {
      return;
    }
    const subseries = target?.subseries.find(
      (item) => item.id !== transfer?.item.subseriesId,
    );
    setTransferSubseriesId(subseries?.id || "");
  }
  function changeTransferSubseries(id: string) {
    setTransferSubseriesId(id);
  }

  async function submitTransfer(event: FormEvent) {
    event.preventDefault();
    if (!transfer || !transferSeries) return;
    const targetName =
      transfer.type === "subseries"
        ? transferSeries.name
        : `${transferSeries.name} / ${transferSubseries?.name || ""}`;
    const impact =
      transfer.type === "subseries"
        ? `${transfer.item._count.categories} 个类别、${transfer.item._count.products} 个型号`
        : `${transfer.item._count.products} 个型号`;
    if (
      !window.confirm(
        `确认将“${transfer.item.name}”转移到“${targetName}”？\n\n将一同转移 ${impact}。原目录不会自动删除。`,
      )
    )
      return;
    setSaving(true);
    setError("");
    try {
      if (transfer.type === "subseries") {
        await apiRequest(`/api/v1/admin/subseries/${transfer.item.id}/move`, {
          method: "POST",
          body: JSON.stringify({
            targetSeriesId: transferSeries.id,
          }),
        });
        setSelectedId(transferSeries.id);
        setSelectedSubseriesId(transfer.item.id);
      } else {
        if (!transferSubseries) throw new Error("请选择目标产品子系列");
        await apiRequest(`/api/v1/admin/categories/${transfer.item.id}/move`, {
          method: "POST",
          body: JSON.stringify({
            targetSubseriesId: transferSubseries.id,
          }),
        });
        setSelectedId(transferSeries.id);
        setSelectedSubseriesId(transferSubseries.id);
      }
      setMessage(`“${transfer.item.name}”已转移到“${targetName}”`);
      setTransfer(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "转移失败");
    } finally {
      setSaving(false);
    }
  }

  async function saveSubseries(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest<{
        subseries: {
          id: string;
          swappedWith?: { id: string; name: string } | null;
        };
      }>(
        subseriesEdit === "new"
          ? "/api/v1/admin/subseries"
          : `/api/v1/admin/subseries/${subseriesEdit?.id}`,
        {
          method: subseriesEdit === "new" ? "POST" : "PUT",
          body: JSON.stringify({
            seriesId: selected.id,
            name: subseriesName,
            sortOrder: subseriesSortOrder,
          }),
        },
      );
      setSubseriesEdit(null);
      setSelectedSubseriesId(result.subseries.id);
      setMessage(
        subseriesEdit === "new"
          ? "产品子系列已新增"
          : result.subseries.swappedWith
            ? `产品子系列已保存，并与“${result.subseries.swappedWith.name}”自动调换顺序`
            : "产品子系列已保存，顶部顺序已更新",
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存产品子系列失败");
    } finally {
      setSaving(false);
    }
  }

  async function removeSubseries(item: { id: string; name: string }) {
    if (
      !window.confirm(
        `确认删除产品子系列“${item.name}”？\n\n只有下面没有类别和型号时才能删除。`,
      )
    )
      return;
    setError("");
    try {
      await apiRequest(`/api/v1/admin/subseries/${item.id}`, {
        method: "DELETE",
      });
      setSelectedSubseriesId("");
      setMessage(`产品子系列“${item.name}”已删除`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除产品子系列失败");
    }
  }

  async function saveSeries(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = {
        ...seriesForm,
        slug: seriesForm.slug || slugValue(seriesForm.name),
      };
      if (seriesEdit === "new")
        await apiRequest("/api/v1/admin/series", {
          method: "POST",
          body: JSON.stringify(body),
        });
      else if (seriesEdit)
        await apiRequest(`/api/v1/admin/series/${seriesEdit.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      setSeriesEdit(null);
      setMessage(
        seriesEdit === "new"
          ? "新系列已创建，导出时会自动成为独立工作表"
          : "系列已保存",
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存系列失败");
    } finally {
      setSaving(false);
    }
  }
  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = {
        code: categoryForm.code,
        name: categoryForm.name,
        description: categoryForm.description,
        seriesId: categoryForm.seriesId,
        sortOrder: categoryForm.sortOrder,
        imageUrls: categoryForm.imageUrls,
        status: "ACTIVE",
        subseriesId: categoryForm.subseriesId,
      };
      if (categoryEdit === "new")
        await apiRequest("/api/v1/admin/categories", {
          method: "POST",
          body: JSON.stringify(body),
        });
      else if (categoryEdit)
        await apiRequest(`/api/v1/admin/categories/${categoryEdit.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      setCategoryEdit(null);
      setMessage("产品系列、类别资料与共用图片已保存");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存大类失败");
    } finally {
      setSaving(false);
    }
  }
  async function uploadFiles(files: File[]) {
    const images = files.filter((file) =>
      ["image/jpeg", "image/png", "image/webp"].includes(file.type),
    );
    if (!images.length) {
      setError("请拖入 JPG、PNG 或 WebP 图片");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const urls: string[] = [];
      for (const file of images) {
        const data = new FormData();
        data.append("file", file);
        const result = await apiRequest<{ url: string }>(
          "/api/v1/admin/uploads",
          { method: "POST", body: data },
        );
        urls.push(result.url);
      }
      setCategoryForm((current) => ({
        ...current,
        imageUrls: [...current.imageUrls, ...urls],
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "图片上传失败");
    } finally {
      setUploading(false);
    }
  }
  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current += 1;
    setDragActive(true);
  }
  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  }
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    if (!uploading) void uploadFiles(Array.from(event.dataTransfer.files));
  }
  async function removeSeries(item: Series) {
    if (
      !window.confirm(
        `${item.name} 中有 ${item._count.products} 个型号。确认隐藏该系列？无关联数据时将直接删除。`,
      )
    )
      return;
    try {
      await apiRequest(`/api/v1/admin/series/${item.id}`, { method: "DELETE" });
      setMessage("系列已处理");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "操作失败");
    }
  }
  async function removeCategory(item: Category) {
    if (
      !window.confirm(
        `确认删除类别“${item.name}”及其下属 ${item._count.products} 个型号？\n\n仅当所有型号库存均为 0 时才会执行，相关库存流水明细也会一并删除。此操作无法撤销。`,
      )
    )
      return;
    try {
      const result = await apiRequest<{ deletedProducts: number }>(
        `/api/v1/admin/categories/${item.id}`,
        { method: "DELETE" },
      );
      setMessage(`类别及 ${result.deletedProducts} 个型号已删除`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除失败");
    }
  }

  if (loading) return <LoadingState label="正在读取系列与大类" />;
  if (error && !series.length)
    return <ErrorState message={error} retry={load} />;
  return (
    <div className="admin-page">
      <div className="page-header">
        <div>
          <span>目录结构</span>
          <h1>系列与产品分类</h1>
          <p>系列对应 Excel 工作表，产品子系列对应 A 列，类别对应 D 列</p>
        </div>
        <div className="header-actions">
          <button className="button button-secondary" onClick={newSeries}>
            <Layers3 size={18} /> 新增系列
          </button>
          <button
            className="button button-secondary"
            onClick={newSubseries}
            disabled={!selected}
          >
            <Plus size={18} /> 新增产品子系列
          </button>
          <button
            className="button button-primary"
            onClick={newCategory}
            disabled={
              !selectedSubseriesId || selectedSubseriesId === "UNASSIGNED"
            }
          >
            <Plus size={18} /> 新增类别
          </button>
        </div>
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
      <div className="series-workspace">
        <aside className="series-list">
          <div className="workspace-heading">
            <div>
              <h2>商品系列</h2>
              <p>导出时每个系列一个 Sheet</p>
            </div>
          </div>
          {series.map((item) => (
            <button
              key={item.id}
              className={selected?.id === item.id ? "active" : ""}
              onClick={() => setSelectedId(item.id)}
            >
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item._count.products} 个型号 · {item.categories.length}{" "}
                  个大类
                </small>
              </span>
              <span className={`status-dot ${item.status.toLowerCase()}`} />
            </button>
          ))}
        </aside>
        <section className="category-manager">
          {selected ? (
            <>
              <div className="category-series-heading">
                <div>
                  <span>{selected.slug}</span>
                  <h2>{selected.name}</h2>
                  <p>
                    {selected.subseries.length} 个产品子系列，
                    {selected.categories.length} 个类别，
                    {selected._count.products} 个型号
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    className="icon-button"
                    title="编辑系列"
                    onClick={() => editSeries(selected)}
                  >
                    <Edit3 />
                  </button>
                  <button
                    className="icon-button danger"
                    title="隐藏系列"
                    onClick={() => removeSeries(selected)}
                  >
                    <Archive />
                  </button>
                </div>
              </div>
              <div className="subseries-tabs">
                {selected.subseries.map((item) => (
                  <span
                    key={item.id}
                    className={`subseries-tab-item ${selectedSubseriesId === item.id ? "active" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSubseriesId(item.id)}
                    >
                      {item.name}
                    </button>
                    <button
                      type="button"
                      className="subseries-edit"
                      title={`编辑产品子系列 ${item.name}`}
                      aria-label={`编辑产品子系列 ${item.name}`}
                      onClick={() => editSubseries(item)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="subseries-move"
                      title={`转移产品子系列 ${item.name}`}
                      aria-label={`转移产品子系列 ${item.name}`}
                      onClick={() => openSubseriesTransfer(item)}
                    >
                      <MoveRight size={15} />
                    </button>
                    <button
                      type="button"
                      className="subseries-delete"
                      title={`删除产品子系列 ${item.name}`}
                      aria-label={`删除产品子系列 ${item.name}`}
                      onClick={() => void removeSubseries(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </span>
                ))}
                {selected.categories.some(
                  (category) => !category.subseriesId,
                ) ? (
                  <button
                    type="button"
                    className={
                      selectedSubseriesId === "UNASSIGNED" ? "active" : ""
                    }
                    onClick={() => setSelectedSubseriesId("UNASSIGNED")}
                  >
                    未归类
                  </button>
                ) : null}
                <button type="button" className="add" onClick={newSubseries}>
                  <Plus size={15} /> 新增产品子系列
                </button>
              </div>
              <div className="category-grid">
                {visibleCategories.map((category) => (
                  <article className="category-item" key={category.id}>
                    <div className="category-image-grid">
                      {category.images.length ? (
                        category.images.slice(0, 3).map((image) => (
                          <span key={image.id}>
                            <Image
                              src={image.url}
                              alt={category.name}
                              fill
                              className="object-contain"
                              unoptimized
                            />
                          </span>
                        ))
                      ) : (
                        <span className="empty">
                          <Images />
                        </span>
                      )}
                      <small>{category.images.length} 张共用图</small>
                    </div>
                    <div className="category-item-info">
                      <div>
                        <span>
                          {selected.subseries.find(
                            (item) => item.id === category.subseriesId,
                          )?.name || "未归类"}{" "}
                          · {category.code}
                        </span>
                        <h3>{category.name}</h3>
                      </div>
                      <p>{category.description || "暂无类别说明"}</p>
                      <div className="category-meta">
                        <span>{category._count.products} 个型号</span>
                      </div>
                    </div>
                    <div className="category-actions">
                      <div className="row-actions">
                        <button
                          className="button button-secondary"
                          onClick={() => editCategory(category)}
                        >
                          <Edit3 size={16} /> 编辑类别与图片
                        </button>
                        <button
                          className="button button-secondary"
                          onClick={() => openCategoryTransfer(category)}
                        >
                          <MoveRight size={16} /> 转移
                        </button>
                      </div>
                      <button
                        className="icon-button danger"
                        title="删除类别"
                        onClick={() => removeCategory(category)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {!selectedSubseriesId ? (
                <div className="editor-empty">
                  <Layers3 />
                  <strong>请先新增产品子系列</strong>
                  <button
                    className="button button-primary"
                    onClick={newSubseries}
                  >
                    <Plus size={17} /> 新增产品子系列
                  </button>
                </div>
              ) : !visibleCategories.length ? (
                <div className="editor-empty">
                  <Images />
                  <strong>这个产品子系列还没有类别</strong>
                  {selectedSubseriesId !== "UNASSIGNED" ? (
                    <button
                      className="button button-primary"
                      onClick={newCategory}
                    >
                      <Plus size={17} /> 新增类别
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <div className="editor-empty">请先新增系列</div>
          )}
        </section>
      </div>

      {seriesEdit ? (
        <div className="modal-backdrop">
          <section
            className="modal-panel small-modal"
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-header">
              <div>
                <span>商品系列</span>
                <h2>{seriesEdit === "new" ? "新增系列" : "编辑系列"}</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setSeriesEdit(null)}
              >
                <X />
              </button>
            </div>
            <form className="modal-form" onSubmit={saveSeries}>
              <div className="form-grid single">
                <label>
                  <span>系列名称</span>
                  <input
                    value={seriesForm.name}
                    onChange={(event) =>
                      setSeriesForm({
                        ...seriesForm,
                        name: event.target.value,
                        slug:
                          seriesEdit === "new"
                            ? slugValue(event.target.value)
                            : seriesForm.slug,
                      })
                    }
                    required
                  />
                </label>
                <label>
                  <span>网址标识</span>
                  <input
                    value={seriesForm.slug}
                    onChange={(event) =>
                      setSeriesForm({ ...seriesForm, slug: event.target.value })
                    }
                    pattern="[a-z0-9-]+"
                    required
                  />
                </label>
                <label>
                  <span>排序</span>
                  <input
                    type="number"
                    min="0"
                    value={seriesForm.sortOrder}
                    onChange={(event) =>
                      setSeriesForm({
                        ...seriesForm,
                        sortOrder: Number(event.target.value),
                      })
                    }
                  />
                </label>
                <label>
                  <span>状态</span>
                  <select
                    value={seriesForm.status}
                    onChange={(event) =>
                      setSeriesForm({
                        ...seriesForm,
                        status: event.target.value,
                      })
                    }
                  >
                    <option value="ACTIVE">显示</option>
                    <option value="HIDDEN">隐藏</option>
                  </select>
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setSeriesEdit(null)}
                >
                  取消
                </button>
                <button className="button button-primary" disabled={saving}>
                  {saving ? "正在保存" : "保存系列"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {subseriesEdit && selected ? (
        <div className="modal-backdrop">
          <section
            className="modal-panel small-modal"
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-header">
              <div>
                <span>{selected.name}</span>
                <h2>
                  {subseriesEdit === "new"
                    ? "新增产品子系列"
                    : "编辑产品子系列"}
                </h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setSubseriesEdit(null)}
              >
                <X />
              </button>
            </div>
            <form className="modal-form" onSubmit={saveSubseries}>
              <div className="form-grid single">
                <label>
                  <span>产品子系列名称（Excel A列）</span>
                  <input
                    value={subseriesName}
                    onChange={(event) => setSubseriesName(event.target.value)}
                    placeholder="例如：便利柜"
                    required
                    autoFocus
                  />
                </label>
                <label>
                  <span>排序序号</span>
                  <input
                    type="number"
                    min="1"
                    max={
                      subseriesEdit === "new"
                        ? selected.subseries.length + 1
                        : selected.subseries.length
                    }
                    value={subseriesSortOrder}
                    onChange={(event) =>
                      setSubseriesSortOrder(Number(event.target.value))
                    }
                    required
                  />
                  <small>
                    可选 1 到 {subseriesEdit === "new"
                      ? selected.subseries.length + 1
                      : selected.subseries.length}
                    ；已有子系列占用该位置时自动调换
                  </small>
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setSubseriesEdit(null)}
                >
                  取消
                </button>
                <button className="button button-primary" disabled={saving}>
                  {saving ? "正在保存" : "保存产品子系列"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {transfer ? (
        <div className="modal-backdrop">
          <section
            className="modal-panel small-modal"
            role="dialog"
            aria-modal="true"
            aria-label="转移目录"
          >
            <div className="modal-header">
              <div>
                <span>
                  {transfer.type === "subseries"
                    ? "整体转移产品子系列"
                    : "整体转移类别"}
                </span>
                <h2>{transfer.item.name}</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setTransfer(null)}
                aria-label="关闭"
              >
                <X />
              </button>
            </div>
            <form className="modal-form" onSubmit={submitTransfer}>
              <div className="transfer-summary">
                <strong>将一同转移</strong>
                <span>
                  {transfer.type === "subseries"
                    ? `${transfer.item._count.categories} 个类别、${transfer.item._count.products} 个型号`
                    : `${transfer.item._count.products} 个型号`}
                </span>
                <small>库存、流水、价格、图片和历史记录保持不变。</small>
              </div>
              <div className="form-grid single">
                <label>
                  <span>目标大系列</span>
                  <select
                    value={transferSeriesId}
                    onChange={(event) =>
                      changeTransferSeries(event.target.value)
                    }
                    required
                  >
                    <option value="">请选择目标大系列</option>
                    {series
                      .filter(
                        (item) =>
                          item.status === "ACTIVE" &&
                          (transfer.type !== "subseries" ||
                            item.id !== selected?.id),
                      )
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </select>
                </label>
                {transfer.type === "category" ? (
                  <label>
                    <span>目标产品子系列</span>
                    <select
                      value={transferSubseriesId}
                      onChange={(event) =>
                        changeTransferSubseries(event.target.value)
                      }
                      required
                    >
                      <option value="">请选择目标产品子系列</option>
                      {transferSeries?.subseries
                        .filter((item) => item.id !== transfer.item.subseriesId)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : null}
                <small>转移后自动排在目标目录末尾。</small>
              </div>
              <div className="notice warning compact">
                转移后原目录会保留，如不再需要请手动删除。此操作会记录到审计日志。
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setTransfer(null)}
                >
                  取消
                </button>
                <button
                  className="button button-primary"
                  disabled={
                    saving ||
                    !transferSeriesId ||
                    (transfer.type === "category" && !transferSubseriesId)
                  }
                >
                  {saving ? "正在转移" : "确认转移"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {categoryEdit ? (
        <div className="modal-backdrop">
          <section
            className="modal-panel category-modal"
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-header">
              <div>
                <span>类别维护</span>
                <h2>
                  {categoryEdit === "new" ? "新增商品类别" : categoryForm.name}
                </h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setCategoryEdit(null)}
              >
                <X />
              </button>
            </div>
            <form className="modal-form" onSubmit={saveCategory}>
              <div className="form-section">
                <h3>归属与说明</h3>
                <div className="form-grid">
                  {categoryEdit === "new" ? (
                    <>
                      <label>
                        <span>系列（Excel Sheet）</span>
                        <select
                          value={categoryForm.seriesId}
                          onChange={(event) => {
                            const nextSeries = series.find(
                              (item) => item.id === event.target.value,
                            );
                            setCategoryForm({
                              ...categoryForm,
                              seriesId: event.target.value,
                              subseriesId: nextSeries?.subseries[0]?.id || "",
                            });
                          }}
                        >
                          {series.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>产品子系列（Excel A列）</span>
                        <select
                          value={categoryForm.subseriesId}
                          onChange={(event) =>
                            setCategoryForm({
                              ...categoryForm,
                              subseriesId: event.target.value,
                            })
                          }
                          required
                        >
                          <option value="">请选择产品子系列</option>
                          {series
                            .find((item) => item.id === categoryForm.seriesId)
                            ?.subseries.map((item) => (
                              <option value={item.id} key={item.id}>
                                {item.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    </>
                  ) : (
                    <div className="hierarchy-readonly wide">
                      <span>当前归属</span>
                      <strong>
                        {
                          series.find(
                            (item) => item.id === categoryForm.seriesId,
                          )?.name
                        }{" "}
                        /{" "}
                        {
                          series
                            .find((item) => item.id === categoryForm.seriesId)
                            ?.subseries.find(
                              (item) => item.id === categoryForm.subseriesId,
                            )?.name
                        }
                      </strong>
                      <small>如需更改归属，请关闭窗口后使用“转移”。</small>
                    </div>
                  )}
                  <label>
                    <span>类别名称（Excel D列）</span>
                    <input
                      value={categoryForm.name}
                      onChange={(event) =>
                        setCategoryForm({
                          ...categoryForm,
                          name: event.target.value,
                        })
                      }
                      required
                    />
                  </label>
                  <label>
                    <span>类别编码</span>
                    <input
                      value={categoryForm.code}
                      onChange={(event) =>
                        setCategoryForm({
                          ...categoryForm,
                          code: event.target.value,
                        })
                      }
                      required
                    />
                  </label>
                  <label className="wide">
                    <span>类别说明</span>
                    <textarea
                      value={categoryForm.description}
                      onChange={(event) =>
                        setCategoryForm({
                          ...categoryForm,
                          description: event.target.value,
                        })
                      }
                      rows={3}
                    />
                  </label>
                  <label>
                    <span>排序</span>
                    <input
                      type="number"
                      min="0"
                      value={categoryForm.sortOrder}
                      onChange={(event) =>
                        setCategoryForm({
                          ...categoryForm,
                          sortOrder: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="form-section">
                <div className="image-section-heading">
                  <div>
                    <h3>
                      <Images size={18} /> 类别共用图片
                    </h3>
                    <p>电脑端可将一张或多张图片直接拖入下方区域。</p>
                  </div>
                  <label
                    className={`button button-secondary upload-button ${uploading ? "disabled" : ""}`}
                  >
                    <Upload size={17} />
                    {uploading ? "正在上传" : "上传图片"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      hidden
                      disabled={uploading}
                      onChange={(event) => {
                        void uploadFiles(Array.from(event.target.files || []));
                        event.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <div
                  className={`image-editor-grid ${dragActive ? "drag-active" : ""}`}
                  onDragEnter={handleDragEnter}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  {categoryForm.imageUrls.map((url, index) => (
                    <div key={`${url}-${index}`}>
                      <span>
                        <Image
                          src={url}
                          alt={`类别图片 ${index + 1}`}
                          fill
                          className="object-contain"
                          unoptimized
                        />
                      </span>
                      <button
                        type="button"
                        className="icon-button danger"
                        onClick={() =>
                          setCategoryForm((current) => ({
                            ...current,
                            imageUrls: current.imageUrls.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          }))
                        }
                        aria-label="移除图片"
                      >
                        <Trash2 />
                      </button>
                      {index === 0 ? <small>主图</small> : null}
                    </div>
                  ))}
                  <label className="image-add-tile">
                    <ImagePlus />
                    <span>
                      {dragActive ? "松开即可上传" : "添加或拖入图片"}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      hidden
                      disabled={uploading}
                      onChange={(event) => {
                        void uploadFiles(Array.from(event.target.files || []));
                        event.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setCategoryEdit(null)}
                >
                  取消
                </button>
                <button
                  className="button button-primary"
                  disabled={saving || uploading}
                >
                  {saving ? "正在保存" : "保存类别"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}
