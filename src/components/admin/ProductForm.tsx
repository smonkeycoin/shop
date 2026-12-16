"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  approveImageAction,
  deleteImageAction,
  saveProductAction,
  saveProductSupplierAction,
  setPrimaryImageAction,
  uploadProductImageAction,
} from "@/lib/admin/actions";
import { formatMoney } from "@/lib/admin/format";
import { getStoragePublicUrl } from "@/lib/supabase/storage";
import type { Database } from "@/types/database.generated.types";

type Tables = Database["public"]["Tables"];
type ProductRow = Tables["products"]["Row"];
type BrandRow = Tables["brands"]["Row"];
type CategoryRow = Tables["categories"]["Row"];
type InventoryRow = Tables["inventory"]["Row"];
type ProductImageRow = Tables["product_images"]["Row"];
type SupplierRow = Tables["suppliers"]["Row"];
type ProductSupplierRow = Tables["product_suppliers"]["Row"];

type ProductFormProps = {
  product?: ProductRow | null;
  brands: BrandRow[];
  categories: CategoryRow[];
  suppliers?: SupplierRow[];
  inventory?: InventoryRow[];
  images?: ProductImageRow[];
  productSuppliers?: ProductSupplierRow[];
};

type SaveState = {
  intent: "draft" | "publish" | null;
  status: "idle" | "submitting" | "success" | "error";
  message: string;
};

type UploadPlaceholder = {
  id: string;
  fileName: string;
  status: "uploading" | "error";
};

type ToastState = {
  tone: "success" | "error";
  message: string;
};

