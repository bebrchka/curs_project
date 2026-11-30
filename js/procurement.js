/* User-facing procurement forms replace legacy prompts that required database IDs. */
async function procurementData() {
  const [suppliers, nomenclature, places, batches] = await Promise.all([
    canPurchase ? api("/api/suppliers") : Promise.resolve([]),
    api("/api/warehouse/nomenclature"), api("/api/warehouse/places"), api("/api/warehouse/stock")
  ]);
  return { suppliers, nomenclature, places, batches };
}
const procurementOptions = (rows, key, label) => rows.map(row => ({ value: row[key], label: label(row) }));
const procurementSelect = (name, label, options) => ({ name, label, type: "select", required: true, options });
const positiveField = (name, label, value = 1) => ({ name, label, type: "number", required: true, min: 0.001, value });

async function loadSuppliers() {
  const rows = await api("/api/suppliers");
  document.getElementById("suppliersBody").innerHTML = rows.map(s => `<tr><td>${escapeHtml(s.supplierName)}</td><td>${escapeHtml(s.phone || "—")}</td><td>${escapeHtml(s.email || "—")}</td><td>${escapeHtml(s.contactPerson || "—")}</td><td>${escapeHtml(s.contractNumber || "—")}</td><td>${s.isActive ? "Да" : "Нет"}</td><td><button class="btn small secondary" data-edit-supplier="${s.supplierId}">Изменить</button></td></tr>`).join("") || '<tr><td colspan="7">Добавьте первого поставщика</td></tr>';
  document.querySelectorAll("[data-edit-supplier]").forEach(b => b.addEventListener("click", () => openSupplier(rows.find(s => String(s.supplierId) === b.dataset.editSupplier))));
}
function openSupplier(s = null) {
  managementForm({ title: s ? "Изменение поставщика" : "Новый поставщик", fields: [
    { name: "supplierName", label: "Название", value: s?.supplierName, required: true },
    { name: "phone", label: "Телефон", type: "tel", value: s?.phone },
    { name: "email", label: "Email", type: "email", value: s?.email },
    { name: "contactPerson", label: "Контактное лицо", value: s?.contactPerson },
    { name: "inn", label: "ИНН", value: s?.inn },
    { name: "contractNumber", label: "Договор", value: s?.contractNumber },
    { name: "address", label: "Адрес", value: s?.address },
    { name: "isActive", label: "Статус", type: "select", value: String(s?.isActive ?? true), options: [{ value: "true", label: "Активен" }, { value: "false", label: "Отключён" }] }
  ], onSubmit: async data => {
    await api(s ? `/api/suppliers/${s.supplierId}` : "/api/suppliers", { method: s ? "PUT" : "POST", body: JSON.stringify({ ...data, phone: data.phone || null, email: data.email || null, inn: data.inn || null, isActive: data.isActive === "true", contractExpiry: null }) });
    toast("Поставщик сохранён", "success");if (state.tab === "suppliers") await loadSuppliers();
  } });
}
document.getElementById("newSupplierBtn").addEventListener("click", () => openSupplier());
document.getElementById("newNomenclatureBtn").hidden = !canPurchase;
document.getElementById("newNomenclatureBtn").addEventListener("click", () => managementForm({
  title: "Добавление продукта", fields: [
    { name: "article", label: "Артикул", required: true }, { name: "nName", label: "Наименование", required: true },
    { name: "unit", label: "Единица (кг, л, шт)", required: true, value: "кг" },
    { name: "groupName", label: "Группа", required: true, value: "Продукты" },
    { name: "minStock", label: "Минимальный остаток", type: "number", min: 0, value: 0, required: true }
  ], onSubmit: async data => { await api("/api/warehouse/nomenclature", { method: "POST", body: JSON.stringify({ ...data, minStock: Number(data.minStock) }) });toast("Продукт добавлен", "success");await loadStock(); }
}));

