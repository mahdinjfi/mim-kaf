const STATUS_OPTIONS = ["جدید", "در حال بررسی", "تماس گرفته شد", "تکمیل شد"];

function toPersianDate(value) {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function serviceRequestLink(service) {
  return `/request?service=${encodeURIComponent(service.title)}&category=${encodeURIComponent(service.category)}`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.message || "خطایی رخ داد");
    error.data = data;
    throw error;
  }
  return data;
}

function setActiveNav() {
  const current = location.pathname === "/" ? "/" : location.pathname.replace(/\/$/, "");
  document.querySelectorAll(".navlinks a").forEach(link => {
    if (link.getAttribute("href") === current) link.classList.add("active");
  });
}

function setupMobileNav() {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".navlinks");
  if (!toggle || !nav) return;

  const closeNav = () => {
    nav.classList.remove("open");
    toggle.classList.remove("active");
    toggle.setAttribute("aria-expanded", "false");
  };

  toggle.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    toggle.classList.toggle("active", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
  });

  document.addEventListener("click", event => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) closeNav();
  });

  nav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeNav));
}

async function renderServices(targetId, options = {}) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const { services } = await api("/api/services");
  const filtered = services.filter(service => {
    if (options.featured) return service.is_featured;
    if (options.category) return service.category === options.category;
    return true;
  });
  target.innerHTML = filtered.map(service => `
    <article class="card service">
      <div>
        <span class="tag">${escapeHtml(service.category)}</span>
        <h3>${escapeHtml(service.title)}</h3>
        <p>${escapeHtml(options.full ? service.full_description : service.short_description)}</p>
      </div>
      <div class="card-actions">
        <a class="btn btn-primary" href="${serviceRequestLink(service)}">ثبت درخواست</a>
        <a class="btn btn-ghost" href="/services">مشاهده خدمات</a>
      </div>
    </article>
  `).join("");
}

async function renderAnnouncements(targetId, limit) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const { announcements } = await api("/api/announcements");
  target.innerHTML = announcements.slice(0, limit || announcements.length).map(item => `
    <article class="card notice">
      <h3>${escapeHtml(item.title)}</h3>
      <p>${escapeHtml(item.content)}</p>
      <small>${toPersianDate(item.created_at)}</small>
    </article>
  `).join("") || `<div class="card"><p>در حال حاضر اطلاعیه فعالی ثبت نشده است.</p></div>`;
}

async function setupRequestForm() {
  const form = document.getElementById("request-form");
  if (!form) return;
  const serviceSelect = document.getElementById("service_title");
  const categorySelect = document.getElementById("service_category");
  const params = new URLSearchParams(location.search);
  const { services } = await api("/api/services");
  serviceSelect.innerHTML = `<option value="">انتخاب کنید</option>` + services.map(service => `
    <option value="${escapeHtml(service.title)}" data-category="${escapeHtml(service.category)}">${escapeHtml(service.title)}</option>
  `).join("");
  if (params.get("service")) serviceSelect.value = params.get("service");
  if (params.get("category")) categorySelect.value = params.get("category");
  const selected = services.find(service => service.title === serviceSelect.value);
  if (selected) categorySelect.value = selected.category;
  serviceSelect.addEventListener("change", () => {
    const selectedOption = serviceSelect.options[serviceSelect.selectedIndex];
    if (selectedOption?.dataset.category) categorySelect.value = selectedOption.dataset.category;
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    document.querySelectorAll(".error-text").forEach(item => item.textContent = "");
    const message = document.getElementById("form-message");
    message.className = "message";
    const payload = Object.fromEntries(new FormData(form).entries());
    try {
      const data = await api("/api/requests", { method: "POST", body: JSON.stringify(payload) });
      message.textContent = data.message;
      message.className = "message success show";
      form.reset();
    } catch (error) {
      message.textContent = error.message;
      message.className = "message error show";
      Object.entries(error.data?.errors || {}).forEach(([key, value]) => {
        const fieldError = document.querySelector(`[data-error="${key}"]`);
        if (fieldError) fieldError.textContent = value;
      });
    }
  });
}

