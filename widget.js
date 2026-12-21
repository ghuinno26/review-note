import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* 업무 노트 위젯: 사이트와 같은 저장소를 실시간으로 본다.
   앞으로 2주의 일정과 '달력에 표시'한 서류를 날짜별로 보여 주고, 여기서 일정을 적거나 완료로 표시하면 사이트에도 바로 반영된다.
   바탕화면 프로그램(window.host가 있을 때)에서는 항상 위·숨기기 버튼이 보인다. */
const CFG = {
  apiKey: "AIzaSyBT-sJQI5HzPQUTqQe2E04A3dup10B3CMI",
  authDomain: "review-note-ce4bc.firebaseapp.com",
  projectId: "review-note-ce4bc",
  storageBucket: "review-note-ce4bc.firebasestorage.app",
  messagingSenderId: "1044717602590",
  appId: "1:1044717602590:web:454950ca6b471f77252b0f"
};
const KEY = "reviewnote", TEAM = KEY + "-team", NAMEK = KEY + "-name";
const SITE = new URL("./", location.href).href;
const DAYS = 14;
const TYPES = { plan: "추진계획", exp: "지출결의서", bud: "예산청구서", etc: "기타(혁신)", etc2: "기타(그 외)" };
const STATUS = { review: "검토중", "return": "반송" };
const PCOL = { lav: ["#E1D7FF", "#5A3FB0"], sky: ["#D6E8FF", "#1F5FB8"], mint: ["#CFF1E2", "#0F6B4F"], lime: ["#E2F2C4", "#4A6A0B"], butter: ["#FFEDB8", "#8A5A00"], peach: ["#FFDDC9", "#A8481A"], rose: ["#FFD6E2", "#B02A5B"], gray: ["#E3E6EE", "#444C63"] };
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const CHECK = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2.5 7.4 3 3 6-6.6"/></svg>';
const host = window.host || null;

const $ = id => document.getElementById(id);
const pad = n => (n < 10 ? "0" : "") + n;
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parse = s => { const p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
let OFF = 0;
const clock = () => Date.now() + OFF;
const uid = () => clock().toString(36) + Math.random().toString(36).slice(2, 8);
const pkey = n => "n" + Array.from(String(n)).map(c => c.codePointAt(0).toString(16)).join("-");
const DEV = lsGet(KEY + "-dev") || (() => { const v = uid() + uid(); lsSet(KEY + "-dev", v); return v; })();

let db = null, unsub = [], TODAY = ymd(new Date());
const S = { events: [], docs: [], people: {} };
const ui = { room: "", name: (lsGet(NAMEK) || "").trim(), got: {}, failed: false, offline: false, menu: false, renaming: false, onTop: false };

/* ---------- 연결 ---------- */
function readCode(s) { const t = String(s || "").trim(); return /^[A-Za-z0-9]{24,64}$/.test(t) ? t : ""; }
async function keyOf(pass) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("review-note|" + pass.normalize("NFKC")));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}
function enter(code) {
  ui.room = code; $("gate").hidden = true; $("main").hidden = false; $("add").hidden = false; $("dot").hidden = false; $("menuBtn").hidden = false;
  unsub.forEach(f => f()); unsub = []; ui.got = {}; S.events = []; S.docs = [];
  ["events", "docs"].forEach(c => {
    unsub.push(onSnapshot(collection(db, "rooms", code, c), { includeMetadataChanges: true }, snap => {
      S[c] = snap.docs.map(d => Object.assign({}, d.data(), { id: d.id }));
      ui.got[c] = true; ui.failed = false; ui.cache = snap.metadata.fromCache; render(); setDot();
    }, err => { console.error("[업무 노트 위젯] 연결 실패", err); ui.failed = true; setDot(); render(); }));
  });
  unsub.push(onSnapshot(collection(db, "rooms", code, "people"), snap => {
    const p = {}; snap.docs.forEach(d => { const v = d.data(); if (v && v.name) p[v.name] = v.color; }); S.people = p; render();
  }, () => {}));
  render(); setDot();
}
function showGate(msg) {
  unsub.forEach(f => f()); unsub = []; ui.room = "";
  $("gate").hidden = false; $("main").hidden = true; $("add").hidden = true; $("dot").hidden = true; $("menuBtn").hidden = true; ui.menu = false; renderMenu();
  $("gName").value = ui.name; $("gPass").value = ""; $("gErr").textContent = msg || ""; $("gErr").hidden = !msg;
  ($("gName").value ? $("gPass") : $("gName")).focus();
}
async function tryGate(e) {
  e.preventDefault();
  const name = $("gName").value.trim().slice(0, 12), pass = $("gPass").value.trim();
  if (!name) { $("gErr").textContent = "사이트에서 쓰는 이름을 적어 주세요."; $("gErr").hidden = false; $("gName").focus(); return; }
  if (pass.length < 4) { $("gErr").textContent = "팀 암호는 4자 이상이에요."; $("gErr").hidden = false; $("gPass").focus(); return; }
  $("gBtn").disabled = true; $("gBtn").textContent = "확인 중…";
  try {
    const code = await keyOf(pass), snap = await getDoc(doc(db, "rooms", code, "meta", "info"));
    if (!snap.exists()) { $("gErr").textContent = "팀 암호가 맞지 않아요. 사이트에 들어갈 때 쓰는 암호를 적어 주세요."; $("gErr").hidden = false; $("gPass").select(); return; }
    ui.name = name; lsSet(NAMEK, name); lsSet(TEAM, code); $("gPass").value = ""; enter(code);
  } catch (err) {
    console.error(err); $("gErr").textContent = "연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."; $("gErr").hidden = false;
  } finally { $("gBtn").disabled = false; $("gBtn").textContent = "들어가기"; }
}
function setDot() {
  const d = $("dot"), bad = ui.failed || ui.offline, warn = !bad && (!ui.got.events || !ui.got.docs || ui.cache);
  d.className = "dot" + (bad ? " bad" : warn ? " warn" : "");
  const t = bad ? "연결이 끊겼어요. 다시 연결되면 저절로 맞춰져요." : warn ? "연결 중…" : "실시간으로 맞춰지는 중";
  d.title = t; d.setAttribute("aria-label", t);
}