openReceive = async function () {
  try {
    const d = await procurementData();
    managementForm({ title: "Приход партии", fields: [
      procurementSelect("nomenclatureId", "Продукт", procurementOptions(d.nomenclature, "nomenclatureId", n => `${n.nName} · ${n.unit}`)),
      procurementSelect("placeId", "Место хранения", procurementOptions(d.places, "placeId", p => p.placeName)),
      procurementSelect("supplierId", "Поставщик", [{ value: "", label: "Не указан" }, ...procurementOptions(d.suppliers.filter(s => s.isActive), "supplierId", s => s.supplierName)]),
      positiveField("quantity", "Количество"), { name: "unitCost", label: "Себестоимость за единицу", type: "number", min: 0, value: 0, required: true },
      { name: "expiryDate", label: "Срок годности", type: "date" }, { name: "comment", label: "Комментарий", type: "textarea" }
    ], onSubmit: async data => {
      await api("/api/warehouse/receive", { method: "POST", body: JSON.stringify({ ...data, nomenclatureId: Number(data.nomenclatureId), placeId: Number(data.placeId), supplierId: Number(data.supplierId) || null, quantity: Number(data.quantity), unitCost: Number(data.unitCost), expiryDate: data.expiryDate || null }) });toast("Приход проведён", "success");await loadStock();
    } });
  } catch (e) { toast(e.message, "error"); }
};
async function openBatchMovement(writeoff) {
  try {
    const d = await procurementData();
    if (!d.batches.length) { toast("Сначала зарегистрируйте приход партии", "warning");return; }
    managementForm({ title: writeoff ? "Списание" : "Движение продуктов", fields: [
      procurementSelect("batchId", "Партия", procurementOptions(d.batches, "batchId", b => `${b.nomenclatureName} · ${b.batchNumber} · доступно ${b.availableQty} ${b.unit}`)),
      ...(!writeoff ? [procurementSelect("movementType", "Тип", ["Резерв", "Выдача", "Возврат"].map(v => ({ value: v, label: v })))] : []),
      positiveField("quantity", "Количество"), { name: "reason", label: writeoff ? "Причина (минимум 5 символов)" : "Комментарий", required: writeoff }
    ], onSubmit: async data => {
      const batch = d.batches.find(b => String(b.batchId) === data.batchId);
      await api(writeoff ? "/api/warehouse/write-off" : "/api/warehouse/movements", { method: "POST", body: JSON.stringify({ ...data, batchId: Number(data.batchId), nomenclatureId: batch.nomenclatureId, quantity: Number(data.quantity), comment: data.reason }) });
      toast("Движение проведено", "success");await loadStock();
    } });
  } catch (e) { toast(e.message, "error"); }
}
openWriteOff = () => openBatchMovement(true);
openMovement = () => openBatchMovement(false);
openNewPurchase = async function () {
  try {
    const d = await procurementData();
    if (!d.suppliers.some(s => s.isActive)) { toast("Сначала добавьте активного поставщика", "warning");switchTab("suppliers");return; }
    managementForm({ title: "Заказ поставщику", description: "Выберите поставщика и продукт. Итог рассчитывается сервером.", fields: [
      procurementSelect("supplierId", "Поставщик", procurementOptions(d.suppliers.filter(s => s.isActive), "supplierId", s => s.supplierName)),
      procurementSelect("nomenclatureId", "Продукт", procurementOptions(d.nomenclature, "nomenclatureId", n => `${n.nName} · ${n.unit}`)),
      positiveField("quantity", "Количество"), { name: "unitPrice", label: "Цена за единицу", type: "number", min: 0, value: 0, required: true },
      { name: "expectedDate", label: "Ожидаемая дата", type: "date" }, { name: "notes", label: "Примечание", type: "textarea" }
    ], onSubmit: async data => {
      await api("/api/purchases", { method: "POST", body: JSON.stringify({ supplierId: Number(data.supplierId), expectedDate: data.expectedDate || null, notes: data.notes || null, items: [{ nomenclatureId: Number(data.nomenclatureId), quantity: Number(data.quantity), unitPrice: Number(data.unitPrice) }] }) });toast("Заказ поставщику создан", "success");await loadPurchases();
    } });
  } catch (e) { toast(e.message, "error"); }
};
receivePurchase = async function (id) {
  try {
    const places = await api("/api/warehouse/places");
    managementForm({ title: "Оприходовать поставку", fields: [procurementSelect("placeId", "Место хранения", procurementOptions(places, "placeId", p => p.placeName))],
      onSubmit: async data => { await api(`/api/purchases/${id}/receive`, { method: "POST", body: JSON.stringify({ placeId: Number(data.placeId), expiryDays: null }) });toast("Поставка оприходована", "success");await loadPurchases(); }
    });
  } catch (e) { toast(e.message, "error"); }
};
openNewClaim = async function () {
  try {
    const orders = await api("/api/purchases");
    if (!orders.length) { toast("Нет заказов для претензии", "warning");return; }
    managementForm({ title: "Претензия поставщику", fields: [
      procurementSelect("purchaseOrderId", "Заказ", procurementOptions(orders, "purchaseOrderId", p => `${p.poNumber} · ${p.supplierName}`)),
      procurementSelect("claimType", "Тип", ["Просрочка", "Брак", "Пересорт", "Недостача"].map(v => ({ value: v, label: v }))),
      { name: "description", label: "Описание (5–300 символов)", type: "textarea", required: true }
    ], onSubmit: async data => { await api("/api/purchases/claims", { method: "POST", body: JSON.stringify({ ...data, purchaseOrderId: Number(data.purchaseOrderId), batchId: null }) });toast("Претензия создана", "success");await loadPurchases(); }
    });
  } catch (e) { toast(e.message, "error"); }
};
// Original listeners capture functions by value. Replace the legacy buttons, then bind current forms.
for (const [id, handler] of [["receiveBtn", openReceive], ["writeOffBtn", openWriteOff], ["movementBtn", openMovement], ["newPurchaseBtn", openNewPurchase], ["newClaimBtn", openNewClaim]]) {
  const old = document.getElementById(id);const fresh = old.cloneNode(true);old.replaceWith(fresh);fresh.addEventListener("click", handler);
}