export function ProductForm({ product, brands, categories, suppliers = [], inventory = [], images = [], productSuppliers = [] }: ProductFormProps) {
  const router = useRouter();
  const uploadFormRef = useRef<HTMLFormElement>(null);
  const [gallery, setGallery] = useState<ProductImageRow[]>(images);
  const [placeholders, setPlaceholders] = useState<UploadPlaceholder[]>([]);
  const [saveState, setSaveState] = useState<SaveState>({ intent: null, status: "idle", message: "" });
  const [uploadingFingerprint, setUploadingFingerprint] = useState<string | null>(null);
  const [knownFingerprints, setKnownFingerprints] = useState<Set<string>>(() => new Set(images.map(readImageFingerprint).filter(Boolean)));
  const [busyImageId, setBusyImageId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (saveState.status !== "success") return;
    const timeout = window.setTimeout(() => setSaveState({ intent: null, status: "idle", message: "" }), 1900);
    return () => window.clearTimeout(timeout);
  }, [saveState.status]);

  const stock = inventory.find((row) => !row.variant_id);
  const tags = Array.isArray(product?.tags) ? product.tags.join(", ") : "";
  const retail = Number(product?.retail_price ?? 0);
  const cost = product?.cost == null ? null : Number(product.cost);
  const margin = cost == null || retail <= 0 ? null : ((retail - cost) / retail) * 100;
  const markup = cost == null || cost <= 0 ? null : ((retail - cost) / cost) * 100;
  const market = product?.market_reference_price == null ? null : Number(product.market_reference_price);
  const orderedGallery = useMemo(
    () => [...gallery].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order),
    [gallery],
  );

  async function handleProductSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const intent = submitter?.value === "publish" ? "publish" : "draft";
    const formData = new FormData(form);
    formData.set("intent", intent);
    setSaveState({ intent, status: "submitting", message: "Guardando..." });

    try {
      const result = await saveProductAction(formData);
      if (!result.ok) {
        setSaveState({ intent, status: "error", message: result.message });
        setToast({ tone: "error", message: result.message });
        return;
      }

      setDirty(false);
      setSaveState({
        intent,
        status: "success",
        message: intent === "publish" ? "Guardado y visible" : "Guardado",
      });
      setToast({ tone: "success", message: result.message });
      router.refresh();
    } catch (error) {
      console.error(error);
      const message = "No pudimos guardar los cambios";
      setSaveState({ intent, status: "error", message });
      setToast({ tone: "error", message });
    }
  }

  async function handleUploadSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploadingFingerprint) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("image");
    if (!(file instanceof File) || file.size === 0) {
      setToast({ tone: "error", message: "No pudimos subir la imagen. Intenta nuevamente." });
      return;
    }

    const fingerprint = buildFileFingerprint(file);
    if (knownFingerprints.has(fingerprint)) {
      setToast({ tone: "error", message: "Esa imagen ya esta en la galeria." });
      return;
    }

    const placeholderId = `upload-${fingerprint}`;
    formData.set("upload_fingerprint", fingerprint);
    setUploadingFingerprint(fingerprint);
    setPlaceholders((current) => [...current.filter((item) => item.id !== placeholderId), { id: placeholderId, fileName: file.name, status: "uploading" }]);

    try {
      const result = await uploadProductImageAction(formData);
      if (!result.ok) {
        setPlaceholders((current) => current.map((item) => (item.id === placeholderId ? { ...item, status: "error" } : item)));
        setToast({ tone: "error", message: result.message });
        return;
      }

      setKnownFingerprints((current) => new Set(current).add(fingerprint));
      setGallery((current) => mergeImage(current, result.image));
      setPlaceholders((current) => current.filter((item) => item.id !== placeholderId));
      setToast({ tone: "success", message: result.duplicate ? "La imagen ya estaba en la galeria." : result.message });
      uploadFormRef.current?.reset();
      router.refresh();
    } catch (error) {
      console.error(error);
      setPlaceholders((current) => current.map((item) => (item.id === placeholderId ? { ...item, status: "error" } : item)));
      setToast({ tone: "error", message: "No pudimos subir la imagen. Intenta nuevamente." });
    } finally {
      setUploadingFingerprint(null);
    }
  }

  async function handlePrimary(imageId: string) {
    if (!product) return;
    setBusyImageId(imageId);
    try {
      const formData = new FormData();
      formData.set("product_id", product.id);
      formData.set("image_id", imageId);
      const result = await setPrimaryImageAction(formData);
      if (!result.ok) {
        setToast({ tone: "error", message: result.message });
        return;
      }
      setGallery((current) => current.map((image) => ({ ...image, is_primary: image.id === imageId })));
      setToast({ tone: "success", message: result.message });
      router.refresh();
    } catch (error) {
      console.error(error);
      setToast({ tone: "error", message: "No pudimos actualizar la imagen principal." });
    } finally {
      setBusyImageId(null);
    }
  }

  async function handleApproval(imageId: string, approved: boolean) {
    setBusyImageId(imageId);
    try {
      const formData = new FormData();
      formData.set("image_id", imageId);
      formData.set("production_approved", String(approved));
      const result = await approveImageAction(formData);
      if (!result.ok) {
        setToast({ tone: "error", message: result.message });
        return;
      }
      setGallery((current) => mergeImage(current, result.image));
      setToast({ tone: "success", message: result.message });
      router.refresh();
    } catch (error) {
      console.error(error);
      setToast({ tone: "error", message: approved ? "No pudimos mostrar la imagen." : "No pudimos ocultar la imagen." });
    } finally {
      setBusyImageId(null);
    }
  }

  async function handleDelete(image: ProductImageRow) {
    setBusyImageId(image.id);
    try {
      const formData = new FormData();
      formData.set("image_id", image.id);
      formData.set("storage_path", image.storage_path);
      const result = await deleteImageAction(formData);
      if (!result.ok) {
        setToast({ tone: "error", message: result.message });
        return;
      }
      setGallery((current) => current.filter((item) => item.id !== image.id));
      setToast({ tone: "success", message: result.message });
      router.refresh();
    } catch (error) {
      console.error(error);
      setToast({ tone: "error", message: "No pudimos eliminar la imagen." });
    } finally {
      setBusyImageId(null);
    }
  }

  return (
    <div className="admin-editor-grid">
      <form className="admin-form-panel" onSubmit={handleProductSubmit} onInput={() => setDirty(true)}>
        {product ? <input type="hidden" name="id" value={product.id} /> : null}
        <div className={`admin-save-feedback ${dirty ? "is-dirty" : ""}`}>
          <span>{dirty ? "Cambios sin guardar" : saveState.status === "success" ? saveState.message : "Sin cambios pendientes"}</span>
          {saveState.status === "error" ? <strong>{saveState.message}</strong> : null}
        </div>

        <section>
          <h2>General</h2>
          <div className="admin-form-grid">
            <label>
              Nombre
              <input name="name" defaultValue={product?.name ?? ""} required />
            </label>
            <label>
              Slug
              <input name="slug" defaultValue={product?.slug ?? ""} />
            </label>
            <label>
              SKU
              <input name="sku" defaultValue={product?.sku ?? ""} required />
            </label>
            <label>
              Marca
              <select name="brand_id" defaultValue={product?.brand_id ?? ""}>
                <option value="">Sin marca</option>
                {brands.map((brand) => (
                  <option value={brand.id} key={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Categoria
              <select name="category_id" defaultValue={product?.category_id ?? ""}>
                <option value="">Sin categoria</option>
                {categories.map((category) => (
                  <option value={category.id} key={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subcategoria
              <select name="subcategory_id" defaultValue={product?.subcategory_id ?? ""}>
                <option value="">Sin subcategoria</option>
                {categories.map((category) => (
                  <option value={category.id} key={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Descripcion corta
            <textarea name="short_description" defaultValue={product?.short_description ?? ""} rows={2} />
          </label>
          <label>
            Descripcion larga
            <textarea name="description" defaultValue={product?.description ?? ""} rows={5} />
          </label>
          <label>
            Tags
            <input name="tags" defaultValue={tags} placeholder="aerocamara, pediatrico" />
          </label>
        </section>

        <section>
          <h2>Precio</h2>
          <div className="admin-form-grid">
            <label>
              Precio Shop
              <input name="retail_price" type="number" step="0.01" defaultValue={product?.retail_price ?? 0} />
            </label>
            <label>
              Precio comparacion
              <input name="compare_at_price" type="number" step="0.01" defaultValue={product?.compare_at_price ?? ""} />
            </label>
            <label>
              Costo proveedor
              <input name="cost" type="number" step="0.01" defaultValue={product?.cost ?? ""} />
            </label>
            <label>
              Retail referencia
              <input name="market_reference_price" type="number" step="0.01" defaultValue={product?.market_reference_price ?? ""} />
            </label>
            <label className="wide">
              Fuente retail
              <input name="market_reference_source" defaultValue={product?.market_reference_source ?? ""} />
            </label>
          </div>
          <div className="admin-commercial-strip">
            <span>Markup: <strong>{markup == null ? "-" : `${markup.toFixed(1)}%`}</strong></span>
            <span>Margen bruto: <strong>{margin == null ? "-" : `${margin.toFixed(1)}%`}</strong></span>
            <span>Vs retailer: <strong>{market == null ? "-" : formatMoney(retail - market)}</strong></span>
          </div>
        </section>

        <section>
          <h2>Inventario</h2>
          <div className="admin-form-grid">
            <label>
              Stock inicial
              <input name="stock_initial" type="number" defaultValue={stock?.quantity_on_hand ?? 0} />
            </label>
            <label>
              Reorder point
              <input name="reorder_point" type="number" defaultValue={stock?.reorder_point ?? 0} />
            </label>
            <label>
              Shipping class
              <select name="shipping_class" defaultValue={product?.shipping_class ?? "standard"}>
                <option value="small">Small</option>
                <option value="standard">Standard</option>
                <option value="bulky">Bulky</option>
                <option value="special">Special</option>
              </select>
            </label>
            <label>
              Peso gramos
              <input name="weight_grams" type="number" defaultValue={product?.weight_grams ?? ""} />
            </label>
            <label>
              Largo cm
              <input name="length_cm" type="number" step="0.1" defaultValue={product?.length_cm ?? ""} />
            </label>
            <label>
              Ancho cm
              <input name="width_cm" type="number" step="0.1" defaultValue={product?.width_cm ?? ""} />
            </label>
            <label>
              Alto cm
              <input name="height_cm" type="number" step="0.1" defaultValue={product?.height_cm ?? ""} />
            </label>
            <label>
              Estado stock
              <select name="stock_status" defaultValue={product?.stock_status ?? "in_stock"}>
                <option value="in_stock">Disponible</option>
                <option value="low_stock">Stock bajo</option>
                <option value="out_of_stock">Agotado</option>
                <option value="preorder">Sobre pedido</option>
              </select>
            </label>
          </div>
        </section>

        <section>
          <h2>Publicacion</h2>
          <div className="admin-toggle-grid">
            <label><input type="checkbox" name="is_visible" defaultChecked={product?.is_visible ?? product?.published ?? false} /> Mostrar en tienda</label>
            <label>
              <input type="hidden" name="shipping_mode" value="standard" />
              <input type="checkbox" name="shipping_mode" value="free" defaultChecked={product?.shipping_mode === "free"} /> Envio gratis
            </label>
            <label><input type="checkbox" name="featured" defaultChecked={product?.featured ?? false} /> Featured</label>
            <label><input type="checkbox" name="is_new" defaultChecked={product?.is_new ?? false} /> Nuevo</label>
            <label><input type="checkbox" name="is_best_seller" defaultChecked={product?.is_best_seller ?? false} /> Best seller</label>
            <label><input type="checkbox" name="active" defaultChecked={product?.active ?? true} /> Active</label>
          </div>
        </section>

        <div className="admin-form-actions">
          <button className="admin-ghost-button" type="submit" name="intent" value="draft" disabled={saveState.status === "submitting"}>
            {saveButtonLabel(saveState, "draft")}
          </button>
          <button className="admin-primary-button" type="submit" name="intent" value="publish" disabled={saveState.status === "submitting"}>
            {saveButtonLabel(saveState, "publish")}
          </button>
        </div>
      </form>

      {product ? (
        <aside className="admin-side-stack">
          <section className="admin-panel">
            <div className="admin-panel-header">
              <h2>Imagenes</h2>
              <span>{orderedGallery.length}</span>
            </div>
            <form className="admin-upload-box" ref={uploadFormRef} onSubmit={handleUploadSubmit}>
              <input type="hidden" name="product_id" value={product.id} />
              <input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={Boolean(uploadingFingerprint)} />
              <input name="alt_text" placeholder="Alt text" disabled={Boolean(uploadingFingerprint)} />
              <button className="admin-primary-button" type="submit" disabled={Boolean(uploadingFingerprint)}>
                {uploadingFingerprint ? "Subiendo..." : "Subir imagen"}
              </button>
            </form>
            <div className="admin-image-grid" aria-live="polite">
              {placeholders.map((placeholder) => (
                <div className={`admin-image-item is-${placeholder.status}`} key={placeholder.id}>
                  <div className="admin-thumb admin-upload-placeholder">
                    <span className="admin-spinner" aria-hidden="true" />
                  </div>
                  <strong>{placeholder.status === "uploading" ? "Subiendo imagen..." : "Error"}</strong>
                  <span>{placeholder.fileName}</span>
                </div>
              ))}
              {orderedGallery.map((image) => (
                <div className="admin-image-item" key={image.id}>
                  <div className="admin-thumb" style={{ backgroundImage: `url(${getStoragePublicUrl(image.storage_path)})` }} />
                  <div className="admin-image-status-row">
                    {image.is_primary ? <span className="admin-badge tone-success">Principal</span> : <span className="admin-badge tone-neutral">Galeria</span>}
                    {image.production_approved ? <span className="admin-badge tone-success">Visible</span> : <span className="admin-badge tone-warning">Oculta</span>}
                  </div>
                  <span>{image.alt_text || image.storage_path.split("/").pop()}</span>
                  <div className="admin-image-actions">
                    <button className="admin-ghost-button" type="button" disabled={busyImageId === image.id || image.is_primary} onClick={() => handlePrimary(image.id)}>
                      Usar como principal
                    </button>
                    {image.production_approved ? (
                      <button className="admin-ghost-button" type="button" disabled={busyImageId === image.id} onClick={() => handleApproval(image.id, false)}>
                        Ocultar
                      </button>
                    ) : (
                      <button className="admin-ghost-button" type="button" disabled={busyImageId === image.id} onClick={() => handleApproval(image.id, true)}>
                        Mostrar
                      </button>
                    )}
                    <button className="admin-danger-button" type="button" disabled={busyImageId === image.id} onClick={() => handleDelete(image)}>
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="admin-panel">
            <div className="admin-panel-header">
              <h2>Proveedor</h2>
              <span>{productSuppliers.length}</span>
            </div>
            <form className="admin-mini-form" action={saveProductSupplierAction}>
              <input type="hidden" name="product_id" value={product.id} />
              <select name="supplier_id" required>
                <option value="">Seleccionar proveedor</option>
                {suppliers.map((supplier) => (
                  <option value={supplier.id} key={supplier.id}>{supplier.name}</option>
                ))}
              </select>
              <input name="supplier_sku" placeholder="Supplier SKU" />
              <input name="supplier_cost" type="number" step="0.01" placeholder="Costo" />
              <input name="minimum_order_quantity" type="number" placeholder="MOQ" />
              <input name="lead_time_days" type="number" placeholder="Lead time dias" />
              <label><input type="checkbox" name="preferred" /> Preferred</label>
              <button className="admin-primary-button" type="submit">Asociar proveedor</button>
            </form>
          </section>
        </aside>
      ) : null}

      {toast ? <AdminToast toast={toast} onClose={() => setToast(null)} /> : null}
    </div>
  );
}

function saveButtonLabel(state: SaveState, intent: "draft" | "publish") {
  const idle = intent === "publish" ? "Guardar y mostrar" : "Guardar";
  if (state.intent !== intent) return idle;
  if (state.status === "submitting") return "Guardando...";
  if (state.status === "success") return intent === "publish" ? "✓ Guardado y visible" : "✓ Guardado";
  if (state.status === "error") return "No pudimos guardar";
  return idle;
}

function AdminToast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  return (
    <div className={`admin-toast tone-${toast.tone}`} role="status">
      <span>{toast.message}</span>
      <button type="button" onClick={onClose}>Cerrar</button>
    </div>
  );
}

function mergeImage(images: ProductImageRow[], next: ProductImageRow) {
  const exists = images.some((image) => image.id === next.id);
  const merged = exists ? images.map((image) => (image.id === next.id ? next : image)) : [next, ...images];
  return merged.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
}

function buildFileFingerprint(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function readImageFingerprint(image: ProductImageRow) {
  const prefix = `admin-upload:${image.product_id}:`;
  return image.source_url?.startsWith(prefix) ? image.source_url.slice(prefix.length) : "";
}