/* ---------- 그리기 ---------- */
function who(n) {
  if (!n) return "";
  const c = PCOL[S.people[n]];
  return '<span class="who"' + (c ? ' style="background:' + c[0] + ";color:" + c[1] + '"' : "") + ">" + esc(n) + "</span>";
}
function dayLabel(k) {
  const d = parse(k), base = (d.getMonth() + 1) + "." + d.getDate() + " " + DOW[d.getDay()];
  if (k === TODAY) return "<b>오늘</b><span>" + base + "</span>";
  if (k === addDays(TODAY, 1)) return "<b>내일</b><span>" + base + "</span>";
  return "<b>" + base + "</b>";
}
function docLine(d, late) {
  const due = d.due ? (late ? "마감 지남 " + (parse(d.due).getMonth() + 1) + "." + parse(d.due).getDate() : "마감") + (d.dueT ? " " + d.dueT : "") : "";
  return [TYPES[d.type] || "서류", STATUS[d.status] || "", due].filter(Boolean).join(" · ");
}
function docRow(d, late) {
  return '<li class="dc"><button type="button" class="open t-' + esc(TYPES[d.type] ? d.type : "etc") + '" data-act="doc" data-id="' + esc(d.id) + '" title="사이트에서 이 서류 열기">' +
    '<span class="bar"></span><span class="t">' + esc(d.title || "제목 없는 서류") + '<small class="' + (late ? "late" : "") + '">' + esc(docLine(d, late)) + "</small></span></button>" + who(d.by) + "</li>";
}
function evRow(e) {
  return '<li class="ev"><button type="button" class="chk" data-act="done" data-id="' + esc(e.id) + '" aria-label="' + esc(e.title) + ' 완료로 표시">' + CHECK + '</button><span class="t">' + esc(e.title) + "</span>" + who(e.by) + "</li>";
}
function render() {
  $("today").textContent = (parse(TODAY).getMonth() + 1) + "월 " + parse(TODAY).getDate() + "일 " + DOW[parse(TODAY).getDay()] + "요일";
  if (!ui.room) return;
  const list = $("main");
  if (!ui.got.events || !ui.got.docs) { if (!ui.failed) list.innerHTML = '<p class="empty">불러오는 중…</p>'; else list.innerHTML = '<p class="empty">연결하지 못했어요. 인터넷이 다시 되면 저절로 불러와요.</p>'; return; }
  const end = addDays(TODAY, DAYS - 1), days = {};
  const put = (k, kind, x) => { (days[k] = days[k] || { ev: [], dc: [] })[kind].push(x); };
  S.events.forEach(e => { if (!e.done && e.date && e.date >= TODAY && e.date <= end) put(e.date, "ev", e); });
  const late = [];
  S.docs.forEach(d => {
    if (d.done || d.cal !== true) return;
    const k = d.due || d.date;
    if (d.due && d.due < TODAY) late.push(d);
    else if (k && k >= TODAY && k <= end) put(k, "dc", d);
  });
  let h = "";
  if (late.length) {
    late.sort((a, b) => (a.due + (a.dueT || "")).localeCompare(b.due + (b.dueT || "")));
    h += '<section class="day late"><h2><b>마감 지난 서류</b><span>' + late.length + "건</span></h2><ul>" + late.map(d => docRow(d, true)).join("") + "</ul></section>";
  }
  Object.keys(days).sort().forEach(k => {
    const g = days[k], wd = parse(k).getDay();
    g.ev.sort((a, b) => (a.ts || 0) - (b.ts || 0)); g.dc.sort((a, b) => (a.dueT || "99").localeCompare(b.dueT || "99"));
    h += '<section class="day' + (k === TODAY ? " today" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + '"><h2>' + dayLabel(k) + "</h2><ul>" + g.ev.map(evRow).join("") + g.dc.map(d => docRow(d, false)).join("") + "</ul></section>";
  });
  if (!h) h = '<p class="empty">앞으로 2주 동안 적힌 일정이 없어요.<br>아래에서 바로 적어 보세요.</p>';
  const top = list.scrollTop; list.innerHTML = h; list.scrollTop = top;
}

/* ---------- 쓰기 ---------- */
function log(kind, o) {
  setDoc(doc(db, "rooms", ui.room, "log", uid()), Object.assign({ ts: clock(), kind, by: ui.name, dev: DEV }, o)).catch(e => console.error("[업무 노트 위젯] 알림 기록 실패", e));
}
function addEvent(e) {
  e.preventDefault();
  const t = $("addText"), v = t.value.trim(), date = $("addDate").value || TODAY;
  if (!v) { t.focus(); return; }
  if (!ui.name) { showGate("일정을 적으려면 이름이 필요해요."); return; }
  const ev = { date, title: v.slice(0, 80), done: false, by: ui.name, ts: clock() }, id = uid();
  S.events.push(Object.assign({ id }, ev)); render();
  setDoc(doc(db, "rooms", ui.room, "events", id), Object.assign({ ut: serverTimestamp() }, ev)).then(() => log("ev", { ref: id, title: ev.title, date })).catch(err => { console.error(err); toast("저장하지 못했어요. 인터넷 연결을 확인해 주세요."); });
  t.value = ""; t.focus();
  if (date > addDays(TODAY, DAYS - 1)) toast((parse(date).getMonth() + 1) + "." + parse(date).getDate() + " 일정으로 적었어요. 2주 뒤라 사이트 달력에서 보여요.");
}
function markDone(id) {
  const e = S.events.find(x => x.id === id); if (!e) return;
  e.done = true; render();
  updateDoc(doc(db, "rooms", ui.room, "events", id), { done: true, ut: serverTimestamp() }).then(() => log("evdone", { ref: id, title: e.title || "", date: e.date || "" })).catch(err => console.error(err));
  toast("완료로 표시했어요.", () => { e.done = false; render(); updateDoc(doc(db, "rooms", ui.room, "events", id), { done: false, ut: serverTimestamp() }).catch(() => {}); });
}
let toastT = 0;
function toast(msg, undo) {
  const el = $("toast"); el.innerHTML = '<span>' + esc(msg) + "</span>" + (undo ? '<button type="button">되돌리기</button>' : "");
  el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 5000);
  if (undo) el.querySelector("button").onclick = () => { el.hidden = true; undo(); };
}
function openUrl(u) { if (host && host.open) host.open(u); else window.open(u, "_blank", "noopener"); }

