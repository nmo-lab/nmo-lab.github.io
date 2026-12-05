/* ==========================================================================
   NMO-LAB · app.js（畫面行為與購物流程；不放任何作品資料）
   資料：data/site.json（網站設定）＋ data/works.json（作品，由 scripts/build.mjs 產生）
   結構：0 工具 → 1 設定 → 2 資料 → 3 版面（Overview/Index/專案/Archive/Prints/About）
         → 4 購物（作品抽屜/Contact Sheet/Bag/Checkout/Order）→ 5 路由與固定導覽 → 6 啟動
   網址一律用 #/路徑，所以「上一頁、重新整理、分享連結」都有效，不需要伺服器設定。
   ========================================================================== */
(function () {
/* 兩個網站共用這份程式：<body data-site="portfolio">＝作品網站；data-site="shop"＝購物網站（放在 shop/ 底下，data-base="../" 指回上一層的資料與圖片） */
const SITE = document.body.dataset.site === "shop" ? "shop" : "portfolio";
const BASE = document.body.dataset.base || "";
const load = (u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(u + " → HTTP " + r.status); return r.json(); });
Promise.all([load(BASE + "data/site.json"), load(BASE + "data/works.json")])
  .then(([site, works]) => boot(window.NMO_I18N.localize({ ...site, series: works.series || [] })))
  .catch((err) => {
    console.error(err);
    const p = document.createElement("p");
    p.style.cssText = "padding:96px 15px;font:14px/1.5 system-ui";
    p.textContent = "資料載入失敗（" + err.message + "）。請透過 http 開啟（例如 npm run dev），不要直接雙擊 index.html。";
    document.body.prepend(p);
  });

function boot(SHOP) {
/* ---------- 0. 工具 ---------- */
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, "0");
const T = (sel, t) => { $(sel).textContent = t; };
const roman = (n) => { let r = ""; [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]].forEach(([v, s]) => { while (n >= v) { r += s; n -= v; } }); return r; };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9\u3400-\u9fff]+/g, "-").replace(/^-+|-+$/g, "") || "x";
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const PLUS = '(&nbsp;<span class="pl">+</span>&nbsp;)';
const MINUS = '(&nbsp;<span class="pl">−</span>&nbsp;)';

function ph(i, land) {
  const h = [210, 28, 150, 260, 8, 190][i % 6], w = land ? 1200 : 800, ht = land ? 800 : 1200;
  const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${ht}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},14%,34%)"/><stop offset="1" stop-color="hsl(${h + 25},18%,74%)"/></linearGradient></defs><rect width="${w}" height="${ht}" fill="url(#g)"/><text x="${w / 2}" y="${ht / 2}" fill="#fff" fill-opacity=".8" font-family="monospace" font-size="44" text-anchor="middle">PHOTO ${i + 1}</text></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(s);
}
function setImg(im, src, i) {
  im.classList.add("fade");
  im.onerror = () => { im.onerror = null; im.src = ph(i, i % 3 === 2); };
  im.onload = () => im.classList.add("in");
  im.src = src || ph(i, i % 3 === 2);
}

/* ---------- 1. 設定與儲存 ---------- */
const TYPES = SHOP.types && Object.keys(SHOP.types).length ? SHOP.types : {
  physical: { label: "Editions", btn: "Purchase Print", ord: "Order Print", ships: true },
  digital: { label: "Digital Files", btn: "Purchase Download", ord: "Order Download", ships: false },
};
const TYPE_KEYS = Object.keys(TYPES);
const CUR = SHOP.currency || "NT$";
const CK = Object.assign({ endpoint: "", extraFields: {}, replyWithin: "2 business days", refPrefix: "ORD", paymentInfo: "", requireTerms: true }, SHOP.checkout || {});
const ZONES = (SHOP.shipping && SHOP.shipping.zones) || [];
const POLICIES = SHOP.policies || [];
const NS = (SHOP.storageKey || "nmo-lab") + ".";
const SAVED = (SHOP.labels && SHOP.labels.saved) || "Saved";
/* 兩個網站互相連結的網址（相對路徑，寫在 site.json 的 sites；網站搬家不用改程式） */
const IS_SHOP = SITE === "shop";
const SITES = Object.assign({ portfolioUrl: "../", shopUrl: "shop/", shopLabel: "Shop" }, SHOP.sites || {});
const toShop = (p) => SITES.shopUrl + "#" + p;
const toFolio = (p) => SITES.portfolioUrl + "#" + p;
/* 資料裡的相對路徑（img/…）在購物網站要加上 ../ */
const rebase = (p) => (!p || /^(?:[a-z]+:|\/)/i.test(p) ? p || "" : BASE + p);

/* 儲存在這台裝置的瀏覽器（localStorage）；被封鎖時退回記憶體，不會報錯 */
const mem = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};

const amountOf = (p) => (typeof p === "number" ? p : Number(String(p || "").replace(/[^\d.]/g, "")) || 0);
const money = (n) => CUR + " " + Number(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const ships = (w) => (TYPES[w.type].ships !== undefined ? !!TYPES[w.type].ships : w.type !== "digital");

/* ---------- 2. 資料模型 ---------- */
const all = [];
const model = (SHOP.series || []).filter((s) => s.works && s.works.length).map((s, si) => {
  const ts = s.works.map((w) => (TYPES[w.type] ? w.type : TYPE_KEYS[0]));
  const types = TYPE_KEYS.filter((t) => ts.includes(t));
  const slug = s.slug || slugify(s.title);
  const items = s.works.map((w, k) => {
    const type = ts[k];
    const edition = w.edition != null && w.edition !== "" ? Number(w.edition) : null;
    const sold = Number(w.sold || 0);
    const remaining = edition != null ? Math.max(0, edition - sold) : null;
    let status = ["sold", "reserved"].includes(w.status) ? w.status : "available";
    if (remaining === 0) status = "sold";
    const options = (w.options || []).filter((o) => o && o.label).map((o) => ({ label: o.label, price: amountOf(o.price), spec: o.spec || "" }));
    const base = amountOf(w.price);
    const priceLabel = w.price ? (typeof w.price === "number" ? money(w.price) : w.price)
      : options.length ? "From " + money(Math.min(...options.map((o) => o.price))) : "Price on request";
    const o = {
      ...w, type, status, edition, sold, remaining, options, base, priceLabel,
      id: w.id || `${slug}/${slugify(w.title)}-${k + 1}`,
      img: rebase((w.imgs && w.imgs[0]) || w.img || ""), thumb: rebase(w.thumb),
      idx: `${pad(si + 1)}.${types.indexOf(type) + 1}.${k + 1}`, no: `${si + 1}.${k + 1}`,
      sid: si, k, gi: all.length, sname: s.title, date: s.date || "", slug,
    };
    all.push(o);
    return o;
  });
  return { ...s, slug, si, types, items, num: pad(si + 1) };
});
const byId = (id) => all.find((w) => w.id === id);
/* 上架判斷：有填價格（price 或 options）才上架；"shop": false 可強制不上架 */
const inShop = (w) => !!w && w.shop !== false && (w.base > 0 || w.options.length > 0);
const canBuy = (w) => inShop(w) && w.status === "available";
const unit = (w, opt) => (w.options.length ? (w.options[opt] || w.options[0]).price : w.base);
const maxQty = (w) => (!ships(w) ? 1 : Math.max(1, Math.min(w.remaining != null ? w.remaining : 10, Number(w.maxQty) || 10)));
const statusText = (w) => (w.status === "sold" ? "Sold Out" : w.status === "reserved" ? "Reserved"
  : w.edition != null ? `Edition of ${w.edition} · ${w.remaining} remaining` : "");
const enquireURL = (w) => "mailto:" + SHOP.email + "?subject=" + encodeURIComponent("Enquiry: " + w.title + " (" + w.idx + ")");

/* 購物袋與 Contact Sheet：存在這台裝置，重新整理或隔天再來都還在 */
/* 兩個網站在同一個網域，收藏與購物車存在同一筆 localStorage，內容互通。
   收藏寫回時保留「這邊不認得的 id」（folderKeep），避免另一個網站的收藏被刪掉 */
let bag = [], folder = [], folderKeep = [];
function readStore() {
  bag = store.get("bag", []).filter((l) => l && byId(l.id) && l.qty > 0);
  const raw = store.get("sheet", []).filter((id) => typeof id === "string");
  folder = raw.filter((id) => byId(id)); folderKeep = raw.filter((id) => !byId(id));
}
readStore();
const saveBag = () => { store.set("bag", bag); updCounts(); };
const saveFolder = () => { store.set("sheet", [...folder, ...folderKeep.filter((id) => !folder.includes(id))]); updCounts(); };
const bagCount = () => bag.reduce((n, l) => n + l.qty, 0);
const lineAmount = (l) => unit(byId(l.id), l.opt) * l.qty;
const subtotal = () => bag.reduce((n, l) => n + lineAmount(l), 0);
function shipFor(zoneId) {
  const sh = bag.filter((l) => ships(byId(l.id)));
  if (!sh.length) return { needs: false, fee: 0 };
  const zone = ZONES.find((z) => z.id === zoneId);
  if (!zone) return { needs: true, fee: null };
  const base = sh.reduce((n, l) => n + lineAmount(l), 0);
  return { needs: true, zone, fee: zone.freeOver != null && base >= zone.freeOver ? 0 : Number(zone.fee || 0) };
}
function addToBag(w, opt, quiet) {
  const l = bag.find((x) => x.id === w.id && (x.opt || 0) === (opt || 0));
  if (l) l.qty = Math.min(maxQty(w), l.qty + 1); else bag.push({ id: w.id, opt: opt || 0, qty: 1 });
  saveBag();
  /* 人在 Bag 頁時就地更新（標題數量、清單、下方可加入的商品），不跳頁、不進結帳 */
  if (curTop === "bag" && !sheetOpen) { const y = scrollY; renderBag(); scrollTo(0, y); }
  if (!quiet) toast("Added to Bag", curTop === "bag" ? "" : "View Bag", () => go("/bag"));
}

/* ---------- 3. 頂欄／頁尾／通用元件 ---------- */
document.title = SHOP.name;
T("#name", SHOP.name);
/* 購物網站：站名旁邊的小字標籤（文字來自 site.json 的 sites.shopLabel） */
if (IS_SHOP) { const sl = el("span", "sitelbl", esc(SITES.shopLabel)); sl.setAttribute("translate", "no"); $("#name").appendChild(sl); }   /* 中英文版都顯示英文 NMO-LAB SHOP */
document.documentElement.dataset.site = SITE;
$("#mail").href = "mailto:" + SHOP.email; T("#mail", SHOP.email);
$("#nl").onsubmit = (e) => { e.preventDefault(); const m = e.target.querySelector("input").value;
  location.href = SHOP.newsletter || ("mailto:" + SHOP.email + "?subject=Subscribe&body=" + encodeURIComponent(m)); };
function clock() {
  const d = new Date(), o = { timeZone: SHOP.timezone }, zh = window.NMO_I18N.lang === "zh";
  if (zh) {
    const t = d.toLocaleTimeString("zh-TW", { ...o, hour: "numeric", minute: "2-digit", hour12: true });
    const wd = d.toLocaleDateString("zh-TW", { ...o, month: "numeric", day: "numeric", weekday: "long" });
    T("#clock", `${SHOP.tzLabel} ${t} · ${wd}`); T("#copy", `© ${d.getFullYear()} NMO-LAB. All rights reserved.`); return;
  }
  const t = d.toLocaleTimeString("en-GB", { ...o, hour: "2-digit", minute: "2-digit", hour12: true }).toLowerCase();
  const wd = d.toLocaleDateString("en-GB", { ...o, weekday: "long" }), day = +d.toLocaleDateString("en-GB", { ...o, day: "numeric" });
  const s = ["th", "st", "nd", "rd"][(day % 100 > 10 && day % 100 < 14) || day % 10 > 3 ? 0 : day % 10];
  T("#clock", `${SHOP.tzLabel} ${t} · ${wd} ${day}${s}`); T("#copy", `© ${d.getFullYear()} NMO-LAB. All rights reserved.`);
}
clock(); setInterval(clock, 30000);

let toastTimer = 0;
function toast(msg, label, fn) {
  const t = $("#toast"); t.innerHTML = "";
  t.append(el("span", "", esc(msg)));
  if (label) { const b = el("button", "up", esc(label)); b.type = "button"; b.onclick = () => { t.classList.remove("on"); fn(); }; t.append(b); }
  t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 4500);
}
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg || "Copied"); }
  catch (e) { window.prompt("Copy:", text); }
}
const mk = (w, cls, big) => {
  const im = new Image(); im.alt = w.title; im.loading = "lazy";
  if (w.width && w.height) { im.width = w.width; im.height = w.height; }
  setImg(im, big ? w.img : (w.thumb || w.img), w.gi);
  if (cls) im.className += " " + cls; return im;
};
const openWork = (w) => go("/work/" + w.id);
let qbtns = [];
const addLabel = (w) => (w.status === "sold" ? "Sold Out" : w.status === "reserved" ? "Reserved" : !canBuy(w) ? "Enquire"
  : bag.some((l) => l.id === w.id) ? "In Bag · View" : "Add to Bag");
