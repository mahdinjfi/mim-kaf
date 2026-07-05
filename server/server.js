const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const STATUSES = ["جدید", "در حال بررسی", "تماس گرفته شد", "تکمیل شد"];
const SERVICE_CATEGORIES = ["خدمات اتباع خارجی", "خدمات اینترنت کافه"];
const ADMIN_USERNAME = "REZAIE";
const ADMIN_PASSWORD = "12345";
const SESSION_COOKIE_NAME = "mim_kaf_session";
const sessions = new Map();

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  return Object.fromEntries(raw.split(/;\s*/).filter(Boolean).map(pair => {
    const [name, ...value] = pair.split("=");
    return [name, decodeURIComponent(value.join("="))];
  }));
}

function getAuthSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  return sessions.get(token) || null;
}

function createSession() {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, { username: ADMIN_USERNAME, created_at: new Date().toISOString() });
  return token;
}

const initialData = {
  requests: [],
  services: [
    {
      id: "srv-fida",
      title: "ثبت‌نام کد فیدا",
      slug: "fida-code",
      category: "خدمات اتباع خارجی",
      short_description: "ثبت و پیگیری درخواست کد فیدا برای اتباع خارجی با راهنمایی کامل.",
      full_description: "تیم میم کاف اطلاعات لازم را دریافت کرده، مراحل ثبت درخواست کد فیدا را انجام می‌دهد و برای مدارک، هزینه و زمان مراجعه حضوری با شما هماهنگ می‌کند.",
      is_featured: true
    },
    {
      id: "srv-kefalat",
      title: "نوبت‌دهی دفاتر کفالت",
      slug: "kefalat-appointment",
      category: "خدمات اتباع خارجی",
      short_description: "ثبت‌نام و دریافت نوبت خدمات دفاتر کفالت با پیگیری منظم.",
      full_description: "برای امور مربوط به دفاتر کفالت، درخواست شما ثبت می‌شود و پشتیبانی درباره مدارک مورد نیاز، زمان‌بندی و مراحل حضور راهنمایی‌تان می‌کند.",
      is_featured: true
    },
    {
      id: "srv-license",
      title: "نوبت گواهینامه",
      slug: "driver-license",
      category: "خدمات اتباع خارجی",
      short_description: "ثبت درخواست و هماهنگی نوبت خدمات مرتبط با گواهینامه رانندگی.",
      full_description: "درخواست نوبت گواهینامه شما بررسی شده و پس از تماس پشتیبانی، جزئیات مدارک، هزینه و زمان مراجعه اعلام می‌شود.",
      is_featured: true
    },
    {
      id: "srv-car",
      title: "ثبت خودرو",
      slug: "vehicle-registration",
      category: "خدمات اتباع خارجی",
      short_description: "ثبت و پیگیری خدمات مرتبط با خودرو برای اتباع خارجی.",
      full_description: "میم کاف در ثبت اولیه، تکمیل فرم‌ها و پیگیری خدمات مربوط به خودرو به شما کمک می‌کند و پیش از هر اقدام، شرایط را شفاف توضیح می‌دهد.",
      is_featured: false
    },
    {
      id: "srv-property",
      title: "ثبت املاک",
      slug: "property-registration",
      category: "خدمات اتباع خارجی",
      short_description: "راهنمایی و ثبت درخواست خدمات مرتبط با املاک و اسناد.",
      full_description: "درخواست شما برای خدمات مرتبط با املاک ثبت می‌شود و کارشناسان برای بررسی مدارک، زمان مراجعه و مراحل بعدی تماس می‌گیرند.",
      is_featured: false
    },
    {
      id: "srv-foreign-other",
      title: "سایر خدمات اتباع",
      slug: "foreign-nationals-other",
      category: "خدمات اتباع خارجی",
      short_description: "ثبت درخواست برای دیگر امور اداری و آنلاین اتباع خارجی در ایران.",
      full_description: "اگر خدمت مورد نظر شما در فهرست نیست، درخواست خود را ثبت کنید تا پشتیبانی امکان انجام، مدارک و زمان‌بندی را بررسی کند.",
      is_featured: false
    },
    {
      id: "srv-print",
      title: "پرینت و کپی",
      slug: "print-copy",
      category: "خدمات اینترنت کافه",
      short_description: "پرینت، کپی و آماده‌سازی مدارک با کیفیت مناسب.",
      full_description: "انواع پرینت، کپی مدارک، آماده‌سازی فایل‌ها و خدمات تکمیلی با دقت و سرعت انجام می‌شود.",
      is_featured: false
    },
    {
      id: "srv-typing",
      title: "تایپ و صفحه‌آرایی",
      slug: "typing",
      category: "خدمات اینترنت کافه",
      short_description: "تایپ فارسی و انگلیسی، تنظیم فایل و صفحه‌آرایی اسناد.",
      full_description: "خدمات تایپ، ویرایش، تنظیم فایل‌های Word و آماده‌سازی اسناد اداری، آموزشی و شخصی ارائه می‌شود.",
      is_featured: false
    },
    {
      id: "srv-scan",
      title: "اسکن مدارک",
      slug: "scan",
      category: "خدمات اینترنت کافه",
      short_description: "اسکن مدارک و تبدیل به فایل قابل ارسال و نگهداری.",
      full_description: "مدارک شما با کیفیت مناسب اسکن شده و در قالب فایل‌های مورد نیاز برای ثبت‌نام‌ها و ارسال آنلاین آماده می‌شود.",
      is_featured: false
    },
    {
      id: "srv-online",
      title: "ثبت‌نام‌های آنلاین",
      slug: "online-registration",
      category: "خدمات اینترنت کافه",
      short_description: "انجام انواع ثبت‌نام اینترنتی، فرم‌های آنلاین و پیگیری اولیه.",
      full_description: "انواع فرم‌ها و ثبت‌نام‌های اینترنتی با دقت تکمیل می‌شود و قبل از ثبت نهایی اطلاعات با شما کنترل خواهد شد.",
      is_featured: false
    },
    {
      id: "srv-photo-video",
      title: "ویرایش عکس و ویدیو",
      slug: "photo-video-edit",
      category: "خدمات اینترنت کافه",
      short_description: "ویرایش سبک عکس، آماده‌سازی تصویر مدارک و خدمات ساده ویدیویی.",
      full_description: "ویرایش تصویر مدارک، اصلاح اندازه، آماده‌سازی فایل و خدمات ساده و کاربردی ویرایش عکس و ویدیو ارائه می‌شود.",
      is_featured: false
    },
    {
      id: "srv-forms",
      title: "فرم‌های آنلاین",
      slug: "online-forms",
      category: "خدمات اینترنت کافه",
      short_description: "تکمیل فرم‌های اداری، آموزشی، بانکی و خدماتی به‌صورت آنلاین.",
      full_description: "فرم‌های مختلف آنلاین پس از بررسی اطلاعات و مدارک تکمیل می‌شوند و نتیجه یا کد رهگیری در اختیار شما قرار می‌گیرد.",
      is_featured: false
    }
  ],
  announcements: [
    {
      id: "ann-1",
      title: "اطلاعیه مهم درباره خدمات اتباع خارجی",
      content: "میم کاف یک مجموعه مستقل و غیردولتی است و خدمات ثبت، تکمیل فرم و پیگیری را ارائه می‌دهد. هزینه، مدارک و زمان مراجعه پس از ثبت درخواست و تماس پشتیبانی اعلام می‌شود.",
      created_at: "2026-06-06T08:00:00.000Z",
      is_active: true
    },
    {
      id: "ann-2",
      title: "ثبت درخواست بدون مراجعه اولیه",
      content: "برای شروع کار کافی است فرم درخواست را در سایت تکمیل کنید. پس از بررسی، پشتیبانی برای هماهنگی مدارک و زمان حضور با شما تماس خواهد گرفت.",
      created_at: "2026-06-06T08:10:00.000Z",
      is_active: true
    }
  ]
};

