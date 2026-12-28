import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* 업무 노트 위젯: 사이트와 같은 저장소를 실시간으로 본다.
   탭 세 개 — 일정: 앞으로 2주의 일정과 '달력에 표시'한 서류를 날짜별로 보여 주고, 여기서 일정을 적거나 완료로 표시하면 사이트에도 바로 반영된다.
   서류: 진행 중인 서류 전체와 진행률(누르면 사이트에서 열림). 메모: 팀 메모 보기·적기·끝냄 표시. 고정은 세 곳 모두 사이트와 같이 쓴다.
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
const TYPES = { plan: "추진계획", exp: "지출결의서", bud: "예산청구서", etc: "기타(혁신)", etc2: "기타(그 외)", chg: "계획서(붙임)변경" };
const STATUS = { review: "검토중", "return": "반송" };
const PCOL = { lav: ["#E1D7FF", "#5A3FB0"], sky: ["#D6E8FF", "#1F5FB8"], mint: ["#CFF1E2", "#0F6B4F"], lime: ["#E2F2C4", "#4A6A0B"], butter: ["#FFEDB8", "#8A5A00"], peach: ["#FFDDC9", "#A8481A"], rose: ["#FFD6E2", "#B02A5B"], plum: ["#EFC6F2", "#7F1D84"], mocha: ["#DBC5AD", "#5F381B"], gray: ["#E3E6EE", "#444C63"] };
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const CHECK = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2.5 7.4 3 3 6-6.6"/></svg>';
const PIN = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.6 1.9 14.1 6.4M10.9 3.2 6.4 6.2 4.1 6 10 11.9l-.2-2.3 3-4.5M7 9l-4.6 4.6"/></svg>';
const TABS = ["ev", "docs", "memos"], TABK = KEY + "-wtab";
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
const S = { events: [], docs: [], memos: [], people: {} };
const ui = { room: "", name: (lsGet(NAMEK) || "").trim(), got: {}, failed: false, offline: false, menu: false, renaming: false, onTop: false, tab: TABS.includes(lsGet(TABK)) ? lsGet(TABK) : "ev", f: "" };