/* 作品網站不放任何購買相關的按鈕或連結（「Available as Edition ↗」、總覽的商店連結、作品頁的加入購物車）。
   要放回來：把下一行的 false 改成 true。頁首／底部選單的「商品 ↗」是導覽，不受影響 */
const FOLIO_BUY = false;
/* 作品網站：有上架的作品只放一個不顯眼的小連結，連到購物網站的同一件作品 */
function shopLink(w) {
  if (!FOLIO_BUY || !inShop(w)) return document.createTextNode("");
  const a = el("a", "avl"); a.href = toShop("/work/" + w.id);
  a.textContent = ships(w) ? "Available as Edition ↗" : "Available as Digital File ↗"; return a;
}
/* 購物網站：沒上架的作品連回作品網站 */
function folioLink(w) {
  const a = el("a", "avl"); a.href = toFolio("/series/" + w.slug + "?w=" + encodeURIComponent(w.id)); a.textContent = "View Work ↗"; return a;
}
/* 一鍵加入購物車（有尺寸選項的先放第一個尺寸，購物車裡有下拉選單可以改） */
function buyBtn(w) {
  if (!IS_SHOP) return shopLink(w);
  const b = el("button", "qb"); b.type = "button"; b.dataset.id = w.id; b.textContent = addLabel(w); b.classList.toggle("off", !canBuy(w));
  b.onclick = () => { if (!canBuy(w)) { openWork(w); return; } if (bag.some((l) => l.id === w.id)) { go("/bag"); return; } addToBag(w, 0); };   /* 有尺寸選項的先加入第一個尺寸，可在購物車裡改 */
  qbtns.push(b); return b;
}
let svbtns = [];
function saveBtn(w) {
  const b = el("button", "svb"); b.type = "button"; b.dataset.id = w.id;
  b.onclick = (e) => { e.stopPropagation(); toggleFolder(w.id); };
  svbtns.push(b); syncSave(false); return b;
}
function syncSave(prune) {
  if (prune) svbtns = svbtns.filter((b) => b.isConnected);
  svbtns.forEach((b) => { const on = folder.includes(b.dataset.id); b.textContent = on ? "Saved ✓" : "Save"; b.classList.toggle("on", on); });
}
const detailBtn = (w) => { const d = el("button", "u2 dtl", "Details"); d.type = "button"; d.onclick = () => openWork(w); return d; };
function syncBuyBtns() {
  qbtns = qbtns.filter((b) => b.isConnected);
  qbtns.forEach((b) => { const w = byId(b.dataset.id); if (w) { b.textContent = addLabel(w); b.classList.toggle("off", !canBuy(w)); } });
}

/* ---------- 4. 版面：Overview ---------- */
const ov = $("#ov");
ov.classList.toggle("flush", SHOP.thumbsInset === false);
model.forEach((s) => {
  const sec = el("section", "ov"); sec.id = "ov" + s.si;
  const open = () => go("/series/" + s.slug);
  const toWork = (w) => go("/series/" + s.slug + "?w=" + encodeURIComponent(w.id));
  if (s.layout === "grid2" || s.layout === "grid3") {
    const g = el("div", "gal g" + s.layout.slice(-1));
    s.items.forEach((w) => { const im = mk(w, null, s.layout === "grid2"); im.onclick = () => toWork(w); g.appendChild(im); });
    sec.appendChild(g);
  } else {
    const h = mk(s.items[0], null, true); h.onclick = () => toWork(s.items[0]); sec.appendChild(h);
    if (s.items.length > 1) {
      const t = el("div", "thumbs");
      s.items.slice(1, 6).forEach((w) => { const im = mk(w); im.onclick = () => toWork(w); t.appendChild(im); });
      sec.appendChild(t);
    }
  }
  const r = el("div", "ovt", `<span class="rm">${roman(s.si + 1)}</span><button type="button" class="tt"></button>`);
  const tt = r.querySelector(".tt"); tt.textContent = s.title; tt.insertAdjacentHTML("beforeend", ' <span class="vs">View Series ↗</span>'); tt.onclick = open;
  sec.appendChild(r); ov.appendChild(sec);
});
/* ---------- Overview 電腦版（≥900px）：左邊作品清單、右邊大圖；滑鼠移到哪件就換哪張圖，點了進系列頁。
   手機仍用上面的大圖版（#ov）。要整個改回大圖版：刪掉 style.css 最後「Overview 電腦版」那一段即可 ---------- */
const ovc = $("#ovc");
(function () {
  if (!ovc || !all.length) return;
  const list = el("ol", "ovlist"), fig = el("figure", "ovp"), pim = new Image(), cap = el("figcaption", "mono");
  pim.alt = ""; fig.append(pim, cap);
  const rows = [];
  let cur = -1;
  const show = (i) => {
    if (i === cur) return; cur = i; const w = all[i];
    rows.forEach((r, k) => r.classList.toggle("on", k === i));
    pim.classList.remove("in"); setImg(pim, w.img, w.gi); pim.alt = w.title; cap.textContent = w.idx;
    /* 橫圖：保持橫式、寬度填滿；直圖（含正方形）：裁切填滿 */
    const land = (wd, ht) => fig.classList.toggle("land", wd > ht * 1.05);
    if (w.width && w.height) land(w.width, w.height); else pim.addEventListener("load", () => land(pim.naturalWidth, pim.naturalHeight), { once: true });
  };
  all.forEach((w, i) => {
    const a = el("a", "ovr"); a.href = "#/series/" + w.slug + "?w=" + encodeURIComponent(w.id);
    const t = el("span", "ovn"), s = el("span", "ovs"), y = el("span", "ovy");
    t.textContent = w.title; s.textContent = w.sname; y.textContent = w.date;
    a.append(t, s, y);
    a.onmouseenter = () => show(i); a.onfocus = () => show(i);
    const li = el("li"); li.appendChild(a); list.appendChild(li); rows.push(a);
  });
  /* 第一次把滑鼠移進清單時，先把所有大圖載進來，換圖才不會等 */
  list.addEventListener("mouseenter", () => all.forEach((w) => { if (w.img) new Image().src = w.img; }), { once: true });
  const left = el("div", "ovl"), foot = el("div", "ovf up");
  const cnt = el("span", "mute"); cnt.textContent = all.length + " works";
  const sh = el("a"); sh.href = toShop("/"); sh.textContent = "Prints & digital files in the shop ↗";
  foot.append(cnt); if (FOLIO_BUY) foot.append(sh); left.append(list, foot);
  /* 右邊大圖也能點：進目前那件所在的系列頁 */
  fig.onclick = () => { if (rows[cur]) go(rows[cur].getAttribute("href").slice(1)); };
  ovc.append(left, fig);
  show(0);
})();
/* ---------- Index（三欄格） ---------- */
function renderGrid() {
  const g = $("#grid"); g.innerHTML = "";
  const qj = $("#qj"); qj.innerHTML = "";
  model.forEach((s) => {
    const b = el("button", "", `<span class="mono">${s.num}</span> `); b.type = "button"; b.append(s.title);
    b.setAttribute("aria-pressed", s.si === 0);
    b.onclick = () => { qj.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); if (s.si === 0) scrollTo({ top: 0, behavior: "smooth" }); else document.getElementById("ix" + s.si).scrollIntoView({ behavior: "smooth" }); }; qj.appendChild(b);
  });
  model.forEach((s) => {
    const r = el("div", "row"); r.id = "ix" + s.si;
    const m = el("div", "c meta", `<span class="n mono">${s.num}</span><button type="button" class="t up"></button><ul></ul>`);
    m.querySelector(".t").textContent = "View"; m.querySelector(".t").setAttribute("aria-label", "View series " + s.title); m.querySelector(".t").onclick = () => go("/series/" + s.slug);
    s.types.forEach((t, k) => { const li = el("li", "", `<span class="mono">${s.num}.${k + 1}</span>`); li.append(TYPES[t].label); m.querySelector("ul").appendChild(li); });
    const y = el("li", "mute"); y.style.marginTop = "6px"; y.textContent = s.date; m.querySelector("ul").appendChild(y);
    r.appendChild(m);
    s.items.forEach((w) => {
      const c = el("div", "c btn", `<span class="n mono">${w.idx}</span>`);
      const col = el("div", "col"); col.style.setProperty("--ar", (w.width / w.height).toFixed(4)); c.appendChild(col);
      const imw = el("div", "imw"), pim = mk(w); pim.onclick = () => go("/series/" + s.slug + "?w=" + encodeURIComponent(w.id)); pim.style.cursor = "pointer"; imw.appendChild(pim); col.appendChild(imw);
      const ft = el("div", "ft"); col.appendChild(ft);
      const tt = el("span", "t"); tt.textContent = w.title; ft.appendChild(tt); ft.appendChild(saveBtn(w));
      if (IS_SHOP) c.appendChild(el("span", "cp", esc(w.status === "sold" ? "Sold Out" : w.priceLabel)));
      c.appendChild(buyBtn(w));
      /* Index 暫時不開購物抽屜：c.onclick = (e) => { if (!e.target.closest(".qb")) openWork(w); }; */
      r.appendChild(c);
    });
    r.classList.add(s.items.some((w) => w.height > w.width) ? "tall" : "wide");
    for (let k = (1 + s.items.length) % 3; k && k < 3; k++) r.appendChild(el("div", "c f"));
    g.appendChild(r);
  });
}
renderGrid();
$("#grid").classList.toggle("fitcover", SHOP.gridFit === "cover");
let mode = "ovw";
function setMode(m) {
  mode = m; ov.hidden = m !== "ovw"; if (ovc) ovc.hidden = m !== "ovw"; $("#grid").hidden = m !== "idx";
  $("#b-ovw").setAttribute("aria-pressed", m === "ovw"); $("#b-idx").setAttribute("aria-pressed", m === "idx");
  $(".tgl").hidden = m === "idx"; $("#b-back").hidden = m !== "idx"; $("#qj").hidden = m !== "idx";
}
addEventListener("scroll", () => {
  if (mode !== "idx") return;
  const rows = [...document.querySelectorAll("#grid .row")], lim = 140; let k = 0;
  rows.forEach((r, i) => { if (r.getBoundingClientRect().top <= lim) k = i; });
  $("#qj").querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", i === k));
}, { passive: true });
$("#b-ovw").onclick = () => go("/"); $("#b-idx").onclick = () => go("/index"); $("#b-back").onclick = () => go("/");

