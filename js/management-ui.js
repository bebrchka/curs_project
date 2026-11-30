/* Shared accessible forms for administration and purchasing. No secret values in markup or logs. */
window.managementEscape = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

window.managementForm = function ({ title, fields, submitLabel = "Сохранить", description = "", onSubmit }) {
  const esc = window.managementEscape;
  const previous = document.activeElement;
  const overlay = document.createElement("div");
  overlay.className = "modal-backdrop open";
  overlay.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="managementTitle">
    <div class="modal-head"><h2 id="managementTitle">${esc(title)}</h2><button type="button" class="icon-btn" data-dismiss aria-label="Закрыть">×</button></div>
    <p class="muted">${esc(description)}</p><form class="form-grid">
    ${fields.map(f => `<div class="field ${f.wide ? "full" : ""}"><label for="manage-${esc(f.name)}">${esc(f.label)}</label>${
      f.type === "select" ? `<select id="manage-${esc(f.name)}" name="${esc(f.name)}" ${f.required ? "required" : ""}>${f.options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`
        : f.type === "textarea" ? `<textarea id="manage-${esc(f.name)}" name="${esc(f.name)}" ${f.required ? "required" : ""} maxlength="${f.max || 300}">${esc(f.value || "")}</textarea>`
          : `<input id="manage-${esc(f.name)}" name="${esc(f.name)}" type="${esc(f.type || "text")}" value="${esc(f.value ?? "")}" ${f.required ? "required" : ""} ${f.readonly ? "readonly" : ""} ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.max !== undefined ? `max="${f.max}"` : ""} ${f.type === "number" ? 'step="0.001"' : ''} ${f.type === "password" ? 'autocomplete="new-password" minlength="8" maxlength="128"' : ''}>`
    }</div>`).join("")}<div class="full error-text" role="alert"></div>
    <div class="full row"><button class="btn" type="submit">${esc(submitLabel)}</button><button class="btn secondary" type="button" data-dismiss>Отмена</button></div></form></div>`;
  function close() { overlay.remove(); document.removeEventListener("keydown", keydown); previous?.focus(); }
  function keydown(event) {
    if (event.key === "Escape") close();
    if (event.key === "Tab") {
      const controls = [...overlay.querySelectorAll("button,input,select,textarea")].filter(e => !e.disabled);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }
  overlay.querySelectorAll("[data-dismiss]").forEach(b => b.addEventListener("click", close));
  overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
  overlay.querySelector("form").addEventListener("submit", async event => {
    event.preventDefault();const button = overlay.querySelector('[type="submit"]');button.disabled = true;
    const error = overlay.querySelector('[role="alert"]');error.textContent = "";
    try {
      await onSubmit(Object.fromEntries(new FormData(event.currentTarget)));
      close();
    } catch (e) { error.textContent = e.message || "Не удалось сохранить"; }
    finally { button.disabled = false; }
  });
  document.addEventListener("keydown", keydown);document.body.appendChild(overlay);
  overlay.querySelector("input,select,textarea,button")?.focus();
};

window.managementDownload = async function (route, name) {
  if (window.grandCloudApi) {
    const data = await api(route);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");a.href = url;a.download = name;a.click();setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    const response = await fetch(apiUrl(route), { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!response.ok) throw new Error("Не удалось скачать копию");
    const url = URL.createObjectURL(await response.blob());const a = document.createElement("a");a.href = url;a.download = name;a.click();setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