/* ---------- 연결 ---------- */
function readCode(s) { const t = String(s || "").trim(); return /^[A-Za-z0-9]{24,64}$/.test(t) ? t : ""; }
async function keyOf(pass) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("review-note|" + pass.normalize("NFKC")));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}
function enter(code) {
  ui.room = code; $("gate").hidden = true; $("main").hidden = false; $("tabs").hidden = false; barState(); $("dot").hidden = false; $("menuBtn").hidden = false;
  unsub.forEach(f => f()); unsub = []; ui.got = {}; S.events = []; S.docs = []; S.memos = [];
  ["events", "docs", "memos"].forEach(c => {
    unsub.push(onSnapshot(c === "docs" ? query(collection(db, "rooms", code, c), where("done", "==", false)) : collection(db, "rooms", code, c), { includeMetadataChanges: true }, snap => {
      S[c] = snap.docs.map(d => { const o = Object.assign({}, d.data(), { id: d.id }); if (c === "docs") mergeItems(o); return o; });
      ui.got[c] = true; ui.failed = false; ui.cache = snap.metadata.fromCache; render(); setDot();
    }, err => { console.error("[업무 노트 위젯] 연결 실패", err); ui.failed = true; setDot(); render(); }));
  });
  unsub.push(onSnapshot(collection(db, "rooms", code, "people"), snap => {
    const p = {}; snap.docs.forEach(d => { const v = d.data(); if (v && v.name) p[v.name] = v.color; }); S.people = p; render();
  }, () => {}));
  render(); setDot();
}
/* 검토 사항은 항목별(im)로도 저장된다 — 사이트의 mergeArr과 같은 방식으로 배열 위에 얹는다 */
function mergeItems(o) {
  const m = o.im, a = Array.isArray(o.items) ? o.items : []; if (!m || typeof m !== "object") return;
  const l = a.filter(i => i && !(m[i.id] && m[i.id].del)).map(i => m[i.id] ? Object.assign({}, i, m[i.id]) : i), have = new Set(l.map(i => i.id));
  o.items = l.concat(Object.keys(m).filter(k => m[k] && m[k].n && !m[k].del && typeof m[k].text === "string" && !have.has(k)).map(k => Object.assign({ id: k }, m[k])));
}
const fixed = d => d.status === "return" && Array.isArray(d.items) && d.items.length > 0 && d.items.every(i => i.ok) && !(ckCount(d) || {}).re;
function showGate(msg) {
  unsub.forEach(f => f()); unsub = []; ui.room = "";
  $("gate").hidden = false; $("main").hidden = true; $("tabs").hidden = true; $("filt").hidden = true; $("add").hidden = true; $("dot").hidden = true; $("menuBtn").hidden = true; ui.menu = false; renderMenu();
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
  const d = $("dot"), bad = ui.failed || ui.offline, warn = !bad && (!ui.got.events || !ui.got.docs || !ui.got.memos || ui.cache);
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
  return [TYPES[d.type] || "서류", fixed(d) ? "수정 완료" : STATUS[d.status] || "", due, prog(d)].filter(Boolean).join(" · ");
}
/* 제출 서류 체크리스트 진행률 — 사이트의 ckRows/ckCount/ckTop과 같은 셈 */
function ckCount(d) {
  if (d.type !== "exp" || !d.ckCat || !d.ck || typeof d.ck !== "object") return null;
  const rows = Object.keys(d.ck).map(k => Object.assign({ k }, d.ck[k], k === "top" ? { n: "지출결의서" } : k === "rcv" ? { n: "수령대장" } : {})).filter(r => r.n && !r.del);
  if (!rows.some(r => r.n === "지출결의서")) rows.push({ n: "지출결의서" });
  else if (rows.some(r => r.k !== "top" && r.n === "지출결의서")) { const i = rows.findIndex(r => r.k === "top"); if (i >= 0) rows.splice(i, 1); }
  /* 예전에 한 줄이던 '견적서/비교견적서'는 사이트처럼 두 줄로 센다 */
  rows.filter(r => r.n === "견적서/비교견적서" && !r.own).forEach(r => rows.push({ n: "비교견적서", s: r.x || r.s === "no" ? "no" : r.s === "ok" ? "ok" : "" }));
  if (d.ckCat === "도서(검사)구입비" && !rows.some(r => r.n === "수령대장")) rows.push({ n: "수령대장" });
  const live = rows.filter(r => !r.x && r.s !== "no");
  return { ok: live.filter(r => r.s === "ok").length, re: live.filter(r => r.s === "re").length, all: live.length };
}
function prog(d) {
  const c = ckCount(d), it = Array.isArray(d.items) ? d.items : [];
  return [c ? "서류 " + c.ok + "/" + c.all : "", it.length ? "수정 " + it.filter(i => i.ok).length + "/" + it.length : ""].filter(Boolean).join(" · ");
}
const byPin = (a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0);
function pinB(c, o, name) {
  return '<button type="button" class="pn" data-act="pinit" data-c="' + c + '" data-id="' + esc(o.id) + '" aria-pressed="' + !!o.pin + '" title="' + (o.pin ? "고정 풀기" : "맨 위에 고정") + '" aria-label="' + esc(name) + (o.pin ? " 고정 풀기" : " 맨 위에 고정") + '">' + PIN + "</button>";
}
const sec = (cls, head, body) => '<section class="day ' + cls + '"><h2>' + head + "</h2><ul>" + body + "</ul></section>";
/* 서류 탭: 고정 → 종류별, 최근 처리일 순 */
function docsHtml() {
  const all = S.docs.filter(d => !d.done), mine = d => d.by === ui.name, st = d => d.status === "return" ? "return" : "review";
  const list = all.filter(d => !ui.f || (ui.f === "mine" ? mine(d) : st(d) === ui.f)).sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.ts || 0) - (a.ts || 0));
  $("filt").innerHTML = [["", "전체", all.length], ["return", "반송", all.filter(d => st(d) === "return").length], ["review", "검토중", all.filter(d => st(d) === "review").length], ["mine", "내 것", all.filter(mine).length]]
    .map(p => '<button type="button" data-act="filt" data-k="' + p[0] + '" aria-pressed="' + (ui.f === p[0]) + '">' + p[1] + " <b>" + p[2] + "</b></button>").join("");
  const row = d => {
    const re = (ckCount(d) || {}).re, due = d.due ? (d.due < TODAY ? "마감 지남 " : "마감 ") + (parse(d.due).getMonth() + 1) + "." + parse(d.due).getDate() : "";
    const line = [esc(d.dept || ""), due ? '<span class="' + (d.due < TODAY ? "late" : "") + '">' + due + "</span>" : "", esc(prog(d)), re ? '<span class="late">재검토 ' + re + "</span>" : ""].filter(Boolean).join(" · ");
    return '<li class="dc"><button type="button" class="open t-' + (TYPES[d.type] ? d.type : "etc") + '" data-act="doc" data-id="' + esc(d.id) + '" title="사이트에서 이 서류 열기"><span class="bar"></span><span class="t">' + esc(d.title || "제목 없는 서류") + (line ? "<small>" + line + "</small>" : "") + '</span></button><span class="side"><span class="st ' + (fixed(d) ? "fixed" : d.status === "return" ? "return" : "review") + '">' + (fixed(d) ? "수정 완료" : STATUS[d.status] || "검토중") + "</span>" + who(d.by) + "</span>" + pinB("docs", d, d.title || "제목 없는 서류") + "</li>";
  };
  const pins = list.filter(d => d.pin); let h = pins.length ? sec("today", "<b>고정</b><span>" + pins.length + "건</span>", pins.map(row).join("")) : "";
  Object.keys(TYPES).forEach(k => { const l = list.filter(d => !d.pin && (TYPES[d.type] ? d.type : "etc") === k); if (l.length) h += sec("", "<b>" + TYPES[k] + "</b><span>" + l.length + "건</span>", l.map(row).join("")); });
  return h || '<p class="empty">' + (ui.f ? "고른 조건에 맞는 서류가 없어요." : "진행 중인 서류가 없어요.") + "</p>";
}
/* 메모 탭: 고정 → 진행 중 → 끝낸 것 */
function memosHtml() {
  if (!S.memos.length) return '<p class="empty">아직 메모가 없어요.<br>아래에 적으면 팀 모두에게 보여요.</p>';
  const row = m => { const t = String(m.text || ""), d = m.ts ? new Date(m.ts) : null;
    return '<li class="mm' + (m.done ? " on" : "") + '"><button type="button" class="chk' + (m.done ? " on" : "") + '" data-act="memotick" data-id="' + esc(m.id) + '" aria-pressed="' + !!m.done + '" aria-label="' + esc(t.slice(0, 30)) + (m.done ? " 다시 진행 중으로" : " 끝냄으로 표시") + '">' + CHECK + '</button><span class="t"><span class="mt">' + esc(t) + "</span>" + (d ? "<small>" + (d.getMonth() + 1) + "." + d.getDate() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + "</small>" : "") + "</span>" + who(m.by) + pinB("memos", m, t.slice(0, 30)) + "</li>"; };
  const l = S.memos.slice().sort((a, b) => byPin(a, b) || (b.ts || 0) - (a.ts || 0)), open = l.filter(m => !m.done || m.pin), done = l.filter(m => m.done && !m.pin);
  return (open.length ? sec("", "<b>메모</b><span>" + open.length + "개</span>", open.map(row).join("")) : "") + (done.length ? sec("", "<b>끝낸 메모</b><span>" + done.length + "개</span>", done.map(row).join("")) : "");
}
/* 위쪽 탭과 아래쪽 적는 칸 */
function tabState() {
  const n = { ev: S.events.filter(e => !e.done && evOn(e, TODAY)).length, docs: S.docs.filter(d => !d.done).length, memos: S.memos.filter(m => !m.done).length };
  $("tabs").querySelectorAll("button").forEach(b => { b.setAttribute("aria-pressed", String(b.dataset.k === ui.tab)); b.querySelector("i").textContent = n[b.dataset.k] ? (b.dataset.k === "ev" ? "오늘 " : "") + n[b.dataset.k] : ""; });
  $("filt").hidden = ui.tab !== "docs";
}
function barState() {
  const m = ui.tab === "memos"; $("add").hidden = ui.tab === "docs"; $("addWhen").hidden = m;
  const t = $("addText"); t.placeholder = m ? "메모 적기" : "일정 적기"; t.setAttribute("aria-label", t.placeholder); t.maxLength = m ? 2000 : 80;
}
function docRow(d, late) {
  return '<li class="dc"><button type="button" class="open t-' + esc(TYPES[d.type] ? d.type : "etc") + '" data-act="doc" data-id="' + esc(d.id) + '" title="사이트에서 이 서류 열기">' +
    '<span class="bar"></span><span class="t">' + esc(d.title || "제목 없는 서류") + '<small class="' + (late ? "late" : "") + '">' + esc(docLine(d, late)) + "</small></span></button>" + who(d.by) + pinB("docs", d, d.title || "제목 없는 서류") + "</li>";
}
/* 일정 글의 앞뒤에 적은 시각을 떼어 앞에 보여 주고, 시각 순서로 늘어놓는다 — 사이트의 evSplit/evCmp와 같다 */
function evTime(t){
  const m=String(t||"").normalize("NFKC").match(/(오전|오후)?\s*(?:^|[^\d])?(\d{1,2})\s*(?::\s*([0-5]\d)(?!\d)|시(?!간)(?:\s*([0-5]?\d)\s*분|\s*(반))?)/);if(!m)return null;
  let h=+m[2];const n=m[5]?30:+(m[3]||m[4]||0);if(h>24)return null;if(m[1]==="오후"&&h<12)h+=12;else if(m[1]==="오전"&&h===12)h=0;else if(!m[1]&&h>=1&&h<=7)h+=12;return h*60+n;
}
const ETK="(?:오전\\s*|오후\\s*)?\\d{1,2}(?::[0-5]\\d(?!\\d)|시(?!간)(?:\\s*[0-5]?\\d분|\\s*반(?![가-힣]))?)",ETR=ETK+"(?:\\s*[~∼-]\\s*"+ETK+")?",ET0=new RegExp("^("+ETR+")(?:에)?\\s+(\\S.*)$"),ET1=new RegExp("^(\\S.*?)\\s+("+ETR+")$");
function evSplit(t){t=String(t||"").trim();let m=ET0.exec(t);if(m&&evTime(m[1])!=null)return [m[1],m[2]];m=ET1.exec(t);return m&&evTime(m[2])!=null?[m[2],m[1]]:["",t]}
/* 여러 날 일정: 끝나는 날(end)이 있으면 그날까지 — 사이트와 같다 */
const evEnd = e => /^\d{4}-\d{2}-\d{2}$/.test(e.end || "") && e.end > e.date ? e.end : e.date, sd = k => (parse(k).getMonth() + 1) + "." + parse(k).getDate();
const RNGMAX = 92, dGap = (x, y) => Math.round((parse(y) - parse(x)) / 864e5);
/* 글에서 기간을 읽는다: 1/7~1/8, 1.7~8, 1월 7일~8일, 12/30부터 1/2까지. {a:첫날, b:끝나는 날, t:기간을 뺀 글} 또는 null
   연도가 없으면 오늘과 가장 가까운 해로 본다. 1.5~2.5시간처럼 소수로 보이는 것은 넘긴다 */