/* ---------- 專案頁 ---------- */
let curProj = -1;
function buildProject(s) {
  curProj = s.si;
  const v = $("#v-project"); v.innerHTML = "";
  const pl = $("#pline");
  pl.innerHTML = `<span></span> <span class="sc">DATE</span> ${esc(s.date)} — Images (${s.items.length}) <button type="button" aria-label="Info">${PLUS}</button>`;
  pl.children[0].textContent = s.title;
  /* 原本這顆按鈕是展開系列說明（s.note）；現改為收合／展開下方縮圖。要恢復說明功能，可重新啟用下面這段：
  if (s.note) { const n = el("p", "pnote"); n.hidden = true; n.textContent = s.note; v.appendChild(n); ... } */
  const th = el("div", "pthumbs");
  s.items.forEach((w) => {
    const f = el("figure"); f.appendChild(mk(w)); f.appendChild(el("span", "", esc(w.no)));
    f.firstChild.onclick = () => document.getElementById("pf" + w.gi).scrollIntoView({ behavior: "smooth" }); th.appendChild(f);
  });
  v.appendChild(th);
  const setThh = () => { document.documentElement.style.setProperty("--plh", pl.offsetHeight + "px"); v.style.setProperty("--thh", (th.hidden ? 0 : th.offsetHeight) + "px"); };
  const sfb = el("button", "fbtn up"); sfb.type = "button"; sfb.onclick = () => go("/sheet"); sfb.textContent = `${SAVED} (${folder.length})`; v.appendChild(sfb);   /* 系列頁右上角：到收藏清單 */
  const tbtn = pl.querySelector("button"); tbtn.innerHTML = MINUS; tbtn.setAttribute("aria-label", "Show / hide thumbnails");
  tbtn.onclick = () => { th.hidden = !th.hidden; tbtn.innerHTML = th.hidden ? PLUS : MINUS; setThh(); };
  requestAnimationFrame(setThh); setTimeout(setThh, 400); onresize = setThh;
  s.items.forEach((w) => {
    const f = el("figure", "pfig"); f.id = "pf" + w.gi; f.appendChild(mk(w, null, true));
    /* 系列頁暫時不開購物抽屜：f.firstChild.style.cursor = "pointer"; f.firstChild.onclick = () => openWork(w); */
    f.appendChild(el("span", "bn", esc(w.no)));
    const cap = el("div", "pcap", '<div class="tt2"></div><div class="mute sp"></div><div class="pr"></div>');
    cap.children[0].textContent = w.title; cap.children[1].textContent = [w.spec /* , statusText(w) */].filter(Boolean).join(" · ");
    if (IS_SHOP) cap.children[2].textContent = w.priceLabel;
    else { cap.children[2].remove(); if (FOLIO_BUY && inShop(w)) cap.appendChild(el("div", "avlw")).appendChild(shopLink(w)); }
    f.appendChild(cap);
    if (IS_SHOP) { const acts = el("div", "pacts"); acts.append(buyBtn(w), detailBtn(w)); f.appendChild(acts); }
    f.appendChild(el("div", "svw")).appendChild(saveBtn(w));
    v.appendChild(f);
  });
  const sel = el("div", "sel", '<div class="up">Selected Projects</div><div class="sl"></div>'), sl = sel.querySelector(".sl");
  model.filter((x) => x.si !== s.si).forEach((x) => {
    const r = el("div", "r", `<span class="rm">${roman(x.si + 1)}</span><button type="button"></button>`);
    r.children[1].textContent = x.title; r.children[1].insertAdjacentHTML("beforeend", ' <span class="vs">View ↗</span>'); r.children[1].onclick = () => go("/series/" + x.slug); sl.appendChild(r);
  });
  if (sl.children.length) v.appendChild(sel);
}

/* ---------- Archive ---------- */
const al = $("#alist"), arows = []; let ly = "";
all.forEach((w) => {
  const y = w.date.slice(0, 4);
  if (y && y !== ly) { al.appendChild(el("li", "yr", `(${y})`)); ly = y; }
  const li = el("li"), b = el("button", "", `<span class="mono"></span><span></span>`); b.type = "button";
  b.children[0].textContent = pad(w.gi + 1); b.children[1].textContent = `${w.title}, ${w.sname}, ${TYPES[w.type].label}`;
  b.onclick = () => pick(w.gi); li.appendChild(b); al.appendChild(li); arows.push(li);
});
function pick(n) {
  const w = all[n]; arows.forEach((li, k) => li.classList.toggle("on", k === n));
  T("#pv-n", `${pad(n + 1)}/${all.length}`); T("#pv-c", `${w.title}, ${w.sname}, ${w.idx}`);
  const im = $("#pv-img"); im.alt = w.title; im.style.cursor = "pointer"; im.onclick = () => go("/series/" + w.slug + "?w=" + encodeURIComponent(w.id)); im.onerror = () => { im.onerror = null; im.src = ph(n, n % 3 === 2); };
  im.src = (w.thumb || w.img) || ph(n, n % 3 === 2);
  T("#pv-p", IS_SHOP ? [w.priceLabel, statusText(w)].filter(Boolean).join(" · ") : ""); $("#pv-p").classList.toggle("req", IS_SHOP && w.priceLabel === "Price on request");
  const a = $("#pv-a"); a.innerHTML = ""; a.append(buyBtn(w)); if (IS_SHOP || FOLIO_BUY) a.append(detailBtn(w));
}
if (all.length) pick(0);

/* ---------- Prints（商品列表）：實體相紙與數位檔分開購買 ---------- */
function printCard(w) {
  const f = el("figure"); const tile = el("div", "tile " + (w.height > w.width ? "p" : "l")); const im = mk(w); tile.appendChild(im); f.appendChild(tile);
  const c = el("figcaption", "", `<span class="bn"></span><div class="tt2"></div><div class="mute sp"></div><div class="pr"></div><div class="pacts"></div>`);
  c.children[0].textContent = w.no; c.children[1].textContent = w.title;
  /* 規格裡已寫「Edition of N」時，狀態只顯示剩餘數量，避免同一行重複 */
  const st = w.status === "available" && w.edition != null && /edition of\s*\d+/i.test(w.spec || "") ? `${w.remaining} remaining` : statusText(w);
  /* 作品網站：不顯示價格、限量份數與購買按鈕 */
  c.children[2].textContent = (IS_SHOP ? [w.spec, st] : [w.spec]).filter(Boolean).join(" · ");
  if (IS_SHOP) { c.children[3].textContent = w.priceLabel; c.children[3].classList.toggle("req", w.priceLabel === "Price on request"); }
  else c.children[3].remove();
  const acts = c.querySelector(".pacts");
  if (IS_SHOP && !inShop(w)) acts.append(folioLink(w)); else acts.append(buyBtn(w), detailBtn(w));
  f.appendChild(c); return f;
}
/* 購物網站的商品列表：只列出上架的作品 */
const printTypes = () => TYPE_KEYS.filter((t) => all.some((w) => w.type === t && inShop(w)));
const shortStatus = (w) => (w.status === "sold" ? "Sold Out" : w.status === "reserved" ? "Reserved" : w.edition != null ? `${w.remaining} remaining` : "Available");
let printFilter = "all";
function renderPrints(type) {
  const tabs = $("#ptabs"); tabs.innerHTML = "";
  printTypes().forEach((t) => {
    const b = el("button", "", `${esc(TYPES[t].label)} <span class="mute">(${all.filter((w) => w.type === t && inShop(w)).length})</span>`);
    b.type = "button"; b.setAttribute("aria-pressed", t === type); b.onclick = () => go("/prints/" + t); tabs.appendChild(b);
  });
  $("#pintro").textContent = TYPES[type].intro || "";
  /* 實體作品：All／Available／Sold 篩選（數位檔案不需要） */
  let pf = $("#pfilt");
  if (!pf) { pf = el("div", "pfilt up"); pf.id = "pfilt"; $("#pintro").after(pf); }
  pf.innerHTML = ""; pf.hidden = TYPES[type].ships === false;
  if (!pf.hidden) {
    pf.appendChild(el("span", "mute", "Show:"));
    [["all", "All"], ["available", "Available"], ["sold", "Sold"]].forEach(([k, l]) => {
      const b = el("button", "", l); b.type = "button"; b.setAttribute("aria-pressed", String(printFilter === k));
      b.onclick = () => { printFilter = k; renderPrints(type); }; pf.appendChild(b);
    });
  }
  const pass = (w) => TYPES[type].ships === false || printFilter === "all" || (printFilter === "sold" ? w.status === "sold" : w.status === "available");
  const L = $("#pl"); L.innerHTML = "";
  const its = (s) => s.items.filter((w) => w.type === type && inShop(w) && pass(w));
  /* 數位檔案原本是表格（一行一件），現在和實體作品用同一種系列卡片排法。要改回表格：把 DIGITAL_TABLE 改成 true */
  const DIGITAL_TABLE = false;
  if (DIGITAL_TABLE && TYPES[type].ships === false) {
    const tb = el("div", "xtb", `<div class="xr xh"><span>No.</span><span></span><span>Title</span><span>Format</span><span>Price</span><span></span></div>`);
    model.forEach((s) => { const ls = its(s); if (!ls.length) return;
      /* 每個系列前面一列：系列編號、名稱、年份，右邊「到作品網站看系列」 */
      const g = el("div", "xg", `<span class="xgt"><span class="xn"></span> <span class="xt"></span> <span class="xd"></span></span><a class="avl"></a>`);
      g.querySelector(".xn").textContent = s.num; g.querySelector(".xt").textContent = s.title; g.querySelector(".xd").textContent = s.date;
      const ga = g.querySelector("a"); ga.href = toFolio("/series/" + s.slug); ga.textContent = "View series in Work ↗"; tb.appendChild(g);
      ls.forEach((w) => {
      const r = el("div", "xr", `<span class="xno"></span><a class="xth" href="#/work/${esc(w.id)}" tabindex="-1" aria-hidden="true"></a><a class="xtt" href="#/work/${esc(w.id)}"></a><span class="xsp"></span><span class="xpr"></span><span class="xa"></span>`);
      r.children[0].textContent = w.idx; r.children[1].appendChild(mk(w)); r.children[2].textContent = w.title;
      r.children[3].textContent = w.spec; r.children[4].textContent = w.priceLabel; r.children[5].appendChild(buyBtn(w));
      tb.appendChild(r);
    }); });
    L.appendChild(tb); return;
  }
  /* 實體作品：一個系列一列；左邊一格是系列資訊，右邊依序排商品（像作品網站的 Index） */
  model.forEach((s) => {
    const list = its(s); if (!list.length) return;
    const sec = el("section", "xs");
    const meta = el("div", "xm", `<div><span class="xn"></span> <span class="xt"></span><span class="xd"></span></div><div class="xc"><span></span><a class="avl"></a></div>`);
    meta.querySelector(".xn").textContent = s.num; meta.querySelector(".xt").textContent = s.title; meta.querySelector(".xd").textContent = s.date;
    meta.querySelector(".xc span").textContent = `${list.length} ${list.length > 1 ? "works" : "work"}`;
    const vs = meta.querySelector(".xc a"); vs.href = toFolio("/series/" + s.slug); vs.textContent = "View series in Work ↗";
    sec.appendChild(meta);
    list.forEach((w) => {
      const card = el("div", "xi" + (w.status === "available" ? "" : " dim"));
      const a = el("a", "xin", `<span class="xno"></span><span class="xim"></span><span class="xl1"><span class="xtt"></span><span class="xpr"></span></span><span class="xl2"><span class="xsp"></span><span class="xst"></span></span>`);
      a.href = "#/work/" + w.id;
      a.querySelector(".xno").textContent = w.idx; a.querySelector(".xim").appendChild(mk(w));
      a.querySelector(".xtt").textContent = w.title; a.querySelector(".xpr").textContent = w.priceLabel;
      a.querySelector(".xsp").textContent = w.spec; const st = a.querySelector(".xst"); st.textContent = TYPES[type].ships === false ? "" : shortStatus(w); st.dataset.s = w.status;
      card.append(a, buyBtn(w)); sec.appendChild(card);   /* 卡片下方「加入購物車」 */
    });
    L.appendChild(sec);
  });
  if (!L.children.length) L.appendChild(el("p", "vnote serif pnone", "No works match this filter."));
}