async function setupLogin() {
  const form = document.getElementById("login-form");
  if (!form) return;
  const message = document.getElementById("login-message");
  message.className = "message";

  form.addEventListener("submit", async event => {
    event.preventDefault();
    message.textContent = "";
    const payload = Object.fromEntries(new FormData(form).entries());
    try {
      await api("/api/login", { method: "POST", body: JSON.stringify(payload) });
      location.href = "/admin";
    } catch (error) {
      message.textContent = error.message;
      message.className = "message error show";
    }
  });
}

async function setupLogout() {
  const button = document.getElementById("logout-button");
  if (!button) return;
  button.addEventListener("click", async () => {
    await api("/api/logout", { method: "POST" }).catch(() => {});
    location.href = "/login";
  });
}

async function setupAdmin() {
  const table = document.getElementById("requests-table");
  if (!table) return;
  const search = document.getElementById("admin-search");
  const status = document.getElementById("admin-status");
  const modal = document.getElementById("request-modal");
  const modalBody = document.getElementById("modal-body");
  status.innerHTML = `<option value="">همه وضعیت‌ها</option>` + STATUS_OPTIONS.map(item => `<option>${item}</option>`).join("");

  async function loadRequests() {
    const query = new URLSearchParams();
    if (search.value.trim()) query.set("q", search.value.trim());
    if (status.value) query.set("status", status.value);
    const { requests } = await api(`/api/requests?${query.toString()}`);
    table.innerHTML = requests.map(item => `
      <tr>
        <td>${escapeHtml(item.full_name)}<br><small>${escapeHtml(item.phone)}</small></td>
        <td>${escapeHtml(item.service_title)}<br><small>${escapeHtml(item.service_category)}</small></td>
        <td><span class="status">${escapeHtml(item.status)}</span></td>
        <td>${toPersianDate(item.created_at)}</td>
        <td>
          <select data-id="${item.id}" class="status-select">
            ${STATUS_OPTIONS.map(option => `<option ${option === item.status ? "selected" : ""}>${option}</option>`).join("")}
          </select>
        </td>
        <td><button class="btn btn-outline detail-btn" data-id="${item.id}">جزئیات</button></td>
      </tr>
    `).join("") || `<tr><td colspan="6">درخواستی یافت نشد.</td></tr>`;
  }

  table.addEventListener("change", async event => {
    if (!event.target.classList.contains("status-select")) return;
    await api(`/api/requests/${event.target.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: event.target.value }) });
    await loadRequests();
  });

  table.addEventListener("click", async event => {
    if (!event.target.classList.contains("detail-btn")) return;
    const { request } = await api(`/api/requests/${event.target.dataset.id}`);
    modalBody.innerHTML = `
      <h2>جزئیات درخواست</h2>
      <p><strong>نام:</strong> ${escapeHtml(request.full_name)}</p>
      <p><strong>شماره تماس:</strong> ${escapeHtml(request.phone)}</p>
      <p><strong>خدمت:</strong> ${escapeHtml(request.service_title)}</p>
      <p><strong>دسته‌بندی:</strong> ${escapeHtml(request.service_category)}</p>
      <p><strong>وضعیت:</strong> ${escapeHtml(request.status)}</p>
      <p><strong>تاریخ ثبت:</strong> ${toPersianDate(request.created_at)}</p>
      <p><strong>توضیحات:</strong> ${escapeHtml(request.description || "ثبت نشده")}</p>
      <button class="btn btn-primary" id="close-modal">بستن</button>
    `;
    modal.classList.add("show");
  });

  modal.addEventListener("click", event => {
    if (event.target.id === "request-modal" || event.target.id === "close-modal") modal.classList.remove("show");
  });

  document.getElementById("admin-refresh").addEventListener("click", loadRequests);
  search.addEventListener("input", loadRequests);
  status.addEventListener("change", loadRequests);
  await loadRequests();
}

document.addEventListener("DOMContentLoaded", () => {
  setActiveNav();
  setupMobileNav();
  renderServices("featured-services", { featured: true });
  renderServices("all-services", { full: true });
  renderAnnouncements("home-announcements", 2);
  renderAnnouncements("announcements-list");
  setupRequestForm();
  setupLogin();
  setupLogout();
  setupAdmin();
});