const QSPAN=/(^|[^\d.\/:~-])(?:(\d{4}|\d{2})[.\/]\s?)?(\d{1,2})([.\/]|월)\s?(\d{1,2})일?\.?(?:\([일월화수목금토]\))?\s*([~∼～〜–—-]|부터)\s*(?:(?:(?:\d{4}|\d{2})[.\/]\s?)?(\d{1,2})(?:[.\/]|월)\s?)?(\d{1,2})(일?)\.?(?:\([일월화수목금토]\))?(?:까지)?(?![\d:\/~]|\.\d)(\s*(?:시간(?!표)|%|(?:분|배|점|만|천|억|원|명|개|건|kg|cm|km|m)(?![가-힣A-Za-z])))?/;
function yearNear(mo,d){const t=parse(TODAY),c=[-1,0,1].map(n=>new Date(t.getFullYear()+n,mo-1,d)).filter(v=>v.getMonth()===mo-1).sort((p,q)=>Math.abs(p-t)-Math.abs(q-t))[0];return c?ymd(c):""}
function qspan(s){
  s=String(s||"").normalize("NFC");const m=s.match(QSPAN);if(!m)return null;
  const mo=+m[3],d=+m[5],m2=m[7]?+m[7]:mo,d2=+m[8];if(m[10]&&m[4]===".")return null;if(/[–—-]/.test(m[6])&&!m[7]&&!m[9])return null;
  if(mo<1||mo>12||m2<1||m2>12||d<1||d2<1||d>31||d2>31)return null;
  const mk=(y,p,q)=>{const v=new Date(y,p-1,q);return v.getMonth()===p-1?ymd(v):""},x=m[2]?mk(+m[2]<100?2000+ +m[2]:+m[2],mo,d):yearNear(mo,d);if(!x)return null;
  let y=mk(+x.slice(0,4),m2,d2);if(y&&y<x&&m[7])y=mk(+x.slice(0,4)+1,m2,d2);if(!y||y<=x||dGap(x,y)>=RNGMAX)return null;
  const t=(s.slice(0,m.index)+m[1]+" "+(m[10]||"")+s.slice(m.index+m[0].length)).replace(/[([]\s*[)\]]/g," ").replace(/\s+/g," ").replace(/^[\s,·:]+|[\s,·:]+$/g,"");
  return {a:x,b:y,t:t};
}
const evOn = (e, k) => !!e.date && e.date <= k && k <= evEnd(e);
function evCmp(x, y) { const a = evTime(evSplit(x.title)[0] || x.title), b = evTime(evSplit(y.title)[0] || y.title); return (y.pin ? 1 : 0) - (x.pin ? 1 : 0) || (a == null ? 9999 : a) - (b == null ? 9999 : b) || (x.ts || 0) - (y.ts || 0); }
function evTxt(e) { const s = evSplit(e.title); return (s[0] ? '<b class="et">' + esc(s[0]) + "</b> " : "") + esc(s[1]); }
function evRow(e) {
  return '<li class="ev"><button type="button" class="chk" data-act="done" data-id="' + esc(e.id) + '" aria-label="' + esc(e.title) + ' 완료로 표시">' + CHECK + '</button><span class="t">' + evTxt(e) + (evEnd(e) > e.date ? "<small>" + sd(e.date) + " ~ " + sd(evEnd(e)) + "</small>" : "") + "</span>" + who(e.by) + pinB("events", e, e.title || "일정") + "</li>";
}
function render() {
  $("today").textContent = (parse(TODAY).getMonth() + 1) + "월 " + parse(TODAY).getDate() + "일 " + DOW[parse(TODAY).getDay()] + "요일";
  if (!ui.room) return;
  const list = $("main"); tabState();
  if (!(ui.tab === "memos" ? ui.got.memos : ui.tab === "docs" ? ui.got.docs : ui.got.events && ui.got.docs)) { if (!ui.failed) list.innerHTML = '<p class="empty">불러오는 중…</p>'; else list.innerHTML = '<p class="empty">연결하지 못했어요. 인터넷이 다시 되면 저절로 불러와요.</p>'; return; }
  if (ui.tab !== "ev") { put2(list, ui.tab === "docs" ? docsHtml() : memosHtml()); return; }
  const end = addDays(TODAY, DAYS - 1), days = {};
  const put = (k, kind, x) => { (days[k] = days[k] || { ev: [], dc: [] })[kind].push(x); };
  S.events.forEach(e => { if (!e.done && e.date && evEnd(e) >= TODAY && e.date <= end) put(e.date < TODAY ? TODAY : e.date, "ev", e); });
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
    g.ev.sort(evCmp); g.dc.sort((a, b) => byPin(a, b) || (a.dueT || "99").localeCompare(b.dueT || "99"));
    h += '<section class="day' + (k === TODAY ? " today" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + '"><h2>' + dayLabel(k) + "</h2><ul>" + g.ev.map(evRow).join("") + g.dc.map(d => docRow(d, false)).join("") + "</ul></section>";
  });
  if (!h) h = '<p class="empty">앞으로 2주 동안 적힌 일정이 없어요.<br>아래에서 바로 적어 보세요.</p>';
  put2(list, h);
}
/* 다시 그려도 스크롤 위치와 누르던 단추를 잃지 않게 한다 */
function put2(list, h) {
  const top = list.scrollTop, a = document.activeElement, k = a && list.contains(a) && a.dataset.id ? '[data-act="' + a.dataset.act + '"][data-id="' + CSS.escape(a.dataset.id) + '"]' : "";
  list.innerHTML = h; list.scrollTop = top; const n = k && list.querySelector(k); if (n) n.focus({ preventScroll: true });
}