async function ensureDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    await fs.writeFile(DB_FILE, JSON.stringify(initialData, null, 2), "utf8");
  }
}

async function readDb() {
  await ensureDb();
  return JSON.parse(await fs.readFile(DB_FILE, "utf8"));
}

async function writeDb(data) {
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("حجم درخواست بیش از حد مجاز است"));
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("ساختار داده ارسالی معتبر نیست"));
      }
    });
  });
}

function cleanText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function validateRequest(input) {
  const full_name = cleanText(input.full_name);
  const phone = cleanText(input.phone);
  const service_title = cleanText(input.service_title);
  const service_category = cleanText(input.service_category);
  const description = String(input.description || "").trim();
  const errors = {};

  if (full_name.length < 3) errors.full_name = "نام و نام خانوادگی را کامل وارد کنید";
  if (!/^09\d{9}$/.test(phone.replace(/\s/g, ""))) errors.phone = "شماره تماس باید با 09 شروع شود و ۱۱ رقم باشد";
  if (service_title.length < 2) errors.service_title = "موضوع خدمت را انتخاب یا وارد کنید";
  if (!SERVICE_CATEGORIES.includes(service_category)) errors.service_category = "دسته‌بندی خدمت معتبر نیست";
  if (description.length > 1000) errors.description = "توضیحات نباید بیشتر از ۱۰۰۰ نویسه باشد";

  return { valid: Object.keys(errors).length === 0, errors, data: { full_name, phone: phone.replace(/\s/g, ""), service_title, service_category, description } };
}