/* ---------- About ---------- */
(function () {
  const A = SHOP.about || { intro: "", sections: [] }, tx = $("#a-txt");
  const ai = $("#a-img"); ai.onerror = () => { ai.onerror = null; ai.src = ph(1, false); }; if (!IS_SHOP) ai.src = rebase(SHOP.aboutImg) || ph(1, false);
  const paras = (A.intro || "").split(/\n\n+/).filter(Boolean);
  paras.forEach((p) => { const e = el("p"); e.textContent = p; tx.appendChild(e); });
  const sections = [...(A.sections || [])];
  /* 關於頁不再附上購買須知各節（輸出與運送、退換貨、真品證明），只留 site.json 的 about.sections（聯絡）。
     要加回來：把下一行的 false 改成 true */
  const ABOUT_POLICIES = false;
  if (ABOUT_POLICIES) POLICIES.forEach((p) => {
    const t = (p.title || "").toLowerCase();
    const dup = sections.some((s) => s.title && t && (s.title.toLowerCase().includes(t) || t.includes(s.title.toLowerCase())));
    if (!dup) sections.push({ title: p.title, text: p.text });
  });
  sections.forEach((S) => {
    const d = el("div", "acc", `<div class="ah"><h3></h3><button type="button">${PLUS}</button></div><div class="ab" hidden></div>`);
    d.querySelector("h3").textContent = S.title; const ab = d.querySelector(".ab");
    if (S.text) S.text.split(/\n+/).forEach((t) => { const p = el("p"); p.textContent = t; ab.appendChild(p); });
    (S.lines || []).forEach((t) => {
      const kv = String(t).match(/^([^　]+)　+(.+)$/);
      const p = el("p", kv ? "kv" : "");
      if (kv) p.appendChild(el("span", "k", esc(kv[1])));
      const vv = kv ? p.appendChild(el("span", "v")) : p;
      (kv ? kv[2] : String(t)).split(/(\S+@\S+\.\S+|@[\w.]+)/).forEach((part) => {
        if (/^\S+@\S+\.\S+$/.test(part)) { const a = el("a"); a.href = "mailto:" + part; a.textContent = part; vv.appendChild(a); }
        else if (/^@[\w.]+$/.test(part)) { const a = el("a"); a.href = "https://instagram.com/" + part.slice(1); a.target = "_blank"; a.rel = "noopener"; a.textContent = part; vv.appendChild(a); }
        else vv.append(part);
      });
      ab.appendChild(p);
    });
    (S.items || []).forEach((it, i) => {
      const r = el("div", "li", `<span class="rm">${roman(i + 1)}</span>${it.url ? '<a target="_blank" rel="noopener"></a>' : "<span></span>"}`);
      const e2 = r.children[1]; e2.textContent = it.t; if (it.url) e2.href = it.url; ab.appendChild(r);
    });
    const btn = d.querySelector("button"); d.querySelector(".ah").onclick = () => {
      const open = ab.hidden;
      tx.querySelectorAll(".acc").forEach((o) => { o.querySelector(".ab").hidden = true; o.querySelector(".ah button").innerHTML = PLUS; });
      if (open) { ab.hidden = false; btn.innerHTML = MINUS; }
    };
    tx.appendChild(d);
  });
})();

/* ---------- 5. 購物：作品抽屜 ---------- */
const scrim = $("#scrim");
let cur = null, sheetNav = false, sheetOpen = false;
function policiesHTML() {
  return POLICIES.map((p) => `<details><summary class="up">${esc(p.title)}</summary><p>${esc(p.text).replace(/\n/g, "<br>")}</p></details>`).join("");
}
function openSheetUI(w) {
  cur = w; sheetOpen = true;
  T("#s-idx", w.idx); T("#s-title", w.title); T("#s-desc", w.desc || "—"); T("#s-spec", w.spec || "—");
  const st = statusText(w); const sEl = $("#s-stat"); sEl.textContent = st; sEl.hidden = !st || !IS_SHOP; sEl.dataset.s = w.status;
  const sel = $("#s-opt"); sel.innerHTML = "";
  w.options.forEach((o, i) => { const op = el("option"); op.value = i; op.textContent = `${o.label} — ${money(o.price)}`; sel.appendChild(op); });
  $("#s-optrow").hidden = !w.options.length || !IS_SHOP;
  /* 作品網站：抽屜只顯示作品資訊；有上架的作品加一個小連結到購物網站 */
  $("#s-price").parentNode.hidden = !IS_SHOP;
  $("#s-shop").hidden = IS_SHOP || !FOLIO_BUY || !inShop(w);
  const sl = $("#s-shop .v"); sl.innerHTML = ""; if (!IS_SHOP) sl.appendChild(shopLink(w));
  $("#s-pol").innerHTML = policiesHTML();
  syncSheet();
  $("#sheet").classList.add("on"); scrim.classList.add("on"); $("#sheet .cl").focus();
}
function syncSheet() {
  const w = cur; if (!w) return;
  const opt = +$("#s-opt").value || 0, buyable = canBuy(w);
  T("#s-price", w.options.length ? money(unit(w, opt)) : w.priceLabel); $("#s-price").classList.toggle("req", !w.options.length && w.priceLabel === "Price on request");
  const inBag = bag.some((l) => l.id === w.id && (l.opt || 0) === opt);
  const b = $("#s-bag"); b.hidden = !buyable || !IS_SHOP; b.textContent = inBag ? "View Bag" : "Add to Bag";
  const q = $("#s-enq"); q.hidden = buyable || !IS_SHOP; q.href = enquireURL(w);
  q.textContent = w.status === "sold" ? "Sold Out — Enquire" : w.status === "reserved" ? "Reserved — Enquire" : "Price on Request — Enquire";
  T("#s-add", folder.includes(w.id) ? SAVED + " · Remove" : "Save for Later");
}
$("#s-opt").onchange = syncSheet;
$("#s-bag").onclick = () => {
  const w = cur, opt = +$("#s-opt").value || 0;
  if (bag.some((l) => l.id === w.id && (l.opt || 0) === opt)) { go("/bag"); return; }
  addToBag(w, opt, true);
  /* 加完關閉抽屜、回到原本的頁面繼續挑；想結帳再從提示或下方 Bag 進去 */
  closeSheet();
  setTimeout(() => toast("Added to Bag", curTop === "bag" ? "" : "View Bag", () => go("/bag")), 450);
};
$("#s-add").onclick = () => { toggleFolder(cur.id); syncSheet(); };
function closeSheetUI() { sheetOpen = false; $("#sheet").classList.remove("on"); scrim.classList.remove("on"); }
function closeSheet() { if (!sheetOpen) return; if (sheetNav) { sheetNav = false; history.back(); } else { closeSheetUI(); go(baseHash.slice(1) || "/"); } }
document.querySelectorAll(".cl").forEach((b) => { b.onclick = closeSheet; });
scrim.onclick = closeSheet;
addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