/* ---------- 메뉴 ---------- */
function renderMenu() {
  const m = $("menu"); m.hidden = !ui.menu; $("menuBtn").setAttribute("aria-expanded", String(ui.menu));
  if (!ui.menu) return;
  m.innerHTML = ui.renaming
    ? '<form id="nameForm" class="mrow"><label for="nameIn">내 이름</label><input id="nameIn" maxlength="12" value="' + esc(ui.name) + '"><button type="submit">저장</button></form>'
    : '<button type="button" data-act="rename">이름 바꾸기 <small>' + esc(ui.name || "없음") + "</small></button>" +
      '<button type="button" data-act="site">업무 노트 사이트 열기</button>' +
      (host ? '<button type="button" data-act="settings">자동 실행·항상 위 설정</button>' : "") +
      '<button type="button" data-act="leave" class="warnb">이 기기에서 나가기</button>';
  if (ui.renaming) { const i = $("nameIn"); i.focus(); i.select(); }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]");
  if (!b) { if (ui.menu && !e.target.closest("#menu")) { ui.menu = false; ui.renaming = false; renderMenu(); } return; }
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case "done": markDone(id); break;
    case "doc": openUrl(SITE + "#doc=" + encodeURIComponent(id)); break;
    case "site": ui.menu = false; renderMenu(); openUrl(SITE); break;
    case "menu": ui.menu = !ui.menu; ui.renaming = false; renderMenu(); break;
    case "rename": ui.renaming = true; renderMenu(); break;
    case "settings": ui.menu = false; renderMenu(); if (host && host.settings) host.settings(); break;
    case "leave": ui.menu = false; lsSet(TEAM, null); showGate("다시 쓰려면 팀 암호를 적어 주세요."); break;
    case "pin": if (host && host.setOnTop) host.setOnTop(!ui.onTop).then(v => { ui.onTop = !!v; pinState(); }); break;
    case "hide": if (host && host.hide) host.hide(); break;
  }
});
document.addEventListener("submit", e => {
  if (e.target.id === "nameForm") { e.preventDefault(); const v = $("nameIn").value.trim().slice(0, 12); if (v) { ui.name = v; lsSet(NAMEK, v); } ui.renaming = false; ui.menu = false; renderMenu(); toast("이름을 '" + ui.name + "'(으)로 저장했어요."); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && ui.menu) { ui.menu = false; ui.renaming = false; renderMenu(); } });