function validateAnnouncement(input, partial = false) {
  const title = cleanText(input.title);
  const content = String(input.content || "").trim();
  const errors = {};
  if (!partial || "title" in input) {
    if (title.length < 3) errors.title = "عنوان اطلاعیه را کامل وارد کنید";
  }
  if (!partial || "content" in input) {
    if (content.length < 10) errors.content = "متن اطلاعیه باید حداقل ۱۰ نویسه باشد";
  }
  return { valid: Object.keys(errors).length === 0, errors, data: { title, content, is_active: input.is_active !== false } };
}

function routePath(req) {
  return new URL(req.url, `http://${req.headers.host}`).pathname;
}

function requireApiAuth(req, res) {
  const session = getAuthSession(req);
  if (!session) return sendJson(res, 401, { message: "احراز هویت لازم است" });
  return true;
}

function requirePageAuth(req, res) {
  const session = getAuthSession(req);
  if (!session) {
    res.writeHead(302, { Location: "/login" });
    res.end();
    return false;
  }
  return true;
}

function handleLogout(req, res) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) sessions.delete(token);
  res.writeHead(302, {
    Location: "/login",
    "Set-Cookie": `${SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`
  });
  res.end();
}

async function handleApi(req, res, pathname) {
  const db = await readDb();

  if (req.method === "GET" && pathname === "/api/services") {
    return sendJson(res, 200, { services: db.services });
  }

  if (req.method === "GET" && pathname === "/api/announcements") {
    return sendJson(res, 200, { announcements: db.announcements.filter(item => item.is_active) });
  }

  if (req.method === "POST" && pathname === "/api/login") {
    const payload = await parseBody(req);
    if (payload.username === ADMIN_USERNAME && payload.password === ADMIN_PASSWORD) {
      const sessionId = createSession();
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": `${SESSION_COOKIE_NAME}=${sessionId}; HttpOnly; SameSite=Lax; Path=/`
      });
      res.end(JSON.stringify({ message: "ورود موفقیت‌آمیز بود" }));
      return;
    }
    return sendJson(res, 401, { message: "نام کاربری یا رمز عبور اشتباه است" });
  }

  if (req.method === "POST" && pathname === "/api/logout") {
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE_NAME];
    if (token) sessions.delete(token);
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Set-Cookie": `${SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`
    });
    res.end(JSON.stringify({ message: "خروج انجام شد" }));
    return;
  }

  if (req.method === "POST" && pathname === "/api/announcements") {
    const payload = await parseBody(req);
    const validation = validateAnnouncement(payload);
    if (!validation.valid) return sendJson(res, 422, { message: "اطلاعات اطلاعیه کامل نیست", errors: validation.errors });
    const now = new Date().toISOString();
    const announcement = { id: crypto.randomUUID(), ...validation.data, created_at: now };
    db.announcements.unshift(announcement);
    await writeDb(db);
    return sendJson(res, 201, { message: "اطلاعیه با موفقیت ثبت شد", announcement });
  }

  if (req.method === "POST" && pathname === "/api/requests") {
    const payload = await parseBody(req);
    const validation = validateRequest(payload);
    if (!validation.valid) return sendJson(res, 422, { message: "لطفاً خطاهای فرم را برطرف کنید", errors: validation.errors });
    const now = new Date().toISOString();
    const request = { id: crypto.randomUUID(), ...validation.data, status: "جدید", created_at: now, updated_at: now };
    db.requests.unshift(request);
    await writeDb(db);
    return sendJson(res, 201, { message: "درخواست شما ثبت شد و پشتیبانی برای هماهنگی با شما تماس خواهد گرفت", request });
  }

  const requestDetail = pathname.match(/^\/api\/requests\/([^/]+)$/);
  const needsRequestAuth = (req.method === "GET" && pathname === "/api/requests") || (requestDetail && (req.method === "GET" || req.method === "PATCH"));
  if (needsRequestAuth) {
    const auth = requireApiAuth(req, res);
    if (!auth) return;
  }

  if (req.method === "GET" && pathname === "/api/requests") {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const q = cleanText(url.searchParams.get("q")).toLowerCase();
    const status = cleanText(url.searchParams.get("status"));
    let requests = db.requests;
    if (q) {
      requests = requests.filter(item => [item.full_name, item.phone, item.service_title, item.service_category].join(" ").toLowerCase().includes(q));
    }
    if (status && STATUSES.includes(status)) {
      requests = requests.filter(item => item.status === status);
    }
    return sendJson(res, 200, { requests });
  }

  if (requestDetail && req.method === "GET") {
    const request = db.requests.find(item => item.id === requestDetail[1]);
    if (!request) return sendJson(res, 404, { message: "درخواست مورد نظر پیدا نشد" });
    return sendJson(res, 200, { request });
  }

  if (requestDetail && req.method === "PATCH") {
    const request = db.requests.find(item => item.id === requestDetail[1]);
    if (!request) return sendJson(res, 404, { message: "درخواست مورد نظر پیدا نشد" });
    const payload = await parseBody(req);
    if (!STATUSES.includes(payload.status)) return sendJson(res, 422, { message: "وضعیت انتخاب‌شده معتبر نیست" });
    request.status = payload.status;
    request.updated_at = new Date().toISOString();
    await writeDb(db);
    return sendJson(res, 200, { message: "وضعیت درخواست به‌روزرسانی شد", request });
  }

  sendJson(res, 404, { message: "مسیر API پیدا نشد" });
}