/* ---------- Contact Sheet（收藏）：存在這台裝置，可複製連結帶到別的裝置 ---------- */
function toggleFolder(id) {
  const i = folder.indexOf(id);
  if (i < 0) { folder.push(id); toast("Saved for later", "View", () => go("/sheet")); } else folder.splice(i, 1);
  saveFolder();
}
function importSheet(r) {
  const q = r.q.get("i"); if (!q) return;
  const ids = q.split(",").filter((id) => byId(id) && !folder.includes(id));
  if (ids.length) { folder.push(...ids); saveFolder(); toast(`${ids.length} work${ids.length > 1 ? "s" : ""} added to ${SAVED}`); }
  history.replaceState(history.state, "", "#/sheet");
}
function renderSheetPage() {
  const v = $("#v-sheet"); v.innerHTML = "";
  const items = folder.map(byId).filter(Boolean);
  const inner = el("div", "shopv", `<h1 class="vh up">${esc(SAVED)} (${items.length})</h1>
    <p class="vnote serif">Works you save for later are kept on this device. Use Copy Link to open the same selection on another device, or download it as a contact sheet (PDF).</p>`);
  v.appendChild(inner);
  if (!items.length) {
    inner.appendChild(el("p", "vnote serif", "Nothing saved yet. Open any work and choose Save for Later."));
    const a = el("a", "buy lnk", "Continue Browsing"); a.href = IS_SHOP ? "#/prints" : "#/"; inner.appendChild(a); return;
  }
  const act = el("div", "act tools");
  const mkb = (label, fn) => { const b = el("button", "", esc(label)); b.type = "button"; b.onclick = fn; act.appendChild(b); return b; };
  mkb("Copy Link", () => copyText(location.origin + location.pathname + "#/sheet?i=" + encodeURIComponent(folder.join(",")), "Link copied"));
  mkb("Contact Sheet (PDF)", () => printSheet(items));
  const em = el("a", "", "Enquire by Email");
  em.href = "mailto:" + SHOP.email + "?subject=" + encodeURIComponent("Enquiry about saved") + "&body=" + encodeURIComponent(items.map((w) => (IS_SHOP ? `${w.idx} ${w.title} (${w.priceLabel})` : `${w.idx} ${w.title}`)).join("\n"));
  act.appendChild(em);
  mkb("Clear", () => { folder = []; folderKeep = []; saveFolder(); renderSheetPage(); });
  inner.appendChild(act);
  const g = el("div", "pg cs");
  items.forEach((w) => {
    const f = printCard(w);
    const rm = el("button", "u2", "Remove"); rm.type = "button"; rm.onclick = () => { toggleFolder(w.id); renderSheetPage(); };
    const fc = f.querySelector("figcaption"), lk = el("div", "lk"), dt = fc.querySelector(".dtl");
    if (dt) dt.remove();   /* 收藏清單不顯示 Details */
    /* 點圖：到系列頁裡這張圖原本的位置 */
    const tim = f.querySelector(".tile img"); if (tim) { tim.style.cursor = "pointer"; tim.onclick = () => go("/series/" + w.slug + "?w=" + encodeURIComponent(w.id)); }
    lk.appendChild(rm); fc.appendChild(lk); g.appendChild(f);
  });
  inner.appendChild(g);
}
function printSheet(items) {
  const P = $("#psheet"); P.innerHTML = "";
  items.forEach((w) => {
    const f = el("figure"); const im = new Image(); im.src = (w.thumb || w.img) || ph(w.gi, w.gi % 3 === 2); f.appendChild(im);
    f.appendChild(el("div", "", esc(`${w.idx}  ${w.title}`))); P.appendChild(f);
  });
  setTimeout(() => print(), 150);
}

/* ---------- 5. 購物：Bag ---------- */
function shopView(id, title) {
  const v = $(id); v.innerHTML = "";
  const inner = el("div", "shopv"); v.appendChild(inner);
  if (title) inner.appendChild(el("h1", "vh up", esc(title)));
  return inner;
}
const noteHTML = () => {
  const z = ZONES.find((x) => x.freeOver != null);
  return z ? `Free shipping to ${esc(z.label)} on editions over ${money(z.freeOver)}.` : "";
};
function renderBag() {
  const pf = $("#co"), prev = pf ? Object.fromEntries(new FormData(pf).entries()) : null;
  bag = bag.filter((l) => canBuy(byId(l.id))); saveBag();
  const inner = shopView("#v-bag", `Bag (${bagCount()})`);
  const fb = el("button", "fbtn up"); fb.type = "button"; fb.onclick = () => go("/sheet"); fb.textContent = `${SAVED} (${folder.length})`; inner.appendChild(fb);
  const shelf = (host, head) => {
    const pick = all.filter((w) => canBuy(w) && !bag.some((l) => l.id === w.id)).slice(0, 8);
    if (!pick.length) return;
    const sec = el("div", "shelf"); sec.appendChild(el("h2", "", head));
    const g = el("div", "pg"); pick.forEach((w) => g.appendChild(printCard(w))); sec.appendChild(g); host.appendChild(sec);
  };
  if (!bag.length) {
    const em = el("div", "empty"); inner.appendChild(em);
    em.appendChild(el("p", "vnote serif", "Your bag is empty."));
    const act = el("div", "act");
    const a1 = el("a", "buy", "Continue Browsing"); a1.href = "#/prints"; act.appendChild(a1);
    if (folder.length) { const a2 = el("a", "", `${esc(SAVED)} (${folder.length})`); a2.href = "#/sheet"; act.appendChild(a2); }
    em.appendChild(act);
    shelf(em, "Available now");
    return;
  }
  /* 購物車清單：像一張表（圖／作品／尺寸與版本／數量／金額／移除）；手機改成圖在左、其餘疊在右邊 */
  const list = el("div", "bagl", `<div class="bl bh up"><span></span><span>Work</span><span>Format</span><span>Qty</span><span>Price</span><span></span></div>`);
  bag.forEach((l, i) => {
    const w = byId(l.id);
    const row = el("article", "bl", `<a class="bi" href="#/work/${esc(w.id)}"></a>
      <div class="bw"><a class="bt" href="#/work/${esc(w.id)}"></a><div class="bs mono"></div></div>
      <div class="bo"></div>
      <div class="bq"><button type="button" aria-label="Decrease">−</button><span>${l.qty}</span><button type="button" aria-label="Increase">+</button></div>
      <div class="lp"></div>
      <button type="button" class="brm up">Remove</button>`);
    row.querySelector(".bi").appendChild(mk(w));
    row.querySelector(".bt").textContent = w.title;
    row.querySelector(".bs").textContent = `${w.idx} · ${TYPES[w.type].label}`;
    row.querySelector(".lp").textContent = money(lineAmount(l));
    row.querySelector(".brm").onclick = () => { bag.splice(i, 1); saveBag(); renderBag(); };
    if (!w.options.length) { const sp = el("span", "mute"); sp.textContent = w.spec || ""; row.querySelector(".bo").appendChild(sp); }
    if (w.options.length) {
      const sel = el("select"); sel.setAttribute("aria-label", "Option");
      w.options.forEach((o, k) => { const op = el("option"); op.value = k; op.textContent = o.label; if (k === (l.opt || 0)) op.selected = true; sel.appendChild(op); });
      sel.onchange = () => {
        const nopt = +sel.value, dup = bag.find((x, j) => j !== i && x.id === l.id && (x.opt || 0) === nopt);
        if (dup) { dup.qty = Math.min(maxQty(w), dup.qty + l.qty); bag.splice(i, 1); } else l.opt = nopt;
        saveBag(); renderBag();
      };
      row.querySelector(".bo").appendChild(sel);
    }
    const [minus, plus] = row.querySelectorAll(".bq button");
    const mx = maxQty(w);
    minus.setAttribute("aria-label", "Decrease quantity (removes the item at 1)");
    minus.onclick = () => { if (l.qty > 1) l.qty--; else bag.splice(i, 1); saveBag(); renderBag(); };   /* 數量 1 時再按 − 就是移除 */
    plus.onclick = () => { if (l.qty < mx) { l.qty++; saveBag(); renderBag(); } else toast(mx === 1 ? "Limited to one per order" : `Only ${mx} available`); };
    if (mx === 1) plus.disabled = true;
    list.appendChild(row);
  });
  /* 購物車與結帳在同一頁：左邊清單與合計，右邊訂單表單（改數量時保留已填的內容） */
  const left = el("section", "bagleft"), totals = el("div", "bagsum");
  left.append(list, totals);
  const needsShip = bag.some((l) => ships(byId(l.id)));
  if (needsShip && noteHTML()) left.appendChild(el("p", "vnote serif", noteHTML()));
  const more = el("a", "u2 up more", "Continue Browsing"); more.href = "#/prints"; left.appendChild(more);
  const right = el("div", "bagright"); right.appendChild(checkoutForm(prev, (z) => { totals.innerHTML = totalsHTML(z); }));
  const wrap = el("div", "bagco"); wrap.append(left, right); inner.appendChild(wrap);
}

/* 購買須知彈出視窗（購物車頁「查看詳情」）：不離開購物車，看完按 × 或點外面關掉 */
function openPolicies() {
  let d = $("#poldlg");
  if (!d) {
    d = el("dialog", "poldlg"); d.id = "poldlg"; d.setAttribute("aria-label", "Shipping & returns");
    const head = el("div", "pdh", `<h2 class="up">Shipping &amp; returns</h2><button type="button" class="pdx" aria-label="Close">×</button>`);
    const body = el("div", "pdb");
    POLICIES.forEach((p, i) => {
      const sec = el("section", "pds"); sec.appendChild(el("h3", "mono", esc(`${pad(i + 1)}  ${p.title}`)));
      String(p.text || "").split(/\n+/).filter(Boolean).forEach((t) => { const e = el("p"); e.textContent = t; sec.appendChild(e); });
      const kv = (k, v) => { const f = el("div", "kv", `<span class="up"></span><span></span>`); f.children[0].textContent = k; f.children[1].textContent = v; sec.appendChild(f); };
      if (i === 0) ZONES.forEach((z) => kv(z.label, money(Number(z.fee || 0)) + (z.freeOver != null ? ` · Free over ${money(z.freeOver)}` : "")));
      (p.facts || []).forEach((x) => kv(x.k || "", x.v || ""));
      body.appendChild(sec);
    });
    d.append(head, body); document.body.appendChild(d);
    head.querySelector(".pdx").onclick = () => d.close();
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });   /* 點視窗外面也關掉 */
  }
  d.showModal();
}