/* ---------- 쓰기 ---------- */
function log(kind, o) {
  setDoc(doc(db, "rooms", ui.room, "log", uid()), Object.assign({ ts: clock(), kind, by: ui.name, dev: DEV }, o)).catch(e => console.error("[업무 노트 위젯] 알림 기록 실패", e));
}
function addEvent(e) {
  e.preventDefault();
  const t = $("addText"), v = t.value.trim(), date = $("addDate").value || TODAY;
  if (!v) { t.focus(); return; }
  if (!ui.name) { showGate("적으려면 이름이 필요해요."); return; }
  if (ui.tab === "memos") {
    const m = { text: v, by: ui.name, ts: clock() }, mid = uid(); S.memos.push(Object.assign({ id: mid }, m)); render();
    setDoc(doc(db, "rooms", ui.room, "memos", mid), Object.assign({ ut: serverTimestamp() }, m)).catch(failed); t.value = ""; t.focus(); $("main").scrollTop = 0; return;
  }
  /* 끝나는 날은 아래 칸에서 고르거나, 글에 1/7~1/8처럼 적는다. 칸에서 고른 것이 먼저다 */
  let end = $("addEnd").value; if (end && end < date) { $("addEnd").focus(); toast("끝나는 날이 시작하는 날보다 빨라요."); return; } if (end === date) end = "";
  if (end && dGap(date, end) >= RNGMAX) { $("addEnd").focus(); toast("한 일정은 " + RNGMAX + "일까지 적을 수 있어요."); return; }
  const q = end ? null : qspan(v); if (q && !q.t) { t.focus(); toast("무슨 일정인지도 함께 적어 주세요."); return; }
  const on = q ? q.a : date, to = q ? q.b : end, ev = Object.assign({ date: on, title: (q ? q.t : v).slice(0, 80), done: false, by: ui.name, ts: clock() }, to ? { end: to } : {}), id = uid();
  S.events.push(Object.assign({ id }, ev)); render();
  setDoc(doc(db, "rooms", ui.room, "events", id), Object.assign({ ut: serverTimestamp() }, ev)).then(() => log("ev", Object.assign({ ref: id, title: ev.title, date: on }, to ? { end: to } : {}))).catch(err => { console.error(err); toast("저장하지 못했어요. 인터넷 연결을 확인해 주세요."); });
  t.value = ""; $("addEnd").value = ""; endNil(); t.focus();
  const far = on > addDays(TODAY, DAYS - 1); if (far || to) toast(sd(on) + (to ? " ~ " + sd(to) : "") + " 일정으로 적었어요." + (far ? " 2주 뒤라 사이트 달력에서 보여요." : ""));
}
function failed(err) { console.error(err); toast("저장하지 못했어요. 인터넷 연결을 확인해 주세요."); }
function patch(c, id, p) {
  const o = S[c].find(x => x.id === id); if (!o) return;
  Object.assign(o, p); render(); updateDoc(doc(db, "rooms", ui.room, c, id), Object.assign({ ut: serverTimestamp() }, p)).catch(failed);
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
    case "tab": if (ui.tab !== b.dataset.k) { ui.tab = b.dataset.k; lsSet(TABK, ui.tab); $("addText").value = ""; barState(); render(); $("main").scrollTop = 0; } break;
    case "filt": { ui.f = b.dataset.k; render(); $("main").scrollTop = 0; const n = $("filt").querySelector('[data-k="' + ui.f + '"]'); if (n) n.focus(); break; }
    case "pinit": { const o = (S[b.dataset.c] || []).find(x => x.id === id); if (o) patch(b.dataset.c, id, { pin: !o.pin }); break; }
    case "memotick": { const o = S.memos.find(x => x.id === id); if (o) patch("memos", id, { done: !o.done }); break; }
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
$("addDate").addEventListener("change", () => { const e = $("addEnd"); if (e.value && e.value <= $("addDate").value) e.value = ""; endNil(); });
/* 비어 있을 때는 날짜 틀 대신 '끝나는 날'이라고 보여 준다 */
function endNil() { $("addEnd").classList.toggle("nil", !$("addEnd").value); }
["input", "change", "blur"].forEach(k => $("addEnd").addEventListener(k, endNil)); endNil();
ui.offline = navigator.onLine === false;
try { db = getFirestore(initializeApp(CFG)); } catch (e) { console.error(e); ui.failed = true; }
render(); setDot(); syncClock();
const first = readCode(lsGet(TEAM));
if (first && ui.name) enter(first); else showGate("");