async function serveStatic(req, res, pathname) {
  const normalizedPathname = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  if (normalizedPathname !== pathname) {
    res.writeHead(301, { Location: normalizedPathname });
    return res.end();
  }

  if (normalizedPathname === "/logout") {
    return handleLogout(req, res);
  }

  if (normalizedPathname === "/admin") {
    const auth = requirePageAuth(req, res);
    if (!auth) return;
  }

  const routes = {
    "/": "index.html",
    "/services": "services.html",
    "/request": "request.html",
    "/news": "news.html",
    "/about": "about.html",
    "/contact": "contact.html",
    "/admin": "admin.html",
    "/login": "login.html"
  };
  const target = routes[normalizedPathname] || normalizedPathname.replace(/^\//, "");
  const filePath = path.normalize(path.join(PUBLIC_DIR, target));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".ico": "image/x-icon"
    };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    res.end(data);
  } catch {
    const notFound = await fs.readFile(path.join(PUBLIC_DIR, "404.html"), "utf8");
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    res.end(notFound);
  }
}

async function handleRequest(req, res) {
  try {
    const pathname = routePath(req);
    if (pathname.startsWith("/api/")) return await handleApi(req, res, pathname);
    await serveStatic(req, res, pathname);
  } catch (error) {
    sendJson(res, 500, { message: error.message || "خطای داخلی سرور رخ داد" });
  }
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  ensureDb().then(() => {
    server.listen(PORT, () => {
      console.log(`Mim Kaf is running: http://localhost:${PORT}`);
    });
  });
}

module.exports = handleRequest;
module.exports.default = handleRequest;