/* ---------- 5. 購物：Checkout ---------- */
const orderRef = () => {
  const d = new Date(); const s = String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate());
  return `${CK.refPrefix}-${s}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
};
function totalsHTML(zoneId) {
  const s = shipFor(zoneId), sub = subtotal();
  const shipTxt = !s.needs ? "None (digital)" : s.fee == null ? (ZONES.length ? "Select region" : "To be confirmed") : s.fee === 0 ? "Free" : money(s.fee);
  const total = s.fee == null ? `${money(sub)} + shipping` : money(sub + s.fee);
  return `<div class="srow"><span>Subtotal</span><span>${money(sub)}</span></div>
    <div class="srow"><span>Shipping${s.zone ? " — " + esc(s.zone.label) : ""}</span><span>${shipTxt}</span></div>
    <div class="srow tot"><span>Total</span><span>${total}</span></div>`;
}
const totalText = (zoneId) => { const s = shipFor(zoneId), sub = subtotal(); return s.fee == null ? `${money(sub)} + shipping` : money(sub + s.fee); };
/* 訂單表單（放在購物車頁右邊）。prefill：重新繪製時保留已填的內容；onZone：配送地區改變時更新合計 */
function checkoutForm(prefill, onZone) {
  const saved = prefill || store.get("customer", {});
  const needsShip = bag.some((l) => ships(byId(l.id)));
  const field = (label, name, attrs) => `<label class="f"><span class="up">${label}</span><input name="${name}" value="${esc(saved[name] || "")}" ${attrs || ""}></label>`;
  const emailMode = !CK.endpoint;
  const wrap = el("div", "co");
  wrap.innerHTML = `<form id="co" class="cof">
    <fieldset><legend class="up">1 · Contact</legend>
      ${field("Name *", "name", 'required autocomplete="name"')}
      ${field("Email *", "email", 'type="email" required autocomplete="email"')}
      ${field("Phone", "phone", 'type="tel" autocomplete="tel"')}
    </fieldset>
    ${needsShip ? `<fieldset><legend class="up">2 · Delivery</legend>
      <label class="f"><span class="up">Region *</span><select name="zone" required>
        <option value="">Select…</option>${ZONES.map((z) => `<option value="${esc(z.id)}"${saved.zone === z.id ? " selected" : ""}>${esc(z.label)}</option>`).join("")}
      </select></label>
      ${field("Address *", "address", 'required autocomplete="street-address"')}
      ${field("City *", "city", 'required autocomplete="address-level2"')}
      ${field("Postal code *", "postal", 'required autocomplete="postal-code"')}
    </fieldset>` : `<fieldset><legend class="up">2 · Delivery</legend><p class="vnote serif">Digital files are delivered by email after payment is confirmed.</p></fieldset>`}
    <fieldset><legend class="up">3 · Notes</legend>
      <label class="f"><span class="up">Message (optional)</span><textarea name="note" rows="2" placeholder="Framing, gift note, deadline…">${esc(saved.note || "")}</textarea></label>
    </fieldset>
    ${CK.requireTerms && POLICIES.length ? `<label class="chk"><input type="checkbox" name="terms" required${saved.terms ? " checked" : ""}> <span>I have read the shipping and returns information.</span></label><button type="button" class="u2 up polk">View details</button>` : ""}
    <button type="submit" class="buy sub"><span>${emailMode ? "Continue — Send by Email" : "Place Order Request"}</span><span class="stot"></span></button>
    <p class="vnote" id="co-msg" role="status" aria-live="polite">${esc(CK.requestNote || "You will not be charged yet.")} We reply within ${esc(CK.replyWithin)} to confirm availability and send payment instructions.</p>
  </form>`;
  const form = wrap.querySelector("form");
  const upd = () => { const z = form.elements.zone ? form.elements.zone.value : ""; form.querySelector(".stot").textContent = totalText(z); if (onZone) onZone(z); };
  upd(); if (form.elements.zone) form.elements.zone.onchange = upd;
  form.onsubmit = (e) => { e.preventDefault(); placeOrder(form); };
  const pk = form.querySelector(".polk"); if (pk) pk.onclick = openPolicies;
  return wrap;
}
function buildOrder(data) {
  const s = shipFor(data.zone), sub = subtotal();
  return {
    ref: orderRef(), createdAt: new Date().toISOString(), currency: CUR, sent: false,
    items: bag.map((l) => { const w = byId(l.id); const u = unit(w, l.opt);
      return { id: w.id, no: w.idx, title: w.title, series: w.sname, type: w.type, option: w.options.length ? w.options[l.opt || 0].label : "", spec: w.spec, qty: l.qty, unit: u, line: u * l.qty }; }),
    subtotal: sub, shipping: s.fee, shippingZone: s.zone ? s.zone.label : "", total: s.fee == null ? null : sub + s.fee,
    customer: { name: data.name, email: data.email, phone: data.phone || "" },
    delivery: s.needs ? { address: data.address, city: data.city, postal: data.postal, region: s.zone ? s.zone.label : "" } : null,
    note: data.note || "",
  };
}
function orderText(o) {
  const L = [`Order request ${o.ref}`, `Date: ${new Date(o.createdAt).toLocaleString("en-GB", { timeZone: SHOP.timezone })}`, "",
    `Customer: ${o.customer.name} <${o.customer.email}>${o.customer.phone ? " · " + o.customer.phone : ""}`];
  if (o.delivery) L.push(`Ship to: ${o.delivery.address}, ${o.delivery.city} ${o.delivery.postal} (${o.delivery.region})`);
  L.push("", "Items:");
  o.items.forEach((it, i) => L.push(`${i + 1}. ${it.title}${it.option ? " [" + it.option + "]" : ""} (${it.no}) × ${it.qty} — ${money(it.line)}`));
  L.push("", `Subtotal: ${money(o.subtotal)}`, `Shipping: ${o.shipping == null ? "to be confirmed" : o.shipping === 0 ? "Free" : money(o.shipping)}`,
    `Total: ${o.total == null ? money(o.subtotal) + " + shipping" : money(o.total)}`);
  if (o.note) L.push("", `Note: ${o.note}`);
  return L.join("\n");
}
const mailtoOrder = (o) => "mailto:" + SHOP.email + "?subject=" + encodeURIComponent(`Order request ${o.ref}`) + "&body=" + encodeURIComponent(orderText(o));
function saveOrder(o) {
  const list = store.get("orders", []).filter((x) => x.ref !== o.ref); list.unshift(o); store.set("orders", list.slice(0, 10));
}
async function placeOrder(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  const o = buildOrder(data), btn = form.querySelector(".sub"), msg = $("#co-msg");
  store.set("customer", { name: data.name, email: data.email, phone: data.phone || "", zone: data.zone || "", address: data.address || "", city: data.city || "", postal: data.postal || "" });
  if (!CK.endpoint) { saveOrder(o); go("/order/" + o.ref); return; }   // 無後端：到確認頁，由顧客按一下寄出 Email
  btn.disabled = true; msg.textContent = "Sending…";
  try {
    const res = await fetch(CK.endpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...CK.extraFields, subject: `Order request ${o.ref}`, _subject: `Order request ${o.ref}`, name: o.customer.name, email: o.customer.email, message: orderText(o), order: o }) });
    if (!res.ok) throw new Error("HTTP " + res.status);
    o.sent = true; saveOrder(o); bag = []; saveBag(); go("/order/" + o.ref);
  } catch (err) {
    console.error(err); btn.disabled = false;
    msg.innerHTML = `We could not send your request automatically. <a class="u2" href="${esc(mailtoOrder(o))}">Send it by email instead</a>.`;
  }
}

/* ---------- 5. 購物：Order 確認頁 ---------- */
function renderOrder(ref) {
  const o = store.get("orders", []).find((x) => x.ref === ref);
  const inner = shopView("#v-order", o ? (o.sent ? "Order request received" : "Review and send") : "Order not found");
  if (!o) {
    inner.appendChild(el("p", "vnote serif", "We could not find this order on this device."));
    const a = el("a", "buy lnk", "Back to Work"); a.href = "#/"; inner.appendChild(a); return;
  }
  /* 左邊：下一步與按鈕；右邊：像一張單據的訂單內容 */
  const wrap = el("div", "ordw"), side = el("div", "orda");
  side.appendChild(el("p", "vnote serif", o.sent
    ? `Thank you, ${esc(o.customer.name)}. A copy of this request is kept on this device. We will email ${esc(o.customer.email)} within ${esc(CK.replyWithin)}.`
    : "Your order request is ready. Send it by email so we can confirm availability and reply with payment instructions."));
  if (!o.sent) {
    const act = el("div", "act");
    const send = el("a", "buy", "Send Order by Email"); send.href = mailtoOrder(o);
    send.onclick = () => { o.sent = true; saveOrder(o); bag = []; saveBag(); setTimeout(() => renderOrder(ref), 400); };
    act.append(send); side.appendChild(act);   /* 「複製訂單內容」按鈕已拿掉 */
  }
  side.appendChild(el("ol", "steps", `<li>We confirm availability and the final shipping cost.</li><li>You receive payment instructions${CK.paymentInfo ? "" : " by email"}.</li><li>${o.items.some((i) => i.type !== "digital") ? "We pack and ship your order, or send your digital files." : "We send your digital files after payment."}</li>`));
  const a1 = el("a", "u2 up more", "Continue Browsing"); a1.href = "#/prints"; side.appendChild(a1);
  const d = new Date(o.createdAt), dt = d.toLocaleDateString("en-GB", { timeZone: SHOP.timezone, day: "2-digit", month: "2-digit", year: "numeric" });
  const slip = el("article", "slip");
  const line = (k, v) => `<div><div class="lb">${k}</div><div>${v}</div></div>`;
  const cust = [o.customer.name, o.customer.email, o.customer.phone].filter(Boolean).map(esc);
  if (o.delivery) cust.push(esc(o.delivery.address), esc(`${o.delivery.city} ${o.delivery.postal}`.trim()), esc(o.delivery.region));
  const from = [esc(SHOP.name), esc(SHOP.email), SHOP.instagram ? esc(SHOP.instagram) : ""].filter(Boolean);
  slip.innerHTML = `<div class="sh"><div><div class="sn">${esc(SHOP.name)}</div><div class="lb">Order request</div></div>${line("No.", `<span class="mono">${esc(o.ref)}</span>`)}${line("Date", `<span class="mono">${esc(dt)}</span>`)}</div>
    <div class="g2">${line("For", cust.join("<br>"))}${line("From", from.join("<br>"))}</div>
    <div class="its"><div class="ir lb"><span>No.</span><span>Item</span><span>Qty</span><span>Price</span></div>${o.items.map((it) =>
      `<div class="ir"><span class="mono">${esc(it.no)}</span><span>${esc(it.title)}${it.option ? `<br><span class="mute">${esc(it.option)}</span>` : ""}</span><span>${it.qty}</span><span>${money(it.line)}</span></div>`).join("")}</div>
    <div class="tt">${totalsLine("Subtotal", money(o.subtotal))}${totalsLine("Shipping", o.shipping == null ? "To be confirmed" : o.shipping === 0 ? "Free" : money(o.shipping))}${totalsLine("Total", o.total == null ? money(o.subtotal) + " + shipping" : money(o.total), true)}</div>
    <div class="g2">${line("Status", o.sent ? "Sent — awaiting confirmation" : "Not sent yet")}${CK.paymentInfo ? line("Payment", esc(CK.paymentInfo).replace(/\n/g, "<br>")) : ""}</div>
    ${o.note ? `<div>${line("Note", esc(o.note))}</div>` : ""}`;
  wrap.append(side, slip); inner.appendChild(wrap);
}
const totalsLine = (k, v, b) => `<div class="srow${b ? " tot" : ""}"><span class="lb">${k}</span><span>${v}</span></div>`;

/* ---------- 5. 購物網站：作品頁（取代抽屜，像一張規格表） ---------- */
let itemCur = null, itemOpt = 0;
function renderItem(w) {
  if (itemCur !== w) itemOpt = 0;
  itemCur = w;
  const inner = shopView("#v-item", TYPES[w.type].label);
  const fb = el("button", "fbtn up"); fb.type = "button"; fb.onclick = () => go("/sheet"); fb.textContent = `${SAVED} (${folder.length})`; inner.appendChild(fb);
  const wrap = el("div", "it");
  const fig = el("figure", "itf"); fig.appendChild(mk(w, null, true)); wrap.appendChild(fig);
  const info = el("div", "iti");
  info.innerHTML = `<div class="itkr"><div class="itk mono"></div><div class="itpn mono"></div></div><h1 class="itt"></h1><p class="itd serif"></p><div class="itg"></div><div class="itav"></div><div class="itfm"></div><div class="itbuy"></div><div class="itlk"></div><p class="vnote itn"></p>`;
  info.querySelector(".itk").textContent = `${w.idx} — ${w.sname}${w.date ? ", " + w.date : ""}`;
  info.querySelector(".itt").textContent = w.title;
  /* 同一類別的上一件／下一件 */
  const sib = all.filter((x) => x.type === w.type && inShop(x)), si = sib.indexOf(w), pn = info.querySelector(".itpn");
  if (sib.length > 1) {
    const step = (d, arrowFirst, label) => {
      const x = sib[si + d], a = el(x ? "a" : "span", x ? "" : "mute");
      if (x) a.href = "#/work/" + x.id;
      if (arrowFirst) a.append("← ", el("span", "", label)); else a.append(el("span", "", label), " →");
      return a;
    };
    pn.append(el("span", "mute", `${si + 1} / ${sib.length}`), step(-1, true, "Prev"), step(1, false, "Next"));
  } else pn.remove();
  const dsc = info.querySelector(".itd"); dsc.textContent = w.desc || ""; dsc.hidden = !w.desc;
  const specs = [["Specifications", w.spec], ["Type", TYPES[w.type].label], ["Edition", w.edition != null ? `Edition of ${w.edition}` : ""], ["Delivery", ships(w) ? "Shipped from the studio" : "Delivered by email"]].filter((x) => x[1]);
  const g = info.querySelector(".itg");
  specs.forEach(([k, v]) => { const c = el("div", "", '<div class="up"></div><div class="v"></div>'); c.children[0].textContent = k; c.children[1].textContent = v; g.appendChild(c); });
  /* 限量份數：每一份一個小方塊，已售出的是淺色 */
  const av = info.querySelector(".itav");
  if (w.edition != null && w.edition > 0 && w.edition <= 100) {
    av.innerHTML = `<div class="ith"><span class="up">Availability</span><span></span></div><div class="ticks" aria-hidden="true" style="--n:${Math.min(w.edition, 50)}"></div>`;
    av.querySelector(".ith span:last-child").textContent = shortStatus(w);
    const tk = av.querySelector(".ticks");
    for (let i = 0; i < w.edition; i++) tk.appendChild(el("span", i < Math.min(w.sold, w.edition) ? "s" : ""));
  } else if (w.status !== "available") av.innerHTML = `<div class="ith"><span class="up">Availability</span><span>${esc(shortStatus(w))}</span></div>`;
  else av.remove();
  /* 尺寸與版本：一行一個選項，點選後價格跟著變 */
  const fm = info.querySelector(".itfm");
  if (w.options.length && canBuy(w)) {
    fm.innerHTML = `<div class="ith"><span class="up">Format</span><span class="up">Price</span></div>`;
    w.options.forEach((o, i) => {
      const b = el("button", "ito", '<span class="bx" aria-hidden="true"></span><span></span><span></span>'); b.type = "button";
      b.children[1].textContent = o.label; b.children[2].textContent = money(o.price); b.setAttribute("aria-pressed", String(i === itemOpt));
      b.onclick = () => { itemOpt = i; renderItem(w); };
      fm.appendChild(b);
    });
  } else fm.remove();
  const buy = info.querySelector(".itbuy");
  if (canBuy(w)) {
    const inBag = bag.some((l) => l.id === w.id && (l.opt || 0) === itemOpt);
    const b = el("button", "buy itcta", "<span></span><span></span>"); b.type = "button";
    b.children[0].textContent = inBag ? "In Bag · View" : "Add to Bag"; b.children[1].textContent = money(unit(w, itemOpt));
    b.onclick = () => { if (inBag) { go("/bag"); return; } addToBag(w, itemOpt, true); toast("Added to Bag", "View Bag", () => go("/bag")); renderItem(w); };
    buy.appendChild(b);
  } else {
    const q = el("a", "buy itcta"); q.href = enquireURL(w);
    q.textContent = w.status === "sold" ? "Sold Out — Enquire" : w.status === "reserved" ? "Reserved — Enquire" : "Price on Request — Enquire";
    buy.appendChild(q);
  }
  const lk = info.querySelector(".itlk");
  lk.appendChild(saveBtn(w));
  const eq = el("a", "u2 up", "Enquire"); eq.href = enquireURL(w); lk.appendChild(eq);
  lk.appendChild(folioLink(w));
  /* 兩句分開放（各自一個文字節點），中文版才翻譯得到 */
  const itn = info.querySelector(".itn");
  [CK.requestNote || "You will not be charged yet.", ships(w) ? noteHTML() : ""].filter(Boolean).forEach((t, i) => { if (i) itn.append(" "); itn.appendChild(el("span", "", t)); });
  wrap.appendChild(info); inner.appendChild(wrap);
}

/* ---------- 5. 購物網站：購買須知（運送、退換貨、真品證明＋聯絡方式） ---------- */
function renderInfo() {
  /* 頁首不再有「← 購買須知」那一列；頁面最上方直接放大標題「說明」，和下面各節對齊（標題／說明／目錄三欄） */
  const inner = shopView("#v-info");
  const box = el("div", "info");
  const top = el("div", "itop"); box.appendChild(top);
  top.appendChild(el("h1", "ititle", "Help"));
  top.appendChild(el("p", "vnote serif ilead", "Every order is a request first. We confirm availability and shipping by email, then send payment details."));
  const row = (no, title) => { const r = el("section", "ir", '<h2 class="ih up"></h2><div class="ib"></div><div class="if"></div>'); r.children[0].textContent = `${pad(no)}  ${title}`; box.appendChild(r); return r; };
  let n = 0;
  POLICIES.forEach((p) => {
    const r = row(++n, p.title);
    String(p.text || "").split(/\n+/).filter(Boolean).forEach((t) => { const e = el("p"); e.textContent = t; r.children[1].appendChild(e); });
    /* 第一節（運送）右邊附上各地區運費 */
    if (n === 1 && ZONES.length) ZONES.forEach((z) => {
      const f = el("div", "kv", '<span class="up"></span><span></span>'); f.children[0].textContent = z.label;
      f.children[1].textContent = money(Number(z.fee || 0)) + (z.freeOver != null ? ` · Free over ${money(z.freeOver)}` : ""); r.children[2].appendChild(f);
    });
    (p.facts || []).forEach((x) => {
      const f = el("div", "kv", '<span class="up"></span><span></span>'); f.children[0].textContent = x.k || ""; f.children[1].textContent = x.v || ""; r.children[2].appendChild(f);
    });
  });
  const A = SHOP.about || {}, contact = (A.sections || []).filter((s) => s.lines && s.lines.length);
  const r = row(++n, contact[0] ? contact[0].title : "Contact");
  const lines = contact.length ? contact.flatMap((s) => s.lines) : [`Email　${SHOP.email}`];
  lines.forEach((t) => {
    const kv = String(t).match(/^([^　]+)　+(.+)$/), p = el("p", "kv");
    p.appendChild(el("span", "up", esc(kv ? kv[1] : "")));
    const v = kv ? kv[2] : String(t), sp = el("span");
    if (/^\S+@\S+\.\S+$/.test(v)) { const a = el("a", "u2"); a.href = "mailto:" + v; a.textContent = v; sp.appendChild(a); } else sp.textContent = v;
    p.appendChild(sp); r.children[1].appendChild(p);
  });
  /* 右上角目錄：點了捲到該節 */
  const nav = el("nav", "inav mono");
  box.querySelectorAll("section.ir").forEach((sec) => {
    const b = el("button"); b.type = "button"; b.textContent = sec.querySelector(".ih").textContent.replace(/\s+/g, " ");
    b.onclick = () => sec.scrollIntoView({ behavior: "smooth" }); nav.appendChild(b);
  });
  top.appendChild(nav);
  inner.appendChild(box);
}

/* ---------- 6. 路由與固定導覽（Header / Back / Dock / Top 永遠可見） ---------- */
const VIEWS = ["work", "project", "archive", "prints", "about", "sheet", "bag", "checkout", "order", "item", "info"];
const TITLES = { "": "Work", index: "Index", archive: "Archive", prints: "Shop", about: "About", sheet: "Saved", bag: "Bag", checkout: "Checkout", order: "Order", info: "Help" };
/* 兩個網站各自能進入的路由；收到另一邊的網址時轉過去（保持同一條路徑，舊連結不會失效） */
const SHOP_ONLY = ["prints", "bag", "checkout", "order", "info"], FOLIO_ONLY = ["series", "index", "archive", "about"];
let curKey = null, baseHash = "#/", navFlag = false, depth = 0, curTop = "";
const scrollMap = {};
history.scrollRestoration = "manual";

function parse(h) {
  h = String(h || "").replace(/^#/, ""); if (h[0] !== "/") h = "/" + h;
  const i = h.indexOf("?"), path = i < 0 ? h : h.slice(0, i);
  const dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  return { parts: path.split("/").filter(Boolean).map(dec), q: new URLSearchParams(i < 0 ? "" : h.slice(i + 1)), path };
}
function go(path) {
  const h = "#" + path;
  navFlag = true;
  if (location.hash === h || (path === "/" && (location.hash === "" || location.hash === "#"))) { navFlag = false; showBase(parse(h), true); return; }
  location.hash = h;
}
function onRoute() {
  $("#toast").classList.remove("on");
  const wasNav = navFlag; navFlag = false;
  depth = wasNav ? depth + 1 : ((history.state && history.state.d) || 0);
  if (wasNav) history.replaceState({ d: depth }, "");
  const r = parse(location.hash);
  const top = r.parts[0] || "", rest = location.hash.replace(/^#/, "") || "/";
  if (!IS_SHOP && SHOP_ONLY.includes(top)) { location.replace(toShop(rest)); return; }
  if (IS_SHOP && FOLIO_ONLY.includes(top)) { location.replace(toFolio(rest)); return; }
  /* 作品網站：#/work/<id> 開抽屜；購物網站：#/work/<id> 是一整頁 */
  if (top === "work" && !IS_SHOP) { showWork(r.parts.slice(1).join("/"), wasNav); return; }
  if (sheetOpen) closeSheetUI();
  showBase(r, wasNav);
}
function showWork(id, wasNav) {
  const w = byId(id); if (!w) { location.replace("#/"); return; }
  if (curKey === null) showBase({ parts: ["series", w.slug], q: new URLSearchParams("w=" + encodeURIComponent(w.id)), path: "/series/" + w.slug }, true);
  sheetNav = wasNav; openSheetUI(w);
  document.title = w.title + " — " + SHOP.name;
}
function showBase(r, fresh) {
  if (IS_SHOP && !r.parts[0]) r = { ...r, parts: ["prints"] };   /* 購物網站的首頁＝商品列表 */
  const top = r.parts[0] || "";
  const key = top === "series" || top === "order" || top === "prints" ? top + ":" + (r.parts[1] || "") : top === "work" ? "item:" + r.parts.slice(1).join("/") : top === "" ? "work:ovw" : top === "index" ? "work:idx" : top;
  if (curKey && curKey !== key) scrollMap[curKey] = scrollY;
  const same = key === curKey;
  let view = top;
  switch (top) {
    case "": case "index": view = "work"; setMode(top === "index" ? "idx" : "ovw"); break;
    case "series": { const s = model.find((x) => x.slug === r.parts[1]); if (!s) { location.replace("#/"); return; }
      view = "project"; if (!same || curProj !== s.si) buildProject(s); break; }
    case "prints": renderPrints(TYPES[r.parts[1]] && printTypes().includes(r.parts[1]) ? r.parts[1] : printTypes()[0] || TYPE_KEYS[0]); break;
    case "archive": case "about": break;
    case "sheet": view = "sheet"; importSheet(r); renderSheetPage(); break;
    case "bag": renderBag(); break;
    case "checkout": location.replace("#/bag"); return;   /* 結帳表單已併入購物車頁 */
    case "order": renderOrder(r.parts[1]); break;
    case "info": renderInfo(); break;
    case "work": { const w = byId(r.parts.slice(1).join("/")); if (!w) { location.replace("#/"); return; }
      view = "item"; renderItem(w); break; }
    default: location.replace("#/"); return;
  }
  VIEWS.forEach((x) => { $("#v-" + x).hidden = x !== view; });
  curKey = key; curTop = top; baseHash = top === "sheet" ? "#/sheet" : "#" + r.path + (r.q.toString() ? "?" + r.q.toString() : "");
  chrome(top, r);
  const wid = r.q.get("w"), target = wid && byId(wid);
  requestAnimationFrame(() => {
    if (top === "series" && target && (!same || fresh)) { const t = document.getElementById("pf" + target.gi); if (t) { t.scrollIntoView(); return; } }
    if (same && !fresh) return;
    if (!fresh && scrollMap[key] != null) scrollTo(0, scrollMap[key]); else scrollTo(0, 0);
  });
}
const PARENT = { series: "/", sheet: "/", bag: "/prints", checkout: "/bag", order: "/", work: "/" };   /* 說明頁不顯示返回鍵 */
const parentOf = (top) => (top === "work" && itemCur ? "/prints/" + itemCur.type : PARENT[top] || "/");
function chrome(top, r) {
  $("#ctr").hidden = IS_SHOP || !(top === "" || top === "index");
  document.querySelector("footer").hidden = ["bag", "checkout", "order"].includes(top);
  $("#pline").hidden = top !== "series";
  const showBack = top in PARENT; $("#back").hidden = !showBack;
  let tab = top === "" || top === "index" || top === "series" ? "work" : ["bag", "checkout", "order"].includes(top) ? "bag" : top;
  if (IS_SHOP && top === "prints") tab = TYPES[r.parts[1]] && printTypes().includes(r.parts[1]) ? r.parts[1] : printTypes()[0];
  if (IS_SHOP && top === "work" && itemCur) tab = itemCur.type;
  const inShopList = IS_SHOP && (top === "prints" || top === "work");   /* 商品列表與商品頁都算在「商品」鍵底下 */
  navItems().forEach((b) => { if (b.dataset.k === tab || (b.dataset.k === "shop" && inShopList)) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  let t = TITLES[top] || SHOP.name;
  if (top === "series") { const s = model.find((x) => x.slug === r.parts[1]); t = s ? s.title : t; }
  if (top === "work" && itemCur) t = itemCur.title;
  if (IS_SHOP && top === "prints") t = (TYPES[tab] || {}).label || t;
  document.title = top === "" ? SHOP.name : t + " — " + SHOP.name + (IS_SHOP ? " " + SITES.shopLabel : "");
  onScroll();
}
/* 從另一個網站點過來（例如商店 → 作品網站的系列頁）時，返回鍵回到原本那一頁，而不是本站首頁 */
const fromOtherSite = (() => { try { const u = new URL(document.referrer); return u.origin === location.origin && /\/shop\//.test(u.pathname) !== IS_SHOP; } catch (e) { return false; } })();
$("#back").onclick = () => { if (depth > 0 || fromOtherSite) history.back(); else go(parentOf(curTop)); };
$("#name").onclick = (e) => { e.preventDefault(); if (sheetOpen) closeSheetUI(); go("/"); };
/* 站內連結一律走 go()，讓「返回」與捲動位置還原維持一致 */
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (sheetOpen) closeSheetUI(); go(a.getAttribute("href").slice(1)); }
});
addEventListener("hashchange", onRoute);

/* Dock：永遠固定在畫面底部。兩個網站各一組；連到另一個網站的項目用一般連結（不走 go()） */
const TABS = IS_SHOP
  ? [...printTypes().map((t) => [t, TYPES[t].label, "/prints/" + t]), ["info", "Help", "/info"], ["bag", "Bag", "/bag"], ["sheet", "Saved", "/sheet"], ["ext", "← Work", toFolio("/")]]
  : [["work", "Work", "/"], ["archive", "Archive", "/archive"], ["about", "About", "/about"], ["sheet", "Saved", "/sheet"], ["ext", "Shop ↗", toShop("/")]];
const dock = $("#dock");
/* 購物網站手機版：「實體作品／數位檔案」合成一個「商品」鍵（進商品列表，分類在列表上方切換） */
const DOCK = IS_SHOP ? [["shop", "Shop", "/prints"], ...TABS.filter(([k]) => !printTypes().includes(k))] : TABS;
DOCK.forEach(([k, l, p]) => {
  if (k === "ext") { const a = el("a", "ext"); a.href = p; a.dataset.k = k; a.dataset.l = l; dock.appendChild(a); return; }
  const b = el("button"); b.type = "button"; b.dataset.k = k; b.dataset.l = l;
  b.onclick = () => { if (sheetOpen) closeSheetUI(); go(p); }; dock.appendChild(b);
});
/* 頁首選單（電腦版）：名稱旁邊是主要分頁＋另一個網站；最右邊是收藏／購物車／語言。手機版仍用底部 Dock */
/* 購物網站的頁首不放「實體作品／數位檔案／說明」：商品頁上方已有分類切換，說明在頁尾。
   要放回來：把 PRIMARY 的購物網站那組改回 [...printTypes(), "info", "ext"] */
const PRIMARY = IS_SHOP ? ["ext"] : ["work", "archive", "about", "ext"];
const SECONDARY = IS_SHOP ? ["bag", "sheet"] : ["sheet"];   /* 右上角：購物車在收藏左邊 */
const hnav = el("nav", "hnav up"), hsec = el("div", "hsec up");
hnav.setAttribute("aria-label", "Main");
const hlink = ([k, l, p]) => { const a = el("a"); a.href = k === "ext" ? p : "#" + p; a.dataset.k = k; a.dataset.l = l; return a; };
PRIMARY.forEach((k) => { const t = TABS.find((x) => x[0] === k); if (t) hnav.appendChild(hlink(t)); });
SECONDARY.forEach((k) => { const t = TABS.find((x) => x[0] === k); if (t) hsec.appendChild(hlink(t)); });
const langBox = document.querySelector(".hd .lang");
if (langBox) hsec.appendChild(langBox);
document.querySelector(".hd").append(hnav, hsec);
const navItems = () => document.querySelectorAll("#dock [data-k], .hd [data-k]");
$("#f-top").onclick = () => scrollTo({ top: 0, behavior: "smooth" });
/* 頁尾 Help：購買須知的各節（購物網站站內連結；作品網站連到購物網站）；Connect：Instagram、Email */
(function () {
  const li = (host, text, href, ext) => { const l = el("li"), a = el("a"); a.textContent = text; a.href = href; if (ext) { a.target = "_blank"; a.rel = "noopener"; } l.appendChild(a); host.appendChild(l); };
  const help = $("#f-help"), conn = $("#f-conn"), infoHref = IS_SHOP ? "#/info" : toShop("/info");
  /* 「說明」標題本身也能點，進說明頁 */
  const ht = document.querySelector("footer .fhelp > .up");
  if (ht) { const a = el("a"); a.href = infoHref; a.textContent = ht.textContent; ht.textContent = ""; ht.appendChild(a); }
  (POLICIES.length ? POLICIES.map((p) => p.title) : ["Info"]).forEach((t) => li(help, t, infoHref));
  if (SHOP.instagram) li(conn, "Instagram " + SHOP.instagram, "https://instagram.com/" + String(SHOP.instagram).replace(/^@/, ""), true);
  if (SHOP.email) li(conn, SHOP.email, "mailto:" + SHOP.email);
})();
document.querySelectorAll(".fbtn").forEach((b) => { b.onclick = () => go("/sheet"); });
function updCounts() {
  document.querySelectorAll(".fbtn").forEach((b) => { b.textContent = `${SAVED} (${folder.length})`; });
  navItems().forEach((b) => { b.textContent = b.dataset.k === "bag" ? `Bag (${bagCount()})` : b.dataset.k === "sheet" ? `${SAVED} (${folder.length})` : b.dataset.l; b.classList.toggle("has", b.dataset.k === "bag" && bagCount() > 0); });
  syncBuyBtns(); syncSave(true);
  if (sheetOpen) syncSheet();
}

/* 回到頂端 */
const topBtn = $("#top");
function onScroll() {
  const ft = document.querySelector("footer"), nearBottom = ft && !ft.hidden && scrollY + innerHeight > document.documentElement.scrollHeight - 220;   // 沒有頁尾的頁面（Bag／Checkout）在最底部也要能按 Top
  topBtn.classList.toggle("on", scrollY > 500 && !nearBottom);   // 捲到頁尾就收起，不蓋住頁尾文字
}
let tk = false;
addEventListener("scroll", () => { if (!tk) { tk = true; requestAnimationFrame(() => { tk = false; onScroll(); }); } }, { passive: true });
topBtn.onclick = () => scrollTo({ top: 0, behavior: "smooth" });

/* 另一個分頁（或另一個網站）改了收藏或購物車時，這邊的數字與頁面即時同步 */
addEventListener("storage", (e) => {
  if (e.key !== NS + "sheet" && e.key !== NS + "bag") return;
  readStore(); updCounts();
  if (curTop === "sheet") renderSheetPage();
  else if (IS_SHOP && curTop === "bag") renderBag();
  else if (IS_SHOP && curTop === "work" && itemCur) renderItem(itemCur);
});

/* ---------- 啟動 ---------- */
updCounts();
if (!location.hash || location.hash === "#") history.replaceState({ d: 0 }, "");
onRoute();
}
})();