function pinState() { const p = $("pinBtn"); p.setAttribute("aria-pressed", String(ui.onTop)); p.title = ui.onTop ? "항상 위에 두기 끄기" : "다른 창 위에 항상 두기"; }

/* ---------- 시계·날짜 ---------- */
let clockAt = 0;
async function syncClock() {
  if (Date.now() - clockAt < 36e5) return;
  try {
    const t0 = Date.now(), r = await fetch(location.pathname + "?t=" + t0, { method: "HEAD", cache: "no-store" }), t1 = Date.now();
    const d = Date.parse(r.headers.get("date") || ""), age = +(r.headers.get("age") || 0) || 0;
    if (!d) return;
    clockAt = t1; const off = d + age * 1000 + 500 - (t0 + t1) / 2;
    OFF = Math.abs(off) > 60000 ? Math.round(off) : 0; tick();
  } catch (e) {}
}
function tick() {
  const t = ymd(new Date(clock()));
  if (t !== TODAY) { const was = TODAY; TODAY = t; if (!$("addDate").value || $("addDate").value === was) $("addDate").value = TODAY; $("addDate").min = TODAY; render(); }
}
setInterval(tick, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { syncClock(); tick(); } });
window.addEventListener("online", () => { ui.offline = false; setDot(); });
window.addEventListener("offline", () => { ui.offline = true; setDot(); });

/* ---------- 시작 ---------- */
if (host) {
  document.documentElement.classList.add("app");
  $("pinBtn").hidden = false; $("hideBtn").hidden = false;
  if (host.getOnTop) host.getOnTop().then(v => { ui.onTop = !!v; pinState(); });
}
$("gate").addEventListener("submit", tryGate);
$("add").addEventListener("submit", addEvent);
$("addDate").value = TODAY; $("addDate").min = TODAY;
ui.offline = navigator.onLine === false;
try { db = getFirestore(initializeApp(CFG)); } catch (e) { console.error(e); ui.failed = true; }
render(); setDot(); syncClock();
const first = readCode(lsGet(TEAM));
if (first && ui.name) enter(first); else showGate("");
