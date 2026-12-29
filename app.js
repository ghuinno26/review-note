import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, clearIndexedDbPersistence, terminate, where, getCountFromServer, collection, doc, onSnapshot, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* Firebase 웹 설정값: 사이트 코드에 공개로 들어가는 식별 정보다. 접근 제한은 Firestore 보안 규칙이 맡는다. */
const CFG = {
  apiKey: "AIzaSyBT-sJQI5HzPQUTqQe2E04A3dup10B3CMI",
  authDomain: "review-note-ce4bc.firebaseapp.com",
  projectId: "review-note-ce4bc",
  storageBucket: "review-note-ce4bc.firebasestorage.app",
  messagingSenderId: "1044717602590",
  appId: "1:1044717602590:web:454950ca6b471f77252b0f"
};

const KEY = "reviewnote";
const TYPES = [{k:"plan",name:"추진계획"},{k:"exp",name:"지출결의서"},{k:"bud",name:"예산청구서"},{k:"etc",name:"기타(혁신)"},{k:"etc2",name:"기타(그 외)"},{k:"chg",name:"계획서(붙임)변경"}];
const STATUS = {review:"검토중","return":"반송"};   /* 예전의 "재접수" 상태는 검토중으로 보여 준다 */
const SECS = [{k:"first",name:"검토 사항"}];   /* 예전 "재접수 확인" 칸에 적은 항목도 여기에 함께 보여 준다 */
const DOW = ["일","월","화","수","목","금","토"];
const CHECK = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2.5 7.4 3 3 6-6.6"/></svg>';
const PIN='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="pf" d="M9.6 1.9 14.1 6.4 13 5.1l-3 4.5.2 2.3L4.1 6l2.3.2 4.5-3z"/><path d="M7 9l-4.6 4.6"/></svg>';
function pinBtn(c,id,on,name){return '<button type="button" class="pin" data-act="pin" data-c="'+c+'" data-id="'+id+'" aria-pressed="'+!!on+'" title="'+(on?"고정 풀기":"맨 위에 고정")+'" aria-label="'+esc(name)+(on?" 고정 풀기":" 맨 위에 고정")+'">'+PIN+"</button>"}
/* 고정한 글은 펜으로 그은 것처럼 보인다. 형광펜/빨간펜은 꾸미기에서 기기마다 고른다 */
const PENS={hl:"형광펜",red:"빨간펜"};
function pen(on,h){return on?'<span class="pen">'+h+"</span>":h}
function penOf(){const k=lsGet(KEY+"-pen");return PENS[k]?k:"hl"}
function setPen(k){lsSet(KEY+"-pen",k);document.documentElement.dataset.pen=k}
document.documentElement.dataset.pen=penOf();
/* 건명은 '프로그램_무엇' 꼴이 많다. 앞은 작게, 구분되는 뒤쪽은 굵게 보여 준다. 끝이 날짜뿐이면 그 앞 조각까지 묶는다 */
function splitTitle(t){const s=String(t||"").split("_");if(s.length<2)return ["",t];let i=s.length-1;while(i>1&&!/[가-힣A-Za-z]{2}/.test(s[i]))i--;const a=s.slice(0,i).join("_").trim(),b=s.slice(i).join("_").trim();return a.length>5&&/[가-힣A-Za-z]{2}/.test(b)?[a,b]:["",t]}
function titleHtml(d,m,ts){const s=splitTitle(d.title),t=x=>ts&&ts.length?hl(x,ts):esc(x);return (s[0]?'<span class="tp">'+t(s[0])+"</span>":"")+'<span class="tn">'+pen(d.pin,s[1]?t(s[1]):"제목 없는 서류")+(s[0]&&m?'<small class="tm">'+esc(m)+"</small>":"")+"</span>"}
const FINE=window.matchMedia("(hover:hover) and (pointer:fine)").matches;      /* 마우스·자판을 쓰는 기기 */
const SIMPLE={plan:1,chg:1,exp:1};   /* 추진계획·계획서(붙임)변경·지출결의서: 부서·처리일자·달력 표시만 한 줄로 */
const XICON = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m3 3 8 8M11 3l-8 8"/></svg>';

function pad(n){return n<10?"0"+n:""+n}
function ymd(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function parse(s){const p=s.split("-");return new Date(+p[0],+p[1]-1,+p[2])}
function longDate(s){const d=parse(s);return (d.getMonth()+1)+"월 "+d.getDate()+"일 "+DOW[d.getDay()]+"요일"}
function shortDate(s){if(!s)return "";const d=parse(s);return (d.getMonth()+1)+"."+d.getDate()}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
/* 시각은 이 기기 시계가 아니라 서버 시각에 맞춘다: 서버가 알려 준 시각과의 차이(OFF)를 더해 쓴다 */
let OFF=0;
function clock(){return Date.now()+OFF}
function uid(){return clock().toString(36)+Math.random().toString(36).slice(2,8)}
function $(id){return document.getElementById(id)}
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){}}

/* ---------- 화면 바꾸기 ----------
   setH: 내용이 그대로면 손대지 않는다. 저장이 서버에 닿을 때마다 같은 내용을 다시 그리면 누르던 단추가 바뀌어 클릭이 씹히고 초점도 잃는다.
   바꿀 때는 초점이 있던 단추를 새 내용에서 다시 찾아 준다. 이 칸들에는 innerHTML을 직접 쓰지 않는다 */
function selOf(n){const s=["act","id","k","mk","n","d","c"].filter(x=>n.dataset[x]!=null).map(x=>"[data-"+x+'="'+CSS.escape(n.dataset[x])+'"]').join("");return s?"button"+s:""}
function keepFocus(el,fn){const n=document.activeElement,s=n&&n.tagName==="BUTTON"&&el.contains(n)?selOf(n):"";fn();if(s&&!el.contains(document.activeElement)){const m=el.querySelector(s);if(m)m.focus({preventScroll:true})}}
function setH(el,h){if(el.__h===h)return;keepFocus(el,()=>{el.innerHTML=h});el.__h=h}
/* 누르고 있는 동안(누름~뗌)에는 화면을 바꾸지 않고 미뤄 둔다: 상대가 고친 내용이 들어오거나 칸이 접히면서 누르던 자리가 움직이면 클릭이 씹힌다 */
let press=false,pressT=0;const held=new Map();
function whenUp(key,fn){if(press)held.set(key,fn);else fn()}
function release(){clearTimeout(pressT);if(!press)return;press=false;const l=[...held.values()];held.clear();l.forEach(f=>f())}
let downOn=null;      /* 누르기 시작한 곳: 창 바깥을 눌러 닫을 때 쓴다 */
document.addEventListener("pointerdown",e=>{downOn=e.target;press=true;clearTimeout(pressT);pressT=setTimeout(release,4000)},true);
["pointerup","pointercancel"].forEach(n=>document.addEventListener(n,e=>{clearTimeout(pressT);pressT=setTimeout(release,e.pointerType==="mouse"?20:80)},true));
document.addEventListener("pointermove",e=>{if(press&&e.pointerType==="mouse"&&!e.buttons)release()},{passive:true});

let TODAY = ymd(new Date(clock()));
if(/^\?r=\d+$/.test(location.search))history.replaceState(null,"",location.pathname+location.hash);   /* 새로고침 안내로 다시 연 주소는 원래대로 */
let DEEP=(location.hash.match(/^#doc=([A-Za-z0-9_-]{1,64})$/)||[])[1]||"";
/* ---------- 부서 ----------
   고르거나 적은 이름을 이 목록으로 맞춘다. '교수학습'처럼 줄여 적어도 목록에서 하나로 정해지면 정식 이름으로 본다.
   목록에 없는 이름도 그대로 쓸 수 있다. 부서가 둘이면 쉼표로 나눠 적는다. */
const DEPTS=["교무처","교수학습혁신센터","교육과정혁신센터","원격교육혁신센터","기획처","성과관리센터","AIDX센터","산학협력단","현장실습지원센터","입학학생처","정보전산센터","지역협력센터","평생직업교육원","취창업지원센터","학생상담센터","행정지원처","성인학습지원센터","국제교류원","중앙도서관","지산학협력처","혁신사업단"];
const dkey=s=>String(s||"").normalize("NFKC").replace(/\s+/g,"").toLowerCase();
function deptOne(s){
  const t=String(s||"").trim(),k=dkey(t);if(!k)return "";
  const ex=DEPTS.find(n=>dkey(n)===k);if(ex)return ex;
  const m=k.length>1?DEPTS.filter(n=>dkey(n).startsWith(k)):[];return m.length===1?m[0]:t;
}
function deptList(s){return [...new Set(String(s||"").split(",").map(deptOne).filter(Boolean))]}
function deptFix(s){return deptList(s).join(", ")}
const CHO="ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function choOf(s){return Array.from(s).map(c=>{const n=c.charCodeAt(0)-0xAC00;return n>=0&&n<11172?CHO[Math.floor(n/588)]:c}).join("")}
function deptHits(q){const k=dkey(q);if(!k)return DEPTS;return DEPTS.filter(n=>dkey(n).includes(k)||(/^[ㄱ-ㅎ]+$/.test(q.replace(/\s/g,""))&&choOf(dkey(n)).includes(q.replace(/\s/g,"")))).sort((x,y)=>dkey(y).startsWith(k)-dkey(x).startsWith(k))}
const S = {docs:[],events:[],log:[],talk:[],memos:[],people:{}};
const PROG="prog";   /* 혁신사업단 프로그램 진행 상황 탭 */
const CMT="cmt";     /* 위원회 탭 */
const MEMO="memo";   /* 서류 종류가 아닌 따로 된 탭: 팀이 같이 보는 메모장 */
const ui = {room:"",fMe:false,ckLeft:lsGet(KEY+"-ckleft")==="1",lq:"",nav:[],ord:{open:[],done:[]},tab:"exp",sel:TODAY,month:TODAY.slice(0,7),arch:false,doneEv:false,open:null,isNew:false,confirmDel:false,leaveAsk:false,people:false,feed:false,search:false,talk:false,tq:"",menu:false,stats:false,stType:"all",stDays:0,stOpen:"",trash:false,fSt:"",fDept:"",archM:{},calOpen:lsGet(KEY+"-calopen")==="1",q:"",hinted:false,
  name:lsGet(KEY+"-name")||"",nameSkip:lsGet(KEY+"-name-skip")==="1"};
Object.assign(ui,{cv:lsGet(KEY+"-cv")||"",dv:lsGet(KEY+"-dv")==="week"?"week":"day",view:["table","board"].includes(lsGet(KEY+"-view"))?lsGet(KEY+"-view"):"list",sort:(s=>s.length===2?{k:s[0],d:+s[1]<0?-1:1}:{k:"",d:1})(String(lsGet(KEY+"-sort")||"").split(":")),pick:null,favEd:null,day:false,dayTab:"todo",did:null,didDay:"",didWho:"me",didTx:null,keys:false,hist:null,histAll:false,stTab:"mon",stMon:""});
const tb = lsGet(KEY+"-tab"); if(tb&&(tb===MEMO||tb===PROG||tb===CMT||TYPES.some(t=>t.k===tb)))ui.tab=tb;

/* ---------- 저장소 ---------- */
let db=null, unsub=[], failed=null;
const meta={docs:null,events:null};
const pend={};            /* id -> {coll, patch, timer}: 입력 중인 변경을 잠깐 모았다가 한 번에 저장 */
function refOf(c,id){return doc(db,"rooms",ui.room,c,id)}
function werr(e){ if(e&&e.code==="not-found")return; console.error("[검토노트] 저장 실패",e); failed=e; setSync(); }
/* 저장할 때마다 서버 시각(ut)을 남긴다. 구글 캘린더 연결이 전부가 아니라 '바뀐 것만' 읽게 하려는 것 */
const OFFK=lsGet(KEY+"-offline")==="1";      /* 끊겨도 남기기: 이 기기에서 켰는지 */
let inflight=0;                                /* 서버에 아직 닿지 않은 저장 수 */
function track(p){inflight++;const f=()=>{inflight--};p.then(f,f);return p}
function busy(){return inflight>0||Object.keys(pend).length>0}
function save(c,id,p){track(updateDoc(refOf(c,id),Object.assign({},p,{ut:serverTimestamp()}))).catch(werr)}
const sent={};             /* 열어 둔 서류에 방금 저장한 글. 저장이 닿기 전에 다른 사람이 서류를 지웠을 때 돌려주려고 둔다 */
function flush(id){const p=pend[id];if(!p)return;clearTimeout(p.timer);delete pend[id];if(id===ui.open)sent[id]=Object.assign(sent[id]||{},p.patch);save(p.coll,id,p.patch);setSync()}
function flushAll(){Object.keys(pend).forEach(flush)}
/* 등록한 사람이 아닌 사람이 서류를 바꾸면 '수정'으로 남긴다 */
const NOTBODY=/^(cf|cf\..*|cal|snt|pin|rh|rh\..*|cko|status|rat|done|items|notes|ck\.[^.]+\.o|[in]m\.[^.]+\.(ok|eby|eat|t|n|ck|cn|cm|ct|dk))$/;
function isBody(p){return Object.keys(p).some(k=>!NOTBODY.test(k))}
function mark(c,id,p){
  if(c!=="docs")return p;
  const d=docOf(id);if(!d)return p;
  if(isBody(p)){d.vat=clock();d.vby=ui.name;p=Object.assign({},p,{vat:d.vat,vby:d.vby})}
  if(!ui.name)return p;
  d.lby=ui.name;d.lat=clock();p=Object.assign({},p,{lby:d.lby,lat:d.lat});      /* 마지막으로 바꾼 사람과 때: 목록의 새로 바뀜 점에 쓴다 */
  if(d.by===ui.name)return p;
  d.eby=ui.name;d.eat=d.lat;return Object.assign(p,{eby:d.eby,eat:d.eat});
}
function patchLater(c,id,p){p=mark(c,id,p);const q=pend[id]||(pend[id]={coll:c,patch:{}});Object.assign(q.patch,p);clearTimeout(q.timer);q.timer=setTimeout(()=>flush(id),450);setSync()}
function patch(c,id,p){p=mark(c,id,p);flush(id);save(c,id,p)}
function create(c,obj){const data=Object.assign({},obj,{ut:serverTimestamp()});delete data.id;track(setDoc(refOf(c,obj.id),data)).catch(werr)}
function remove(c,id){const p=pend[id];if(p){clearTimeout(p.timer);delete pend[id]}track(deleteDoc(refOf(c,id))).catch(werr)}
/* 지울 때는 휴지통(trash)에 한 벌 남긴다. 30일 동안 되살릴 수 있다 */
function toss(c,obj){const data=Object.assign({},obj);delete data.id;delete data.ut;
  setDoc(refOf("trash",obj.id),{c:c,data:data,by:ui.name,at:clock(),ut:serverTimestamp()}).catch(werr);remove(c,obj.id)}
function untoss(c,obj){create(c,obj);deleteDoc(refOf("trash",obj.id)).catch(werr)}
/* 아직 저장 중인 변경을 얹는다. "ck.줄.m" 처럼 점이 있는 이름은 그 줄 안에 넣는다 */
/* 되돌리기는 그 칸이 아직 내가 바꾼 값 그대로일 때만 예전 값으로 돌린다. 그사이 다른 사람이 바꾼 칸은 둔다 */
const canon=v=>v&&typeof v==="object"?Array.isArray(v)?v.map(canon):Object.keys(v).sort().reduce((o,k)=>{if(v[k]!=null&&v[k]!==""&&v[k]!==false)o[k]=canon(v[k]);return o},{}):v==null||v===false?"":v;
const alike=(x,y)=>JSON.stringify(canon(x))===JSON.stringify(canon(y));
function backTo(d,was,now){const u={};Object.keys(was).forEach(k=>{if(alike(d[k],now[k]))u[k]=was[k]});return u}
const KEPT="그사이 다른 사람이 바꿔서 그대로 뒀어요";
function overlay(o,p){Object.keys(p).forEach(k=>{const s=k.split(".");if(s.length<3){o[k]=p[k];return}
  o[s[0]]=Object.assign({},o[s[0]],{[s[1]]:Object.assign({},(o[s[0]]||{})[s[1]],{[s[2]]:p[k]})})})}
/* ---------- 검토 사항·메모를 항목별로 저장 ----------
   items/notes 배열을 통째로 쓰면 둘이 동시에 적을 때 한쪽이 지워진다. 그래서 바뀐 항목만 im/nm 지도에 따로 적고(항목 id별, 칸별),
   읽을 때 배열 위에 얹는다. 배열도 같이 써 두어 예전 화면·위젯·캘린더 연결도 그대로 읽는다.
   n:1 새로 적은 항목, del:true 지운 항목, t 적은 시각 */
const MK={items:"im",notes:"nm"};
function mergeArr(o,key){
  const m=o[MK[key]];if(!m||typeof m!=="object")return;
  const l=o[key].filter(i=>i&&!(m[i.id]&&m[i.id].del)).map(i=>m[i.id]?Object.assign({},i,m[i.id]):i),have=new Set(l.map(i=>i.id));
  const add=Object.keys(m).filter(id=>m[id]&&m[id].n&&!m[id].del&&typeof m[id].text==="string"&&!have.has(id)).map(id=>Object.assign({id:id},m[id])).sort((x,y)=>(x.t||0)-(y.t||0));
  o[key]=l.concat(add);
}
/* d의 목록을 next로 바꾸고, 저장할 변경(배열 + 바뀐 항목의 바뀐 칸)을 돌려준다 */
function putArr(d,key,next){
  const old=new Map(d[key].map(i=>[i.id,i])),p={},put=(id,k,v)=>{if(v!==undefined&&/^[\w-]+$/.test(id))p[MK[key]+"."+id+"."+k]=v};
  next=next.map(i=>old.has(i.id)?i:Object.assign({},i,{n:1,t:i.t||clock()}));
  next.forEach(i=>{const o=old.get(i.id);old.delete(i.id);
    if(!o){Object.keys(i).forEach(k=>{if(k!=="id")put(i.id,k,i[k])});put(i.id,"del",false);return}
    Object.keys(i).forEach(k=>{if(k!=="id"&&i[k]!==o[k])put(i.id,k,i[k])});
    Object.keys(o).forEach(k=>{if(!(k in i))put(i.id,k,null)})});
  old.forEach((o,id)=>put(id,"del",true));
  overlay(d,p);d[key]=next;p[key]=next;return p;
}
function shape(c,id,d){
  const base=c==="docs"
    ?{type:"etc",title:"",status:"review",dept:"",program:"",date:"",reason:"",due:"",dueT:"",done:false,cal:false,memo:"",items:[],notes:[],ck:{},ckCat:"",cf:{},snt:null,rh:{},cko:[],rat:0,by:"",eby:"",eat:0,lby:"",lat:0,vat:0,vby:"",ts:0}
    :{date:"",title:"",done:false,by:"",ts:0};
  const o=Object.assign(base,d,{id:id});
  if(c==="docs"){if(!Array.isArray(o.items))o.items=[];if(!Array.isArray(o.notes))o.notes=[];if(!STATUS[o.status])o.status="review";if(!TYPES.some(t=>t.k===o.type))o.type="etc";o.cal=o.cal===true;o.dept=deptFix(o.dept);if(!o.ck||typeof o.ck!=="object")o.ck={};if(!o.cf||typeof o.cf!=="object")o.cf={};if(!o.rh||typeof o.rh!=="object")o.rh={};if(!Array.isArray(o.cko))o.cko=[];if(!CKT[o.ckCat])o.ckCat="";if(o.ckCat)o.ck=ckTop(o.ck);ckSplit(o);ckNeed(o)}
  if(pend[id])overlay(o,pend[id].patch);
  if(c==="docs"){mergeArr(o,"items");mergeArr(o,"notes")}
  return o;
}
function connect(){
  unsub.forEach(f=>f());unsub=[];meta.docs=meta.events=null;failed=null;S.docs=[];S.events=[];S.log=[];S.talk=[];setSync();
  unsub.push(onSnapshot(query(collection(db,"rooms",ui.room,"talk"),orderBy("ts","desc"),limit(100)),snap=>{
    S.talk=snap.docs.map(d=>Object.assign({by:"",dev:"",text:"",ts:0},d.data(),{id:d.id})).reverse();if(ui.talk)renderPanel();
  },err=>{console.error("[검토노트] 대화 불러오기 실패",err)}));
  S.people={};
  unsub.push(onSnapshot(collection(db,"rooms",ui.room,"people"),snap=>{
    const m={};snap.docs.forEach(d=>{const v=d.data();if(v&&v.name)m[v.name]=v.color});S.people=m;renderDock();renderSoon();
  },err=>{console.error("[검토노트] 이름 색 불러오기 실패",err)}));
  if(!seen){seen=clock();lsSet(KEY+"-seen",String(seen))}
  unsub.push(onSnapshot(query(collection(db,"rooms",ui.room,"log"),orderBy("ts","desc"),limit(60)),snap=>{
    S.log=snap.docs.map(d=>Object.assign({kind:"",by:"",dev:"",ref:"",title:"",ts:0},d.data(),{id:d.id}));renderBell();if(ui.feed)renderPanel();
  },err=>{console.error("[검토노트] 알림 불러오기 실패",err)}));
  unsub.push(onSnapshot(collection(db,"rooms",ui.room,"memos"),snap=>{
    S.memos=snap.docs.map(d=>{const o=Object.assign({text:"",by:"",ts:0},d.data(),{id:d.id});if(pend[d.id])Object.assign(o,pend[d.id].patch);return o});
    memosLoaded=true;autoBackup();renderTabs();whenUp("memo",()=>{if(ui.tab===MEMO)renderList();if($("topRes")&&!$("topRes").hidden)renderTopRes()});
  },err=>{console.error("[업무 노트] 메모 불러오기 실패",err)}));
  S.prog=null;progOk=false;pgTried=0;unsub.push(onSnapshot(refOf("meta","progs"),pgSnap,err=>{console.error("[업무 노트] 프로그램 불러오기 실패",err)}));
  S.cmt=null;cmOk=false;unsub.push(onSnapshot(refOf("meta","cmts"),cmSnap,err=>{console.error("[업무 노트] 위원회 불러오기 실패",err)}));
  raw.open=[];raw.done=null;raw.sub=false;raw.fail=false;raw.keep.clear();raw.cnt={};raw.q=[];meta.done=null;
  const bad=err=>{console.error("[검토노트] 연결 실패",err);failed=err;setSync();renderAll(true)};
  unsub.push(onSnapshot(collection(db,"rooms",ui.room,"events"),{includeMetadataChanges:true},snap=>{
    S.events=snap.docs.map(d=>shape("events",d.id,d.data()));const first=!meta.events;meta.events=snap.metadata;failed=null;setSync();if(first)renderAll(true);else renderSoon();autoBackup();
  },bad));
  unsub.push(onSnapshot(query(docsCol(),where("done","==",false)),{includeMetadataChanges:true},snap=>{
    const first=!meta.docs;take("open",snap);meta.docs=snap.metadata;failed=null;setSync();
    if(first)renderAll(true);else renderSoon();autoBackup();
    if(first){strayCheck();tabIntoView();if(DEEP){const id=DEEP,go=()=>{const d=docOf(id);if(d&&!ui.open){ui.tab=d.type;ui.arch=!!d.done;renderTabs();renderList();tabIntoView();openDoc(d.id,false)}};DEEP="";if(docOf(id))go();else needDone(go)}}
  },bad));
}
/* ---------- 진행 중 서류는 바로, 완료 보관은 필요할 때 ----------
   완료한 서류는 계속 쌓이므로 처음에는 진행 중인 것만 읽는다. 완료 보관을 열거나, 찾거나, 새 건명을 적거나(같은 건명 확인), 통계·내보내기처럼
   전부가 필요한 일을 할 때 needDone이 저절로 불러온다. 한 번 부르면 창을 닫을 때까지 실시간으로 맞춘다.
   raw.keep: 두 목록 사이를 옮겨 가는 중인 서류(방금 완료로 표시했거나, 열어 둔 채 상대가 완료한 것)를 잠깐 들고 있는다 */
const raw={open:[],done:null,sub:false,fail:false,keep:new Map(),cnt:{},ver:0,q:[]};
function docsCol(){return collection(db,"rooms",ui.room,"docs")}
function take(k,snap){
  const now=snap.docs.map(d=>({id:d.id,data:d.data()})),ids=new Set(now.map(x=>x.id)),gone=(raw[k]||[]).filter(x=>!ids.has(x.id)),before=(raw[k]||[]).length;
  gone.forEach(x=>{const o=docOf(x.id),moved=o&&!!o.done!==(k==="done");
    if(moved||ui.open===x.id){raw.keep.set(x.id,Object.assign({},x.data,{done:k==="open"}));setTimeout(()=>keepCheck(x.id),1500);if(!moved)needDone()}});
  raw[k]=now;now.forEach(x=>raw.keep.delete(x.id));
  if(k==="open"&&before&&(gone.length||now.length!==before))cntLater();
  setDocs();
}
/* 열어 둔 서류가 지워지면, 저장되지 못한 글을 모아 보여 주고 복사하거나 서류를 되살릴 수 있게 한다 */
function lostDraft(id,data){
  const o=(()=>{const p=pend[id];delete pend[id];const v=shape("docs",id,data);if(p)pend[id]=p;return v})(),l=[],add=(n,t)=>{t=String(t||"").trim();if(t&&!l.some(x=>x[1]===t))l.push([n,t])};
  const own=(n,t,was)=>{if(String(t||"").trim()!==String(was||"").trim())add(n,t)},it=k=>(o.items.find(i=>i.id===k)||{}).text,nt=k=>(o.notes.find(i=>i.id===k)||{}).text;
  if(sheetFor===id)$("sheet").querySelectorAll("textarea,input[type=text]").forEach(n=>{if(n.id==="sendTx")return;if(n.dataset.ckd){const r=(o.ck||{})[n.dataset.ckd]||{};own("서류 날짜"+(r.n?" ("+r.n+")":""),n.value,r[n.dataset.dk||"d"]);return}if(n.dataset.f)own(FNAME[n.dataset.f]||"내용",n.value,o[n.dataset.f]);else if(n.dataset.it)own("검토 사항",n.value,it(n.dataset.it));else if(n.dataset.note)own("메모",n.value,nt(n.dataset.note));else if(n.id==="add-first")add("검토 사항",n.value);else if(n.id==="add-note")add("메모",n.value);else if(n.classList.contains("ckmemo")){const r=(o.ck||{})[n.dataset.ck]||{};own("서류 메모"+(r.n?" ("+r.n+")":""),n.value,r[n.dataset.mk])}else add("서류",n.value)});
  const s=Object.assign({},sent[id],pend[id]&&pend[id].patch);Object.keys(s).forEach(k=>{const m=/^([in])m\.([^.]+)\.text$/.exec(k);if(FNAME[k]&&k!=="date"&&k!=="due"&&k!=="dueT")own(FNAME[k],s[k],o[k]);else if(m)own(m[1]==="i"?"검토 사항":"메모",s[k],m[1]==="i"?it(m[2]):nt(m[2]))});
  delete sent[id];return l;
}
function lostShow(id,data,l){
  const by=(S.log.find(x=>x.kind==="del"&&x.ref===id)||{}).by,nm=data.title||"제목 없는 서류";ui.open=null;sheetFor=null;$("scrim").hidden=true;
  if($("ask").open)$("ask").close();
  $("ask").innerHTML='<h3 id="askT">'+(by?esc(by)+"님이":"다른 사람이")+" 이 서류를 지웠어요</h3><p>"+esc(nm)+"</p>"+(l.length?'<label for="lostTx">저장되지 않은 내용</label><textarea id="lostTx" rows="'+Math.min(8,l.length+2)+'" readonly>'+esc(l.map(x=>x[0]+": "+x[1]).join("\n"))+"</textarea>":"<p>저장하지 못한 내용은 없어요.</p>")+'<div class="ask-b"><button type="button" class="ghost" data-act="lostback" data-id="'+esc(id)+'">서류 되살리기</button>'+(l.length?'<button type="button" class="ghost" data-act="lostcopy">내용 복사</button>':"")+'<button type="button" class="btn" data-act="askno" autofocus>닫기</button></div>';
  $("ask").showModal();
}
function lostBack(id){
  const room=ui.room;Promise.all([getDoc(refOf("trash",id)),getDoc(refOf("docs",id))]).then(([t,d])=>{if(room!==ui.room)return;
    if(!d.exists()){if(!t.exists()||!t.data().data){toast("휴지통에 없어서 되살리지 못했어요.");return}untoss("docs",Object.assign({},t.data().data,{id:id}))}
    toast(d.exists()?"그사이 다른 사람이 이미 되살렸어요.":"서류를 되살렸어요.",null,"",{lab:"서류 열기",fn:()=>openDoc(id,false)});
  }).catch(e=>{console.error(e);toast("되살리지 못했어요. 메뉴의 휴지통에서 다시 해 주세요.")});
}
/* 옮겨 간 것이 아니라 지워진 서류였다면 치운다 */
function keepCheck(id){
  if(!raw.keep.has(id))return;const room=ui.room;
  getDoc(refOf("docs",id)).then(s=>{if(room===ui.room&&raw.keep.has(id)&&!s.exists()){const o=raw.keep.get(id),l=ui.open===id?lostDraft(id,o):null;raw.keep.delete(id);if(pend[id]){clearTimeout(pend[id].timer);delete pend[id]}setDocs();if(l)lostShow(id,o,l);renderSoon()}}).catch(()=>{});
}
function setDocs(){
  const have=new Set(raw.open.map(x=>x.id)),l=raw.open.concat((raw.done||[]).filter(x=>!have.has(x.id)));l.forEach(x=>have.add(x.id));
  raw.keep.forEach((v,id)=>{if(!have.has(id))l.push({id:id,data:v})});S.docs=l.map(x=>shape("docs",x.id,x.data));
}
function needDone(fn){
  if(raw.done){if(fn)fn();return true}
  if(fn)raw.q.push(fn);if(raw.sub||!db||!ui.room)return false;raw.sub=true;raw.fail=false;
  unsub.push(onSnapshot(query(docsCol(),where("done","==",true)),{includeMetadataChanges:true},snap=>{
    const first=!raw.done;take("done",snap);meta.done=snap.metadata;setSync();renderSoon();if(first)raw.q.splice(0).forEach(f=>f());
  },err=>{console.error("[업무 노트] 완료 보관 불러오기 실패",err);raw.sub=false;raw.fail=true;raw.q=[];renderSoon()}));
  return false;
}
/* 안전장치: 서류는 done 칸이 참/거짓일 때만 두 목록(진행 중·완료) 가운데 하나에 잡힌다. 다른 프로그램이 done 없이 넣은 서류는 어디에도 안 보이게 되므로,
   들어올 때 건수를 견줘 보고 모자라면 그런 서류를 찾아 done을 채워 준다(없던 것은 진행 중으로). 평소에는 건수 세 번만 묻고 끝난다 */
function strayCheck(){
  const room=ui.room,n=q=>getCountFromServer(q).then(s=>s.data().count);
  Promise.all([n(docsCol()),n(query(docsCol(),where("done","==",false))),n(query(docsCol(),where("done","==",true)))]).then(c=>{
    if(room!==ui.room||c[0]<=c[1]+c[2])return;
    return getDocs(docsCol()).then(s=>{if(room!==ui.room)return;
      s.docs.forEach(x=>{const v=x.data().done;if(typeof v!=="boolean")track(updateDoc(refOf("docs",x.id),{done:!!v,ut:serverTimestamp()})).catch(werr)})});
  }).catch(()=>{});
}
/* 완료 보관을 아직 안 불러왔을 때 단추에 적을 건수: 서버에 건수만 묻는다 */
let cntT=0;
function cntLater(){clearTimeout(cntT);cntT=setTimeout(()=>{raw.ver++;if(!raw.done)renderSoon()},1500)}
function doneCnt(t){                           /* 다시 묻는 동안에는 먼저 알던 건수를 그대로 보여 준다. -1: 묻지 못함 */
  const c=raw.cnt,e=c[t]||(c[t]={n:0,ver:-1});
  if(e.ver!==raw.ver&&meta.docs&&!raw.done){e.ver=raw.ver;
    getCountFromServer(query(docsCol(),where("type","==",t),where("done","==",true))).then(s=>{const n=s.data().count;if(c===raw.cnt&&n!==e.n){e.n=n;renderSoon()}}).catch(()=>{if(c===raw.cnt&&!e.n){e.n=-1;renderSoon()}})}
  return e.n;
}
/* 알림 기록: 누가 무엇을 했는지 한 줄씩 남긴다. 같은 서류를 이어서 고칠 때는 10분에 한 번만 */
const DEV=lsGet(KEY+"-dev")||(()=>{const v=uid()+uid();lsSet(KEY+"-dev",v);return v})();
let seen=+lsGet(KEY+"-seen")||0;
const lastLog={},MERGE={edit:1,item:1,note:1,prog:1,cmt:1};
/* w=[열쇠, 무엇을(, 예전 값, 새 값)]: 서류의 '바뀐 기록'에 보여 줄 글. 10분 안에 이어서 고친 것은 같은 기록에 모은다 */
function log(kind,o){
  if(!db||!ui.room)return;
  const w=o.w,now=clock(),key=kind+":"+(o.ref||"");let L=lastLog[key];o=Object.assign({},o);delete o.w;
  const put=()=>{if(!w||!w[1])return false;const k=w[0];let t=w[1];if(w.length>2){if(!(k in L.f))L.f[k]=w[2];if(L.f[k]===w[3]){if(!(k in L.w))return false;delete L.w[k];return true}t+=" "+L.f[k]+" → "+w[3]}
    if(L.w[k]===t||!(k in L.w)&&Object.keys(L.w).length>=14)return false;L.w[k]=t;return true};
  if(MERGE[kind]&&L&&now-L.t<600000){if(put()){const m=L,r=refOf("log",L.id);clearTimeout(m.tm);m.tm=setTimeout(()=>updateDoc(r,{w:Object.values(m.w)}).catch(()=>{}),1500)}return}
  L=lastLog[key]={t:now,id:uid(),w:{},f:{},tm:0};const has=put();
  setDoc(refOf("log",L.id),Object.assign({ts:now,kind:kind,by:ui.name,dev:DEV},o,has?{w:Object.values(L.w)}:{})).catch(e=>console.error("[검토노트] 알림 기록 실패",e));
}
/* 새 서류는 닫을 때 '등록'으로 한 번만 알린다 (쓰는 동안의 변경은 알리지 않는다) */
function logDoc(kind,d,extra){
  if(ui.isNew&&ui.open===d.id&&kind!=="new")return;
  log(kind,Object.assign({ref:d.id,title:d.title||"",type:d.type},extra||{}));
}
function logEv(kind,e){log(kind,Object.assign({ref:e.id,title:e.title||"",date:e.date||""},evMulti(e)?{end:e.end}:{}))}
function setSync(){
  const el=$("sync"),m=[meta.docs,meta.events].concat(meta.done?[meta.done]:[]),wait=busy()||m.some(x=>x&&x.hasPendingWrites);let t="실시간 저장됨",cls="";
  if(failed){t="연결 실패";cls="bad"}
  else if(m.some(x=>!x)){t="연결 중…";cls="warn"}
  else if(Object.keys(pend).length||m.some(x=>x.hasPendingWrites)){t="저장 중…";cls="warn"}
  else if(m.some(x=>x.fromCache)){t=navigator.onLine===false?"오프라인":"연결 중…";cls="warn"}
  if(!failed&&navigator.onLine===false){t=wait?"오프라인 · 저장 대기":"오프라인";cls="warn"}
  el.textContent=t;el.title=t==="오프라인 · 저장 대기"?(OFFK?"이 PC에 남겨 두었어요. 인터넷이 다시 연결되면 저절로 올라가요.":"인터넷이 다시 연결되면 저절로 저장돼요. 그때까지 창을 닫지 마세요."):t;el.className="badge"+(cls?" "+cls:"");
  $("failBar").hidden=!failed;
}
function loaded(c){return !!meta[c]}

/* ---------- 사람별 이름 색 (각자 꾸미기에서 고른다) ---------- */
const PCOL={lav:["라벤더","#E1D7FF","#5A3FB0"],sky:["하늘","#D6E8FF","#1F5FB8"],mint:["민트","#CFF1E2","#0F6B4F"],lime:["연두","#E2F2C4","#4A6A0B"],butter:["버터","#FFEDB8","#8A5A00"],peach:["복숭아","#FFDDC9","#A8481A"],rose:["장미","#FFD6E2","#B02A5B"],plum:["자두","#EFC6F2","#7F1D84"],mocha:["모카","#DBC5AD","#5F381B"],gray:["회색","#E3E6EE","#444C63"]};
function pkey(n){return "n"+Array.from(String(n)).map(c=>c.codePointAt(0).toString(16)).join("-")}
function colOf(n){const k=S.people[n];return PCOL[k]?k:""}
function whoStyle(n){const c=PCOL[colOf(n)];return c?' style="background:'+c[1]+";color:"+c[2]+'"':""}
/* 확인자: 이름을 누르면 표시되고 다시 누르면 풀린다. 사람마다 따로 저장한다 — d.cf = {이름:{on, at:누른 때, by:누른 사람}} */
const CFN=["한승연","강지훈","김도영"];
function cfOf(d){const c=d.cf||{};return CFN.filter(n=>c[n]&&c[n].on)}
/* 확인한 뒤에 다른 사람이 내용을 바꿨는지 */
function cfOld(d,n){const c=(d.cf||{})[n];return !!(c&&c.on&&c.at&&d.vat>c.at&&d.vby!==n)}
function cfHtml(d){
  const on=cfOf(d);
  return '<div class="cfm"><div class="lab" id="cfLab" style="margin-bottom:6px">확인자</div><div class="cfs" role="group" aria-labelledby="cfLab">'+CFN.map(n=>{const y=on.includes(n),c=(d.cf||{})[n]||{};
    return '<button type="button" data-act="cf" data-k="'+n+'" aria-pressed="'+y+'"'+(y?whoStyle(n)+(c.at?' title="'+esc(stampText(c.at))+' 표시"':""):' title="누르면 확인자로 표시"')+">"+n+(y&&cfOld(d,n)?"<em>뒤에 바뀜</em>":"")+"</button>"}).join("")+"</div></div>";
}
function cfoHtml(d){
  const old=cfOf(d).filter(n=>cfOld(d,n));return (old.length?'<p class="cfo"><span>'+esc(old.join(", "))+" 확인 뒤에 "+esc(d.vby||"이름 없는 팀원")+"님이 내용을 바꿨어요 ("+stampText(d.vat)+")</span>"+(old.includes(ui.name)?'<button type="button" class="link" data-act="cfre">다시 확인했어요</button>':"")+"</p>":"");
}
function whoChip(n){return '<span class="who"'+whoStyle(n)+">"+esc(n)+"</span>"}
function saveColor(k){
  if(!ui.name||!PCOL[k]||!db||!ui.room)return;
  S.people[ui.name]=k;setDoc(doc(db,"rooms",ui.room,"people",pkey(ui.name)),{name:ui.name,color:k,ts:clock()}).catch(werr);
}
/* 반송한 건의 검토 사항이 모두 끝났으면 '수정 완료'으로 보여 준다 (저장된 상태는 그대로 반송) */
function fixed(d){return d.status==="return"&&d.items.length>0&&d.items.every(i=>i.ok)&&!ckCount(d).re}
function stName(d){return fixed(d)?"수정 완료":STATUS[d.status]}
/* 다 본 사람을 확인자에 자동으로 넣는다: 내가 반송하거나 제출 서류를 모두 살폈을 때. 되돌리기를 누르면 함께 풀린다 */
function autoCf(d,q,on){
  const k=ui.name;if(!CFN.includes(k)||cfOf(d).includes(k)===(on!==false))return "";
  const v={on:on!==false,at:clock(),by:k};d.cf=Object.assign({},d.cf,{[k]:v});Object.keys(v).forEach(f=>{q["cf."+k+"."+f]=v[f]});return k;
}
function cfToast(why,did){toast(why+" 확인자에 "+ui.name+ro2(ui.name)+" 넣었어요.",()=>{const n=docOf(did),u={};if(n&&autoCf(n,u,false)){patch("docs",did,u);renderAll()}})}
function ro2(w){const c=w.charCodeAt(w.length-1)-0xAC00;return c>=0&&c<11172&&c%28?"을":"를"}
/* 진행 중인데 일주일 넘게 아무도 손대지 않은 서류. 처리일이 아직 안 된 것은 세지 않는다 */
function idleDays(d){
  if(d.done||!lastAt(d)||(d.date&&d.date>TODAY))return null;const from=ymd(new Date(lastAt(d))),n=Math.round((parse(TODAY)-parse(from))/864e5);
  return n>=7?{n:n,t:n+"일째 그대로",tip:"마지막으로 손댄 날 "+shortDate(from)}:null;
}
function docOf(id){return S.docs.find(d=>d.id===id)||null}
function mdText(k){return +k.slice(5,7)+"월 "+ +k.slice(8)+"일"}
function stampText(ms){const t=new Date(ms);return (t.getMonth()+1)+"."+t.getDate()+" "+String(t.getHours()).padStart(2,"0")+":"+String(t.getMinutes()).padStart(2,"0")}
/* 내가 마지막으로 연 뒤에 다른 사람이 넣거나 고친 진행 중 서류. 본 때는 이 기기에만 적어 둔다. 처음 쓰는 기기는 그때부터 센다 */
let dSeen=null;
function dSeenOf(){if(!dSeen){try{dSeen=JSON.parse(lsGet(KEY+"-dseen")||"null")}catch(e){}if(!dSeen||!dSeen.b)dSeen={b:clock(),m:{}},lsSet(KEY+"-dseen",JSON.stringify(dSeen));if(!dSeen.m)dSeen.m={}}return dSeen}
const lastBy=d=>(d.lat||0)>=(d.eat||0)&&d.lat?d.lby:d.eby||d.by,lastAt=d=>Math.max(d.lat||0,d.eat||0,d.ts||0);
function docChanged(d){const by=lastBy(d),at=lastAt(d);if(!ui.name||!by||by===ui.name||d.done||d.id===ui.open)return false;const s=dSeenOf();return at>Math.max(s.b,s.m[d.id]||0)}
function seenDoc(id){dSeen=null;const s=dSeenOf(),d=docOf(id);s.m[id]=Math.max(clock(),d?lastAt(d):0);Object.keys(s.m).forEach(k=>{if(s.m[k]<=s.b)delete s.m[k]});lsSet(KEY+"-dseen",JSON.stringify(s))}
function edited(d,withTime){return d.eby&&d.eby!==d.by?d.eby+" 수정"+(withTime&&d.eat?" "+stampText(d.eat):""):""}
function whoLine(d,withTime){return [d.by?d.by+" 등록":"",edited(d,withTime)].filter(Boolean).join(" · ")}
function typeName(k){const t=TYPES.find(t=>t.k===k);return t?t.name:""}
/* 마감: 날짜(due)와 시간(dueT). 달력에는 마감일이 있으면 마감일에, 없으면 처리일자에 보인다 */
function calDate(d){return d.due||d.date}
/* 반송한 지 며칠: 반송을 누른 때(rat)부터 센다. 기록이 없는 예전 서류는 처리일부터 센다. 수정이 끝난 서류에는 보이지 않는다 */
function rtDays(d){
  if(d.status!=="return"||d.done||fixed(d))return null;const from=d.rat?ymd(new Date(d.rat)):d.date;if(!from)return null;
  const n=Math.round((parse(TODAY)-parse(from))/864e5);
  return {n:n,t:n<=0?"오늘 반송":n+"일 지남",tip:d.rat?shortDate(from)+" 반송":"반송한 날 기록이 없어 처리일 "+shortDate(from)+"부터 셌어요"};
}
function dueState(d){
  if(!d.due||d.done)return "";
  if(d.due<TODAY)return "late";
  if(d.due>TODAY)return "";
  if(d.dueT){const n=new Date(clock());if(d.dueT<pad(n.getHours())+":"+pad(n.getMinutes()))return "late"}
  return "soon";
}
function dueText(d){
  if(!d.due)return "";
  const st=dueState(d),t=d.dueT?" "+d.dueT:"";
  return st==="soon"?"오늘 마감"+t:st==="late"?"마감 지남 "+shortDate(d.due)+t:"마감 "+shortDate(d.due)+t;
}
/* 표처럼 보일 때는 칸 제목이 '마감'이라 짧은 글을 쓴다 */
function dueShort(d){const st=dueState(d),t=d.dueT?" "+d.dueT:"";return st==="soon"?"오늘"+t:st==="late"?"지남 "+shortDate(d.due)+t:shortDate(d.due)+t}
function dueChip(d){return d.due?'<span class="due '+dueState(d)+'"><span class="dl">'+esc(dueText(d))+'</span><span class="ds">'+esc(dueShort(d))+"</span></span>":""}
function calHint(d){return d.due?"마감일에 보여요":"처리일에 보여요"}

/* ---------- 공휴일 (대한민국 관공서 공휴일) ----------
   2026·2027년은 우주항공청 월력요항 기준으로 설·추석·부처님오신날·대체공휴일·선거일까지 넣었다.
   그 밖의 해는 날짜가 고정된 공휴일만 표시한다. 새 월력요항이 나오면 HOL에 한 해씩 추가한다. */
const HOL={
  2026:{"01-01":"신정","02-16":"설날 연휴","02-17":"설날","02-18":"설날 연휴","03-01":"삼일절","03-02":"대체공휴일(삼일절)","05-01":"노동절","05-05":"어린이날","05-24":"부처님오신날","05-25":"대체공휴일(부처님오신날)","06-03":"지방선거일","06-06":"현충일","07-17":"제헌절","08-15":"광복절","08-17":"대체공휴일(광복절)","09-24":"추석 연휴","09-25":"추석","09-26":"추석 연휴","10-03":"개천절","10-05":"대체공휴일(개천절)","10-09":"한글날","12-25":"성탄절"},
  2027:{"01-01":"신정","02-06":"설날 연휴","02-07":"설날","02-08":"설날 연휴","02-09":"대체공휴일(설날)","03-01":"삼일절","05-01":"노동절","05-03":"대체공휴일(노동절)","05-05":"어린이날","05-13":"부처님오신날","06-06":"현충일","07-17":"제헌절","07-19":"대체공휴일(제헌절)","08-15":"광복절","08-16":"대체공휴일(광복절)","09-14":"추석 연휴","09-15":"추석","09-16":"추석 연휴","10-03":"개천절","10-04":"대체공휴일(개천절)","10-09":"한글날","10-11":"대체공휴일(한글날)","12-25":"성탄절","12-27":"대체공휴일(성탄절)"}
};
const HOLFIX={"01-01":"신정","03-01":"삼일절","05-05":"어린이날","06-06":"현충일","08-15":"광복절","10-03":"개천절","10-09":"한글날","12-25":"성탄절"};
function holiday(k){
  const y=+k.slice(0,4),md=k.slice(5);
  if(HOL[y])return HOL[y][md]||"";
  return HOLFIX[md]||(y>2027&&(md==="05-01"?"노동절":md==="07-17"?"제헌절":""))||"";
}

/* ---------- 여러 날 일정: 일정 하나에 끝나는 날(end)을 함께 적는다. 하루짜리는 end가 없다 ---------- */
const RNGMAX=92;
const dAdd=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return ymd(d)},dGap=(x,y)=>Math.round((parse(y)-parse(x))/864e5);
function evEnd(e){return /^\d{4}-\d{2}-\d{2}$/.test(e.end||"")&&e.date&&e.end>e.date?e.end:e.date}
const evMulti=e=>evEnd(e)!==e.date,evOn=(e,k)=>!!e.date&&e.date<=k&&k<=evEnd(e);
function evDays(e){const l=[],z=evEnd(e);for(let k=e.date;k<=z&&l.length<400;k=dAdd(k,1))l.push(k);return l}
const evWhen=e=>e.date?shortDate(e.date)+(evMulti(e)?"~"+shortDate(evEnd(e)):""):"";
const rngText=(x,y)=>md2(x)+" ~ "+(x.slice(0,7)===y.slice(0,7)?+y.slice(8)+"일":md2(y));
/* 고른 기간. a=ui.sel일 때만 살아 있어서, 다른 날을 누르면 저절로 풀린다. b가 비어 있으면 끝나는 날을 아직 못 고른 것 */
function rngNow(){if(ui.rng&&ui.rng.a!==ui.sel)ui.rng=null;return ui.rng||null}
function rngPaint(x,y){
  document.querySelectorAll('[data-drop="ev"][data-d]').forEach(n=>{const k=n.dataset.d,on=!!(x&&y&&k>=x&&k<=y);n.classList.toggle("rgs",on);n.classList.toggle("ra",on&&k===x);n.classList.toggle("rb",on&&k===y)});
}
function rngShow(){
  const g=rngNow(),q=g?null:qspan($(ui.big?"bevInput":"evInput").value);rngPaint(g?g.a:q&&q.a,g?g.b:q&&q.b);
  document.querySelectorAll(".rnt").forEach(n=>{const s=q&&n.closest("form").id===(ui.big?"bevForm":"evForm")?rngText(q.a,q.b)+" · "+(dGap(q.a,q.b)+1)+"일 일정으로 적어요":"";if(n.textContent!==s)n.textContent=s;n.hidden=!s});
  [["evForm","evInput"],["bevForm","bevInput"]].forEach(([f,i])=>{
    const n=$(f).querySelector(".rngf"),e=$(f).elements.re;n.hidden=!g;$(f).querySelector('[data-act="rngt"]').setAttribute("aria-expanded",!!g);
    if(g){n.querySelector(".rs").textContent=md2(g.a)+"부터";if(document.activeElement!==e&&(g.b||e.value<=g.a))e.value=g.b;n.querySelector(".rgn").textContent=g.b?dGap(g.a,g.b)+1+"일 동안":"시작한 날 뒤로 "+(RNGMAX-1)+"일 안에서 골라 주세요";n.classList.toggle("bad",!g.b)}else e.value="";
    if(g){$(i).placeholder=(g.b?rngText(g.a,g.b):md2(g.a)+"부터")+" 일정 적기";$(i).setAttribute("aria-label",$(i).placeholder)}else if(i==="bevInput"){$(i).placeholder="이 날 일정 적기";$(i).setAttribute("aria-label",$(i).placeholder)}
  });
}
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
/* 끌어서, 또는 Shift를 누르고 눌러서 고른 기간. 적는 칸으로 바로 간다 */
function rngSet(x,y){
  if(x>y)[x,y]=[y,x];if(x===y){ui.rng=null;ui.evEd=null;ui.sel=x;ui.doneEv=false;renderCal();renderDay();return}
  if(dGap(x,y)>=RNGMAX){y=dAdd(x,RNGMAX-1);toast("한 번에 "+RNGMAX+"일까지 고를 수 있어요.")}
  ui.evEd=null;ui.sel=x;ui.rng={a:x,b:y};ui.doneEv=false;renderCal();renderDay();$(ui.big?"bevInput":"evInput").focus();
}

/* ---------- 달력 ---------- */
/* 휴대폰 너비에서는 고른 날이 든 한 주만 보여 준다. '달력 펼치기'를 누르면 한 달 (기기마다 기억) */
const NARROW=window.matchMedia("(max-width:939px)");
/* 달력 보기: 월별·주별·일별. 고른 적이 없으면 PC는 월별, 휴대폰은 일별(예전에 달력을 펼쳐 두었거나 한 주 보기를 골라 두었으면 그것) */
const CV=["month","week","day"];
function cvNow(){return CV.includes(ui.cv)?ui.cv:NARROW.matches?ui.calOpen?"month":"day":ui.dv==="week"?"week":"month"}
function md2(k){return +k.slice(5,7)+"월 "+ +k.slice(8)+"일"}
function renderCal(){
  const y=+ui.month.slice(0,4),m=+ui.month.slice(5,7);
  const cv=cvNow(),wl=cv==="week"?weekOf(ui.sel):null;
  $("calTitle").textContent=cv==="week"?md2(wl[0])+" ~ "+(wl[0].slice(5,7)===wl[6].slice(5,7)?+wl[6].slice(8)+"일":md2(wl[6])):cv==="day"?longDate(ui.sel):m+"월";$("calYear").textContent=y;const tip={},tp=(k,t)=>{(tip[k]=tip[k]||[]).push(t)};
  const first=new Date(y,m-1,1),start=new Date(y,m-1,1-first.getDay()),marks={};
  const bnd={};
  S.events.filter(e=>!e.done&&e.date).sort(evCmp).forEach(e=>{const m=evMulti(e),z=evEnd(e);evDays(e).forEach(k=>{(marks[k]=marks[k]||{ev:0,docs:[]}).ev++;tp(k,evSplit(e.title).filter(Boolean).join(" ")+(m?" ("+evWhen(e)+")":""));if(m){const v=bnd[k]=bnd[k]||{l:0,r:0};if(k>e.date)v.l=1;if(k<z)v.r=1}})});
  S.docs.forEach(d=>{const cd=calDate(d);if(!d.done&&d.cal&&cd){const k=(marks[cd]=marks[cd]||{ev:0,docs:[]});if(k.docs.indexOf(d.type)<0)k.docs.push(d.type);tp(cd,typeName(d.type)+": "+(splitTitle(d.title)[1]||"제목 없는 서류"))}});
  const last=new Date(y,m,0),weeks=Math.ceil((first.getDay()+last.getDate())/7);let h="";
  const at=s=>{const n=Math.round((parse(s)-start)/864e5);return n>=0&&n<weeks*7?Math.floor(n/7):-1};
  const wkRow=at(ui.sel)>=0?at(ui.sel):at(TODAY)>=0?at(TODAY):0;
  for(let i=0;i<weeks*7;i++){
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i),k=ymd(d),mk=marks[k];let dots="";
    if(mk){if(mk.ev)dots+="<i></i>";mk.docs.slice(0,3).forEach(t=>{dots+='<i class="d '+t+'"></i>'})}
    const hol=holiday(k);
    const cls="day"+(d.getMonth()!==m-1?" out":"")+(hol||d.getDay()===0?" sun":d.getDay()===6?" sat":"")+(hol?" hol":"")+(k===TODAY?" today":"")+(k===ui.sel?" sel":"")+(Math.floor(i/7)!==wkRow?" wk-off":"");
    h+='<button type="button" class="'+cls+'" data-act="pick" data-drop="ev" data-rng data-d="'+k+'" aria-label="'+longDate(k)+(hol?", "+hol:"")+(mk?", 기록 있음":"")+'"'+(hol||tip[k]?' title="'+esc([hol].concat((tip[k]||[]).slice(0,8),(tip[k]||[]).length>8?["외 "+(tip[k].length-8)+"건"]:[]).filter(Boolean).join("\n"))+'"':"")+(k===ui.sel?' aria-current="date"':"")+'>'+(bnd[k]?'<span class="bnd'+(bnd[k].l?" l":"")+(bnd[k].r?" r":"")+'"></span>':"")+'<span class="n">'+d.getDate()+'</span>'+(hol?'<span class="hn">'+esc(hol.replace(/^대체공휴일.*/,"대체공휴일"))+"</span>":"")+'<span class="marks">'+dots+"</span></button>";
  }
  setH($("calGrid"),h);
  {const o=lsGet(KEY+"-calfold")==="open",nE=S.events.filter(e=>!e.done&&evOn(e,TODAY)).length,nD=S.docs.filter(d=>!d.done&&d.cal&&calDate(d)===TODAY).length;$("cal").classList.toggle("fold",!o);$("lpage").classList.toggle("fold",!o);$("calSum").setAttribute("aria-expanded",o);$("calSum").innerHTML="<b>"+longDate(TODAY)+"</b><span>"+([nE?"일정 "+nE:"",nD?"서류 "+nD:""].filter(Boolean).join(" · ")||"일정 없음")+"</span><em>"+(o?"접기":"달력")+"</em>"}
  $("cal").dataset.cv=cv;$("cal").classList.toggle("wk",cv==="day");$("lpage").style.setProperty("--ctb",{month:"var(--t-exp)",week:"var(--stick)",day:"var(--t-bud)"}[cv]);
  $("calTabs").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.k===cv));
  const un={month:"달",week:"주",day:"날"}[cv];$("calPrev").setAttribute("aria-label","이전 "+un);$("calNext").setAttribute("aria-label","다음 "+un);
  $("evInput").placeholder=cv==="week"?shortDate(ui.sel)+" "+DOW[parse(ui.sel).getDay()]+"요일 일정 적기":"이 날 일정 적기";$("evInput").setAttribute("aria-label",$("evInput").placeholder);rngShow();
}
function renderDay(){
  const cv=cvNow(),wkv=cv==="week",wl=wkv?weekOf(ui.sel):null;$("dayList").classList.toggle("wkl",wkv);
  $("dayTitle").textContent=wkv?longDate(wl[0]).replace(/ .요일$/,"")+" ~ "+(wl[0].slice(5,7)===wl[6].slice(5,7)?+wl[6].slice(8)+"일":longDate(wl[6]).replace(/ .요일$/,"")):longDate(ui.sel)+(holiday(ui.sel)?" · "+holiday(ui.sel):"")+(ui.sel===TODAY?" · 오늘":"");
  const evs=S.events.filter(e=>evOn(e,ui.sel)).sort(evCmp),open=evs.filter(e=>!e.done),done=evs.filter(e=>e.done);
  const docs=S.docs.filter(d=>!d.done&&d.cal&&calDate(d)===ui.sel).sort((x,y)=>(x.dueT||"99").localeCompare(y.dueT||"99"));let h="";
  open.forEach(e=>{h+=evRow(e)});
  docs.forEach(d=>{h+='<li><button type="button" class="ev-doc" data-act="open" data-id="'+d.id+'"><span class="sq '+d.type+'"></span><span class="t">'+esc(d.title||"제목 없는 서류")+"<small>"+esc([typeName(d.type),stName(d),d.due?"마감"+(d.dueT?" "+d.dueT:""):"",edited(d)].filter(Boolean).join(" · "))+"</small></span>"+(d.by?whoChip(d.by):"")+"</button></li>"});
  if(!open.length&&!docs.length)h+='<li class="empty">'+(loaded("events")?"적어 둔 일정이 없어요.":"불러오는 중…")+"</li>";
  {const hol=cv==="day"&&holiday(ui.sel);if(hol)h='<li class="calday">'+esc(hol)+"</li>"+h}
  if(done.length){const all=ui.doneEv||cv==="day";
    if(cv!=="day")h+='<li><button type="button" class="link" data-act="toggledone" aria-expanded="'+ui.doneEv+'">완료한 일정 '+done.length+"건 "+(ui.doneEv?"숨기기":"보기")+"</button></li>";
    if(all)done.forEach(e=>{h+='<li class="ev done"><button type="button" class="chk on" data-act="evundo" data-id="'+e.id+'" aria-label="'+esc(e.title)+' 다시 진행 중으로">'+CHECK+'</button><span class="txt">'+esc(e.title)+(evMulti(e)?" ("+evWhen(e)+")":"")+"</span></li>"});
  }
  ui.dayH=h;if(!evBusy())setH($("dayList"),wkv?weekHtml():h);renderBig();if(ui.tab===CMT)whenUp("cmt",()=>{if(ui.tab===CMT)renderCmts()});
}
/* 일정 고치기: 일정 글을 누르면 그 줄이 입력칸으로 바뀐다. 적는 중에는 팀원이 바꿔도 다시 그리지 않는다 */
function evBusy(){const e=document.activeElement;return !!(ui.evEd&&e&&e.closest&&e.closest(".evf")&&e.closest(".evf").dataset.id===ui.evEd.id)}
function evEdHtml(){const v=ui.evEd;return '<li class="ev ed"><form class="evf" data-id="'+esc(v.id)+'" autocomplete="off"><input type="text" name="t" maxlength="80" value="'+esc(v.title)+'" aria-label="일정 내용"><span class="evd"><input type="date" name="d" value="'+esc(v.date)+'" aria-label="날짜" required><i>~</i><input type="date" name="e" value="'+esc(v.end||"")+'" aria-label="끝나는 날 (하루면 비워 두기)" title="끝나는 날. 하루면 비워 두세요"></span><button class="btn" type="submit">저장</button><button type="button" class="ghost" data-act="evcancel">취소</button></form></li>'}
function evFocus(id,sel){const root=ui.big?$("bList"):$("dayList"),n=sel?root.querySelector(".evf "+sel):root.querySelector('[data-act="evedit"][data-id="'+id+'"]');if(n){n.focus();if(sel&&n.type==="text")n.setSelectionRange(n.value.length,n.value.length)}}
function evSave(f){
  const e=S.events.find(v=>v.id===f.dataset.id),t=f.elements.t.value.trim(),k=f.elements.d.value;let z=f.elements.e.value;if(!e){ui.evEd=null;renderDay();return}
  if(!t){f.elements.t.focus();return}if(!/^\d{4}-\d{2}-\d{2}$/.test(k)){f.elements.d.focus();return}
  if(z&&z<k){f.elements.e.focus();toast("끝나는 날이 시작하는 날보다 빨라요.");return}if(z&&dGap(k,z)>=RNGMAX){f.elements.e.focus();toast("한 일정은 "+RNGMAX+"일까지 적을 수 있어요.");return}if(z===k)z="";
  const was={title:e.title,date:e.date},id=e.id,oz=evMulti(e)?e.end:"",at=ui.sel;if(z||oz)was.end=oz;ui.evEd=null;
  if(document.activeElement&&f.contains(document.activeElement))document.activeElement.blur();
  if(t===was.title&&k===was.date&&z===oz){renderDay();evFocus(id);return}
  const put=v=>{const n=S.events.find(x=>x.id===id);if(!n)return;Object.assign(n,v);patch("events",id,v);if(!evOn(n,ui.sel)){ui.sel=evOn(n,at)?at:v.date;ui.month=ui.sel.slice(0,7)}renderCal();renderDay()};
  put(z||oz||e.end?{title:t,date:k,end:z}:{title:t,date:k});logEv("evedit",e);evFocus(id);
  const later=t!==was.title?repLater(e):[];
  toast(k!==was.date||z!==oz?"일정을 "+(z?rngText(k,z):longDate(k))+"로 "+(z!==oz?"바꿨어요.":"옮겼어요."):"일정을 고쳤어요.",()=>put(was),"",later.length?{lab:"뒤 "+later.length+"개도 바꾸기",fn:()=>{later.forEach(x=>{const n=S.events.find(v=>v.id===x.id);if(n){n.title=t;patch("events",n.id,{title:t})}});renderCal();renderDay();toast("반복 일정 "+later.length+"개의 이름도 바꿨어요.")}}:null);
}
/* ---------- 달력 크게 보기: 한 달을 화면 가득 펼쳐 이름까지 보여 준다. 고른 날과 달은 작은 달력과 같이 움직인다 ---------- */
function openBig(){ui.big=true;ui.month=ui.sel.slice(0,7);renderCal();renderDay();const n=$("bGrid").querySelector(".bc.sel .bn");if(n)n.focus()}
function closeBig(){ui.big=false;renderBig();renderCal();const n=document.querySelector('[data-act="bigopen"]');if(n&&n.offsetParent)n.focus()}
function renderBig(){
  const sc=$("bscrim");
  if(!ui.big){if(!sc.hidden){sc.hidden=true;document.documentElement.style.overflow=ui.open||panelOn()?"hidden":""}return}
  sc.hidden=false;document.documentElement.style.overflow="hidden";
  const y=+ui.month.slice(0,4),m=+ui.month.slice(5,7),first=new Date(y,m-1,1),start=new Date(y,m-1,1-first.getDay()),weeks=Math.ceil((first.getDay()+new Date(y,m,0).getDate())/7),by={};
  const put=(k,x)=>{(by[k]=by[k]||[]).push(x)};
  S.events.slice().sort((x,y)=>(x.done?1:0)-(y.done?1:0)||evCmp(x,y)).forEach(e=>{if(e.date&&!evMulti(e))put(e.date,{e:e})});
  const lane={},g0=ymd(start),multi=S.events.filter(evMulti).sort((x,y)=>(x.done?1:0)-(y.done?1:0)||x.date.localeCompare(y.date)||evEnd(y).localeCompare(evEnd(x))||(x.ts||0)-(y.ts||0));
  for(let i=0;i<weeks;i++){const w0=dAdd(g0,i*7),w6=dAdd(w0,6);multi.forEach(e=>{const z=evEnd(e);if(z<w0||e.date>w6)return;const f=e.date>w0?e.date:w0,t=z<w6?z:w6,ks=[];for(let k=f;k<=t;k=dAdd(k,1))ks.push(k);let n=0;while(ks.some(k=>lane[k]&&lane[k][n]))n++;ks.forEach(k=>{(lane[k]=lane[k]||[])[n]={e:e,m:(k===f?" t":"")+(k===e.date?" s":"")+(k===z?" f":"")}})})}
  S.docs.filter(d=>!d.done&&d.cal&&calDate(d)).sort((x,y)=>(x.dueT||"99").localeCompare(y.dueT||"99")).forEach(d=>put(calDate(d),{d:d}));
  $("bTitle").innerHTML=m+"월<small>"+y+"</small>";
  /* 칸 높이에 맞춰 몇 줄까지 보여 줄지 정한다 */
  const g=$("bGrid"),wide=window.innerWidth>=900,ch=wide?(g.clientHeight-weeks+1)/weeks:0,low=window.innerHeight<=760,fitN=wide?Math.max(1,Math.floor((ch-(low?31:39))/(low?21:25))):3;let h="";
  for(let i=0;i<weeks*7;i++){
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i),k=ymd(d),hol=holiday(k),l=Array.from(lane[k]||[],x=>x||null);
    (by[k]||[]).forEach(x=>{const j=l.indexOf(null);if(j>=0)l[j]=x;else l.push(x)});
    const cnt=l.filter(Boolean).length,max=l.length>fitN?Math.max(1,fitN-1):fitN,seen=l.slice(0,max).filter(Boolean).length;
    h+='<div class="bc'+(d.getMonth()!==m-1?" out":"")+(hol||d.getDay()===0?" sun":d.getDay()===6?" sat":"")+(k===TODAY?" today":"")+(k===ui.sel?" sel":"")+'" data-act="bpick" data-drop="ev" data-rng data-d="'+k+'"><div class="bt1"><button type="button" class="bn" data-act="bpick" data-d="'+k+'" aria-label="'+longDate(k)+(hol?", "+hol:"")+(cnt?", "+cnt+"건":"")+'"'+(k===ui.sel?' aria-current="date"':"")+">"+d.getDate()+"</button>"+(hol?'<span class="bhol">'+esc(hol)+"</span>":"")+"</div>"+
      l.slice(0,max).map(x=>!x?'<div class="bi gap"></div>':x.e?'<div class="bi'+(x.m!=null?" mb"+x.m:"")+(x.e.done?" dn":"")+'"'+(x.e.done?"":' data-drag="ev" data-did="'+x.e.id+'"')+whoStyle(x.e.by)+' title="'+esc(x.e.title+(evMulti(x.e)?" · "+evWhen(x.e):"")+(x.e.by?" · "+x.e.by:""))+'">'+(x.m!=null&&!/ t/.test(x.m)?"&nbsp;":esc(evSplit(x.e.title).filter(Boolean).join(" ")))+"</div>":'<button type="button" class="bi dc '+x.d.type+'" data-act="open" data-id="'+x.d.id+'" title="'+esc(typeName(x.d.type)+" · "+x.d.title)+'">'+esc((x.d.dueT?x.d.dueT+" ":"")+(splitTitle(x.d.title)[1]||"제목 없는 서류"))+"</button>").join("")+
      (cnt>seen?'<div class="bmore">+'+(cnt-seen)+"건 더</div>":"")+"</div>";
  }
  const a=document.activeElement,fk=a&&g.contains(a)&&a.dataset.d;g.innerHTML=h;g.style.gridTemplateRows="repeat("+weeks+",minmax(0,1fr))";
  if(fk){const n=g.querySelector('.bn[data-d="'+fk+'"]');if(n)n.focus()}
  $("bDay").textContent=longDate(ui.sel)+(holiday(ui.sel)?" · "+holiday(ui.sel):"")+(ui.sel===TODAY?" · 오늘":"");if(!evBusy())$("bList").innerHTML=ui.dayH||"";rngShow();
}
window.addEventListener("resize",()=>{if(ui.big)renderBig()});
/* ---------- 서류철 ---------- */
function renderTabs(){
  let h="";const memo='<button type="button" role="tab" class="tab mm" data-act="tab" data-k="'+MEMO+'" aria-selected="'+(ui.tab===MEMO)+'">메모'+(S.memos.length?'<span class="c">'+S.memos.length+"</span>":"")+"</button>";
  TYPES.forEach(t=>{if(t.k==="chg")h+=memo;      /* 계획서(붙임)변경은 메모 뒤, 맨 끝에 둔다 */
    const c=S.docs.filter(d=>d.type===t.k&&!d.done).length;
    h+='<button type="button" role="tab" class="tab '+t.k+'" data-act="tab" data-k="'+t.k+'" aria-selected="'+(ui.tab===t.k)+'">'+t.name+(c?'<span class="c">'+c+"</span>":"")+"</button>";
  });
  {const c=pgList().filter(p=>pgSt(p.c)==="ing").length;h+='<button type="button" role="tab" class="tab pgm" data-act="tab" data-k="'+PROG+'" aria-selected="'+(ui.tab===PROG)+'"'+(c?' title="진행 중 '+c+'개"':"")+">"+PNAME+(c?'<span class="c">'+c+"</span>":"")+"</button>"}
  {const c=S.events.filter(e=>e.cm&&isDay(e.date)&&!cmHeld(e)&&cmOf(e.cm)).length;h+='<button type="button" role="tab" class="tab cmt" data-act="tab" data-k="'+CMT+'" aria-selected="'+(ui.tab===CMT)+'"'+(c?' title="앞으로 열 회의 '+c+'번"':"")+">"+CNAME+(c?'<span class="c">'+c+"</span>":"")+"</button>"}
  setH($("tabs"),h);$("paper").className="paper "+(ui.tab===MEMO?"mm":ui.tab===PROG?"pgm":ui.tab)+(ui.tab===TYPES[0].k?" t0":"");
}
/* ---------- 메모 탭: 대화와 별개로 적어 두는 팀 메모 ---------- */
let memosLoaded=false;
function memoBusy(){const e=document.activeElement;return !!(e&&$("rows").contains(e)&&(e.dataset.memo||e.id==="memoAdd"))}
function renderMemos(force){
  const ts=terms(ui.lq),mm=S.memos.filter(m=>{const l=norm(m.text+"\n"+m.by);return ts.every(t=>l.indexOf(t)>=0)});
  $("paperTitle").innerHTML='<span class="tt">메모</span><small>'+(ts.length?mm.length+" / ":"")+S.memos.length+"개</small>";$("newBtn").hidden=$("quickBtn").hidden=true;setH($("arch"),"");
  if(!force&&memoBusy()&&$("memoAdd"))return;   /* 적는 중에는 다시 그리지 않는다 */
  const draft=$("memoAdd")?$("memoAdd").value:"";
  const list=mm.sort((x,y)=>(y.pin?1:0)-(x.pin?1:0)||(x.done?1:0)-(y.done?1:0)||(y.ts||0)-(x.ts||0));   /* 고정 → 진행 중 → 끝낸 것 */
  let h='<li class="mm-add"><form class="addit" id="memoForm" autocomplete="off"><textarea rows="2" id="memoAdd" placeholder="'+(FINE?"메모 적고 Enter (줄 바꿈은 Shift+Enter)":"메모 적기")+'" aria-label="메모 적기" maxlength="2000"></textarea><button class="btn" type="submit">추가</button></form></li>';
  list.forEach(m=>{
    h+='<li class="mm-it'+(m.pin?" pinned":"")+'"><div class="it'+(m.done?" on":"")+'"><button type="button" class="box'+(m.done?" on":"")+'" data-act="memotick" data-id="'+m.id+'" aria-pressed="'+!!m.done+'" aria-label="'+esc(m.text.slice(0,30))+(m.done?" 다시 진행 중으로":" 끝냄으로 표시")+'">'+CHECK+'</button><span class="txw"><textarea class="tx" rows="1" data-memo="'+m.id+'" aria-label="메모 고치기" maxlength="2000">'+esc(m.text)+"</textarea></span>"+pinBtn("memos",m.id,m.pin,m.text.slice(0,30))+
      '<button type="button" class="x" data-act="memorm" data-id="'+m.id+'" aria-label="메모 삭제">'+XICON+"</button></div>"+
      '<div class="mm-by">'+(m.by?whoChip(m.by):"")+'<span class="when">'+(m.ts?stampText(m.ts):"")+"</span>"+(m.eby&&m.eby!==m.by?'<small class="edby">'+esc(m.eby)+" 수정"+(m.eat?" "+stampText(m.eat):"")+"</small>":"")+"</div></li>";
  });
  if(!list.length)h+='<li class="none-yet">'+(ts.length?"'"+esc(ui.lq.trim())+"'에 맞는 메모가 없어요.":memosLoaded?"아직 메모가 없어요. 위 칸에 적으면 팀 모두에게 보여요.":"불러오는 중…")+"</li>";
  $("rows").innerHTML=h;$("rows").__h=null;$("rows").classList.add("memos");
  if(draft)$("memoAdd").value=draft;
  $("rows").querySelectorAll("textarea").forEach(fit);
}
function progress(d){
  if(!d.items.length)return "";
  const ok=d.items.filter(i=>i.ok).length;let t="";
  d.items.forEach(i=>{t+='<i'+(i.ok?' class="on"':"")+"></i>"});
  return '<span class="prog"><span class="ticks" aria-hidden="true">'+t+'</span><span class="pl">수정 </span>'+ok+"/"+d.items.length+"</span>";
}
/* 휴대폰(좁은 화면)에서는 10건씩 나눠 보여 준다. PC는 그대로 스크롤 */
const PER=10;
function pagerHtml(p,n,len){
  const s=Math.max(1,Math.min(p-2,n-4)),b=(k,t,c)=>'<button type="button" data-act="pg" data-n="'+k+'"'+(c||"")+">"+t+"</button>";let h=b(p-1,"이전",' class="nx"'+(p===1?" disabled":""));
  for(let k=s;k<=Math.min(n,s+4);k++)h+=b(k,k,' aria-label="'+k+'페이지"'+(k===p?' aria-current="page"':""));
  return h+b(p+1,"다음",' class="nx"'+(p===n?" disabled":""))+"<p>"+((p-1)*PER+1)+"–"+Math.min(p*PER,len)+" / "+len+"건</p>";
}
function listStart(){const y=$("paper").getBoundingClientRect().top;if($("listHead").classList.contains("stuck")&&!NARROW.matches&&y<0)window.scrollTo(0,window.scrollY+y)}
function renderList(){
  {const q=$("listQ"),n=ui.tab===MEMO?"메모":ui.tab===PROG?"프로그램":ui.tab===CMT?CNAME:typeName(ui.tab);if(q.value!==ui.lq)q.value=ui.lq;q.placeholder=n+"에서 찾기";q.setAttribute("aria-label",n+"에서 찾기");$("listQx").hidden=!ui.lq}
  if(ui.tab===MEMO){$("pager").hidden=true;$("filt").hidden=true;$("rows").classList.remove("nodue","cf");renderMemos();return}
  if(ui.tab===PROG){renderProgs();return}
  if(ui.tab===CMT){renderCmts();return}
  $("rows").classList.remove("memos");$("newBtn").hidden=$("quickBtn").hidden=false;
  const every=S.docs.filter(d=>d.type===ui.tab),act=every.filter(d=>!d.done),dep=d=>deptList(d.dept);
  const depts=[...new Set(every.flatMap(dep))].sort((x,y)=>{const i=DEPTS.indexOf(x),j=DEPTS.indexOf(y);return (i<0?99:i)-(j<0?99:j)||x.localeCompare(y,"ko")});
  if(ui.fDept&&loaded("docs")&&depts.indexOf(ui.fDept)<0)ui.fDept="";
  const inDept=d=>!ui.fDept||dep(d).includes(ui.fDept),sk=d=>fixed(d)?"fixed":d.status,ts=terms(ui.lq),hit=new Map();
  if(ts.length)every.forEach(d=>{const m=docFind(d,ts);if(m)hit.set(d.id,m)});
  const inQ=d=>!ts.length||hit.has(d.id),cnt=k=>act.filter(d=>inDept(d)&&inQ(d)&&(!k||sk(d)===k)).length;
  const me=CFN.includes(ui.name)?ui.name:"",mine=d=>!!me&&cfOf(d).includes(me);if(!me)ui.fMe=false;
  const all=every.filter(d=>inDept(d)&&inQ(d)&&(d.done?!ui.fMe||ts.length:(!ui.fSt||sk(d)===ui.fSt)&&(!ui.fMe||!mine(d)))),on=!!(ui.fSt||ui.fDept||ui.fMe||ts.length);
  let fh="";
  const fv=favHtml(on);
  if(every.length>1||on||favs.length||ui.view!=="list"||ui.pick){
    fh=fv[0]+(ui.view==="board"?"":'<div class="fst" role="group" aria-label="상태로 걸러 보기">'+[["","전체"]].concat(Object.keys(STATUS).map(k=>[k,STATUS[k]]),cnt("fixed")||ui.fSt==="fixed"?[["fixed","수정 완료"]]:[]).map(p=>'<button type="button" data-act="fst" data-k="'+p[0]+'" aria-pressed="'+(ui.fSt===p[0])+'">'+p[1]+" <b>"+cnt(p[0])+"</b></button>").join("")+"</div>")+'<div class="ftl">'+viewHtml()+
      (depts.length>1||ui.fDept?'<select id="fDeptSel" aria-label="부서로 걸러 보기"'+(ui.fDept?' class="on"':"")+'><option value="">모든 부서</option>'+depts.map(n=>'<option value="'+esc(n)+'"'+(n===ui.fDept?" selected":"")+">"+esc(n)+"</option>").join("")+"</select>":"")+
      (me&&act.length?'<button type="button" class="fme" data-act="fme" aria-pressed="'+!!ui.fMe+'" title="이 탭의 진행 중 서류 가운데 확인자에 '+esc(me+ro2(me))+' 안 넣은 것만 봐요">내가 확인 안 한 것 <b>'+act.filter(d=>inDept(d)&&inQ(d)&&!mine(d)).length+"</b></button>":"")+
      '<button type="button" class="fsel" data-act="'+(ui.pick?"pkend":"pkstart")+'" aria-pressed="'+!!ui.pick+'">'+(ui.pick?"고르기 끝":"여러 건 고르기")+"</button>"+
      (ui.fDept||ts.length?'<button type="button" class="link" data-act="fclear">모두 보기</button>':"")+fv[1]+"</div>"+fv[2];
  }
  if($("filt").dataset.h!==fh&&!(document.activeElement&&document.activeElement.id==="favIn"&&ui.favEd!=null)){const q=$("filt").querySelector(".ftl"),sl=q?q.scrollLeft:0;$("filt").innerHTML=fh;$("filt").dataset.h=fh;$("filt").__h=null;const z=sl&&$("filt").querySelector(".ftl");if(z)z.scrollLeft=sl}$("filt").hidden=!fh;
  const open=all.filter(d=>!d.done).sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||(b.date||"").localeCompare(a.date||"")||(b.ts||0)-(a.ts||0));
  const done=all.filter(d=>d.done).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  ui.ord={open:open.map(d=>d.id),done:done.map(d=>d.id)};      /* 서류를 연 채로 앞뒤로 넘길 때 쓰는 순서 */
  $("paperTitle").innerHTML='<span class="tt">'+esc(typeName(ui.tab))+"</span><small><i class=\"pw\">진행 중 </i>"+(on?open.length+" / "+act.length:open.length)+"건</small>";
  const vw=open.length?ui.view:"list",P=ui.pick;if(vw==="table"){const t=tableSort(open),l=t.filter(d=>d.pin).concat(t.filter(d=>!d.pin));open.splice(0,open.length,...l)}else if(vw==="board"){const l=BCOL.flatMap(c=>open.filter(d=>stKey(d)===c[0]));open.splice(0,open.length,...l)}
  ui.ord.open=open.map(d=>d.id);$("rows").dataset.v=vw;
  $("rows").classList.toggle("cf",open.some(d=>cfOf(d).length));   /* 확인자를 표시한 서류가 하나도 없으면 확인 칸을 뺀다 */
  $("rows").classList.toggle("nodue",!open.some(d=>d.due));   /* 마감을 적은 서류가 하나도 없으면 마감 칸을 뺀다 */
  /* 넓은 화면에서는 줄마다 처리일·마감·수정·등록·상태를 칸으로 나눠 표처럼 보여 준다 (서류철 폭 기준, CSS @container) */
  let h=vw==="table"?tableHtml(open,ts,hit):vw==="board"?boardHtml(open,ts,hit):open.length?'<li class="rows-head" aria-hidden="true"><span></span><span class="hg"><span>건명</span><span>처리일</span><span>마감</span><span>'+(ui.tab==="exp"&&open.some(d=>d.ckCat)?"서류 · 수정":"수정")+'</span><span>등록</span><span class="hc">확인</span><span class="hs">상태</span></span><span class="hp"></span></li>':"";
  const nil=c=>'<span class="nil '+c+'">—</span>';
  const np=open.filter(d=>d.pin).length,pages=NARROW.matches&&vw==="list"?Math.ceil(open.length/PER):1;
  if(ui.pgTab!==ui.tab){ui.pgTab=ui.tab;ui.pg=1}
  if(ui.seek){const i=open.findIndex(d=>d.id===ui.seek);if(i>=0){ui.pg=Math.floor(i/PER)+1;ui.seek=""}}
  ui.pg=Math.max(1,Math.min(ui.pg||1,pages||1));const off=pages>1?(ui.pg-1)*PER:0;
  $("pager").hidden=!(pages>1);$("pager").innerHTML=pages>1?pagerHtml(ui.pg,pages,open.length):"";
  (vw!=="list"?[]:pages>1?open.slice(off,off+PER):open).forEach((d,i)=>{const n=off+i,pon=P&&P.has(d.id);
    if(np&&np<open.length&&(i===0||n===np))h+='<li class="grp">'+(n>=np?"그 밖의 서류 <b>"+(open.length-np):"고정 <b>"+np)+"</b></li>";
    const m1=[d.type==="exp"&&splitTitle(d.title)[1]!==d.ckCat?d.ckCat:"",d.dept,SIMPLE[d.type]?"":d.program].filter(Boolean).join(" · "),m2=[d.date?shortDate(d.date)+" 처리":"",whoLine(d),cfOf(d).length?"확인 "+cfOf(d).join(", "):""].filter(Boolean).join(" · "),ed=edited(d),rd=rtDays(d)||idleDays(d);
    h+='<li class="row'+(d.pin?" pinned":"")+(splitTitle(d.title)[0]?" sp":"")+(pon?" on":"")+'">'+(P?pkBtn(d,pon):'<button type="button" class="chk" data-act="done" data-id="'+d.id+'" aria-label="'+esc(d.title||"제목 없는 서류")+' 완료로 표시">'+CHECK+"</button>")+
      '<button type="button" class="row-main" data-act="'+(P?"pk":"open")+'" data-id="'+d.id+'"><span class="r1"><span class="ti'+(d.title?"":" none")+'">'+(docChanged(d)?'<i class="nwd" title="'+esc(lastBy(d)+" 님이 "+stampText(lastAt(d))+"에 바꿨어요. 열어 보면 사라져요.")+'"></i><span class="vhid">새로 바뀜, </span>':"")+titleHtml(d,m1,ts)+hitHtml(d,ts,hit.get(d.id)||[])+'</span><span class="st '+(fixed(d)?"fixed":d.status)+'">'+stName(d)+"</span></span>"+
      (m1||m2?'<span class="meta">'+(m1?'<span class="m1">'+esc(m1)+"</span>":"")+(m2?'<span class="m2">'+esc(m2)+"</span>":"")+"</span>":"")+
      (d.date?'<span class="c-date">'+shortDate(d.date)+"</span>":nil("c-date"))+
      (d.due?dueChip(d):nil("c-due"))+
      (d.items.length||d.ckCat?'<span class="pgs">'+(d.ckCat?'<span class="prog"><span class="pt">서류</span>'+ckMeter(d)+"</span>":"")+(d.items.length?(d.ckCat?progress(d).replace('<span class="prog">','<span class="prog"><span class="pt">수정</span>'):progress(d)):"")+(ckUnsent(d).length?'<span class="late">재검토 '+ckUnsent(d).length+"</span>":"")+"</span>":nil("c-prog"))+
      '<span class="c-who">'+(d.by?whoChip(d.by):'<span class="nil">—</span>')+(ed?"<small>"+esc(ed)+"</small>":"")+"</span>"+
      '<span class="c-cf">'+(cfOf(d).length?'<span class="vhid">확인자 </span>'+cfOf(d).map(n=>'<span class="who"'+whoStyle(n)+">"+n+"</span>").join(""):'<span class="nil">—</span>')+"</span>"+
      (rd?'<small class="rd'+(rd.n>=7&&d.status==="return"?" long":"")+'" title="'+esc(rd.tip)+'">'+rd.t+"</small>":"")+
      "</button>"+pinBtn("docs",d.id,d.pin,d.title||"제목 없는 서류")+"</li>";
  });
  setH($("rows"),h||'<li class="none-yet">'+(loaded("docs")?ts.length?"'"+esc(ui.lq.trim())+"'에 맞는 진행 중 서류가 없어요."+(done.length?" 아래 완료 보관에 "+done.length+"건 있어요.":"")+' <button type="button" class="link" data-act="lqall">모든 탭에서 찾기</button>':ui.fMe&&!ui.fSt&&!ui.fDept?"내가 확인 안 한 서류가 없어요. 다 봤어요.":on?"고른 조건에 맞는 진행 중 서류가 없어요.":"진행 중인 서류가 없어요. 새 서류를 눌러 첫 건을 적어 보세요.":"불러오는 중…")+"</li>");
  let a="";
  /* 찾거나 부서로 거르면 완료 보관도 함께 보므로 불러온다. 그 밖에는 건수만 */
  if((ts.length||ui.fDept||ui.arch)&&!raw.done)needDone();
  const dn=raw.done?done.length:doneCnt(ui.tab),wait=!raw.done&&(ui.arch||ts.length);
  if(dn||done.length||wait||raw.fail){
    a='<button type="button" class="arch-btn" data-act="arch" aria-expanded="'+(ui.arch||!!ts.length)+'"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 3 4 4-4 4"/></svg>완료 보관'+(raw.done?" "+done.length+"건":dn>0||done.length?" "+Math.max(dn,done.length)+"건":"")+"</button>";
    if(wait)a+=raw.fail?'<p class="hint archw">완료 보관을 불러오지 못했어요. <button type="button" class="link" data-act="archre">다시 불러오기</button></p>':'<p class="hint archw">완료 보관을 불러오는 중…</p>';
    else if(ui.arch||ts.length){      /* 찾는 중이면 완료 보관도 펼쳐서 함께 보여 준다 */
      const ms=[];done.forEach(d=>{const k=(d.date||"").slice(0,7);let g=ms.find(x=>x.k===k);if(!g)ms.push(g={k:k,l:[]});g.l.push(d)});
      ms.forEach((g,n)=>{const op=g.k in ui.archM?ui.archM[g.k]:n===0||!!ts.length;     /* 가장 최근 달만 펼쳐 둔다 */
        a+='<button type="button" class="arch-m" data-act="archm" data-k="'+esc(g.k)+'" aria-expanded="'+op+'">'+CHEV+(g.k?+g.k.slice(0,4)+"년 "+ +g.k.slice(5,7)+"월":"처리일 없음")+" <b>"+g.l.length+"건</b></button>";
        if(op)a+="<ul>"+g.l.map(d=>'<li>'+(P?pkBtn(d,P.has(d.id)):'<button type="button" class="chk on" data-act="undone" data-id="'+d.id+'" aria-label="'+esc(d.title)+' 다시 진행 중으로">'+CHECK+'</button>')+'<button type="button" class="t" data-act="'+(P?"pk":"open")+'" data-id="'+d.id+'">'+(ts.length&&d.title?hl(d.title,ts):esc(d.title||"제목 없는 서류"))+hitHtml(d,ts,hit.get(d.id)||[])+"</button>"+(P&&d.pin?'<i class="tpin" title="고정">'+PIN+"</i>":"")+(d.date?'<span class="ad">'+shortDate(d.date)+"</span>":"")+"</li>").join("")+"</ul>"});
    }
  }
  setH($("arch"),a);$("arch").hidden=!a;if(ui.pick)renderPick();
}

/* ---------- 제출 서류 체크리스트 (지출결의서) ----------
   비목을 고르면 아래 목록이 서류에 붙는다. d.ck = {줄id:{n:서류 이름, s:ok|re|no, m:첫 메모, m_xxx:더 단 메모, d:손으로 적는 날짜, d1·d2·d3:발의·납품·검수일(지출결의서와 검수조서), o:순서, own:직접 더한 줄, del:지운 줄}}
   × 는 지우지 않고 해당 없음(취소선)으로 바꾼다. x:true 는 예전에 뺀 줄이라 취소선으로 보여 준다.
   줄마다 따로 저장해서 둘이 동시에 체크해도 서로 지워지지 않는다. 점검사항은 저장하지 않고 이 목록에서 찾아 보여 준다. */
const CKT={
  "특강비":[["기타소득 지급내역서","주민등록번호/통장사본/금액 등 일치 여부 확인"],["신분증","성명 일치 여부 확인"],["통장사본","성명 일치 여부 확인"],["이력서","이력서 내용에 재직중인 회사명 기재"],["재직증명서(건강보험득실확인서 등)","강의일자 기준 6개월 이내(권장)"],["개인정보수집·이용동의서","강의 일자 이전 날짜인지 확인 필요"],["성범죄경력조회동의서","강의 일자 이전 날짜인지 확인 필요"],["성범죄결과통보문","강의 일자 이전 날짜인지 확인 필요"],["강의확인서","강의 날짜/강의실 등 확인"],["강의자료","강의 자료와 강의 주제 일치 여부 확인"],["강의사진","결과보고서와 인원수 확인"],["참석자 서명록","결과보고서와 인원수 확인"],["결과보고서","강의 날짜/참석자 수/금액 등 확인"],["예산청구서","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "강의비":[["기타소득 지급내역서","주민등록번호/통장사본/금액 등 일치 여부 확인"],["신분증","성명 일치 여부 확인"],["통장사본","성명 일치 여부 확인"],["이력서","이력서 내용에 재직중인 회사명 기재"],["재직증명서(건강보험득실확인서 등)","강의일자 기준 6개월 이내(권장)"],["개인정보수집·이용동의서","강의 일자 이전 날짜인지 확인 필요"],["성범죄경력조회동의서","강의 일자 이전 날짜인지 확인 필요"],["성범죄결과통보문","강의 일자 이전 날짜인지 확인 필요"],["강의확인서","강의 날짜/강의실 등 확인"],["강의자료","강의 자료와 강의 주제 일치 여부 확인"],["강의사진","결과보고서와 인원수 확인"],["참석자 서명록","결과보고서와 인원수 확인"],["결과보고서","강의 날짜/참석자 수/금액 등 확인"],["예산청구서","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "식대비":[["영수증","날짜/시간 확인 필수"],["검수조서","장소/날짜/금액/검수일/수량 등 확인"],["결과보고서","날짜/시간 확인 필수"],["참석자 서명록","날짜/시간 확인 필수"],["참석 사진","날짜/시간 확인 필수"],["예산청구서","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "다과비":[["영수증","날짜/시간 확인 필수"],["검수조서","장소/날짜/금액/검수일/수량 등 확인"],["결과보고서","날짜/시간 확인 필수"],["참석자 서명록","날짜/시간 확인 필수"],["참석 사진","날짜/시간 확인 필수"],["예산청구서","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "전문가활용비":[["기타소득 지급내역서","주민등록번호/통장사본/금액 등 일치 여부 확인"],["신분증","성명 일치 여부 확인"],["통장사본","성명 일치 여부 확인"],["이력서","이력서 내용에 재직중인 회사명 기재"],["재직증명서(건강보험득실확인서 등)","자문일자 기준 6개월 이내(권장)"],["개인정보수집·이용동의서","자문 일자 이전 날짜인지 확인 필요"],["성범죄경력조회동의서","자문 일자 이전 날짜인지 확인 필요"],["성범죄결과통보문","자문 일자 이전 날짜인지 확인 필요"],["자문확인서","자문 날짜/강의실 등 확인"],["전문가의견서","서명 필수"],["참석자 서명록","생략 가능"],["결과보고서","생략 가능"],["예산청구서","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "재료비":[["세금계산서/영수증","금액/날짜/업체명/산학협력단 여부 등 확인"],["거래명세서","금액/날짜 등 확인"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["검수조서","장소/날짜/금액/검수일/수량 등 확인"],["청렴서약서","생략 가능"],["견적서","금액/날짜 등 확인"],["비교견적서(1)","금액/날짜 등 확인"],["비교견적서(2)","금액/날짜 등 확인"],["구매계획서","금액/날짜 등 확인"],["예산청구서","금액/날짜 등 확인"],["추진 계획 알림","금액/날짜 등 확인"],["추진 계획 보고","금액/날짜 등 확인"],["추진계획서","금액/날짜 등 확인"]],
  "교통비(용역)":[["전자세금계산서"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["거래명세서"],["견적서"],["버스운전자격증명"],["조회결과통보서"],["운행기록증"],["자동차등록증"],["공제계약확인서"],["차량안전점검표"],["안전운행서약서"],["프로그램 결과보고서"],["활동 사진"],["참석자 서명록"],["예산청구서"],["추진 계획 알림"],["추진 계획 보고"],["추진계획서"]],
  "교통비":[["지급 명단"],["신분증","성명 일치 여부 확인"],["통장사본","성명 일치 여부 확인"],["여비 내역"],["결과보고서"],["참석자 명단"],["예산청구서","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "참가비":[["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["참가내역 산출표"],["참가신청서"],["학과 협조 요청 공문"],["예산청구서"],["추진 계획 알림"],["추진 계획 보고"],["추진계획서"]],
  "외부용역비":[["세금계산서"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["거래명세서"],["검수조서"],["견적서"],["비교견적서(1)"],["비교견적서(2)"],["4대보험 완납 증명서"],["국세 완납 증명서"],["지방세 완납 증명서"],["계약서"],["계약보증서"],["하자보수증권"],["청렴서약서"],["수입인지"],["제안서 등"],["예산청구서"],["추진 계획 알림"],["추진 계획 보고"],["추진계획서"]],
  "시상금지원비":[["기타소득 지급내역서"],["신분증"],["통장사본"],["참석자 명단"],["선발 명단"],["활동 사진"],["평가표(총괄)"],["평가표(개별)"],["예산청구서"],["추진 계획 알림"],["추진 계획 보고"],["추진계획서"]],
  "회의비":[["전자세금계산서/법인카드영수증","날짜/시간 확인 필수"],["회의록","사진 및 서명부 포함"],["참석자 명단"],["검수조서","해당 시에만 · 장소/날짜/금액/검수일/수량 등 확인"],["예산청구서 및 공문","금액/날짜 확인"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]],
  "도서(검사)구입비":[["전자계산서","금액/날짜/업체명/산학협력단 여부 등 확인"],["거래명세서","금액/날짜 등 확인"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["검수조서","장소/날짜/금액/검수일/수량 등 확인"],["견적서","금액/날짜 등 확인"],["비교견적서","금액/날짜 등 확인"],["수령대장","필수"],["청렴서약서","생략 가능"],["예산청구서","금액/날짜 등 확인"],["추진 계획 알림","금액/날짜 등 확인"],["추진 계획 보고","금액/날짜 등 확인"],["추진계획서","금액/날짜 등 확인"]],
  "자격취득응시비":[["전자세금계산서(갈음 서류)","금액/날짜/업체명/산학협력단 여부 등 확인"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["관련 공문"],["신청자 명단"],["예산청구서","금액/날짜 등 확인"],["추진 계획 알림","금액/날짜 등 확인"],["추진 계획 보고","금액/날짜 등 확인"],["추진계획서","금액/날짜 등 확인"]],
  "인쇄비":[["전자세금계산서/카드영수증","금액/날짜/업체명/산학협력단 여부 등 확인"],["거래명세서","금액/날짜 등 확인"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["검수조서","장소/날짜/금액/검수일/수량 등 확인"],["견적서","금액/날짜 등 확인"],["비교견적서","금액/날짜 등 확인"],["결과보고서"],["활동 사진"],["예산청구서","금액/날짜 등 확인"],["추진 계획 알림","금액/날짜 등 확인"],["추진 계획 보고","금액/날짜 등 확인"],["추진계획서","금액/날짜 등 확인"]],
  "기타(운영비)":[["세금계산서","금액/날짜/업체명/산학협력단 여부 등 확인"],["거래명세서","금액/날짜 등 확인"],["견적서","금액/날짜 등 확인"],["사업자등록증","업체명/업태/등록일자(2년 이상) 확인"],["통장사본","업체명/계좌번호/은행명 확인"],["예산청구서 및 공문","금액/날짜 확인"],["검수조서","장소/날짜/금액/검수일/수량 등 확인"],["참석자 명단"],["추진 계획 알림","금액/날짜 확인"],["추진 계획 보고","금액/날짜 확인"],["추진계획서","금액/날짜 확인"]]
};
/* 모든 비목의 맨 위에는 '지출결의서'가 있다. 이미 비목을 고른 서류에도 붙는다 (직접 더해 둔 것이 있으면 그대로 쓴다) */
const CKTOP="지출결의서";
function ckTop(ck){return Object.keys(ck).some(k=>k!=="top"&&ck[k]&&ck[k].n===CKTOP&&!ck[k].del)?ck:Object.assign({},ck,{top:Object.assign({},ck.top,{n:CKTOP,o:-1})})}
/* 예전에 한 줄이던 '견적서/비교견적서'를 읽을 때 두 줄로 나눈다. 날짜·메모·재검토는 견적서에 남기고, 확인·해당 없음은 둘 다에 준다.
   저장은 둘 중 하나를 처음 건드릴 때 한꺼번에 한다(ckPut). 그 전까지 저장소의 내용은 그대로다 */
const CKQ="견적서/비교견적서";
function ckSplit(o){
  const c=o.ck,k=Object.keys(c).find(k=>c[k]&&c[k].n===CKQ&&!c[k].del&&!c[k].own);o.sp="";if(!k)return;
  const x=c[k],s=x.x?"no":x.s;o.sp=k;
  o.ck=Object.assign({},c,{[k]:Object.assign({},x,{n:"견적서"}),[k+"b"]:Object.assign({n:"비교견적서",o:(x.o||0)+.5},s==="ok"||s==="no"?{s:s}:{},c[k+"b"])});
}
/* 도서(검사)구입비에 나중에 더한 필수 서류: 이미 만든 서류에도 비교견적서 아래에 보여 준다 */
const CKBOOK="도서(검사)구입비",CKRCV="수령대장";
function ckNeed(o){
  if(o.ckCat!==CKBOOK)return;const c=o.ck,ks=Object.keys(c).filter(k=>c[k]&&c[k].n&&!c[k].del),q=ks.filter(k=>/견적서$/.test(c[k].n)&&!c[k].own).map(k=>c[k].o||0),at=(q.length?Math.max(...q):5)+.2;
  const mine=ks.filter(k=>k!=="rcv"&&c[k].n.trim()===CKRCV);     /* 직접 추가해 둔 줄이 있으면 새로 만들지 않고 자리만 옮겨 보여 준다 */
  if(mine.length){if(c[mine[0]].own)o.ck=Object.assign({},c,{[mine[0]]:Object.assign({},c[mine[0]],{o:at})});return}
  o.ck=Object.assign({},c,{rcv:Object.assign({},c.rcv,{n:CKRCV,o:at})});
}
const CKS={ok:"확인",re:"재검토",no:"해당 없음"};
const ckOpen=new Set();      /* 지금 적고 있는 메모 칸: "줄id|메모 이름" */
/* 한 서류의 메모들. 예전 메모는 m, 새로 다는 메모는 m_시각 — 메모마다 따로 저장해 둘이 같이 달아도 지워지지 않는다 */
const ckFresh={},ckNewK=id=>ckFresh[id]||(ckFresh[id]="m_"+uid());      /* 재검토를 누르면 저절로 열리는 칸의 메모 이름 */
const ckMemo=k=>k==="m"||k.slice(0,2)==="m_",ckMOrd=(x,y)=>x==="m"?-1:y==="m"?1:x<y?-1:1;
function ckMs(r){return Object.keys(r).filter(k=>ckMemo(k)&&String(r[k]||"").trim()).sort(ckMOrd).map(k=>({k:k,t:String(r[k]).trim()}))}
function ckMText(r){return ckMs(r).map(x=>x.t).join(" / ")}
/* 비목을 바꿀 때 이어 가는 것: 표시, 메모, 날짜 */
function ckKeep(o){const q={};if(o)Object.keys(o).forEach(k=>{if(o[k]&&(ckMemo(k)||/^(s|d|d1|d2|d3)$/.test(k)))q[k]=o[k]});return q}
/* 줄의 자리: 끌어서 옮긴 줄은 p, 아니면 비목에 정해진 순서 o. 옮긴 줄의 p만 저장하므로 둘이 서로 다른 줄을 옮겨도 둘 다 남는다 */
const ckPos=r=>typeof r.p==="number"?r.p:(r.o||0);
function ckRows(d){const c=d.ck||{};return Object.keys(c).filter(k=>c[k]&&c[k].n&&!c[k].del).map(k=>Object.assign({},c[k],{id:k},c[k].x?{s:"no"}:{})).sort((x,y)=>ckPos(x)-ckPos(y)||(x.o||0)-(y.o||0))}
function ckCount(d){const r=ckRows(d).filter(i=>i.s!=="no");return {ok:r.filter(i=>i.s==="ok").length,re:r.filter(i=>i.s==="re").length,all:r.length}}
function ckStd(cat,n){return (CKT[cat]||[]).some(x=>x[0]===String(n).trim())}      /* 그 비목의 기본 목록에 있는 서류인가 */
function ckHint(cat,n){const t=(CKT[cat]||[]).find(x=>x[0]===n);return t&&t[1]||""}
function ckMeter(d){const c=ckCount(d);return '<span class="ckm"><span class="ckbar"><i style="width:'+(c.all?Math.round(c.ok/c.all*100):0)+'%"></i></span><span><b>'+c.ok+"</b>/"+c.all+"</span></span>"}
function ckUnsent(d){return ckRows(d).filter(i=>i.s==="re"&&!d.items.some(t=>t.ck===i.id))}
const ckTouch=new Set();      /* 이 서류를 연 뒤에 내가 만진 줄. 남은 것만 볼 때도 다시 열기 전까지는 그대로 둔다(날짜나 메모를 이어서 적게) */
function ckPut(d,id,p){                        /* 줄 하나의 일부만 저장 */
  if(d.id===ui.open)ckTouch.add(id);
  const q={},k=d.sp;
  if(k&&(id===k||id===k+"b")){const c=d.ck||{};d.sp="";if(c[k]&&c[k].n==="견적서"&&c[k+"b"])[k,k+"b"].forEach(i=>Object.keys(c[i]).forEach(f=>{q["ck."+i+"."+f]=c[i][f]}))}
  d.ck=Object.assign({},d.ck,{[id]:Object.assign({},(d.ck||{})[id],p)});
  Object.keys(p).forEach(k=>{q["ck."+id+"."+k]=p[k]});return q;
}
/* 비목을 바꿔도 이름이 같은 서류의 표시와 메모, 직접 더한 서류는 이어 간다.
   새 비목에 없는 줄은 표시·메모·날짜를 d.cko 에 따로 두었다가, 그 줄이 있는 비목으로 돌아오면 되살린다. 돌려주는 값: 이번에 빠진 줄 이름 */
function ckSetCat(d,cat){
  const old=ckRows(d),t0=old.find(x=>x.id==="top"),ck=ckTop(t0?{top:ckKeep(t0)}:{}),kept=(d.cko||[]).slice();
  const has=n=>Object.keys(ck).some(k=>ck[k].n===n);
  CKT[cat].forEach((t,i)=>{let o=old.find(x=>x.n===t[0]);if(!o||!Object.keys(ckKeep(o)).length){const j=kept.findIndex(x=>x.n===t[0]);if(j>=0)o=kept.splice(j,1)[0]}ck["r"+i]=Object.assign({n:t[0],o:i},ckKeep(o))});
  old.filter(x=>x.own&&!ckStd(cat,x.n)).forEach((x,i)=>{const r=Object.assign({},x,{o:100+i});delete r.id;delete r.p;delete r.x;ck[x.id]=r;if(x.n===CKTOP)delete ck.top});
  const gone=old.filter(x=>!has(x.n)&&Object.keys(ckKeep(x)).length);
  gone.forEach(x=>{const j=kept.findIndex(y=>y.n===x.n),v=Object.assign({n:x.n},ckKeep(x));if(j>=0)kept[j]=v;else kept.push(v)});
  /* 검토 사항에 넣어 둔 줄의 연결도 새 줄로 옮긴다. 줄이 빠지면 이름(cn)을 남겨 두었다가 돌아왔을 때 다시 잇는다 */
  const id=n=>Object.keys(ck).find(k=>ck[k].n===n)||null;
  const items=d.items.map(t=>{const o=t.ck&&old.find(x=>x.id===t.ck),nm=o?o.n:!t.ck&&t.cn;if(!nm)return t;const k=id(nm),n=Object.assign({},t);n.ck=k;if(k)delete n.cn;else n.cn=nm;return n});
  d.sp="";d.ck=ck;d.ckCat=cat;d.cko=kept.slice(-60);patch("docs",d.id,Object.assign({ck:ck,ckCat:cat,cko:d.cko},putArr(d,"items",items)));
  return gone.map(x=>x.n);
}
/* 메모 하나가 검토 사항에서 쓰는 글 */
function ckText(r,t){return r.n+(t?": "+t:" 재검토")}
const ckAuto=(i,r)=>i.text===i.ct||i.text===r.n+" 재검토",flat=s=>String(s||"").replace(/\s+/g,"");
/* 재검토로 표시한 서류는 검토 사항에 저절로 들어간다. 메모마다 한 줄(항목의 cm 이 메모 이름), 메모가 없으면 '서류 재검토' 한 줄.
   재검토 → 줄 추가(이미 있으면 다시 '수정 전'으로) / 확인 → 메모가 있던 줄은 수정 완료로, 없던 줄은 빼기 / 표시 취소·해당 없음 → 빼기. 손으로 고친 줄은 지우지 않는다.
   key 를 주면 그 메모의 줄만 맞춘다 */
function ckLink(d,id,was,key){
  const r=d.ck[id],s=r.s||"",ms=ckMs(r),mine=i=>i.ck===id,its=d.items;let nx=its.slice();
  const slot=i=>i.cm||(ms.some(x=>x.k==="m")?"m":"");
  if(s==="re"){
    let l=ms.length?ms:[{k:"",t:""}];if(was==="re"&&key&&ms.length)l=ms.filter(e=>e.k===key);
    l.forEach(e=>{const t=ckText(r,e.t);let j=nx.findIndex(i=>mine(i)&&slot(i)===e.k);if(j<0)j=nx.findIndex(i=>mine(i)&&(slot(i)===""||(!ms.length&&ckAuto(i,r))));
      if(j>=0){const i=nx[j],p={};if(was!=="re"&&i.ok)p.ok=false;if(ckAuto(i,r)&&i.text!==t){p.text=t;p.ct=t}if((i.cm||"")!==e.k&&!(e.k==="m"&&!i.cm))p.cm=e.k;if(Object.keys(p).length)nx[j]=Object.assign({},i,p);return}
      j=nx.findIndex(i=>!i.ck&&flat(i.text)===flat(t));
      if(j>=0)nx[j]=Object.assign({},nx[j],{ck:id,cm:e.k,ct:nx[j].text,ok:false});else nx.push({id:uid(),sec:"first",text:t,ct:t,by:ui.name,ok:false,ck:id,cm:e.k})});
  }else if(was==="re")nx=s==="ok"?its.filter(i=>!(mine(i)&&i.text===r.n+" 재검토")).map(i=>mine(i)&&!i.ok?Object.assign({},i,{ok:true}):i):its.filter(i=>!(mine(i)&&ckAuto(i,r)));
  const diff=nx.length!==its.length||nx.some((i,k)=>i!==its[k]);
  return diff?putArr(d,"items",nx):{};
}
/* 메모를 지우면 그 메모의 줄도 뺀다(손으로 고친 줄은 둔다). 재검토인데 메모가 하나도 안 남으면 '서류 재검토' 줄로 돌린다 */
function ckUnlink(d,id,key){
  const r=d.ck[id],left=ckMs(r).length,hit=i=>i.ck===id&&(i.cm||"m")===key&&ckAuto(i,r);if(r.s!=="re"||!d.items.some(hit))return {};
  const t=ckText(r,"");return putArr(d,"items",left?d.items.filter(i=>!hit(i)):d.items.map(i=>hit(i)?Object.assign({},i,{text:t,ct:t,cm:""}):i));
}
/* 등록을 누르지 않고 닫아도, 적어 둔 메모를 검토 사항 줄에 맞춰 둔다 */
function ckTidy(d){
  const q={};
  ckRows(d).forEach(r=>{if(r.s!=="re"||!d.items.some(i=>i.ck===r.id))return;
    ckMs(r).forEach(e=>{const it=d.items.find(i=>i.ck===r.id&&(i.cm||"m")===e.k&&i.text!==r.n+" 재검토"),ph=d.items.some(i=>i.ck===r.id&&i.text===r.n+" 재검토");
      if(ckOpen.has(r.id+"|"+e.k)||(it?ckAuto(it,r)&&it.text!==ckText(r,e.t)&&it.text.indexOf(CKQ)!==0:ph))Object.assign(q,ckLink(d,r.id,"re",e.k))})});
  if(Object.keys(q).length)patch("docs",d.id,q);
}
/* 메모 줄들: 적는 중이면 입력칸, 아니면 글(누르면 고치기)과 × */
function ckMemos(r){
  const id=esc(r.id),has=new Map(ckMs(r).map(x=>[x.k,x.t])),op=[...ckOpen].filter(x=>x.indexOf(r.id+"|")===0).map(x=>x.slice(r.id.length+1));
  if(r.s==="re"&&!has.size&&!op.length)op.push(ckNewK(r.id));
  return [...new Set([...has.keys(),...op])].sort(ckMOrd).map(k=>op.includes(k)
    ?'<div class="ckmw" data-key="mw-'+id+"-"+k+'"><input type="text" class="ckmemo" data-ck="'+id+'" data-mk="'+k+'" value="'+esc(r[k]||"")+'" maxlength="200" placeholder="'+(r.s==="re"?"무엇을 다시 봐야 하는지 적기":"메모 적기")+'" aria-label="'+esc(r.n)+' 메모"><button type="button" class="btn" data-act="ckmok" data-id="'+id+'" data-k="'+k+'">등록</button></div>'
    :'<div class="ckml" data-key="ml-'+id+"-"+k+'"><button type="button" class="ckmt" data-act="cke" data-id="'+id+'" data-k="'+k+'" title="눌러서 고치기"><span>'+esc(has.get(k))+'</span></button><button type="button" class="x" data-act="ckmd" data-id="'+id+'" data-k="'+k+'" aria-label="'+esc(has.get(k).slice(0,30))+' 메모 지우기" title="메모 지우기">'+XICON+"</button></div>").join("");
}
const ckIn=(id,k)=>[...$("sheet").querySelectorAll(".ckmemo")].find(n=>n.dataset.ck===id&&(!k||n.dataset.mk===k));
/* 메모 등록: 적은 내용을 확정해 글로 보여 준다. 재검토인 서류는 검토 사항에도 그 메모의 줄이 생긴다 */
function ckMemoOk(id,k){
  const d=docOf(ui.open),n=ckIn(id,k);if(!d||!n||!(d.ck||{})[id])return;
  const v=n.value.trim(),re=d.ck[id].s==="re";if(!v&&re&&!ckMs(d.ck[id]).some(x=>x.k!==k)){n.focus();return}
  if(v||d.ck[id][k]){const q=ckPut(d,id,{[k]:v});if(re)Object.assign(q,v?ckLink(d,id,"re",k):ckUnlink(d,id,k));patch("docs",d.id,q);logDoc(re?"item":"edit",d)}
  else if(re){const q=ckUnlink(d,id,k);if(Object.keys(q).length)patch("docs",d.id,q)}
  ckOpen.delete(id+"|"+k);renderAll();
  toast(!v?"메모를 비웠어요.":re?"메모를 등록하고 검토 사항에도 넣었어요.":"메모를 등록했어요.");
  const b=$("sheet").querySelector('.mb[data-id="'+id+'"]');if(b)b.focus();      /* 바로 엔터를 치면 다음 메모 */
}
function ckAdd(d,v){v=String(v||"").trim();if(!v)return;const o=ckRows(d).reduce((m,r)=>Math.max(m,ckPos(r)),0)+1;patch("docs",d.id,ckPut(d,"u"+uid(),{n:v.slice(0,60),o:o,own:true}));logDoc("edit",d,{w:["u"+v,"서류 추가: "+cut(v,24)]})}
function ckCats(cur){return '<div class="cats" role="group" aria-label="비목 고르기">'+Object.keys(CKT).map(k=>'<button type="button" data-act="ckcat" data-k="'+k+'" aria-pressed="'+(k===cur)+'">'+k+"</button>").join("")+"</div>"}
/* 건명에 적힌 말로 비목을 짐작한다. 비목은 보통 건명 끝에 적으므로 가장 뒤에 나온 말을 따른다 */
const CKW=[["특강비",["특강비","특강료","강사료"]],["강의비",["강의비","강의료"]],["식대비",["식대","식비"]],["다과비",["다과"]],["전문가활용비",["전문가활용","전문가 활용","자문비","자문료","심사비","심사료"]],["재료비",["재료비","재료 구입","재료구입"]],["교통비(용역)",["교통비(용역)","교통비 용역","교통 용역","버스","차량 임차","차량임차"]],["교통비",["교통비","출장여비"]],["참가비",["참가비","등록비"]],["외부용역비",["용역비","용역","설치비"]],["시상금지원비",["시상금","상금"]],["회의비",["회의비"]],["도서(검사)구입비",["도서구입","도서 구입","검사구입","검사 구입","심리검사","모의고사"]],["자격취득응시비",["응시비","응시료"]],["인쇄비",["인쇄비","인쇄물"]],["기타(운영비)",["운영비","홍보비","소모품","우편","임차료"]]];
function ckGuess(t){t=String(t||"").normalize("NFKC");let at=-1,cat="";CKW.forEach(c=>c[1].forEach(w=>{const i=t.lastIndexOf(w);if(i>=0&&i+w.length>at){at=i+w.length;cat=c[0]}}));return cat==="교통비"&&/버스|임차|용역|전세/.test(t)?"교통비(용역)":cat}      /* 버스를 빌린 교통비는 (용역), 개인에게 주는 교통비는 교통비 */
function ckPick(d){const g=ckGuess(d.title);return '<div class="ck pick"><div class="ck-h"><h4>제출 서류</h4><span class="hint">비목을 고르면 확인할 서류가 나와요</span></div>'+
  (g?'<div class="ck-rec"><span>건명을 보면 이 비목 같아요</span><button type="button" class="btn" data-act="ckcat" data-k="'+g+'">'+g+"</button></div>":"")+ckCats("")+"</div>"}
function ckHtml(d){
  if(!d.ckCat)return d.done?"":ckPick(d);
  const n=ckUnsent(d).length,left=ckRows(d).filter(r=>!r.s).length,fin=r=>r.s==="ok"||r.s==="no",rest=ckRows(d).filter(r=>!fin(r)).length,off=r=>ui.ckLeft&&fin(r)&&!ckTouch.has(r.id),hid=ckRows(d).filter(off).length;
  let h='<div class="ck"><div class="ck-h"><h4>제출 서류</h4><span class="cat">'+esc(d.ckCat)+'</span><button type="button" class="link" data-act="ckchg" aria-expanded="'+!!ui.ckChg+'">비목 바꾸기</button><button type="button" class="ghost cka" data-act="ckadd">+ 서류 추가</button>'+(ui.ckLeft||rest<ckRows(d).length?'<button type="button" class="ckl" data-act="ckleft" aria-pressed="'+ui.ckLeft+'">남은 것만 <b>'+rest+"</b></button>":"")+ckMeter(d)+"</div>"+(ui.ckChg?ckCats(d.ckCat):"")+"<ul>";
  const mk=dateMarks(d),inp=(r,k,lab,ph)=>'<input type="text" class="ckd'+(mk[r.id+":"+k]?" "+mk[r.id+":"+k]:"")+'" data-ckd="'+esc(r.id)+'" data-dk="'+k+'" value="'+esc(r[k]||"")+'" maxlength="30" placeholder="'+(ph||"날짜")+'" autocomplete="off" title="'+esc(r[k]||"서류에 적힌 "+lab+" 적기")+'" aria-label="'+esc(r.n)+" "+lab+'">';
  ckRows(d).forEach(r=>{const t=ckHint(d.ckCat,r.n),id=esc(r.id);
    h+='<li data-key="ck-'+id+'" class="'+(r.s||"")+'"'+(off(r)?" hidden":"")+'><button type="button" class="grip" data-id="'+id+'" title="끌어서 순서 바꾸기" aria-label="'+esc(r.n)+' 순서 바꾸기. 끌거나 위아래 화살표 키로 옮겨요">'+GRIPIC+'</button><div class="ck-r'+(has3(r)?" r3":"")+'"><span class="nm">'+esc(r.n)+(r.own&&!ckStd(d.ckCat,r.n)?' <em class="own">추가</em>':"")+(t?"<small>"+esc(t)+"</small>":"")+'</span>'+(has3(r)?'<span class="ckd3">'+D3.map(k=>'<label data-key="'+id+"-"+k[0]+'">'+inp(r,k[0],k[1]+"일",k[1])+'<span aria-hidden="true">'+k[1]+"</span></label>").join("")+"</span>":inp(r,"d","날짜"))+'<span class="s3" role="group" aria-label="'+esc(r.n)+' 상태">'+
      ["ok","re"].map(k=>'<button type="button" class="'+k+'" data-act="cks" data-id="'+id+'" data-k="'+k+'" aria-pressed="'+(r.s===k)+'">'+CKS[k]+"</button>").join("")+
      '</span><button type="button" class="mb'+(ckMs(r).length?" has":"")+'" data-act="ckm" data-id="'+id+'" title="메모 더하기" aria-label="'+esc(r.n)+' 메모 더하기">'+MEMOIC+'</button><button type="button" class="x" data-act="ckx" data-id="'+id+'" aria-pressed="'+(r.s==="no")+'" title="'+(r.s==="no"?"다시 살리기":"해당 없음 (취소선 긋기)")+'" aria-label="'+esc(r.n)+(r.s==="no"?" 다시 살리기":" 취소선 긋기")+'">'+(r.s==="no"?BACKIC:XICON)+"</button></div>"+
      ckMemos(r)+(r.own&&r.s==="no"?'<button type="button" class="link ckdel" data-act="ckdel" data-id="'+id+'">직접 추가한 서류예요. 목록에서 완전히 지우기</button>':"")+"</li>"});
  return h+"</ul>"+(hid?'<p class="hint ckhid">확인한 서류 '+hid+"개는 숨겼어요."+(rest?"":" 남은 서류가 없어요.")+' <button type="button" class="link" data-act="ckleft">모두 보기</button></p>':"")+(left?'<div class="ck-all"><button type="button" class="ghost" data-act="ckall">'+(left===ckRows(d).length?"서류 ":"남은 서류 ")+left+"개 모두 확인</button></div>":"")+'<form class="ck-f" id="ckForm" autocomplete="off"><input type="text" id="ckNew" maxlength="60" placeholder="더 필요한 증빙서류 이름 적기" aria-label="추가할 서류 이름"><button type="submit" class="ghost">추가</button>'+
    (n?'<button type="button" class="ghost send" data-act="cksend">재검토 '+n+"건 검토 사항에 넣기</button>":"")+"</form></div>";
}
const GRIPIC='<svg viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg>';
const BACKIC='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4 3 6.5 5.5 9"/></svg>';
const MEMOIC='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3h11v7.5L10 13.5H2.5zM5 6h6M5 8.8h3.5"/></svg>';

/* ---------- 제출 서류 순서 바꾸기 ----------
   왼쪽 점(손잡이)을 끌거나, 마우스는 서류 이름을 끌어도 된다. 손잡이에 초점이 있으면 위아래 화살표로 한 칸씩.
   이 서류에만 적용되고, 비목을 바꾸면 그 비목의 기본 순서로 돌아간다. 순서만 바꾼 것은 내용 수정이 아니므로 '수정'으로 남기지 않는다(mark를 거치지 않음) */
let ckDrag=null;
function ckMoveTo(d,id,prev,next){             /* prev 바로 뒤, 없으면 next 바로 앞 */
  const all=ckRows(d),me=all.find(r=>r.id===id),l=all.filter(r=>r.id!==id),i=prev?l.findIndex(r=>r.id===prev)+1:Math.max(0,l.findIndex(r=>r.id===next));
  if(!me||all.indexOf(me)===i)return false;
  const x=i>0?ckPos(l[i-1]):null,y=i<l.length?ckPos(l[i]):null;let set=[[id,x===null?y-1:y===null?x+1:(x+y)/2]];
  if(x!==null&&y!==null&&y-x<1e-6){l.splice(i,0,me);set=l.map((r,n)=>[r.id,n])}      /* 사이가 너무 좁으면 전체에 번호를 새로 매긴다 */
  const did=d.id,old=set.map(s=>[s[0],typeof ((d.ck||{})[s[0]]||{}).p==="number"?d.ck[s[0]].p:null]);
  const put=(n,l)=>{const q={};l.forEach(s=>Object.assign(q,ckPut(n,s[0],{p:s[1]})));flush(did);save("docs",did,q);renderAll()};
  put(d,set);toast("'"+me.n+"' 순서를 옮겼어요.",()=>{const n=docOf(did);if(n)put(n,old)});return true;
}
const ckLis=ul=>[...ul.children].filter(n=>!n.hidden),ckLid=n=>n?n.dataset.key.slice(3):"";
function ckLift(k){                            /* 끌기 시작 */
  k.li=[...$("sheet").querySelectorAll(".ck li")].find(n=>ckLid(n)===k.id);if(!k.li){ckDrag=null;return false}
  const ul=k.li.parentElement;let s=ul;while(s&&s!==document.body&&!(/auto|scroll/.test(getComputedStyle(s).overflowY)&&s.scrollHeight>s.clientHeight))s=s.parentElement;
  k.sc=s===document.body?null:s;k.s0=k.sc?k.sc.scrollTop:0;k.rows=ckLis(ul).map(n=>({n:n,t:n.offsetTop,h:n.offsetHeight}));k.i=k.to=k.rows.findIndex(x=>x.n===k.li);k.on=true;
  ul.classList.add("lifting");k.li.classList.add("lift");try{$("sheet").setPointerCapture(k.pid)}catch(e){}
  const step=()=>{if(ckDrag!==k)return;                    /* 위아래 끝에 가까이 가면 저절로 스크롤 */
    if(k.sc){const b=k.sc.getBoundingClientRect(),u=ul.getBoundingClientRect(),ac=$("sheet").querySelector(".acts"),bot=ac&&getComputedStyle(ac).position==="fixed"?Math.min(b.bottom,ac.getBoundingClientRect().top):b.bottom,hd=$("sheet").querySelector(".ck-h").getBoundingClientRect(),top=Math.max(b.top,Math.min(hd.bottom,b.top+110));
      const up=top+36-k.y,dn=k.y-(bot-36),v=up>0&&u.top<top?-Math.min(9,1+up/5):dn>0&&u.bottom>bot?Math.min(9,1+dn/5):0;
      if(v){const p=k.sc.scrollTop;k.sc.scrollTop=p+v;if(k.sc.scrollTop!==p)ckPlace(k)}}
    k.raf=requestAnimationFrame(step)};
  k.raf=requestAnimationFrame(step);return true;
}
function ckPlace(k){                           /* 끄는 줄은 손을 따라가고, 지나친 줄은 자리를 비켜 준다 */
  const me=k.rows[k.i],z=k.rows[k.rows.length-1],dy=Math.max(k.rows[0].t-me.t,Math.min(z.t+z.h-me.t-me.h,k.y-k.y0+(k.sc?k.sc.scrollTop-k.s0:0))),top=me.t+dy,bot=top+me.h;k.to=k.i;
  k.li.style.transform="translateY("+dy+"px)";
  k.rows.forEach((x,j)=>{if(j===k.i)return;const mid=x.t+x.h/2,s=j>k.i&&bot>mid?-me.h:j<k.i&&top<mid?me.h:0;if(s<0)k.to=Math.max(k.to,j);if(s>0)k.to=Math.min(k.to,j);x.n.style.transform=s?"translateY("+s+"px)":""});
}
function ckDrop(ok){
  const k=ckDrag;if(!k)return;ckDrag=null;cancelAnimationFrame(k.raf);if(!k.on)return;
  const stop=e=>{e.stopPropagation();e.preventDefault()};document.addEventListener("click",stop,true);setTimeout(()=>document.removeEventListener("click",stop,true),50);      /* 서류 창 밖에서 손을 떼도 창이 닫히지 않게 */
  const d=docOf(ui.open),l=k.rows.filter((x,j)=>j!==k.i),done=ok&&d&&d.id===k.doc&&k.to!==k.i&&ckMoveTo(d,k.id,ckLid((l[k.to-1]||{}).n),ckLid((l[k.to]||{}).n));
  if(done)return;if(k.dirty){renderAll();return}
  k.rows.forEach(x=>{x.n.style.transform=""});k.li.classList.remove("lift");k.li.parentElement.classList.remove("lifting");
}
document.addEventListener("pointerdown",e=>{
  if(ckDrag||e.button||!e.isPrimary)return;const g=e.target.closest(".ck .grip")||(e.pointerType==="mouse"&&e.target.closest(".ck li .nm"));
  if(g)ckDrag={id:ckLid(g.closest("li")),doc:ui.open,pid:e.pointerId,y0:e.clientY,y:e.clientY,on:false};
});
document.addEventListener("pointermove",e=>{
  const k=ckDrag;if(!k||e.pointerId!==k.pid)return;if(e.pointerType==="mouse"&&!(e.buttons&1)){ckDrop(false);return}
  k.y=e.clientY;if(!k.on&&(Math.abs(k.y-k.y0)<5||!ckLift(k)))return;ckPlace(k);
});
document.addEventListener("pointerup",e=>{if(ckDrag&&e.pointerId===ckDrag.pid)ckDrop(true)});
document.addEventListener("pointercancel",e=>{if(ckDrag&&e.pointerId===ckDrag.pid)ckDrop(false)});
window.addEventListener("keydown",e=>{
  if(ckDrag&&ckDrag.on){if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();ckDrop(false)}return}
  const g=(e.key==="ArrowUp"||e.key==="ArrowDown")&&e.target.closest&&e.target.closest(".ck .grip");if(!g||e.isComposing)return;e.preventDefault();
  const li=g.closest("li"),l=ckLis(li.parentElement),i=l.indexOf(li),to=i+(e.key==="ArrowUp"?-1:1),d=docOf(ui.open);if(!d||to<0||to>=l.length)return;
  const m=l.filter(n=>n!==li),id=ckLid(li);if(ckMoveTo(d,id,ckLid(m[to-1]),ckLid(m[to]))){const n=[...$("sheet").querySelectorAll(".grip")].find(n=>n.dataset.id===id);if(n){n.focus();n.scrollIntoView({block:"nearest"})}}
},true);

/* ---------- 서류 날짜 ----------
   지출결의서와 검수조서는 발의·납품·검수일을 따로 적는다(d1·d2·d3). 작성일은 쓰지 않는다(예전에 적어 둔 값 d는 저장소에만 남아 있고 화면·비교·검색·내보내기에는 나오지 않는다).
   흐름: 추진 계획 보고 → 알림 → 견적 → 계약 → 지출. 같은 날은 괜찮은 것으로 본다.
   bad 확정된 기준을 어긴 것 / tip 상황에 따라 괜찮을 수 있는 것(견적서가 계획보다 빠름, 예산청구서) */
const D3=[["d1","발의"],["d2","납품"],["d3","검수"]];
const has3=r=>/^(지출결의서|검수조서)$/.test(String(r.n).trim());
function ckDate(r){return has3(r)?D3.filter(k=>r[k[0]]).map(k=>k[1]+" "+r[k[0]]).join(" · "):r.d||""}
/* 손으로 적은 날짜를 읽는다: 12/8, 12.8, 2026.12.8, 12월 8일, 12/3~12/5, 1208. 해를 안 적었으면 처리일자에서 45일 뒤까지 중 가장 가까운 지난 날로 본다 */
function dspan(v,base){
  let t=String(v||"").normalize("NFKC").replace(/(^|\D)(20\d\d|2[4-9])?(0[1-9]|1[0-2])([0-3]\d)(?!\d)/g,(m,p,y,mo,d)=>p+(y?y+".":"")+mo+"."+d);
  const b=parse(/^\d{4}-\d\d-\d\d$/.test(base||"")?base:TODAY),lim=ymd(new Date(b.getFullYear(),b.getMonth(),b.getDate()+45)),l=[];
  t.replace(/(?:(20\d\d|2[4-9])\s*[.\/년-]\s*)?(\d{1,2})\s*[.\/월-]\s*(\d{1,2})(?!\d)/g,(m,y,mo,d)=>{
    if(+mo<1||+mo>12||+d<1||+d>31)return m;
    if(y)l.push((y.length===2?"20"+y:y)+"-"+pad(+mo)+"-"+pad(+d));
    else{let k=b.getFullYear()+1,s;do{s=k+"-"+pad(+mo)+"-"+pad(+d);k--}while(s>lim);l.push(s)}
    return m});
  if(!l.length)return null;l.sort();const e=l[l.length-1],f=s=>(s.slice(0,4)===String(b.getFullYear())?"":s.slice(0,4)+"/")+ +s.slice(5,7)+"/"+ +s.slice(8);
  return {s:l[0],e:e,t:f(l[0])+(e===l[0]?"":"~"+f(e))};
}
function josa(n,a,b){const c=String(n).replace(/\([^)]*\)|\s/g,"").slice(-1).charCodeAt(0)-0xAC00;return c>=0&&c<11172&&c%28?a:b}
function dateCheck(d){
  const out=[],rows=ckRows(d).filter(r=>r.s!=="no"),get=(r,k,lab)=>{const s=dspan(r[k],d.date);return s?Object.assign(s,{n:r.n+(lab?" "+lab:""),k:r.id+":"+k}):null};
  const pick=re=>rows.filter(r=>re.test(r.n)&&!has3(r)).map(r=>get(r,"d")).filter(Boolean),one=(n,k,lab)=>{const r=rows.find(r=>String(r.n).trim()===n);return r?get(r,k,lab):null};
  const w=x=>x.n+"("+x.t+")",later=(x,y)=>x.s>y.e,add=(lv,t,...xs)=>out.push({lv:lv,t:t,k:xs.map(x=>x.k),id:t.slice(-3)+xs.map(x=>x.k).join("+")});
  const late=(x,y,lv)=>{if(later(x,y))add(lv||"bad",w(x)+josa(x.n,"이","가")+" "+w(y)+"보다 늦어요",x,y)},early=(x,y,lv)=>{if(later(y,x)){add(lv||"bad",w(x)+josa(x.n,"이","가")+" "+w(y)+"보다 빨라요",x,y);return true}};
  const first=l=>l.slice().sort((x,y)=>x.s<y.s?-1:1)[0];      /* '최초 계획 보고'를 따로 더해 두었으면 가장 빠른 것으로 본다 */
  const rep=first(pick(/계획.*보고/)),not=first(pick(/계획.*알림/)),est=pick(/견적서/),con=pick(/계약서/),del=pick(/거래명세서/),tax=pick(/계산서/),bud=pick(/^예산청구서/);
  const ins=one("검수조서","d2","납품일");
  if(rep&&not&&rep.k!==not.k)early(not,rep);
  [rep,not].forEach((p,i,l)=>{if(p&&!(i&&l[0]&&l[0].k===p.k))con.concat(del).forEach(x=>late(p,x))});
  est.forEach(e=>{con.concat(del).forEach(x=>late(e,x));if(!(rep&&early(e,rep,"tip"))&&not)early(e,not,"tip")});
  const diff=(x,y,yn)=>{if(later(x,y)||later(y,x))add("bad",w(x)+josa(x.n,"과","와")+" "+yn+"("+y.t+")"+josa(yn,"이","가")+" 달라요",x,y)};
  if(ins){del.forEach(x=>diff(ins,x,"거래명세서 발행일"));
    /* 식대비·다과비처럼 거래명세서가 없는 비목은 영수증 날짜와 견준다 */
    if(!rows.some(r=>/거래명세서/.test(r.n)))pick(/^영수증/).forEach(x=>diff(ins,x,"영수증 날짜"))}
  D3.forEach(k=>{const x=one("지출결의서",k[0],k[1]+"일"),y=one("검수조서",k[0],k[1]+"일");if(x&&y)diff(x,y,y.n)});
  con.forEach(c=>del.forEach(x=>late(c,x)));
  tax.forEach(t=>del.forEach(x=>early(t,x)));
  bud.forEach(b=>{if(rep)early(b,rep,"tip");del.forEach(x=>late(b,x,"tip"))});
  return out.sort((x,y)=>(x.lv==="tip")-(y.lv==="tip"));
}
/* 안 맞는 날짜를 검토 사항에 넣기. 넣은 줄은 dk로 이어 두어, 날짜를 고쳤는데도 안 맞으면 같은 줄의 글만 바뀐다(손으로 고친 줄은 그대로) */
function dwText(x){return "날짜 확인: "+x.t.replace(/늦어요$/,"늦음").replace(/빨라요$/,"빠름").replace(/달라요$/,"다름")}
function dwLeft(d){return dateCheck(d).filter(x=>x.lv==="bad"&&!d.items.some(i=>i.text===dwText(x)||(i.dk===x.id&&i.text!==i.ct)))}
function dwSend(d){
  const l=dwLeft(d);if(!l.length)return 0;let nx=d.items;
  l.forEach(x=>{const t=dwText(x),o=nx.find(i=>i.dk===x.id);nx=o?nx.map(i=>i===o?Object.assign({},i,{text:t,ct:t,ok:false}):i):nx.concat([{id:uid(),sec:"first",text:t,ct:t,dk:x.id,by:ui.name,ok:false}])});
  patch("docs",d.id,putArr(d,"items",nx));logDoc("item",d);return l.length;
}
function warnHtml(d){
  const l=dateCheck(d),n=l.filter(x=>x.lv==="bad").length;
  return '<div class="dwarn'+(n?" bad":"")+'" id="ckWarn"'+(l.length?"":" hidden")+">"+(l.length?"<h4>"+(n?"날짜가 안 맞아요 <b>"+n+"</b>":"날짜 참고")+"</h4><ul>"+l.map(x=>'<li class="'+x.lv+'">'+(x.lv==="tip"?"<i>참고</i>":"")+"<span>"+esc(x.t)+(x.lv==="tip"?". 상황에 따라 괜찮을 수 있어요":"")+"</span></li>").join("")+"</ul>"+(n?dwLeft(d).length?'<button type="button" class="ghost" data-act="dwsend">검토 사항에 넣기</button>':'<p class="in">검토 사항에 넣어 두었어요</p>':""):"")+"</div>";
}
function dateMarks(d){const m={};dateCheck(d).forEach(x=>x.k.forEach(k=>{if(m[k]!=="bad")m[k]=x.lv}));return m}
/* 날짜를 적고 칸을 떠나면 다시 그리지 않고 표시만 바꾼다 */
function paintDates(){
  const d=docOf(ui.open),b=$("ckWarn");if(!d||!b)return;b.outerHTML=warnHtml(d);const m=dateMarks(d);
  $("sheet").querySelectorAll(".ckd").forEach(n=>{const k=m[n.dataset.ckd+":"+(n.dataset.dk||"d")];n.classList.toggle("bad",k==="bad");n.classList.toggle("tip",k==="tip")});
}

/* ---------- 부서에 보낼 글 ----------
   아직 고치지 않은 검토 사항만 모아 글로 만들고 복사한다. 노란 메모와 확인한 서류의 메모는 내부용이라 넣지 않는다.
   '반송'을 누르면 저절로 복사하고, 보낼 글을 그 자리에 보여 준다(고친 글은 저장하지 않는다). */
function sendText(d){
  const nm={plan:"추진계획을",exp:"지출결의서를",bud:"예산청구서를"}[d.type]||"서류를",l=d.items.filter(i=>!i.ok&&i.text.trim());if(!l.length)return "";
  return "안녕하세요, 혁신사업단입니다.\n보내 주신 "+nm+" 검토했는데 보완이 필요한 부분이 있어 안내드립니다.\n\n"+(d.title.trim()?"["+d.title.trim()+"]\n":"")+
    l.map((i,n)=>(n+1)+". "+(i.ck&&/ 재검토$/.test(i.text)?i.text.replace(/ 재검토$/,": 다시 확인 부탁드립니다"):i.text.trim()).replace(/\n/g,"\n   ")).join("\n")+
    "\n\n수정하신 뒤 다시 올려 주시면 확인하겠습니다. 번거로우시겠지만 부탁드립니다.";
}
function copyText(t,msg,ok){
  const no=()=>{toast("복사하지 못했어요. 아래 글을 직접 복사해 주세요.");const n=$("sendTx");if(n){n.focus();n.select()}};
  try{navigator.clipboard.writeText(t).then(()=>{toast(msg);if(ok)ok()},no)}catch(e){no()}
}
function makeSend(d,msg){const t=sendText(d);if(!t)return false;ui.send=t;renderSheet();const n=$("sendTx");if(n)n.scrollIntoView({block:"nearest"});copyText(t,msg,()=>sentLog(d.id));return true}
/* 부서에 보낼 글을 언제 누가 복사했는지 남긴다(마지막 것과 몇 번째인지). 반송 중이면 이번 회차에 보낸 항목도 맞춰 둔다 */
function sentLog(id){const d=docOf(id);if(!d)return;d.snt={at:clock(),by:ui.name,n:((d.snt||{}).n||0)+1};const q={snt:d.snt},c=d.status==="return"?rhOf(d).pop():null;
  if(c&&c.at>=(d.rat||0)){const l=rhList(d);d.rh=Object.assign({},d.rh,{[c.k]:Object.assign({},d.rh[c.k],{l:l,s:d.snt.at})});q["rh."+c.k+".l"]=l;q["rh."+c.k+".s"]=d.snt.at}
  patch("docs",id,q);if(ui.open===id)renderSheet()}
/* ---------- 반송 회차 ----------
   반송으로 바꿀 때마다 그때 남아 있던 검토 사항을 d.rh 에 한 벌씩 남긴다: {r때:{at, by, l:[{i:항목, t:글}], s:글을 복사한 때}}. 메모는 내부용이라 넣지 않는다 */
function rhOf(d){const h=d.rh||{};return Object.keys(h).filter(k=>h[k]&&h[k].at).map(k=>Object.assign({},h[k],{k:k})).sort((x,y)=>x.at-y.at)}
function rhList(d){return d.items.filter(i=>!i.ok&&i.text.trim()).map(i=>({i:i.id,t:i.text.trim()}))}
function rhNew(d,q){const k="r"+uid(),v={at:clock(),by:ui.name,l:rhList(d)};d.rh=Object.assign({},d.rh,{[k]:v});q["rh."+k]=v;return k}
function rhHtml(d){
  const l=rhOf(d);if(!l.length)return "";const now=new Map(d.items.map(i=>[i.id,i]));
  return '<div class="rh"><button type="button" class="pdn" data-act="rh" aria-expanded="'+!!ui.rh+'">'+CHEV+"반송 기록 "+l.length+"번</button>"+(ui.rh?'<ol>'+l.map((v,n)=>[v,n]).reverse().map(([v,n])=>"<li><p><b>"+(n+1)+"차</b> "+esc(stampText(v.at)+(v.by?" "+v.by:""))+(v.s?"":"<em>보낼 글은 복사하지 않음</em>")+"</p>"+(Array.isArray(v.l)&&v.l.length?"<ul>"+v.l.map(x=>{const i=now.get(x.i);return "<li"+(i&&i.ok?' class="ok"':"")+">"+esc(x.t)+(!i?"<em>목록에서 지움</em>":i.ok?"<em>수정 확인</em>":"")+"</li>"}).join("")+"</ul>":'<p class="hint">그때 적힌 검토 사항이 없었어요.</p>')+"</li>").join("")+"</ol>":"")+"</div>";
}
function sentHtml(d){const s=d.snt;return s&&s.at?'<p class="hint snt">보낼 글 복사: '+esc(stampText(s.at)+(s.by?" "+s.by:"")+(s.n>1?" ("+s.n+"번째)":""))+"</p>":""}
function sendHtml(){return ui.send?'<div class="sendbox"><div class="sh"><b>부서에 보낼 글</b><span>고친 뒤 다시 복사할 수 있어요</span></div><textarea id="sendTx" rows="4" aria-label="부서에 보낼 글">'+esc(ui.send)+'</textarea><div class="sa"><button type="button" class="btn" data-act="sendcopy">다시 복사</button><button type="button" class="ghost" data-act="sendclose">닫기</button></div></div>':""}

/* ---------- 부서 고르기: 칸을 누르면 전체가, 적으면 맞는 부서만 뜬다 ---------- */
function deptParts(){const v=$("fDept").value,i=v.lastIndexOf(",");return {head:i<0?"":v.slice(0,i),last:v.slice(i+1).trim()}}
/* 같은 프로그램의 지난 서류에 적은 부서를 먼저 권한다 */
function deptRec(d){
  if(!d)return "";const p=splitTitle(d.title)[0]?progKey(d):"";if(p.length<6)return "";
  const o=S.docs.filter(x=>x.id!==d.id&&x.dept&&progKey(x)===p).sort((x,y)=>(y.date||"").localeCompare(x.date||"")||(y.ts||0)-(x.ts||0))[0];return o?o.dept:"";
}
/* 새 서류를 자판만으로: 부서에서 엔터를 치면 비목 추천(없으면 비목 목록), 지출결의서가 아니면 검토 사항으로 */
function nextField(){const d=docOf(ui.open),n=d&&d.type==="exp"&&!d.ckCat?$("sheet").querySelector(".ck-rec .btn")||$("sheet").querySelector(".cats button"):$("sheet").querySelector(".ckd")||$("add-first");if(n)n.focus()}
function showDepts(){
  const p=$("dpick"),t=deptParts(),sel=$("fDept").value.split(",").map(x=>x.trim()),q=DEPTS.includes(t.last)?"":t.last,rec=$("fDept").value.trim()?"":deptRec(docOf(ui.open)),l=deptHits(q).filter(n=>n!==rec);
  p.innerHTML=(rec?'<button type="button" tabindex="-1" class="first" data-act="deptrec" data-k="'+esc(rec)+'">'+esc(rec)+"<small>지난번</small></button>":"")+l.map((n,i)=>'<button type="button" tabindex="-1" data-act="dept" data-k="'+n+'" aria-pressed="'+sel.includes(n)+'"'+(q&&!i?' class="first"':"")+">"+(q?hl(n,[norm(q)]):n)+"</button>").join("")||'<p class="hint">목록에 없는 부서예요. 적은 그대로 저장돼요.</p>';
  p.hidden=false;$("fDept").setAttribute("aria-expanded","true");
}
function hideDepts(){if($("dpick")){$("dpick").hidden=true;$("fDept").setAttribute("aria-expanded","false")}}
function setDept(v){const f=$("fDept");if(f.value!==v){f.value=v;f.dispatchEvent(new Event("input",{bubbles:true}))}}
function pickDept(n){const t=deptParts(),keep=deptList(t.head).filter(x=>x!==n);setDept((t.last===n?keep:keep.concat([n])).join(", "));hideDepts()}


/* ---------- 서류 상세 ---------- */
function typingInSheet(){const a=document.activeElement;return !!(a&&$("sheet").contains(a)&&(a.tagName==="INPUT"||a.tagName==="TEXTAREA"))}
/* 입력 중인 칸은 건드리지 않고(한글 조합이 끊기지 않게) 나머지만 새 내용으로 바꾼다 */
const DRAFT={"add-first":1,"add-note":1,ckNew:1,sendTx:1};
function nodeKey(n){if(n.nodeType!==1)return "#"+n.nodeType;if(n.dataset.key)return n.dataset.key;if(n.id)return n.id;const c=n.querySelector("[id]");return c?c.id:n.nodeName+"."+n.classList[0]}
function sameNode(o,n){
  if(o.nodeType===1&&o.id==="dpick")return true;
  if(!o.isEqualNode(n))return false;if(o.nodeType!==1)return true;
  const q="input,textarea",a=[o].concat([...o.querySelectorAll(q)]),b=[n].concat([...n.querySelectorAll(q)]);
  return a.every((x,i)=>!("value" in x)||DRAFT[x.id]||x.value===b[i].value);
}
function putSide(par,olds,news,ref){news.forEach((n,i)=>{const o=olds[i];if(!o)par.insertBefore(n,ref);else if(!sameNode(o,n))o.replaceWith(n)});olds.slice(news.length).forEach(o=>o.remove())}
function morph(a,b,act){
  if(a.className!==b.className)a.className=b.className;
  const kids=[...a.childNodes],news=[...b.childNodes],i=kids.findIndex(n=>n===act||n.contains(act)),k=nodeKey(kids[i]),j=news.findIndex(n=>nodeKey(n)===k);
  if(j<0)return;                       /* 지금 고치는 줄을 상대가 지운 경우: 다 적을 때까지 그대로 둔다 */
  const box=news[j];putSide(a,kids.slice(0,i),news.slice(0,j),kids[i]);putSide(a,kids.slice(i+1),news.slice(j+1),null);
  if(kids[i]!==act)morph(kids[i],box,act);
}
let sheetH="";
/* 아래로 내리면 건명이 안 보이므로 윗줄에 짧게 보여 준다. 구분되는 뒤쪽을 앞에 */
function bandTitle(d){const s=splitTitle(d.title);return "<b>"+esc(s[1]||"제목 없는 서류")+"</b>"+(s[0]?" "+esc(s[0]):"")}
function bandMark(){
  const b=$("sheet").querySelector(".band"),t=$("fTitle");if(b&&t){const down=t.getBoundingClientRect().bottom<b.getBoundingClientRect().bottom+4;
    /* 머리 높이를 그대로 붙들어 둔다. 바뀌면 누르려던 칸이 손가락 아래에서 밀린다 */
    if(down!==b.classList.contains("down")){b.style.minHeight=down?b.offsetHeight+"px":"";b.classList.toggle("down",down)}}
  /* 두 칸으로 나뉜 넓은 창: 왼쪽 칸 높이를 남은 자리에 맞춰 저장·반송 단추가 늘 창 안에 있게 한다 */
  const l=$("sheet").querySelector(".tb"),s=$("sheet").querySelector(".sheet-body");if(!l||!s)return;
  l.style.maxHeight=$("sheet").classList.contains("wide")&&innerWidth>=1000?Math.max(150,Math.floor(s.getBoundingClientRect().bottom-l.getBoundingClientRect().top-12))+"px":"";
}
document.addEventListener("scroll",e=>{if(e.target.classList&&e.target.classList.contains("sheet-body")&&$("sheet").contains(e.target))bandMark()},{capture:true,passive:true});
function renderSheet(remote){
  if(ckDrag&&ckDrag.on){ckDrag.dirty=true;return}      /* 순서를 끌어 옮기는 중에는 손을 뗀 뒤에 다시 그린다 */
  const d=docOf(ui.open);
  if(!d){if(ui.open&&!loaded("docs"))return;ui.open=null;sheetFor=null;$("scrim").hidden=true;document.documentElement.style.overflow=panelOn()||ui.big?"hidden":"";return}
  const same=sheetFor===d.id,keep={},body0=$("sheet").querySelector(".sheet-body"),top0=same&&body0?body0.scrollTop:0,tb0=same&&$("sheet").querySelector(".tb"),topB=tb0?tb0.scrollTop:0;
  if(same)ADDS.forEach(k=>{const n=$("add-"+k);if(n)keep[k]=n.value});
  sheetFor=d.id;
  /* 간단 양식은 프로그램 칸을 숨긴다(적어 둔 값은 지우지 않음). 마감 칸은 아무도 쓰지 않아 뺐다. 예전에 적어 둔 건에만 보여 줘서 고치거나 지울 수 있게 한다 */
  const sim=!!SIMPLE[d.type],one=sim&&!d.due&&!d.dueT;
  let h='<div class="band '+d.type+'"><span class="bt"><select id="fType" aria-label="서류 종류 바꾸기" title="다른 탭으로 옮기기">'+TYPES.map(t=>'<option value="'+t.k+'"'+(t.k===d.type?" selected":"")+">"+t.name+"</option>").join("")+'</select><span id="sheetType">'+esc([d.done?"완료 보관":"",whoLine(d,true)].filter(Boolean).join(" · "))+'</span><span class="btt" id="bandTt">'+bandTitle(d)+'</span></span>'+navHtml()+'<button type="button" data-act="close" aria-label="닫기">'+XICON+"</button></div>"+
  '<div class="sheet-body">'+
  '<textarea class="f-title" id="fTitle" data-f="title" rows="1" placeholder="건명 (문서 번호가 있으면 앞에)" aria-label="건명" maxlength="120">'+esc(d.title)+'</textarea>'+
  (sim&&d.program?'<p class="prg"><b>프로그램</b>'+esc(d.program)+"</p>":"")+sibHtml(d)+dupHtml(d)+cfoHtml(d)+'<div class="two"><div class="ta"><div><div class="lab" id="stLab" style="margin-bottom:6px">상태</div><div class="seg" role="group" aria-labelledby="stLab">';
  Object.keys(STATUS).forEach(k=>{h+='<button type="button" class="'+k+'" data-act="status" data-k="'+k+'" aria-pressed="'+(d.status===k)+'">'+STATUS[k]+"</button>"});
  h+="</div></div>"+cfHtml(d)+
  '<div class="fields'+(one?" one":"")+'">'+
  '<div class="fld"><label for="fDept">부서</label><input id="fDept" data-f="dept" type="text" value="'+esc(d.dept)+'" maxlength="60" placeholder="눌러서 고르거나 적기" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="dpick"></div>'+
  (sim?"":'<div class="fld"><label for="fProg">프로그램</label><input id="fProg" data-f="program" type="text" value="'+esc(d.program)+'" maxlength="60"></div>')+
  '<div class="fld"><label for="fDate">처리일</label><input id="fDate" data-f="date" type="date" value="'+esc(d.date)+'"></div>'+
  (!d.due?"":'<div class="fld"><label for="fDue">마감일</label><input id="fDue" data-f="due" type="date" value="'+esc(d.due)+'"></div>')+
  (!d.due&&!d.dueT?"":'<div class="fld"><label for="fDueT">마감 시간</label><input id="fDueT" data-f="dueT" type="time" value="'+esc(d.dueT)+'"></div>')+
  '<button type="button" class="calrow'+(d.cal?" on":"")+'" data-act="cal" aria-pressed="'+!!d.cal+'"><span class="box">'+CHECK+'</span><span class="ct">달력에 표시<small id="calHint">'+calHint(d)+'</small></span></button>'+
  '<div class="dpick" id="dpick" role="group" aria-label="부서 고르기" hidden></div></div>'+
  '</div>'+(d.type==="exp"?'<div class="tc">'+ckHtml(d)+"</div>":"")+'<div class="tb">'+(d.type==="exp"?warnHtml(d):"");
  SECS.forEach(s=>{
    const its=d.items,ok=its.filter(i=>i.ok).length;
    h+='<div class="sec"><h4>'+s.name+(its.length?"<small>"+ok+"/"+its.length+"</small>":"")+(ok<its.length?'<button type="button" class="ghost sendb" data-act="sendmk">부서에 보낼 글 복사</button>':"")+'</h4>'+sentHtml(d)+sendHtml()+rhHtml(d)+'<ul class="items">';
    its.forEach(i=>{h+='<li data-key="it-'+esc(i.id)+'" class="it'+(i.ok?" on":"")+'"><button type="button" class="box'+(i.ok?" on":"")+'" data-act="tick" data-id="'+i.id+'" aria-pressed="'+!!i.ok+'" aria-label="'+esc(i.text)+'">'+CHECK+'</button><span class="txw"><textarea class="tx" rows="1" data-it="'+i.id+'" aria-label="'+s.name+' 항목 고치기" maxlength="500">'+esc(i.text)+"</textarea>"+edby(i)+"</span>"+(i.by?whoChip(i.by):"")+'<button type="button" class="x" data-act="itdel" data-id="'+i.id+'" aria-label="'+esc(i.text)+' 삭제">'+XICON+"</button></li>"});
    h+='</ul><form class="addit" data-sec="'+s.k+'" autocomplete="off"><textarea rows="1" id="add-'+s.k+'" placeholder="'+(FINE?"틀린 부분 적고 Enter":"틀린 부분 적기")+'"'+(FINE?' title="Enter로 추가, 줄 바꿈은 Shift+Enter"':"")+' aria-label="'+s.name+' 항목 적기" maxlength="500"></textarea><button class="btn" type="submit">추가</button></form></div>';
  });
  const notes=d.notes||[];
  h+='<div class="sec stick"><h4>메모'+(notes.length?"<small>"+notes.length+"</small>":"")+'</h4><ul class="items">';
  if(d.memo)h+='<li class="it"><span class="txw"><textarea class="tx" rows="1" data-f="memo" aria-label="메모 고치기" maxlength="1000">'+esc(d.memo)+'</textarea></span><button type="button" class="x" data-act="memodel" aria-label="메모 삭제">'+XICON+"</button></li>";
  notes.forEach(n=>{h+='<li data-key="nt-'+esc(n.id)+'" class="it"><span class="txw"><textarea class="tx" rows="1" data-note="'+n.id+'" aria-label="메모 고치기" maxlength="1000">'+esc(n.text)+"</textarea>"+edby(n)+"</span>"+(n.by?whoChip(n.by):"")+(n.at?'<span class="when">'+shortDate(n.at)+"</span>":"")+'<button type="button" class="x" data-act="notedel" data-id="'+n.id+'" aria-label="'+esc(n.text)+' 삭제">'+XICON+"</button></li>"});
  h+='</ul><form class="addit" data-sec="note" autocomplete="off"><textarea rows="1" id="add-note" placeholder="'+(FINE?"메모 적고 Enter":"메모 적기")+'"'+(FINE?' title="Enter로 추가, 줄 바꿈은 Shift+Enter"':"")+'  aria-label="메모 적기" maxlength="1000"></textarea><button class="btn" type="submit">추가</button></form></div>'+
  histHtml(d)+'<div class="acts"><span class="acts-main"><button type="button" class="btn save" data-act="save">'+(ui.isNew?"등록":"저장하고 닫기")+"</button>"+
  (!d.done&&d.status!=="return"&&(d.items.some(i=>!i.ok)||ckUnsent(d).length)?'<button type="button" class="btn ret" data-act="status" data-k="return" title="반송으로 바꾸고 부서에 보낼 글을 복사해요">반송<span class="lng">하기</span></button>':"")+
  (d.done?'<button type="button" class="ghost" data-act="undone" data-id="'+d.id+'">다시 진행 중으로</button>':'<button type="button" class="btn" data-act="done" data-id="'+d.id+'">완료<span class="lng">로 표시</span></button>')+"</span>"+
  (ui.confirmDel?'<span><button type="button" class="del" data-act="delyes">정말 삭제</button><button type="button" class="link" data-act="delno" style="margin-left:8px">취소</button></span>':'<button type="button" class="del" data-act="del">삭제</button>')+"</div></div></div></div>";
  const cn=same&&$("ckNew")?$("ckNew").value:"";$("sheet").classList.toggle("wide",d.type==="exp"&&!!d.ckCat);
  if(remote&&same&&h===sheetH&&!$("scrim").hidden)return;      /* 내 저장이 서버에 닿았다는 소식뿐이면 그대로 둔다 */
  sheetH=h;
  if(remote&&same&&typingInSheet()){
    const box=document.createElement("div");box.className=$("sheet").className;box.innerHTML=h;$("sheet").querySelectorAll("textarea").forEach(t=>t.removeAttribute("style"));
    morph($("sheet"),box,document.activeElement);
    if($("ckNew")&&!$("ckNew").value)$("ckNew").value=cn;ADDS.forEach(k=>{const n=$("add-"+k);if(n&&keep[k]&&!n.value)n.value=keep[k]});
    fitAll();if(body0)body0.scrollTop=top0;if(tb0)tb0.scrollTop=topB;bandMark();return;
  }
  keepFocus($("sheet"),()=>{$("sheet").innerHTML=h});if(cn&&$("ckNew"))$("ckNew").value=cn;$("scrim").hidden=false;document.documentElement.style.overflow="hidden";
  ADDS.forEach(k=>{const n=$("add-"+k);if(n&&keep[k])n.value=keep[k]});
  fitAll();const body1=$("sheet").querySelector(".sheet-body");if(body1&&top0)body1.scrollTop=top0;if(topB)$("sheet").querySelector(".tb").scrollTop=topB;bandMark();
}
const ADDS=["first","note"];let sheetFor=null;
/* 여러 줄 입력칸 높이를 내용에 맞춘다 */
function fit(t){t.style.height="auto";t.style.height=(t.scrollHeight+t.offsetHeight-t.clientHeight)+"px"}
/* 높이를 한꺼번에 재고 한꺼번에 적용한다(하나씩 하면 칸 수만큼 화면을 다시 계산해서 느리다) */
function fitAll(){const l=[...$("sheet").querySelectorAll("textarea")];l.forEach(t=>{t.style.height="auto"});const n=l.map(t=>t.scrollHeight+t.offsetHeight-t.clientHeight);l.forEach((t,i)=>{t.style.height=n[i]+"px"})}
function edby(i){return i.eby&&i.eby!==i.by?'<small class="edby">'+esc(i.eby)+" 수정"+(i.eat?" "+stampText(i.eat):"")+"</small>":""}
/* 같은 프로그램으로 진행 중인 다른 서류를 건명 아래에 보여 주고 바로 열게 한다 */
const progKey=d=>flat(splitTitle(d.title)[0]||d.program).replace(/^\d{4}(학년도|년도|년)?/,"").replace(/^(전문대학)?혁신지원사업/,"");      /* 앞에 붙인 '2026학년도 혁신지원사업'은 있든 없든 같은 프로그램으로 본다 */
function sibHtml(d){
  const k=ui.isNew||d.done?"":progKey(d);if(k.length<6)return "";
  const l=S.docs.filter(o=>o.id!==d.id&&!o.done&&progKey(o)===k);if(!l.length)return "";
  return '<p class="sib"><b>같은 프로그램</b>'+l.slice(0,4).map(o=>'<button type="button" class="'+o.type+'" data-act="sib" data-id="'+o.id+'" title="'+esc(typeName(o.type)+" · "+o.title)+'">'+esc(splitTitle(o.title)[1]||typeName(o.type))+"</button>").join("")+(l.length>4?"<span>외 "+(l.length-4)+"건</span>":"")+"</p>";
}
function dupHtml(d){const k=flat(d.title),x=k.length>7&&S.docs.find(o=>o!==d&&o.id!==d.id&&o.type===d.type&&flat(o.title)===k);
  return '<div class="dup" id="dupBox"'+(x?"":" hidden")+">"+(x?"<span>같은 건명이 이미 있어요. <b>"+esc([x.date?shortDate(x.date)+" 처리":"",x.done?"완료":stName(x),x.by?x.by+" 등록":""].filter(Boolean).join(" · "))+'</b></span><button type="button" class="ghost" data-act="dupgo" data-id="'+x.id+'">그 서류 열기</button>':"")+"</div>"}
function openDoc(id,isNew,keep){
  if(!isNew&&!docOf(id)){if(raw.done)toast("지워졌거나 없는 서류예요.");else needDone(()=>{if(docOf(id))openDoc(id,false,keep);else toast("지워졌거나 없는 서류예요.")});return}
  if(!isNew&&docOf(id).done)needDone();if(ui.open!==id)offToast();
  if(!keep)ui.navD=!isNew&&!ui.ord.open.includes(id)&&ui.ord.done.includes(id);if(!keep)ui.nav=isNew?[]:ui.ord.open.includes(id)?ui.ord.open.slice():ui.ord.done.includes(id)?ui.ord.done.slice():[];seenDoc(id);ui.open=id;ui.ckChg=false;ckTouch.clear();ckOpen.clear();Object.keys(ckFresh).forEach(k=>delete ckFresh[k]);ui.isNew=!!isNew;ui.confirmDel=false;ui.send="";ui.rh=false;delete sent[id];renderSheet();if(isNew){const t=$("fTitle");if(t)t.focus()}}
/* 덜 끝난 서류를 완료하려고 하면 무엇이 몇 건 남았는지 보여 주고 물어본다 */
let doneOk="";
function leftOf(d){return {ck:ckRows(d).filter(r=>!r.s).map(r=>r.n).concat(ckUnsent(d).map(r=>r.n+" 재검토")),it:d.items.filter(i=>!i.ok).map(i=>i.text)}}
function askDone(d){
  if(ui.open===d.id){commitDrafts(d);renderAll()}
  const l=leftOf(d);if(!l.ck.length&&!l.it.length)return false;
  const li=(t,x)=>x.length?"<li><b>"+t+" "+x.length+"건</b><span>"+esc(x.slice(0,3).map(s=>s.length>26?s.slice(0,25)+"…":s).join(", "))+(x.length>3?" 외 "+(x.length-3)+"건":"")+"</span></li>":"";
  $("ask").innerHTML='<h3 id="askT">아직 덜 끝났어요</h3><p>'+esc(d.title||"제목 없는 서류")+"</p><ul>"+li("확인 안 한 서류",l.ck)+li("수정 안 된 검토 사항",l.it)+'</ul><div class="ask-b"><button type="button" class="ghost" data-act="askyes" data-id="'+d.id+'">그래도 완료</button><button type="button" class="btn" data-act="askno" autofocus>계속 확인하기</button></div>';
  $("ask").showModal();return true;
}
/* 연 채로 앞뒤 서류로: 목록에 보이던 순서대로. 넘어가기 전에 닫을 때와 똑같이 저장한다 */
function navAt(){const l=ui.nav.filter(k=>{const d=docOf(k);return d&&(k===ui.open||!!d.done===!!ui.navD)}),i=l.indexOf(ui.open);return {l:l,i:i}}
function navHtml(){const n=navAt();if(n.i<0||n.l.length<2)return "";
  const b=(k,lab,p,off)=>'<button type="button" data-act="'+k+'" aria-label="'+lab+'" title="'+lab+'"'+(off?" disabled":"")+'><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+p+'"/></svg></button>';
  return '<span class="dnav">'+b("dprev","앞 서류","m10 3-5 5 5 5",!n.i)+"<span>"+(n.i+1)+" / "+n.l.length+"</span>"+b("dnext","다음 서류","m6 3 5 5-5 5",n.i===n.l.length-1)+"</span>";
}
function goDoc(k){
  const n=navAt(),id=n.l[n.i+k];if(n.i<0||!id)return;
  closeDoc();if(ui.open)return;      /* 건명이 비어 닫히지 않으면 그대로 둔다 */
  openDoc(id,false,true);const x=$("sheet").querySelector('[data-act="'+(k>0?"dnext":"dprev")+'"]:not(:disabled)')||$("sheet").querySelector(".dnav button:not(:disabled)");if(x)x.focus();
}
/* 입력칸에 쓰다 만 글은 닫을 때 항목으로 넣어 준다 */
function commitDrafts(d){
  if(sheetFor!==d.id)return;
  if($("ckNew")){ckAdd(d,$("ckNew").value);$("ckNew").value=""}
  ckTidy(d);
  const p={};
  ADDS.forEach(k=>{const n=$("add-"+k),v=n?n.value.trim():"";if(!v)return;n.value="";
    if(k==="note")Object.assign(p,putArr(d,"notes",d.notes.concat([{id:uid(),text:v,by:ui.name,at:TODAY}])));
    else Object.assign(p,putArr(d,"items",d.items.concat([{id:uid(),sec:k,text:v,by:ui.name,ok:false}])))});
  if(p.items||p.notes)patch("docs",d.id,p);
  if(p.items)logDoc("item",d);if(p.notes)logDoc("note",d);
}
/* 방금 등록한 서류를 찾아 보여 준다: 화면 밖이면 그 줄로 옮기고 잠깐 색을 준다. 거르는 조건 때문에 안 보이면 '보기'로 조건을 푼다 */
function reveal(id){
  const b=[...$("rows").querySelectorAll(".row-main")].find(n=>n.dataset.id===id),li=b&&b.closest("li");
  if(!li){toast("등록했어요. 지금 고른 조건에서는 안 보여요.",()=>{const d=docOf(id);if(!d)return;ui.tab=d.type;ui.fSt=ui.fDept=ui.lq="";ui.fMe=false;ui.seek=id;renderTabs();renderList();reveal(id)},"보기");return}
  const q=li.getBoundingClientRect(),top=$("listHead").getBoundingClientRect().bottom;if(q.top<Math.max(0,top)||q.bottom>innerHeight-70)li.scrollIntoView({block:"center"});
  li.classList.remove("flash");void li.offsetWidth;li.classList.add("flash");setTimeout(()=>li.classList.remove("flash"),2200);toast("등록했어요.");
}
function closeDoc(force){
  const d=docOf(ui.open);let made="";
  if(d){commitDrafts(d);flush(d.id);
    const blank=ui.isNew&&!d.title.trim()&&!d.items.length&&!d.notes.length&&!d.ckCat&&!String(d.memo||"").trim();
    /* 건명 없이 부서나 날짜만 적었으면 말없이 버리지 않고 먼저 알린다 */
    if(blank&&force!==true&&(d.dept||d.program||d.due||d.dueT||d.cal||d.status!=="review"||d.date!==ui.newDate||cfOf(d).length)){
      toast("건명이 없어서 아직 등록되지 않았어요. 건명을 적어 주세요.",()=>closeDoc(true),"버리고 닫기");const n=$("fTitle");if(n)n.focus();return}
    if(blank){S.docs=S.docs.filter(x=>x!==d);remove("docs",d.id)}
    else if(ui.isNew){ui.isNew=false;logDoc("new",d);made=d.id;ui.seek=made}}
  if(d)seenDoc(d.id);ui.open=null;sheetFor=null;renderAll();if(made)reveal(made);
  else if(d&&FINE&&(document.activeElement===document.body||$("scrim").contains(document.activeElement))){const b=rowBtns().find(x=>x.dataset.id===d.id);if(b)b.focus({preventScroll:true})}      /* 닫은 서류의 줄에 초점을 두어 화살표로 이어 간다 */
}

/* ---------- 알림 ---------- */
let toastTimer=null,undoFn=null,goFn=null;
function toast(msg,undo,lab,go){      /* go: {lab,fn} 되돌리기 옆에 단추를 하나 더 둔다 */
  const t=$("toast");undoFn=undo||null;goFn=go?go.fn:null;
  t.innerHTML="<span>"+esc(msg)+"</span>"+(undo?'<button type="button" data-act="undo">'+(lab||"되돌리기")+"</button>":"")+(go?'<button type="button" data-act="tgo">'+esc(go.lab)+"</button>":"");
  t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.hidden=true;undoFn=null},undo?10000:5000);      /* 되돌리기가 있으면 10초 */
}

function offToast(){clearTimeout(toastTimer);$("toast").hidden=true;undoFn=goFn=null}

/* ---------- 기록 내보내기: 모든 서류 탭(+일정)을 엑셀(xlsx)로 ---------- */
/* 한 줄 = 검토 항목·메모 1건. 아무것도 적지 않은 서류도 1줄로 넣어 전체 서류 수를 셀 수 있게 한다. */
const EXP_HEAD=["서류 종류","서류 제목","부서","프로그램","처리일","상태","완료 보관","확인자","구분","내용","작성자","수정 확인"];
const EV_HEAD=["날짜","일정","완료","작성자","끝나는 날"];
function exportRows(list){
  const rows=[];
  list.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.title).localeCompare(String(b.title))).forEach(d=>{
    const base=[typeName(d.type),d.title,d.dept,d.program,d.date,STATUS[d.status]||"",d.done?"예":"아니오",cfOf(d).join(", ")];
    const lines=d.items.map(i=>["검토 사항",i.text,i.by||"",i.ok?"예":"아니오"])
      .concat(ckRows(d).map(r=>["제출 서류 ("+d.ckCat+")",r.n+(ckDate(r)?" ("+ckDate(r)+")":"")+(ckMText(r)?": "+ckMText(r):""),"",CKS[r.s]||"미확인"]))
      .concat(d.memo?[["메모",d.memo,"",""]]:[])
      .concat(d.notes.map(n=>["메모",n.text,n.by||"",""]));
    if(!lines.length)rows.push(base.concat(["","","",""]));
    lines.forEach(l=>rows.push(base.concat(l)));
  });
  return rows;
}
function memoRows(l){return l.slice().sort((x,y)=>(y.ts||0)-(x.ts||0)).map(m=>[m.ts?ymd(new Date(m.ts)):"",m.text,m.done?"예":"아니오",m.by||""])}
function eventRows(l){return l.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(e=>[e.date,e.title,e.done?"예":"아니오",e.by||"",evMulti(e)?e.end:""])}
function saveBlob(blob,name){
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
function saveBook(docs,events,memos,name,pg,more){
  const sheets=[{name:"전체",rows:[EXP_HEAD].concat(exportRows(docs))}];
  TYPES.forEach(t=>sheets.push({name:t.name,rows:[EXP_HEAD].concat(exportRows(docs.filter(d=>d.type===t.k)))}));
  sheets.push({name:"일정",rows:[EV_HEAD].concat(eventRows(events))},{name:"메모",rows:[["적은 날","메모","끝냄","작성자"]].concat(memoRows(memos))});if(pg&&pg.length>1)sheets.push({name:PNAME,rows:pg});if(more)sheets.push(...more);
  saveBlob(xlsxBlob(sheets),name);
}
function exportXlsx(){
  if(!S.docs.length&&!S.events.length){toast("내보낼 기록이 아직 없어요.");return}
  saveBook(S.docs,S.events,S.memos,"업무노트_전체_"+TODAY+".xlsx",pgRows(),cmSheets());
  toast("서류 "+S.docs.length+"건, 일정 "+S.events.length+"건을 엑셀로 내려받았어요.");
}

/* 작은 xlsx 만들기: 외부 라이브러리 없이, 압축 없는 zip에 시트 XML을 담는다 */
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0}return t})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC_T[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zipBlob(files,type){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  files.forEach(f=>{
    const nm=enc.encode(f.name),data=enc.encode(f.text),crc=crc32(data),sz=data.length;
    const h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);
    h.setUint16(10,0,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,sz,true);h.setUint32(22,sz,true);
    h.setUint16(26,nm.length,true);h.setUint16(28,0,true);
    parts.push(new Uint8Array(h.buffer),nm,data);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);
    c.setUint16(12,0,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,sz,true);c.setUint32(24,sz,true);
    c.setUint16(28,nm.length,true);c.setUint16(30,0,true);c.setUint16(32,0,true);c.setUint16(34,0,true);c.setUint16(36,0,true);
    c.setUint32(38,0,true);c.setUint32(42,off,true);
    cen.push(new Uint8Array(c.buffer),nm);
    off+=30+nm.length+sz;
  });
  const cenSize=cen.reduce((s,p)=>s+p.length,0),e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true);e.setUint16(4,0,true);e.setUint16(6,0,true);e.setUint16(8,files.length,true);
  e.setUint16(10,files.length,true);e.setUint32(12,cenSize,true);e.setUint32(16,off,true);e.setUint16(20,0,true);
  return new Blob(parts.concat(cen,[new Uint8Array(e.buffer)]),{type:type});
}
function xmlEsc(v){return String(v==null?"":v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
function colName(i){let s="";i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s}
function textWidth(v){let n=0;for(const ch of String(v==null?"":v))n+=ch.charCodeAt(0)>255?2:1;return n}
function sheetXml(rows){
  const cols=rows[0].length,sample=rows.slice(0,400);
  let x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>';
  for(let c=0;c<cols;c++){let w=8;sample.forEach(r=>{w=Math.max(w,textWidth(r[c])+2)});x+='<col min="'+(c+1)+'" max="'+(c+1)+'" width="'+Math.min(w,60)+'" customWidth="1"/>'}
  x+='</cols><sheetData>';
  rows.forEach((r,ri)=>{
    x+='<row r="'+(ri+1)+'">';
    r.forEach((v,ci)=>{const s=String(v==null?"":v);if(s==="")return;
      x+='<c r="'+colName(ci)+(ri+1)+'" t="inlineStr"'+(ri===0?' s="1"':"")+'><is><t xml:space="preserve">'+xmlEsc(s)+"</t></is></c>"});
    x+="</row>";
  });
  return x+"</sheetData></worksheet>";
}
function xlsxBlob(sheets){
  const NS="http://schemas.openxmlformats.org",H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files=[];
  files.push({name:"[Content_Types].xml",text:H+'<Types xmlns="'+NS+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
    sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+"</Types>"});
  files.push({name:"_rels/.rels",text:H+'<Relationships xmlns="'+NS+'/package/2006/relationships"><Relationship Id="rId1" Type="'+NS+'/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'});
  files.push({name:"xl/workbook.xml",text:H+'<workbook xmlns="'+NS+'/spreadsheetml/2006/main" xmlns:r="'+NS+'/officeDocument/2006/relationships"><sheets>'+
    sheets.map((s,i)=>'<sheet name="'+xmlEsc(s.name.replace(/[\[\]:*?\/\\]/g," ").slice(0,31))+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+"</sheets></workbook>"});
  files.push({name:"xl/_rels/workbook.xml.rels",text:H+'<Relationships xmlns="'+NS+'/package/2006/relationships">'+
    sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+NS+'/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+
    '<Relationship Id="rId'+(sheets.length+1)+'" Type="'+NS+'/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'});
  files.push({name:"xl/styles.xml",text:H+'<styleSheet xmlns="'+NS+'/spreadsheetml/2006/main">'+
    '<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/><family val="2"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/><family val="2"/></font></fonts>'+
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFEFEF"/><bgColor indexed="64"/></patternFill></fill></fills>'+
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'+
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'});
  sheets.forEach((s,i)=>files.push({name:"xl/worksheets/sheet"+(i+1)+".xml",text:sheetXml(s.rows)}));
  return zipBlob(files,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

/* ---------- 꾸미기 ---------- */
const LOOK=window.__look;
function renderDock(){
  let h="";const c=LOOK.cur;
  Object.keys(LOOK.P).forEach(k=>{const p=LOOK.P[k];
    h+='<button type="button" class="sw" data-act="pal" data-k="'+k+'" aria-pressed="'+(c.pal===k)+'"><i style="background:conic-gradient('+p.a+" 0 25%,"+p.p[0]+" 25% 50%,"+p.p[1]+" 50% 75%,"+p.p[2]+' 75% 100%)"></i>'+p.n+"</button>"});
  const K=LOOK.K,sk=K[c.skin]?c.skin:"";
  $("palOpts").innerHTML=K[sk].own?'<span class="dock-nt">'+K[sk].n+' 모양은 색이 정해져 있어요. 색을 고르려면 다이어리, 펼친 노트, 서류철 가운데 하나로 바꿔 주세요.</span>':h;h="";
  [["auto","기기 설정대로"],["light","항상 밝게"],["dark","항상 어둡게"]].forEach(k=>{h+='<button type="button" class="fo" data-act="theme" data-k="'+k[0]+'" aria-pressed="'+((c.th||"auto")===k[0])+'">'+k[1]+"</button>"});
  $("thOpts").innerHTML=h;h="";$("skinOpts").innerHTML=Object.keys(K).map(k=>'<button type="button" class="sw" data-act="skin" data-k="'+k+'" aria-pressed="'+(sk===k)+'"><i class="sk" style="background:linear-gradient('+K[k].i+');box-shadow:inset 0 0 0 1px rgba(20,26,46,.25)"></i>'+K[k].n+"</button>").join("");
  Object.keys(LOOK.F).forEach(k=>{h+='<button type="button" class="fo" data-act="font" data-k="'+k+'" aria-pressed="'+(c.font===k)+'">'+LOOK.F[k].n+"</button>"});
  $("fontOpts").innerHTML=h;h="";
  const mine=ui.name?colOf(ui.name)||"lav":"";
  Object.keys(PCOL).forEach(k=>{const c=PCOL[k];h+='<button type="button" class="sw" data-act="mycol" data-k="'+k+'" aria-pressed="'+(mine===k)+'"><i style="background:'+c[1]+";box-shadow:inset 0 0 0 2px "+c[2]+'"></i>'+c[0]+"</button>"});
  $("mycolOpts").innerHTML=h;
  $("penOpts").innerHTML=Object.keys(PENS).map(k=>'<button type="button" class="fo" data-act="pen" data-k="'+k+'" aria-pressed="'+(penOf()===k)+'"><span class="pen p-'+k+'">'+PENS[k]+"</span></button>").join("");
}
function setLook(){LOOK.apply(LOOK.cur);lsSet(KEY+"-look",JSON.stringify(LOOK.cur));renderDock()}

/* ---------- 이름 ---------- */
function renderName(){
  $("nameBar").hidden=!(ui.room&&!ui.name&&!ui.nameSkip);
  if(document.activeElement!==$("nameInput2"))$("nameInput2").value=ui.name;
}
function saveName(v){ui.name=String(v||"").trim().slice(0,12);lsSet(KEY+"-name",ui.name||null);renderName();
  if(ui.name&&lsGet(KEY+"-mycol")&&!colOf(ui.name))saveColor(lsGet(KEY+"-mycol"));renderDock();if(ui.name)toast("이름을 '"+ui.name+"'(으)로 저장했어요.")}

/* ---------- 사람별 진행 업무 ----------
   사람마다 접어 두고(처음엔 모두 접힘), 펼치면 진행 중인 서류·다가올 일정, 그 아래 '완료'와 '지난 일정' 묶음을 따로 펼쳐 본다.
   일정은 그날 행사라서 날짜가 지나면 완료 표시와 상관없이 '지난 일정'으로 간다. */
const EVICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>';
const CHEV='<svg class="chev" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 3 4 4-4 4"/></svg>';
const pOpen=new Set(),pDone=new Set(),pPast=new Set();
function peopleHtml(){
  const today=ymd(new Date(clock())),g={},grp=n=>g[n]=g[n]||{docs:[],evs:[],ddocs:[],devs:[],pevs:[]};
  S.docs.forEach(d=>{const p=grp(d.by||"");(d.done?p.ddocs:p.docs).push(d)});
  S.events.forEach(e=>{const p=grp(e.by||"");(e.date&&evEnd(e)<today?p.pevs:e.done?p.devs:p.evs).push(e)});
  const names=Object.keys(g).sort((x,y)=>!x?1:!y?-1:x===ui.name?-1:y===ui.name?1:x.localeCompare(y,"ko"));
  const docRow=(d,dn)=>'<li><button type="button" class="ev-doc'+(dn?" dn":"")+'" data-act="open" data-id="'+d.id+'"><span class="sq '+d.type+'"></span><span class="t">'+esc(d.title||"제목 없는 서류")+"<small>"+
    esc((dn?[typeName(d.type),"완료",d.date?shortDate(d.date)+" 처리":""]:[typeName(d.type),stName(d),d.date?shortDate(d.date)+" 처리":"",dueText(d),edited(d)]).filter(Boolean).join(" · "))+"</small></span></button></li>";
  const evRow=(e,dn)=>'<li><button type="button" class="ev-doc'+(dn?" dn":"")+'" data-act="goto" data-d="'+esc(e.date)+'"><span class="sq evm">'+EVICON+'</span><span class="t">'+esc(e.title)+"<small>"+(e.done?"일정 · 완료 · ":"일정 · ")+evWhen(e)+"</small></span></button></li>";
  let h='<div class="band neutral"><span>사람별 진행 업무</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body">';
  if(!names.length)h+='<p class="empty">아직 등록한 서류와 일정이 없어요.</p>';
  names.forEach((n,i)=>{
    const p=g[n],op=pOpen.has(n),dop=pDone.has(n),pop=pPast.has(n),nd=p.ddocs.length+p.devs.length,np=p.pevs.length,id="pp"+i;
    p.docs.sort((x,y)=>(y.date||"").localeCompare(x.date||""));p.evs.sort((x,y)=>(x.date||"").localeCompare(y.date||""));
    p.ddocs.sort((x,y)=>(y.date||"").localeCompare(x.date||""));p.devs.sort((x,y)=>(y.date||"").localeCompare(x.date||""));p.pevs.sort((x,y)=>(y.date||"").localeCompare(x.date||""));
    h+='<section class="person"><h4><button type="button" class="ph" data-act="ptog" data-k="'+esc(n)+'" aria-expanded="'+op+'" aria-controls="'+id+'">'+CHEV+
      (n?whoChip(n):'<span class="nn">이름 없이 등록한 건</span>')+(n&&n===ui.name?'<span class="me">나</span>':"")+
      '<span class="pc">진행 서류 <b>'+p.docs.length+"</b> · 일정 <b>"+p.evs.length+"</b>"+(nd?' · 완료 '+nd:"")+"</span></button></h4>";
    h+='<div class="pb" id="'+id+'"'+(op?"":" hidden")+">";
    if(p.docs.length||p.evs.length)h+="<ul>"+p.docs.map(d=>docRow(d,false)).join("")+p.evs.map(e=>evRow(e,false)).join("")+"</ul>";
    else h+='<p class="pe">진행 중인 서류와 다가올 일정이 없어요.</p>';
    if(nd){
      h+='<button type="button" class="pdn" data-act="pdtog" data-k="'+esc(n)+'" aria-expanded="'+dop+'">'+CHEV+"완료 "+nd+"건</button>";
      if(dop)h+='<ul class="dl">'+p.ddocs.map(d=>docRow(d,true)).join("")+p.devs.map(e=>evRow(e,true)).join("")+"</ul>";
    }
    if(np){
      h+='<button type="button" class="pdn" data-act="pptog" data-k="'+esc(n)+'" aria-expanded="'+pop+'">'+CHEV+"지난 일정 "+np+"건</button>";
      if(pop)h+='<ul class="dl">'+p.pevs.map(e=>evRow(e,true)).join("")+"</ul>";
    }
    h+="</div></section>";
  });
  return h+'<p class="hint">이름을 누르면 그 사람의 진행 중인 서류와 다가올 일정이 펼쳐져요. 완료로 표시한 건은 \'완료\'에, 날짜가 지난 일정은 \'지난 일정\'에 따로 접혀 있어요.</p></div>';
}

/* ---------- 알림 창 ---------- */
const FEED={"new":"서류를 등록했어요",edit:"서류를 고쳤어요",item:"검토 사항을 추가했어요",note:"메모를 남겼어요",done:"완료로 표시했어요",undone:"다시 진행 중으로 돌렸어요",del:"서류를 삭제했어요",ev:"일정을 등록했어요",evdone:"일정을 완료로 표시했어요",evedit:"일정을 고쳤어요",evdel:"일정을 삭제했어요",prog:"프로그램 진행 상황을 고쳤어요",cmt:"위원회 현황을 고쳤어요",talk:"팀 대화에 글을 남겼어요"};
/* 읽음은 알림마다 따로 기억한다(기기별). '모두 읽음'을 누르면 그때까지의 알림을 한 번에 읽은 것으로 한다 */
const readIds=new Set(String(lsGet(KEY+"-read")||"").split(",").filter(Boolean));
/* 내용만 조금 고친 것(체크·날짜 등)은 목록에는 보이지만 새 알림으로 세지 않는다 */
function unread(l){return l.kind!=="edit"&&l.ts>seen&&!readIds.has(l.id)}
function markRead(ids){ids.forEach(i=>readIds.add(i));const live=new Set(S.log.map(l=>l.id));[...readIds].forEach(i=>{if(!live.has(i))readIds.delete(i)});lsSet(KEY+"-read",[...readIds].join(","));renderBell()}
function others(){return S.log.filter(l=>l.dev!==DEV&&!(ui.name&&l.by===ui.name))}      /* 다른 PC나 위젯에서 내가 한 일도 뺀다 */
function ro(w){const c=w.charCodeAt(w.length-1)-0xAC00;if(!(c>=0&&c<11172))return "(으)로";const j=c%28;return j===0||j===8?"로":"으로"}
function feedTime(ms){
  const t=new Date(ms),now=clock(),hm=pad(t.getHours())+":"+pad(t.getMinutes()),day=ymd(t);
  if(now-ms<60000&&now>=ms)return "방금";
  if(day===ymd(new Date(clock())))return hm;
  if(day===ymd(new Date(now-864e5)))return "어제 "+hm;
  return (t.getMonth()+1)+"."+t.getDate()+" "+hm;
}
/* 같은 사람이 같은 날 같은 서류에 한 일은 한 줄로 묶는다. 묶음을 누르면 그 안의 알림이 모두 읽음이 된다 */
const FSHORT={"new":"새로 등록",edit:"내용 수정",item:"검토 사항 추가",note:"메모",done:"완료",undone:"다시 진행 중으로",del:"삭제",prog:"진행 상황 고침",cmt:"위원회 현황 고침"};
function feedGroups(){
  const m=new Map();
  others().forEach(l=>{const one=l.kind==="talk"||l.kind.slice(0,2)==="ev"||!l.ref,k=one?l.id:[l.by,l.ref,ymd(new Date(l.ts))].join("|");if(m.has(k))m.get(k).push(l);else m.set(k,[l])});
  return [...m.values()];
}
function feedHtml(){
  const list=feedGroups(),nu=list.filter(g=>g.some(unread)).length;
  let h='<div class="band neutral"><span>알림'+(nu?" · 안 읽음 "+nu:"")+'</span>'+(nu?'<button type="button" class="mark" data-act="readall">모두 읽음</button>':"")+'<button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body">';
  if(!list.length)h+='<p class="empty">아직 알림이 없어요. 팀원이 서류나 일정을 등록하거나 고치면 여기에 떠요.</p>';
  else{
    h+='<ul class="nts">';
    list.forEach(g=>{const l=g[0],many=g.length>1;
      let did="";const isEv=l.kind.slice(0,2)==="ev";let what=l.kind==="status"?(STATUS[l.st]?"상태를 '"+STATUS[l.st]+"'"+ro(STATUS[l.st])+" 바꿨어요":"상태를 바꿨어요"):(FEED[l.kind]||"내용을 바꿨어요");
      if(many){const w=[...new Set(g.slice().reverse().map(x=>x.kind==="status"?"'"+(STATUS[x.st]||"상태")+"'"+ro(STATUS[x.st]||"상태")+" 변경":FSHORT[x.kind]||"내용 수정"))];what=w.length>1?"이 서류를 "+g.length+"번 손봤어요":FEED[l.kind]?FEED[l.kind].replace(/요$/,"요 ("+g.length+"번)"):what;did=w.length>1?w.join(" · "):""}
      const sub=l.kind==="talk"?[l.title]:isEv?[l.title,l.date&&evMulti(l)?rngText(l.date,l.end):l.date?shortDate(l.date)+" "+DOW[parse(l.date).getDay()]+"요일":""]:[l.title||"제목 없는 서류",typeName(l.type)];
      h+='<li><button type="button" class="nt'+(g.some(unread)?" new":"")+'" data-act="feedgo" data-id="'+esc(l.id)+'" data-ids="'+esc(g.map(x=>x.id).join(","))+'"><span class="dot"></span><span class="b"><strong>'+esc(l.by||"이름 없는 팀원")+"</strong> 님이 "+esc(what)+"<small>"+esc(sub.filter(Boolean).join(" · "))+"</small>"+(did?'<small class="did">'+esc(did)+"</small>":"")+'</span><time>'+feedTime(l.ts)+"</time></button></li>";
    });
    h+="</ul>";
  }
  return h+'<p class="hint">알림을 누르면 그 서류나 날짜가 열리고, 누른 알림만 읽음이 돼요. 같은 서류에 한 일은 하루치씩 묶여 있어요. 내용만 조금 고친 것은 빨간 숫자에 넣지 않고, 내가 한 일은 뜨지 않아요.</p></div>';
}
function renderBell(){
  const n=feedGroups().filter(g=>g.some(unread)).length,b=$("bellN");
  b.textContent=n>99?"99+":n;b.hidden=!n;
  document.title=(n?"("+n+") ":"")+"혁신사업단 업무 노트";
}
function markSeen(){dSeen={b:clock(),m:{}};lsSet(KEY+"-dseen",JSON.stringify(dSeen));seen=Math.max(clock(),S.log.reduce((m,l)=>Math.max(m,l.ts||0),0));lsSet(KEY+"-seen",String(seen));readIds.clear();lsSet(KEY+"-read",null);renderBell()}
/* ---------- 검색 ---------- */
function norm(s){return String(s||"").normalize("NFKC").toLowerCase()}
function terms(q){return norm(q===undefined?ui.q:q).split(/\s+/).filter(Boolean)}
function hl(text,ts){            /* 찾은 말에 표시 */
  text=String(text||"");const low=norm(text);
  if(low.length!==text.length)return esc(text);
  const r=[];ts.forEach(t=>{let i=0;while((i=low.indexOf(t,i))>=0){r.push([i,i+t.length]);i+=t.length}});
  if(!r.length)return esc(text);
  r.sort((x,y)=>x[0]-y[0]);let out="",pos=0;
  r.forEach(x=>{if(x[1]<=pos)return;const s=Math.max(x[0],pos);out+=esc(text.slice(pos,s))+"<mark>"+esc(text.slice(s,x[1]))+"</mark>";pos=x[1]});
  return out+esc(text.slice(pos));
}
function snip(text,ts){          /* 긴 글은 찾은 말 둘레만 잘라 보여 준다 */
  text=String(text||"").replace(/\s+/g," ");const low=norm(text);
  if(low.length!==text.length)return esc(text.slice(0,80));
  let at=-1;ts.forEach(t=>{const i=low.indexOf(t);if(i>=0&&(at<0||i<at))at=i});
  if(at<0)return esc(text.slice(0,80));
  const s=Math.max(0,at-18),e=Math.min(text.length,at+64);
  return (s>0?"…":"")+hl(text.slice(s,e),ts)+(e<text.length?"…":"");
}
/* 서류 하나에서 찾기: 위쪽 검색과 탭 검색이 같이 쓴다. 맞으면 [어디, 내용] 목록(제목은 뺌), 아니면 null.
   '재검토'로 찾으면 재검토로 표시한 서류가, '반송'처럼 상태 이름을 그대로 적으면 그 상태인 서류가 나온다 */
function docFind(d,ts){
  const f=[["",d.title],["부서",d.dept],["프로그램",d.program],["비목",d.ckCat],["확인자",cfOf(d).join(", ")]]
    .concat(ckRows(d).filter(r=>ckMText(r)||ckDate(r)||r.s==="re").map(r=>["제출 서류",r.n+(r.s==="re"?" 재검토":"")+(ckDate(r)?" ("+ckDate(r)+")":"")+(ckMText(r)?": "+ckMText(r):"")]))
    .concat(d.items.map(i=>["검토 사항",i.text]))
    .concat(d.memo?[["메모",d.memo]]:[]).concat(d.notes.map(n=>["메모",n.text]));
  if(ts.join(" ")===norm(d.done?"완료 보관":stName(d)))return [];
  const all=norm(f.map(x=>x[1]).concat([d.by,d.eby]).join("\n"));
  return ts.every(t=>all.indexOf(t)>=0)?f.filter(x=>{const l=norm(x[1]);return x[0]&&ts.some(t=>l.indexOf(t)>=0)}):null;
}
/* 탭 검색에서 제목 말고 다른 곳에서 찾았으면 어디서 찾았는지 한두 줄 보여 준다 */
function hitHtml(d,ts,hits){
  if(!ts.length||!hits.length||ts.every(t=>norm(d.title).indexOf(t)>=0))return "";
  return '<span class="lqh">'+hits.slice(0,2).map(x=>"<span><b>"+x[0]+"</b> "+snip(x[1],ts)+"</span>").join("")+(hits.length>2?"<span>외 "+(hits.length-2)+"곳</span>":"")+"</span>";
}
function searchHtml(){
  const ts=terms();
  if(!ts.length)return '<p class="empty">서류 제목, 부서, 검토 사항, 메모, 일정에서 찾아요. 완료한 것도 함께 찾아요.</p>';
  const docs=[];
  S.docs.forEach(d=>{
    const m=docFind(d,ts);if(m)docs.push({d:d,hits:m});
  });
  docs.sort((x,y)=>(x.d.done-y.d.done)||(calDate(y.d)||"").localeCompare(calDate(x.d)||"")||(y.d.ts||0)-(x.d.ts||0));
  const evs=S.events.filter(e=>{const l=norm([e.title,e.by,e.ag,e.rs].filter(Boolean).join("\n"));return ts.every(t=>l.indexOf(t)>=0)}).sort((x,y)=>(y.date||"").localeCompare(x.date||""));
  const mms=S.memos.filter(m=>{const l=norm(m.text+"\n"+m.by);return ts.every(t=>l.indexOf(t)>=0)}).sort((x,y)=>(y.ts||0)-(x.ts||0));
  const pgs=pgList().filter(p=>{const l=norm([p.n,p.c,p.p,pgU(p.c).nt||""].concat(pgIts(p.c).map(i=>i.t)).join("\n"));return ts.every(t=>l.indexOf(t)>=0)});
  const cms=cmAll().map(c=>({c:c,p:cmPpl(c.id).filter(p=>{const l=norm([p.n,p.b,p.r,p.x].join("\n"));return ts.every(t=>l.indexOf(t)>=0)}),on:ts.every(t=>norm(c.n+"\n"+(c.nt||"")).indexOf(t)>=0)})).filter(x=>x.on||x.p.length);
  if(!docs.length&&!evs.length&&!mms.length&&!pgs.length&&!cms.length)return raw.sub&&!raw.done?'<p class="empty">완료 보관에서도 찾는 중…</p>':'<p class="empty">\''+esc(ui.q.trim())+"'에 맞는 내용이 없어요.</p>";
  let h="";
  if(docs.length){
    h+='<section class="sr"><h5>서류 '+docs.length+"건</h5><ul>";
    docs.slice(0,40).forEach(o=>{const d=o.d;
      h+='<li><button type="button" class="ev-doc" data-act="open" data-id="'+d.id+'"><span class="sq '+d.type+'"></span><span class="t">'+(d.title?hl(d.title,ts):"제목 없는 서류")+
        "<small>"+esc([typeName(d.type),d.done?"완료 보관":stName(d),d.date?shortDate(d.date)+" 처리":"",dueText(d),whoLine(d)].filter(Boolean).join(" · "))+"</small>";
      o.hits.slice(0,3).forEach(x=>{h+='<small class="snip"><b>'+x[0]+"</b> "+snip(x[1],ts)+"</small>"});
      if(o.hits.length>3)h+='<small class="snip">외 '+(o.hits.length-3)+"곳</small>";
      h+="</span></button></li>"});
    h+="</ul>"+(docs.length>40?'<p class="hint">앞의 40건만 보여요. 찾을 말을 더 적어 보세요.</p>':"")+"</section>";
  }
  if(pgs.length)h+='<section class="sr"><h5>프로그램 '+pgs.length+"개</h5><ul>"+pgs.slice(0,12).map(p=>'<li><button type="button" class="ev-doc" data-act="gopg" data-k="'+p.c+'"><span class="sq pgm"></span><span class="t">'+hl(p.n,ts)+"<small>"+esc([p.c,PST.find(s=>s[0]===pgSt(p.c))[1],pgWho(p.c).join(", ")].filter(Boolean).join(" · "))+"</small></span></button></li>").join("")+"</ul></section>";
  if(cms.length)h+='<section class="sr"><h5>위원회 '+cms.length+"개</h5><ul>"+cms.map(x=>'<li><button type="button" class="ev-doc" data-act="gocm" data-k="'+x.c.id+'"><span class="sq cmt"></span><span class="t">'+hl(x.c.n,ts)+"<small>"+(x.p.length?x.p.slice(0,4).map(p=>hl([p.n,p.r,p.b].filter(Boolean).join(" "),ts)).join(", ")+(x.p.length>4?" 외 "+(x.p.length-4)+"명":""):"위원 "+(cmPpl(x.c.id).length||x.c.sz||0)+"명")+"</small></span></button></li>").join("")+"</ul></section>";
  if(evs.length){
    h+='<section class="sr"><h5>일정 '+evs.length+"건</h5><ul>";
    evs.slice(0,30).forEach(e=>{h+='<li><button type="button" class="ev-doc" '+(e.cm&&cmOf(e.cm)?'data-act="gocm" data-k="'+esc(e.cm)+'" data-id="'+e.id+'"':'data-act="goto" data-d="'+esc(e.date)+'"')+'><span class="sq evm">'+EVICON+'</span><span class="t">'+hl(e.title,ts)+"<small>"+esc([e.ag||"",e.date?evMulti(e)?rngText(e.date,evEnd(e)):shortDate(e.date)+" "+DOW[parse(e.date).getDay()]+"요일":"",e.done?"완료":"",e.by?e.by+" 등록":""].filter(Boolean).join(" · "))+"</small></span></button></li>"});
    h+="</ul></section>";
  }
  if(mms.length){
    h+='<section class="sr"><h5>메모 '+mms.length+"건</h5><ul>";
    mms.slice(0,30).forEach(m=>{h+='<li><button type="button" class="ev-doc" data-act="gomemo" data-id="'+m.id+'"><span class="sq mm"></span><span class="t">'+snip(m.text,ts)+"<small>"+esc([m.by,m.ts?stampText(m.ts):""].filter(Boolean).join(" · "))+"</small></span></button></li>"});
    h+="</ul></section>";
  }
  return h;
}
/* 위쪽 검색칸: 누르지 않아도 바로 적고, 적는 대로 아래에 결과가 펼쳐진다 */
function renderTopRes(){const r=$("topRes"),on=!!ui.q.trim();if(on&&!raw.done&&!raw.sub&&!raw.fail)needDone(()=>{if(!$("topRes").hidden)renderTopRes()});r.hidden=!on;if(on)r.innerHTML=searchHtml()}
function closeTopRes(clear){$("topRes").hidden=true;if(clear){ui.q="";$("topQ").value=""}}
function searchShell(){
  return '<div class="band neutral"><span>검색</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div>'+
    '<div class="srbar"><input id="srInput" type="search" enterkeyhint="search" autocomplete="off" placeholder="찾을 말 적기" aria-label="찾을 말" maxlength="60" value="'+esc(ui.q)+'"></div>'+
    '<div class="sheet-body" id="srRes" aria-live="polite">'+searchHtml()+"</div>";
}

/* ---------- 팀 대화 (간단한 메모 주고받기) ---------- */
function talkHtml(){
  if(!S.talk.length)return '<p class="empty">아직 남긴 글이 없어요. 팀원에게 전할 말을 아래에 적어 보세요.</p>';
  const ts=norm(ui.tq).split(/\s+/).filter(Boolean);
  const list=ts.length?S.talk.filter(m=>{const l=norm(m.text+"\n"+m.by);return ts.every(t=>l.indexOf(t)>=0)}):S.talk;
  if(!list.length)return '<p class="empty">\''+esc(ui.tq.trim())+"'이(가) 들어간 글이 없어요.</p>";
  let h="",day="";
  list.forEach(m=>{
    const t=new Date(m.ts),k=ymd(t),mine=m.dev===DEV;
    if(k!==day){day=k;h+='<p class="tkday">'+(k===ymd(new Date(clock()))?"오늘":longDate(k))+"</p>"}
    h+='<div class="tk'+(mine?" mine":"")+'"><span class="tkh">'+(m.by?whoChip(m.by):"<b>이름 없는 팀원</b>")+""+pad(t.getHours())+":"+pad(t.getMinutes())+(mine?'<button type="button" data-act="tkdel" data-id="'+esc(m.id)+'" aria-label="내 글 삭제">'+XICON+"</button>":"")+'</span><p>'+(ts.length?hl(m.text,ts):esc(m.text))+"</p></div>";
  });
  return h;
}
function talkShell(){
  return '<div class="band neutral"><span>팀 대화</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div>'+
    '<div class="srbar tkq"><input id="tkQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="대화에서 찾기" aria-label="대화에서 찾을 말" maxlength="60" value="'+esc(ui.tq)+'"></div>'+
    '<div class="sheet-body" id="tkList" aria-live="polite">'+talkHtml()+"</div>"+
    '<form class="talkbar" id="talkForm" autocomplete="off"><textarea id="tkInput" rows="1" placeholder="'+(FINE?"팀원에게 남길 말 적고 Enter":"팀원에게 남길 말 적기")+'" aria-label="팀원에게 남길 말" maxlength="500"></textarea><button class="btn" type="submit">남기기</button></form>';
}
function talkBottom(){const l=$("tkList");if(l)l.scrollTop=l.scrollHeight}

/* ---------- 휴지통 · 자동 백업 ----------
   지운 서류·일정·메모는 30일 동안 휴지통에 있다. 백업은 일주일에 한 번, 그 주에 처음 연 사람의 화면이 전체를 한 벌 저장한다(최근 8개). */
const KEEP=30*864e5,WEEK=7*864e5;
let trashList=null,bkInfo=null,bkTried=false;
const allTrash=async()=>(await getDocs(collection(db,"rooms",ui.room,"trash"))).docs.map(x=>Object.assign({},x.data(),{id:x.id}));
async function loadTrash(){
  const room=ui.room;
  try{
    const r=await Promise.all([allTrash(),getDoc(refOf("meta","backup"))]);if(room!==ui.room)return;
    trashList=r[0].filter(t=>t.data&&clock()-(t.at||0)<KEEP).sort((x,y)=>(y.at||0)-(x.at||0));
    bkInfo=r[1].exists()?r[1].data():{list:[]};
  }catch(e){console.error("[업무 노트] 휴지통 불러오기 실패",e);trashList=[];bkInfo=null;toast("불러오지 못했어요. 잠시 뒤 다시 열어 주세요.")}
  if(ui.trash)renderPanel();
}
function trashHtml(){
  let h='<div class="band neutral"><span>휴지통 · 백업</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body">';
  if(!trashList)return h+'<p class="empty">불러오는 중…</p></div>';
  h+='<section class="sr"><h5>휴지통 '+trashList.length+"건</h5>";
  h+=trashList.length?'<ul class="trl">'+trashList.map(t=>{const d=t.data,nm=t.c==="docs"?d.title||"제목 없는 서류":t.c==="events"?d.title:d.text;
    return '<li><span class="t">'+esc(String(nm||"").slice(0,120))+"<small>"+esc([t.c==="docs"?typeName(d.type):t.c==="events"?"일정 "+evWhen(d):"메모",(t.by||"이름 없는 팀원")+"님이 "+stampText(t.at)+" 삭제"].join(" · "))+'</small></span><button type="button" class="ghost" data-act="trback" data-id="'+esc(t.id)+'">되살리기</button></li>'}).join("")+"</ul>":'<p class="hint">비어 있어요.</p>';
  h+='<p class="hint">지운 지 30일이 지나면 사라져요.</p></section><section class="sr"><h5>자동 백업</h5>';
  const l=(bkInfo&&bkInfo.list||[]).slice().reverse();
  h+=l.length?'<ul class="trl">'+l.map(k=>'<li><span class="t">'+esc(longDate(k.d))+"<small>서류 "+(+k.docs)+" · 일정 "+(+k.events)+" · 메모 "+(+k.memos)+'</small></span><button type="button" class="ghost" data-act="bkget" data-k="'+esc(k.d)+'">엑셀로 받기</button></li>').join("")+"</ul>":'<p class="hint">아직 백업이 없어요.</p>';
  return h+'<p class="hint">일주일에 한 번 저절로 저장하고 최근 8개를 남겨요. 엑셀은 읽기용이라 다시 넣을 수는 없어요.</p></section><section class="sr"><h5>복구 파일</h5><div class="bkb"><button type="button" class="btn" data-act="bkfile">복구 파일 받기</button><button type="button" class="ghost" data-act="bkload">복구 파일로 되살리기</button><input type="file" id="bkIn" accept=".json,application/json" hidden aria-label="복구 파일 고르기"></div><p class="hint">자동 백업은 사이트와 같은 저장소에 있어서, 저장소가 통째로 없어지면 함께 사라져요. 한 달에 한 번쯤 복구 파일을 받아 학교 PC에 두세요. 팀 자료가 모두 들어 있으니 남에게 보내지 마세요. 되살릴 때는 지금 없는 것만 넣고, 있는 것은 바꾸지 않아요.</p></section></div>';
}
/* 복구 파일: 서류(완료 보관까지)·일정·메모 전체를 한 파일로 받는다. 되살릴 때는 지금 없고 휴지통에도 없는 것만 넣는다 */
const BKC=[["docs","서류"],["events","일정"],["memos","메모"]];let bkAdd=null,bkProg=null,bkCm=null;
async function bkAll(){flushAll();return Promise.all(BKC.map(c=>getDocs(collection(db,"rooms",ui.room,c[0])).then(s=>s.docs.map(x=>{const o=Object.assign({},x.data(),{id:x.id});delete o.ut;return o}))))}
async function bkFile(){
  const l=await bkAll(),o={app:"review-note",v:1,at:clock()};BKC.forEach((c,i)=>{o[c[0]]=l[i]});if(S.prog)o.progs=S.prog;if(S.cmt)o.cmts=S.cmt;
  const u=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:"application/json"})),n=document.createElement("a");n.href=u;n.download="업무노트_복구파일_"+TODAY+".json";document.body.appendChild(n);n.click();n.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
  toast("복구 파일을 받았어요. 서류 "+l[0].length+", 일정 "+l[1].length+", 메모 "+l[2].length+"건이 들어 있어요.");
}
async function bkRead(f){
  let o=null;try{o=JSON.parse(await f.text())}catch(e){}
  if(!o||o.app!=="review-note"||!BKC.every(c=>Array.isArray(o[c[0]]))){toast("업무 노트의 복구 파일이 아니에요. '복구 파일 받기'로 받은 파일을 골라 주세요.");return}
  const room=ui.room,r=await Promise.all([bkAll(),allTrash()]);if(room!==ui.room)return;const bin=new Set(r[1].map(t=>t.id));let skip=0;
  bkAdd=BKC.map((c,i)=>{const have=new Set(r[0][i].map(x=>x.id));return o[c[0]].filter(x=>{if(!x||typeof x!=="object"||typeof x.id!=="string"||!/^[\w-]{1,60}$/.test(x.id)||have.has(x.id))return false;if(bin.has(x.id)){skip++;return false}return true})});
  bkProg=!S.prog&&o.progs&&o.progs.m&&typeof o.progs.m==="object"?o.progs:null;bkCm=!cmAll().length&&o.cmts&&o.cmts.c&&typeof o.cmts.c==="object"&&Object.values(o.cmts.c).some(Boolean)?{c:o.cmts.c,p:o.cmts.p||{}}:null;
  const n=bkAdd.map(x=>x.length),all=n[0]+n[1]+n[2]+(bkProg?1:0)+(bkCm?1:0),nm=bkAdd[0].map(x=>x.title||"제목 없는 서류").concat(bkAdd[1].map(x=>"일정: "+x.title),bkAdd[2].map(x=>"메모: "+cut(x.text,30)),bkProg?["프로그램(사업단) 진행 상황 "+Object.keys(bkProg.m).length+"개"]:[],bkCm?["위원회 "+Object.values(bkCm.c).filter(Boolean).length+"개와 위원 명단"]:[]),bin2=skip?" 휴지통에 있는 "+skip+"건은 빼요.":"";
  if(!all){bkAdd=null;toast("파일에 있는 것이 모두 지금 노트에 있어요. 되살릴 것이 없어요."+bin2);return}
  $("ask").innerHTML='<h3 id="askT">지금 없는 '+all+"건을 되살릴까요?</h3><p>"+esc((o.at?stampText(o.at)+"에 받은 파일이에요. ":"")+BKC.map((c,i)=>n[i]?c[1]+" "+n[i]+"건":"").concat(bkProg?["프로그램 진행 상황"]:[],bkCm?["위원회 명단"]:[]).filter(Boolean).join(", ")+"이 노트에 없어요. 있는 것은 바꾸지 않아요."+bin2)+'</p><ol class="ask-l">'+nm.slice(0,6).map(t=>"<li>"+esc(cut(t,60))+"</li>").join("")+"</ol>"+(all>6?"<p>외 "+(all-6)+"건</p>":"")+'<div class="ask-b"><button type="button" class="ghost" data-act="bkrestore">되살리기</button><button type="button" class="btn" data-act="askno" autofocus>취소</button></div>';
  $("ask").showModal();
}
function bkRestore(){
  const l=bkAdd;bkAdd=null;if(!l)return;let n=0;
  l.forEach((x,i)=>x.forEach(o=>{const c=BKC[i][0],v=c==="memos"?Object.assign({text:"",by:"",ts:0},o):shape(c,o.id,o);delete v.ut;create(c,v);n++}));if(bkProg){const v=Object.assign({},bkProg,{ut:serverTimestamp()});bkProg=null;track(setDoc(refOf("meta","progs"),v)).catch(werr);n++}if(bkCm){const v=Object.assign({},bkCm,{ut:serverTimestamp()});bkCm=null;track(setDoc(refOf("meta","cmts"),v)).catch(werr);n++}toast(n+"건을 되살렸어요.");
}
async function autoBackup(){
  if(bkTried||!memosLoaded||!meta.docs||!meta.events||meta.docs.fromCache||meta.events.fromCache||!S.docs.length)return;
  bkTried=true;const room=ui.room,ref=(c,id)=>doc(db,"rooms",room,c,id);
  try{
    const m=await getDoc(ref("meta","backup")),info=m.exists()?m.data():{list:[]};
    if(clock()-(info.last||0)<WEEK||room!==ui.room)return;
    const clean=l=>l.map(o=>{const c=Object.assign({},o);delete c.ut;return c}),d=TODAY;
    const all=(await getDocs(collection(db,"rooms",room,"docs"))).docs.map(x=>shape("docs",x.id,x.data()));      /* 완료 보관까지 전부 */
    const txt=JSON.stringify({docs:clean(all),events:clean(S.events),memos:clean(S.memos),progs:S.prog||null,cmts:S.cmt||null}),parts=Math.ceil(txt.length/250000);
    const n={d:d,parts:parts,docs:all.length,events:S.events.length,memos:S.memos.length};
    for(let i=0;i<parts;i++)await setDoc(ref("backup",d+"-"+i),{t:txt.slice(i*250000,(i+1)*250000)});
    const list=(info.list||[]).filter(k=>k.d!==d).concat([n]),old=list.slice(0,-8);
    await setDoc(ref("meta","backup"),{last:clock(),list:list.slice(-8)});
    for(const k of old)for(let i=0;i<k.parts;i++)await deleteDoc(ref("backup",k.d+"-"+i));
    if(room===ui.room)for(const t of await allTrash())if(clock()-(t.at||0)>=KEEP)await deleteDoc(ref("trash",t.id));
  }catch(e){console.error("[업무 노트] 자동 백업 실패",e)}
}
async function getBackup(d){
  const k=(bkInfo&&bkInfo.list||[]).find(x=>x.d===d);if(!k)return;let t="";
  for(let i=0;i<k.parts;i++){const s=await getDoc(refOf("backup",d+"-"+i));if(!s.exists())throw new Error("백업 조각 없음");t+=s.data().t}
  const o=JSON.parse(t);saveBook(o.docs.map(x=>shape("docs","_",x)),o.events,o.memos,"업무노트_백업_"+d+".xlsx");toast("백업을 엑셀로 내려받았어요.");
}

/* ---------- 메뉴 (꾸미기 · 주소 복사 · 내보내기) ---------- */
const MSVG=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+"</svg>";
const REPI='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a5 5 0 0 1 8.6-2.6L13 5.8M13 2.8v3h-3M13 9a5 5 0 0 1-8.6 2.6L3 10.2M3 13.2v-3h3"/></svg>';
const MI={cmd:MSVG('<path d="M13 3 5 13.5h6L10.5 21 19 10.5h-6z"/>'),bell:MSVG('<path d="M18 16v-5a6 6 0 1 0-12 0v5l-1.5 2h15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),keys:MSVG('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"/>'),look:MSVG('<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5 1-2 2.5-2H18a3 3 0 0 0 3-3c0-4.4-4-9-9-9z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/>'),
  share:MSVG('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  trash:MSVG('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>'),
  offk:MSVG('<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/><path d="M12 9.5v5M9.8 12.4 12 14.6l2.2-2.2"/>'),
  widget:MSVG('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M9 20.5h6M14 7.5h4v5h-4z"/>'),
  stat:MSVG('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
  down:MSVG('<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14"/>')};
/* 끊겨도 남기기 켜고 끄기: 저장 방식은 시작할 때 정해지므로 바꾼 뒤 사이트를 다시 연다. 끄면 이 기기에 남긴 자료를 지운다 */
function unsent(){return busy()||[meta.docs,meta.events,meta.done].some(m=>m&&m.hasPendingWrites)}
async function restart(msg){flushAll();for(let i=0;i<40&&unsent();i++)await new Promise(r=>setTimeout(r,100));try{sessionStorage.setItem(KEY+"-say",msg)}catch(e){}location.reload()}
function setOffk(){
  if(navigator.onLine===false){toast("인터넷이 연결된 뒤에 바꿔 주세요.");return}
  if(!OFFK){lsSet(KEY+"-offline","1");lsSet(KEY+"-wipe",null);restart("이제 인터넷이 끊겨도 적은 내용이 이 기기에 남아요.");return}
  if(unsent()){toast("아직 올라가지 않은 내용이 있어요. 잠시 뒤에 꺼 주세요.");return}
  lsSet(KEY+"-offline",null);lsSet(KEY+"-wipe","1");restart("끊겨도 남기기를 끄고, 이 기기에 남긴 자료를 지웠어요.");
}
const WVER="1.0.0";           /* 나눠 주는 위젯 설치 파일의 버전 */
function menuHtml(){
  const it=(act,ic,t,s,c)=>'<li'+(c?' class="'+c+'"':"")+'><button type="button" data-act="'+act+'">'+ic+"<span><b>"+t+"</b><small>"+s+"</small></span></button></li>";
  return '<div class="band neutral"><span>메뉴</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body"><ul class="mn">'+
    it("look",MI.look,"꾸미기","색과 글꼴, 내 이름과 이름 색을 바꿔요")+
    it("share",MI.share,"주소 복사","팀원에게 보낼 사이트 주소를 복사해요")+
    it("cmd",MI.cmd,"찾기 · 기능 실행"+(FINE?" <kbd>Ctrl K</kbd>":""),"서류를 찾거나 기능을 바로 열고, 한 줄로 등록해요")+
    it("stats",MI.stat,"통계","달마다 들어온 건수와 반송, 자주 틀리는 항목을 봐요")+
    it("export",MI.down,"엑셀로 내보내기","모든 서류와 일정을 xlsx 파일로 받아요")+
    it("offk",MI.offk,'인터넷이 끊겨도 남기기<em class="onoff'+(OFFK?" on":"")+'">'+(OFFK?"켜짐":"꺼짐")+"</em>","적은 내용을 이 기기에 저장해 두었다가 다시 연결되면 올려요. 여럿이 함께 쓰는 PC에서는 끄세요")+
    (remCan()?it("remind",MI.bell,'일정 미리 알림<em class="onoff'+(remOn()?" on":"")+'">'+(remOn()?"켜짐":"꺼짐")+"</em>","사이트가 켜져 있는 동안 일정 "+REMB+"분 전에 PC 알림으로 알려 줘요","keyonly"):"")+
    it("keys",MI.keys,"단축키","자판으로 더 빠르게 쓰는 방법이에요","keyonly")+
    it("trash",MI.trash,"휴지통 · 백업","지운 것을 되살리거나 지난 백업을 받아요")+
    '<li class="pconly"><a href="download/UpmuNoteWidget-Setup.exe" download data-act="wdl">'+MI.widget+"<span><b>바탕화면 위젯 받기</b><small>윈도우 PC용 설치 파일(버전 "+WVER+", 약 100MB)이에요. 이 메뉴에서 받은 것만 쓰세요. 설치할 때 보호 경고가 뜨면 멈추고 사업단 담당자에게 먼저 확인하세요</small></span></a></li></ul></div>";
}
function panelOn(){return PANELS.some(k=>ui[k])}

/* ---------- 자주 틀리는 항목: 검토 사항을 낱말로 묶어 많이 나온 순서로 보여 준다 ---------- */
const CATS=[
  {n:"누락 · 미첨부",w:["누락","빠짐","빠졌","빠져","없음","없습","미첨부","미제출","미기재","미작성","안 붙","첨부 필요","첨부필요"]},
  {n:"불일치",w:["불일치","다름","다르","다릅","상이","맞지 않","안 맞","차이"]},
  {n:"금액 · 예산",w:["금액","단가","합계","산출","예산","수량","비목","강사료","수당","단위","부가세","원가"]},
  {n:"날짜 · 기간",w:["날짜","일자","기간","결의일","기한","일정","요일","시간"]},
  {n:"증빙 서류",w:["증빙","영수증","견적서","거래명세","검수","계약서","통장","사진","명단","이력서","출석부","결과보고"]},
  {n:"서명 · 결재",w:["서명","날인","도장","결재","직인"]},
  {n:"오탈자 · 서식",w:["오타","오탈자","서식","양식","표기","띄어","맞춤법","글자","번호"]},
  {n:"인원 · 대상",w:["인원","학생","참여","대상","학과","명 "]},
  {n:"내용 확인 · 보완",w:["확인","불명확","모르겠","보완","구체","근거","설명","수정","재작성","불가"]}
];
function statsData(){
  const since=ui.stDays?ymd(new Date(clock()-ui.stDays*864e5)):"";
  const docs=S.docs.filter(d=>(ui.stType==="all"||d.type===ui.stType)&&(!since||(d.date||"")>=since));
  const g={},dept={};let total=0;
  docs.forEach(d=>d.items.forEach(i=>{
    const t=norm(i.text);if(!t.trim())return;total++;
    const hit=CATS.filter(c=>c.w.some(w=>t.indexOf(w)>=0)).map(c=>c.n);
    (hit.length?hit:["그 밖"]).forEach(n=>{(g[n]=g[n]||[]).push({d:d,i:i})});
    deptList(d.dept).forEach(n=>{dept[n]=(dept[n]||0)+1});
  }));
  return {docs:docs.length,total:total,cats:Object.keys(g).map(n=>({n:n,list:g[n]})).sort((x,y)=>(x.n==="그 밖")-(y.n==="그 밖")||y.list.length-x.list.length),
    dept:Object.keys(dept).map(n=>[n,dept[n]]).sort((x,y)=>y[1]-x[1]).slice(0,5)};
}
function statsHtml(){
  const r=statsData(),chip=(act,k,t,on)=>'<button type="button" class="fo" data-act="'+act+'" data-k="'+k+'" aria-pressed="'+on+'">'+t+"</button>";
  let h='<div class="band neutral"><span>통계</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body">'+segHtml("sttab",ui.stTab,[["mon","월별"],["cat","자주 틀리는 항목"]])+
    '<div class="opts">'+chip("sttype","all","전체",ui.stType==="all")+TYPES.map(t=>chip("sttype",t.k,t.name,ui.stType===t.k)).join("")+"</div>";
  if(ui.stTab==="mon")return h+monHtml()+"</div>";
  h+='<div class="opts">'+[[0,"전체 기간"],[30,"최근 30일"],[90,"최근 90일"]].map(p=>chip("stdays",p[0],p[1],ui.stDays===p[0])).join("")+"</div>";
  if(!r.total)return h+'<p class="empty">이 조건에 맞는 검토 사항이 아직 없어요.</p></div>';
  const max=Math.max.apply(null,r.cats.map(c=>c.list.length));
  h+='<p class="hint">서류 '+r.docs+"건에 적힌 검토 사항 "+r.total+'건을 낱말로 묶었어요. 한 항목이 여러 묶음에 들어갈 수 있어요.</p><ul class="stl">';
  r.cats.forEach(c=>{
    const open=ui.stOpen===c.n;
    h+='<li><button type="button" class="stc" data-act="stcat" data-k="'+esc(c.n)+'" aria-expanded="'+open+'"><span class="sn">'+esc(c.n)+'</span><span class="sb"><i style="width:'+Math.max(4,Math.round(c.list.length/max*100))+'%"></i></span><b>'+c.list.length+"건</b></button>";
    if(open){h+='<ul class="ste">';c.list.slice(0,30).forEach(o=>{h+='<li><button type="button" class="ev-doc" data-act="open" data-id="'+o.d.id+'"><span class="sq '+o.d.type+'"></span><span class="t">'+esc(o.i.text)+"<small>"+esc([o.d.title||"제목 없는 서류",o.d.dept,o.d.date?shortDate(o.d.date):""].filter(Boolean).join(" · "))+"</small></span></button></li>"});
      h+="</ul>"+(c.list.length>30?'<p class="hint">앞의 30건만 보여요.</p>':"")}
    h+="</li>";
  });
  h+="</ul>";
  if(r.dept.length)h+='<div class="sr"><h5>검토 사항이 많은 부서</h5><p class="std">'+r.dept.map(d=>esc(d[0])+" <b>"+d[1]+"건</b>").join(", ")+"</p></div>";
  return h+"</div>";
}

let panelMode="";
function renderPanel(remote){
  const sc=$("pscrim"),mode=ui.day?"day":ui.keys?"keys":ui.menu?"menu":ui.trash?"trash":ui.stats?"stats":ui.search?"search":ui.talk?"talk":ui.feed?"feed":ui.people?"people":"";
  sc.classList.toggle("attop",mode==="search"||mode==="talk"||mode==="menu");$("psheet").classList.toggle("tkbox",mode==="talk");$("psheet").classList.toggle("pday",mode==="day");
  if(!mode){panelMode="";sc.hidden=true;if(!ui.open&&!ui.big)document.documentElement.style.overflow="";return}
  if(mode==="search"&&panelMode==="search"&&$("srRes")){$("srRes").innerHTML=searchHtml();return}   /* 입력칸은 그대로 두고 결과만 바꾼다 */
  if(mode==="talk"&&panelMode==="talk"&&$("tkList")){const l=$("tkList"),near=l.scrollHeight-l.scrollTop-l.clientHeight<60;l.innerHTML=talkHtml();if(near)talkBottom();return}
  const b0=$("psheet").querySelector(".sheet-body"),top0=panelMode===mode&&b0?b0.scrollTop:0;
  const panelSame=panelMode===mode;panelMode=mode;
  const ph=mode==="day"?dayHtml():mode==="keys"?keysHtml():mode==="menu"?menuHtml():mode==="trash"?trashHtml():mode==="stats"?statsHtml():mode==="search"?searchShell():mode==="talk"?talkShell():mode==="feed"?feedHtml():peopleHtml();
  if(!(remote&&!sc.hidden&&panelSame&&$("psheet").__h===ph)){$("psheet").innerHTML=ph;$("psheet").__h=ph}
  $("psheet").setAttribute("aria-label",mode==="day"?"오늘 할 일":mode==="keys"?"단축키":mode==="menu"?"메뉴":mode==="trash"?"휴지통과 백업":mode==="stats"?"통계":mode==="search"?"검색":mode==="talk"?"팀 대화":mode==="feed"?"알림":"사람별 진행 업무");
  sc.hidden=false;document.documentElement.style.overflow="hidden";
  const b1=$("psheet").querySelector(".sheet-body");if(b1&&top0)b1.scrollTop=top0;
  if(mode==="talk")talkBottom();
}
function closePanel(){ui.feed=false;ui.people=false;ui.search=false;ui.talk=false;ui.tq="";ui.menu=false;ui.stats=false;ui.trash=false;ui.day=false;ui.keys=false;renderPanel()}
function nameHint(){if(ui.name||ui.hinted)return;ui.hinted=true;toast("이름을 저장하면 누가 등록했는지 표시돼요. 메뉴의 꾸미기에서 정할 수 있어요.")}

let soonT=0,typeT=0;
function renderSoon(){if(!soonT)soonT=setTimeout(()=>{soonT=0;whenUp("all",()=>renderAll(true))},0)}      /* 여러 자료가 한꺼번에 들어와도 한 번만 그린다 */
function listSoon(){clearTimeout(typeT);typeT=setTimeout(()=>{renderCal();renderDay();renderTabs();renderList()},140)}      /* 서류 창에서 글자를 적는 동안 뒤쪽 목록은 잠깐 쉴 때 그린다 */
function renderAll(fromRemote){
  clearTimeout(typeT);renderCal();renderDay();renderTabs();renderList();renderPanel(fromRemote);
  renderSheet(fromRemote);
}

/* ---------- 팀 게시판 (주소 하나 + 팀 암호) ---------- */
const TEAM=KEY+"-team";
function readCode(s){const t=String(s||"").trim().split("#").pop();return /^[A-Za-z0-9]{24,64}$/.test(t)?t:""}
/* 암호 자체는 저장하지 않고, 암호에서 만든 값만 이 기기에 둔다 */
async function keyOf(pass){
  const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("review-note|"+pass.normalize("NFKC")));
  return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,"0")).join("");
}
/* 예전 방식(비밀 주소)으로 쓰던 공간: 들어간 뒤 팀 게시판으로 옮긴다 */
function csv(k){return String(lsGet(k)||"").split(",").map(readCode).filter(Boolean)}
function oldRooms(){
  const set=new Set(csv(KEY+"-old"));
  [lsGet(KEY+"-room"),location.hash.slice(1)].map(readCode).filter(Boolean).forEach(c=>set.add(c));
  const list=[...set];lsSet(KEY+"-old",list.join(",")||null);return list;
}
let moving=false;
async function moveOld(){
  if(moving||!db)return;
  const room=ui.room,done=csv(KEY+"-moved"),todo=OLD.filter(c=>c!==room&&!done.includes(c));
  if(!todo.length)return;
  moving=true;let n=0;
  try{
    for(const old of todo){
      for(const c of ["docs","events"]){
        const got=await Promise.all([getDocs(collection(db,"rooms",old,c)),getDocs(collection(db,"rooms",room,c))]);
        const have=new Set(got[1].docs.map(d=>d.id)),add=got[0].docs.filter(d=>!have.has(d.id));
        await Promise.all(add.map(d=>setDoc(doc(db,"rooms",room,c,d.id),d.data())));
        n+=add.length;
      }
      done.push(old);lsSet(KEY+"-moved",done.join(","));
    }
    if(n&&ui.room===room)toast("전에 쓰던 공간의 내용 "+n+"건을 팀 게시판으로 옮겼어요.");
  }catch(e){console.error("[검토노트] 옮기기 실패",e)}
  moving=false;
}
let passCode="";
function gateState(busy,err,ask){
  $("passBtn").disabled=busy;$("passInput").disabled=busy||ask;$("passBtn").textContent=busy?"확인 중…":"들어가기";
  $("gateErr").textContent=err||"";$("gateErr").hidden=!err;$("gateNew").hidden=!ask;
  $("gateNew").querySelectorAll("button").forEach(b=>{b.disabled=busy});
}
async function tryPass(pass){
  if(pass.length<4){gateState(false,"팀 암호는 4자 이상이에요. 다시 확인해 주세요.",false);$("passInput").focus();return}
  gateState(true,"",false);
  try{
    const code=await keyOf(pass),snap=await getDoc(doc(db,"rooms",code,"meta","info"));
    if(snap.exists()){gateState(false,"",false);join(code)}
    else{passCode=code;gateState(false,"",true)}
  }catch(e){console.error("[검토노트] 암호 확인 실패",e);gateState(false,"게시판에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.",false)}
}
async function startTeam(){
  if(!passCode)return;
  gateState(true,"",true);
  try{await setDoc(doc(db,"rooms",passCode,"meta","info"),{created:clock()});const c=passCode;gateState(false,"",false);join(c);toast("팀 게시판을 열었어요. 팀원에게 사이트 주소와 암호를 알려 주세요.")}
  catch(e){console.error("[검토노트] 게시판 시작 실패",e);gateState(false,"게시판을 시작하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.",true)}
}
function join(code){passCode="";$("passInput").value="";lsSet(TEAM,code);enter(code)}
function tabIntoView(){
  const t=$("tabs"),x=t.querySelector('[aria-selected="true"]');if(!x)return;
  const a=x.getBoundingClientRect(),c=t.getBoundingClientRect();
  if(a.left<c.left)t.scrollLeft-=c.left-a.left+8;else if(a.right>c.right)t.scrollLeft+=a.right-c.right+8;
}
function enter(code){
  ui.room=code;bkTried=false;memosLoaded=false;ui.open=null;ui.leaveAsk=false;
  if(location.hash)history.replaceState(null,"",location.pathname+location.search);
  $("gate").hidden=true;$("main").hidden=false;$("note").hidden=false;$("topBtns").hidden=false;$("leaveBtn").textContent="이 기기에서 나가기";
  document.querySelectorAll(".top .ib,#sync,.bdlink,#topQw").forEach(e=>{e.hidden=false});
  renderName();connect();renderAll();tabIntoView();moveOld();
}
function showGate(){
  flushAll();
  ui.big=false;ui.lq="";ui.nav=[];renderBig();
  unsub.forEach(f=>f());unsub=[];ui.room="";S.docs=[];S.events=[];S.log=[];ui.people=false;ui.feed=false;ui.search=false;ui.talk=false;ui.menu=false;ui.stats=false;ui.trash=false;ui.day=false;ui.keys=false;ui.did=ui.hist=null;ui.pick=null;document.body.classList.remove("picking");$("pbar").hidden=true;trashList=bkInfo=null;S.talk=[];S.prog=null;progOk=false;S.cmt=null;cmOk=false;ui.q="";panelMode="";$("pscrim").hidden=true;renderBell();
  $("topBtns").hidden=true;$("gate").hidden=false;$("main").hidden=true;$("note").hidden=true;$("nameBar").hidden=true;$("failBar").hidden=true;
  document.querySelectorAll(".top .ib,#sync,.bdlink,#topQw").forEach(e=>{e.hidden=true});S.memos=[];memosLoaded=false;closeTopRes(true);
  $("dock").hidden=true;document.body.classList.remove("docked");
  passCode="";$("passInput").value="";$("passInput").type="password";$("passShow").checked=false;gateState(false,"",false);
  $("gateOld").hidden=!OLD.filter(c=>!csv(KEY+"-moved").includes(c)).length;
}
function copyLink(){
  const url=location.origin+location.pathname;
  const ok=()=>toast("주소를 복사했어요. 팀 암호는 따로 알려 주세요.");
  const no=()=>toast("복사하지 못했어요. 주소창의 주소를 그대로 복사해 주세요.");
  try{navigator.clipboard.writeText(url).then(ok,no)}catch(e){no()}
}

/* ---------- 목록 보기 방식: 목록 · 표 · 보드 (기기마다 기억) ---------- */
const VSVG=d=>'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+"</svg>";
const VIEWS=[["list","목록",VSVG('<path d="M5.5 3.8H14M5.5 8H14M5.5 12.2H14"/><path d="M2 3.8h.6M2 8h.6M2 12.2h.6"/>')],["table","표",VSVG('<rect x="1.8" y="2.6" width="12.4" height="10.8" rx="1.8"/><path d="M1.8 6.2h12.4M1.8 9.8h12.4M6 6.2v7.2"/>')],["board","보드",VSVG('<rect x="1.8" y="2.6" width="3.4" height="10.8" rx="1.2"/><rect x="6.3" y="2.6" width="3.4" height="7.4" rx="1.2"/><rect x="10.8" y="2.6" width="3.4" height="9" rx="1.2"/>')]];
function setView(k){if(!VIEWS.some(v=>v[0]===k))return;ui.view=k;lsSet(KEY+"-view",k==="list"?null:k);if(k==="board")ui.fSt="";ui.pg=1;renderList();listStart()}
function viewHtml(){return '<div class="vw" role="group" aria-label="보기 방식">'+VIEWS.map(v=>'<button type="button" data-act="view" data-k="'+v[0]+'" aria-pressed="'+(ui.view===v[0])+'" title="'+v[1]+(FINE?"로 보기 (V)":"로 보기")+'">'+v[2]+"<span>"+v[1]+"</span></button>").join("")+"</div>"}
const stKey=d=>d.done?"done":fixed(d)?"fixed":d.status;
/* 표: 칸 이름을 누르면 그 칸으로 정렬한다. 한 번 더 누르면 거꾸로, 세 번째는 원래 순서 */
const TCOL=[
  {k:"date",n:"처리일",v:d=>d.date||"",h:d=>d.date?shortDate(d.date):"",dn:1},
  {k:"title",n:"건명",v:d=>norm(d.title)},
  {k:"cat",n:"비목",exp:1,v:d=>d.ckCat||"힣",h:d=>esc(d.ckCat)},
  {k:"dept",n:"부서",v:d=>d.dept||"힣",h:d=>esc(d.dept)},
  {k:"st",n:"상태",v:d=>({review:0,"return":1,fixed:2})[stKey(d)],h:d=>'<span class="st '+stKey(d)+'">'+stName(d)+"</span>"},
  {k:"ck",n:"서류",exp:1,v:d=>{const c=ckCount(d);return d.ckCat&&c.all?c.ok/c.all:-1},h:d=>d.ckCat?ckMeter(d):""},
  {k:"it",n:"수정",v:d=>d.items.length?d.items.filter(i=>i.ok).length/d.items.length:2,h:d=>d.items.length?d.items.filter(i=>i.ok).length+"/"+d.items.length:""},
  {k:"cf",n:"확인",v:d=>cfOf(d).join()||"힣",h:d=>cfOf(d).map(whoChip).join("")},
  {k:"by",n:"등록",v:d=>d.by||"힣",h:d=>d.by?whoChip(d.by):""},
  {k:"at",n:"마지막 변경",v:d=>lastAt(d),h:d=>lastAt(d)?feedTime(lastAt(d)):"",dn:1}
];
function tableSort(l){const c=TCOL.find(x=>x.k===ui.sort.k);if(!c)return l;const s=ui.sort.d;return l.map((d,i)=>[d,c.v(d),i]).sort((x,y)=>(typeof x[1]==="string"?x[1].localeCompare(y[1],"ko"):x[1]-y[1])*s||x[2]-y[2]).map(x=>x[0])}
function tableHtml(l,ts,hit){
  const tw=twins(l);
  const cs=TCOL.filter(c=>!c.exp||ui.tab==="exp");
  return '<li class="tbw"><table class="tb-l"><thead><tr>'+(ui.pick?"<th class=\"tpk\"><span class=\"vhid\">고르기</span></th>":"")+cs.map(c=>{const on=ui.sort.k===c.k;return '<th class="x-'+c.k+'" aria-sort="'+(on?ui.sort.d>0?"ascending":"descending":"none")+'"><button type="button" data-act="tsort" data-k="'+c.k+'">'+c.n+'<i aria-hidden="true">'+(on?ui.sort.d>0?"▲":"▼":"")+"</i></button></th>"}).join("")+"</tr></thead>"+
    [["고정",l.filter(d=>d.pin)],["그 밖의 서류",l.filter(d=>!d.pin)]].filter(g=>g[1].length).map((g,i,gs)=>"<tbody>"+(gs.length>1?'<tr class="tgr"><th scope="colgroup" colspan="'+(cs.length+(ui.pick?1:0))+'">'+g[0]+" <b>"+g[1].length+"</b></th></tr>":"")+g[1].map(d=>{const s=splitTitle(d.title),t=x=>ts.length?hl(x,ts):esc(x),on=ui.pick&&ui.pick.has(d.id),rd=rtDays(d)||idleDays(d);
      return '<tr data-act="'+(ui.pick?"pk":"open")+'" data-id="'+d.id+'"'+(on||d.pin?' class="'+((d.pin?"pinned":"")+(on?" on":"")).trim()+'"':"")+">"+(ui.pick?'<td class="tpk"><i class="pk'+(on?" on":"")+'">'+CHECK+"</i></td>":"")+cs.map(c=>c.k==="title"
        ?'<td class="x-title"><div class="tt-c">'+(ui.pick?"":pinBtn("docs",d.id,d.pin,d.title||"제목 없는 서류"))+'<div class="tt-w"><button type="button" class="tt-b" data-act="'+(ui.pick?"pk":"open")+'" data-id="'+d.id+'"'+(ui.pick?' aria-pressed="'+!!on+'"':"")+' title="'+esc(d.title)+'">'+(docChanged(d)?'<i class="nwd"></i>':"")+(d.pin&&ui.pick?'<i class="tpin" title="고정">'+PIN+"</i>":"")+"<b>"+pen(d.pin,s[1]?t(s[1]):"제목 없는 서류")+"</b>"+(s[0]?"<small"+(tw.has(d.id)?' class="full"':"")+">"+t(s[0])+"</small>":"")+"</button>"+hitHtml(d,ts,hit.get(d.id)||[])+"</div></div></td>"
        :'<td class="x-'+c.k+'">'+(c.h(d)||'<span class="tn0">—</span>')+(c.k==="st"&&rd?'<small class="rd2" title="'+esc(rd.tip)+'">'+rd.t+"</small>":"")+"</td>").join("")+"</tr>"}).join("")+"</tbody>").join("")+"</table></li>";
}
/* 보드: 상태마다 한 칸. 카드를 끌어 옮기면 상태가 바뀐다(휴대폰은 길게 눌러서) */
/* 지금 보이는 목록에서 건명의 뒤쪽이 같은 서류들 */
function twins(l){const m=new Map();l.forEach(d=>{const k=flat(splitTitle(d.title)[1]);if(k)m.set(k,(m.get(k)||[]).concat([d.id]))});const s=new Set();m.forEach(v=>{if(v.length>1)v.forEach(i=>s.add(i))});return s}
const BCOL=[["review","검토중",""],["return","반송",""],["fixed","수정 완료","원본을 다시 확인할 차례"]];
function boardHtml(l,ts,hit){
  const tw=twins(l);
  const card=d=>{const s=splitTitle(d.title),t=x=>ts.length?hl(x,ts):esc(x),on=ui.pick&&ui.pick.has(d.id),rd=rtDays(d)||idleDays(d),c=d.ckCat?ckCount(d):null,ok=d.items.filter(i=>i.ok).length;
    return '<button type="button" class="cd'+(d.pin?" pinned":"")+(on?" on":"")+'" data-act="'+(ui.pick?"pk":"open")+'" data-id="'+d.id+'"'+(ui.pick?' aria-pressed="'+!!on+'"':' data-drag="card" data-did="'+d.id+'"')+">"+(ui.pick?'<i class="pk'+(on?" on":"")+'">'+CHECK+"</i>":"")+
      '<span class="cd-t">'+(docChanged(d)?'<i class="nwd"></i>':"")+(d.pin?'<i class="tpin" title="고정">'+PIN+"</i>":"")+pen(d.pin,s[1]?t(s[1]):"제목 없는 서류")+"</span>"+(s[0]?'<span class="cd-p'+(tw.has(d.id)?" full":"")+'">'+t(s[0])+"</span>":"")+hitHtml(d,ts,hit.get(d.id)||[])+
      '<span class="cd-m">'+esc([d.dept,d.date?shortDate(d.date)+" 처리":""].filter(Boolean).join(" · "))+"</span>"+
      '<span class="cd-f">'+(c&&c.all?"<em>서류 <b>"+c.ok+"</b>/"+c.all+"</em>":"")+(d.items.length?"<em>수정 <b>"+ok+"</b>/"+d.items.length+"</em>":"")+(rd?'<em class="rd2">'+rd.t+"</em>":"")+cfOf(d).map(whoChip).join("")+"</span></button>"};
  return '<li class="bdw"><div class="bd">'+BCOL.map(c=>{const x=l.filter(d=>stKey(d)===c[0]);return '<section class="bdc '+c[0]+'" data-drop="card" data-k="'+c[0]+'" aria-label="'+c[1]+'"><h3><span class="st '+c[0]+'">'+c[1]+"</span><b>"+x.length+"</b>"+(c[2]?"<small>"+c[2]+"</small>":"")+"</h3>"+(x.map(card).join("")||'<p class="bde">없어요</p>')+"</section>"}).join("")+
    (ui.pick?"":'<section class="bdc end" data-drop="card" data-k="done" aria-label="완료"><h3><span>완료</span></h3><p class="bde">카드를 여기로 끌면 완료 보관으로 가요</p></section>')+"</div></li>";
}
function cardMove(id,k,sure){
  const d=docOf(id);if(!d||d.done||stKey(d)===k)return;
  if(k==="done"){run("done",{id:id});return}
  const was={status:d.status,rat:d.rat},left=d.items.filter(i=>!i.ok),re=[];
  const back=()=>{const n=docOf(id);if(!n)return;const u=n.status===now.status&&n.rat===now.rat?Object.assign({},was):{},kept=!Object.keys(u).length&&was.status!==now.status;Object.assign(n,u);
    if(now.rk&&u.status){n.rh=Object.assign({},n.rh,{[now.rk]:null});u["rh."+now.rk]=null}
    if(k==="fixed"){const ids=new Set(left.map(i=>i.id));Object.assign(u,putArr(n,"items",n.items.map(i=>ids.has(i.id)&&i.ok?Object.assign({},i,{ok:false}):i)));re.forEach(q=>{if(((n.ck||{})[q]||{}).s==="ok")Object.assign(u,ckPut(n,q,{s:"re"}))})}
    if(Object.keys(u).length)patch("docs",id,u);renderAll();if(kept)toast(KEPT+".")},now={};
  if(k==="fixed"){
    if(!d.items.length){toast("검토 사항이 없는 서류예요. 검토 사항을 적은 뒤에 '수정 완료'로 옮길 수 있어요.");return}
    /* 끌기만으로 남은 항목이 모두 고친 것이 되지 않게 먼저 물어본다 */
    if(left.length&&!sure){
      $("ask").innerHTML='<h3 id="askT">남은 검토 사항이 '+left.length+"건 있어요</h3><p>"+esc(d.title||"제목 없는 서류")+'</p><ol class="ask-l">'+left.slice(0,6).map(i=>"<li>"+esc(cut(i.text,60))+"</li>").join("")+"</ol>"+(left.length>6?"<p>외 "+(left.length-6)+"건</p>":"")+'<div class="ask-b"><button type="button" class="ghost" data-act="fixall" data-id="'+id+'">모두 고친 것으로 표시</button><button type="button" class="btn" data-act="fixopen" data-id="'+id+'" autofocus>서류 열어 확인하기</button></div>';
      $("ask").showModal();return;
    }
    const q=left.length?putArr(d,"items",d.items.map(i=>i.ok?i:Object.assign({},i,{ok:true}))):{};
    ckRows(d).filter(r=>r.s==="re").forEach(r=>{re.push(r.id);Object.assign(q,ckPut(d,r.id,{s:"ok"}))});
    if(d.status!=="return"){d.status="return";d.rat=clock();q.status="return";q.rat=d.rat}
    now.status=d.status;now.rat=d.rat;patch("docs",id,q);logDoc("edit",d,{w:["fix","검토 사항 "+left.length+"건 모두 수정 완료"]});renderAll();toast(left.length?"검토 사항 "+left.length+"건을 모두 끝난 것으로 표시했어요.":"'수정 완료'로 옮겼어요.",back);return;
  }
  if(k==="return"&&fixed(d)){toast("검토 사항이 모두 끝나서 '수정 완료'에 있어요. 서류를 열어 덜 된 항목의 체크를 풀면 반송으로 돌아가요.");return}
  d.status=k;d.rat=k==="return"?clock():0;const q={status:k,rat:d.rat};if(k==="return")now.rk=rhNew(d,q);const me=k==="return"?autoCf(d,q):"";now.status=k;now.rat=d.rat;
  patch("docs",id,q);logDoc("status",d,{st:k});renderAll();
  toast("'"+STATUS[k]+"'"+ro(STATUS[k])+" 옮겼어요."+(me?" 확인자에 "+me+"도 넣었어요.":""),()=>{const n=docOf(id),u={};if(n&&me&&autoCf(n,u,false))patch("docs",id,u);if(n&&n.status===k)logDoc("status",n,{st:was.status});back()},"",k==="return"&&d.items.some(i=>!i.ok)?{lab:"보낼 글 복사",fn:()=>{const n=docOf(id);if(n&&!makeSend(n,"부서에 보낼 글을 복사했어요. 붙여넣기만 하면 돼요."))toast("보낼 검토 사항이 없어요.")}}:null);
}

/* ---------- 조건 저장: 자주 거르는 조건에 이름을 붙여 두고 한 번에 부른다 (이 기기에만) ---------- */
let favs=(()=>{try{const l=JSON.parse(lsGet(KEY+"-fav")||"[]");return Array.isArray(l)?l.filter(f=>f&&f.n&&TYPES.some(t=>t.k===f.tab)).slice(0,12):[]}catch(e){return []}})();
const favKey=f=>[f.tab,f.st||"",f.dept||"",f.me?1:0,norm(f.q).trim()].join("|");
function favNow(){return {tab:ui.tab,st:ui.fSt,dept:ui.fDept,me:ui.fMe,q:ui.lq.trim()}}
function favName(f){return [typeName(f.tab).replace("지출결의서","지출"),f.dept,f.st==="fixed"?"수정 완료":STATUS[f.st]||"",f.me?"내가 안 본 것":"",f.q?"'"+f.q+"'":""].filter(Boolean).join(" ").slice(0,30)}
function favHtml(on){
  const now=favKey(favNow()),has=favs.some(f=>favKey(f)===now);
  if(ui.favEd!=null)return ["","",'<form class="favf" id="favForm" autocomplete="off"><label for="favIn">이 조건의 이름</label><input id="favIn" type="text" maxlength="30" value="'+esc(ui.favEd)+'"><button class="btn" type="submit">저장</button><button type="button" class="ghost" data-act="favno">취소</button></form>'];
  return [(favs.length?'<div class="favs" role="group" aria-label="저장한 조건">'+favs.map((f,i)=>{const y=favKey(f)===now;return '<span class="fav '+f.tab+(y?" on":"")+'"><button type="button" data-act="fav" data-n="'+i+'" aria-pressed="'+y+'">'+esc(f.n)+"</button>"+(y?'<button type="button" class="fx" data-act="favx" data-n="'+i+'" aria-label="'+esc(f.n)+' 조건 지우기">'+XICON+"</button>":"")+"</span>"}).join("")+"</div>":""),
    (on&&!has&&favs.length<12?'<button type="button" class="link favb" data-act="favadd">이 조건 저장</button>':""),""];
}
function saveFavs(){lsSet(KEY+"-fav",favs.length?JSON.stringify(favs):null)}

/* ---------- 여러 건 고르기: 고른 서류를 한꺼번에 완료·고정·부서·처리일 바꾸기 ---------- */
function setPick(on){ui.pick=on?new Set():null;document.body.classList.toggle("picking",!!on);renderList();renderPick()}
function pickShown(){return [...$("rows").querySelectorAll('[data-act="pk"]'),...$("arch").querySelectorAll('[data-act="pk"]')].map(b=>b.dataset.id).filter((v,i,a)=>a.indexOf(v)===i)}
function renderPick(){
  const b=$("pbar");if(!ui.pick||noDoc()){b.hidden=true;return}
  [...ui.pick].forEach(i=>{if(!docOf(i))ui.pick.delete(i)});
  const l=pickNow().map(docOf),n=l.length,hid=ui.pick.size-n,all=pickShown(),every=all.length>0&&all.every(i=>ui.pick.has(i)),off=n?"":" disabled",pin=l.some(d=>!d.pin),done=n&&l.every(d=>d.done);
  setH(b,'<b class="pn">'+(n?n+"건 고름":"서류를 눌러 고르세요")+(hid?"<small>지금 안 보이는 "+hid+"건은 빼고 해요</small>":"")+'</b><button type="button" class="link" data-act="pkall">'+(every?"모두 풀기":"보이는 것 모두")+'</button><span class="pg">'+
    (done?'<button type="button" class="ghost" data-act="pkundone">다시 진행 중으로</button>':'<button type="button" class="btn" data-act="pkdone"'+off+">완료</button>")+
    '<button type="button" class="ghost" data-act="pkpin" data-k="'+(pin?1:0)+'"'+off+">"+(pin?"고정":"고정 풀기")+"</button>"+
    (n&&l.some(d=>d.pin)&&pin?'<button type="button" class="ghost" data-act="pkpin" data-k="0">고정 풀기</button>':"")+
    '<select id="pkDept" aria-label="고른 서류의 부서 바꾸기"'+off+'><option value="">부서 바꾸기</option>'+DEPTS.map(x=>"<option>"+x+"</option>").join("")+'</select><label class="pkd"><span>처리일</span><input id="pkDate" type="date" aria-label="고른 서류의 처리일 바꾸기"'+off+"></label></span>"+
    '<button type="button" class="x" data-act="pkend" aria-label="고르기 끝내기">'+XICON+"</button>");
  b.hidden=false;
}
/* fn(d)가 돌려준 칸만 바꾸고, 되돌리기를 위해 예전 값과 바꾼 값을 적어 둔다. 조건을 바꿔서 지금 목록에 안 보이는 서류는 빼고 한다 */
function pickNow(){if(!ui.pick)return [];const on=new Set(ui.ord.open.concat(ui.arch||ui.lq.trim()?ui.ord.done:[]));return [...ui.pick].filter(i=>on.has(i)&&docOf(i))}
function bulk(fn,say,kind,w,none){
  const was=[];pickNow().forEach(i=>{const d=docOf(i),p=d&&fn(d);if(!p)return;const o={};Object.keys(p).forEach(k=>{o[k]=d[k]===undefined?(k==="pin"||k==="done"?false:""):d[k]});was.push([d.id,o,p]);Object.assign(d,p);
    if("pin" in p)save("docs",d.id,p);else patch("docs",d.id,p);if(kind)logDoc(kind,d,w?{w:w(d,o)}:null)});
  if(!was.length){toast(none||"바꿀 서류가 없어요.");return 0}
  renderAll();renderPick();
  toast(say(was.length,was),()=>{let n=0,kept=0;was.forEach(([id,o,p])=>{const d=docOf(id),u=d?backTo(d,o,p):o;if(!Object.keys(u).length){kept++;return}n++;if(d)Object.assign(d,u);if("pin" in u)save("docs",id,u);else patch("docs",id,u);
      if(d&&kind==="done")logDoc("undone",d);else if(d&&kind==="undone")logDoc("done",d)});
    renderAll();renderPick();toast((n?n+"건을 되돌렸어요.":"")+(kept?(n?" ":"")+kept+"건은 "+KEPT+".":""))});
  return was.length;
}
let bulkOk=false;
function bulkDone(){
  const l=pickNow().map(docOf).filter(d=>!d.done);if(!l.length){toast(pickNow().length?"고른 서류가 모두 이미 완료됐어요.":"지금 목록에 보이는 고른 서류가 없어요.");return}
  const left=l.map(d=>{const x=leftOf(d);return x.ck.length||x.it.length?[d,x]:null}).filter(Boolean);
  if(left.length&&!bulkOk){
    $("ask").innerHTML='<h3 id="askT">'+(left.length===l.length?"":l.length+"건 가운데 ")+left.length+"건은 아직 덜 끝났어요</h3><ul>"+left.slice(0,6).map(([d,x])=>"<li><b>"+esc(splitTitle(d.title)[1]||"제목 없는 서류")+"</b><span>"+[x.ck.length?"확인 안 한 서류 "+x.ck.length+"건":"",x.it.length?"수정 안 된 검토 사항 "+x.it.length+"건":""].filter(Boolean).join(", ")+"</span></li>").join("")+(left.length>6?"<li><span>외 "+(left.length-6)+"건</span></li>":"")+'</ul><div class="ask-b"><button type="button" class="ghost" data-act="pkdoneok">그래도 모두 완료</button><button type="button" class="btn" data-act="askno" autofocus>다시 보기</button></div>';
    $("ask").showModal();return;
  }
  bulkOk=false;if(bulk(d=>d.done?null:{done:true},n=>n+"건을 완료 보관으로 옮겼어요.","done"))ui.pick.clear();renderList();renderPick();
}

/* ---------- 끌어서 옮기기: 보드의 카드, 달력의 일정. 마우스는 바로, 손가락은 길게 눌러서 ---------- */
let dg=null,dgClick=0;
function dgStart(){
  if(!dg||dg.on)return;
  if(dg.kind==="rng"){dg.on=true;dg.b=dg.a;document.body.classList.add("rging");dg.g=document.createElement("div");dg.g.className="dgt";$("dgl").appendChild(dg.g);const s=window.getSelection&&window.getSelection();if(s&&s.removeAllRanges)s.removeAllRanges();if(dg.touch&&navigator.vibrate)try{navigator.vibrate(12)}catch(e){}dgMove();return}
  const r=dg.s.getBoundingClientRect();dg.on=true;dg.dx=dg.x-r.left;dg.dy=dg.y-r.top;
  const g=dg.g=dg.s.cloneNode(true);g.removeAttribute("data-act");g.removeAttribute("data-drag");g.classList.add("dgg");g.style.width=Math.min(r.width,300)+"px";dg.dx=Math.min(dg.dx,Math.min(r.width,300)-10);$("dgl").appendChild(g);
  dg.s.classList.add("dgs");document.body.classList.add("dging");const s=window.getSelection&&window.getSelection();if(s&&s.removeAllRanges)s.removeAllRanges();
  if(dg.touch&&navigator.vibrate)try{navigator.vibrate(12)}catch(e){}
  dgMove();dg.sc=setInterval(()=>{const b=document.querySelector("#rows .bdw");if(!dg||!dg.on||!b||dg.kind!=="card")return;const q=b.getBoundingClientRect(),was=b.scrollLeft;if(dg.cx>q.right-46)b.scrollLeft+=10;else if(dg.cx<q.left+46)b.scrollLeft-=10;if(b.scrollLeft!==was)dgMove()},16);
}
/* 기간 고르기: 지나간 날까지 칠하고, 포인터 옆에 기간을 적어 준다 */
const rngCell=(x,y)=>{const e=document.elementFromPoint(x,y);return e&&e.closest('[data-drop="ev"][data-d]')};
function rngMove(){
  const o=rngCell(dg.cx,dg.cy);if(o)dg.b=o.dataset.d;const x=dg.a<dg.b?dg.a:dg.b,y=dg.a<dg.b?dg.b:dg.a;rngPaint(x,y);
  dg.g.textContent=x===y?md2(x):rngText(x,y)+" · "+(dGap(x,y)+1)+"일";const w=dg.g.offsetWidth,h=dg.g.offsetHeight;
  dg.g.style.transform="translate("+Math.max(8,Math.min(innerWidth-w-8,dg.touch?dg.cx-w/2:dg.cx+14))+"px,"+Math.max(8,Math.min(innerHeight-h-8,dg.touch?dg.cy-h-34:dg.cy+18))+"px)";
}
function dgMove(){
  if(!dg||!dg.on)return;if(dg.kind==="rng"){rngMove();return}dg.g.style.transform="translate("+(dg.cx-dg.dx)+"px,"+(dg.cy-dg.dy)+"px) rotate(1.2deg)";
  const e=document.elementFromPoint(dg.cx,dg.cy),o=e&&e.closest('[data-drop="'+dg.kind+'"]')||null;
  document.querySelectorAll(".dgo").forEach(n=>{if(n!==o)n.classList.remove("dgo")});if(o)o.classList.add("dgo");dg.o=o;
}
function dgEnd(drop){
  if(!dg)return;const v=dg;clearTimeout(v.t);clearInterval(v.sc);dg=null;if(!v.on)return;
  v.g.remove();document.querySelectorAll(".dgs").forEach(n=>n.classList.remove("dgs"));document.querySelectorAll(".dgo").forEach(n=>n.classList.remove("dgo"));document.body.classList.remove("dging");document.body.classList.remove("rging");dgClick=performance.now();
  if(v.kind==="rng"){if(drop)whenUp("drop",()=>rngSet(v.a,v.b));else rngShow();return}
  if(!drop||!v.o)return;const k=v.o.dataset.k||v.o.dataset.d,id=v.id;
  whenUp("drop",()=>{if(v.kind==="card")cardMove(id,k);else evMove(id,k,v.from)});
}
document.addEventListener("pointerdown",e=>{
  if(dg){dgEnd(false);return}if(e.button||!e.isPrimary)return;const s=e.target.closest&&e.target.closest("[data-drag]");
  if(!s){const c=e.target.closest&&e.target.closest("[data-rng]");if(!c||e.shiftKey||e.ctrlKey||e.metaKey)return;dg={s:c,kind:"rng",a:c.dataset.d,x:e.clientX,y:e.clientY,cx:e.clientX,cy:e.clientY,on:false,touch:e.pointerType!=="mouse"};if(dg.touch)dg.t=setTimeout(dgStart,360);return}
  if(e.target.closest("input,textarea,select,.evf,.chk,.x,.pin"))return;
  const hd=s.closest("[data-d]");dg={s:s,kind:s.dataset.drag,id:s.dataset.did,from:hd?hd.dataset.d:ui.sel,x:e.clientX,y:e.clientY,cx:e.clientX,cy:e.clientY,on:false,touch:e.pointerType!=="mouse"};
  if(dg.touch)dg.t=setTimeout(dgStart,360);
});
document.addEventListener("pointermove",e=>{
  if(!dg||!e.isPrimary)return;dg.cx=e.clientX;dg.cy=e.clientY;
  if(!dg.on){const m=Math.hypot(e.clientX-dg.x,e.clientY-dg.y);if(dg.touch){if(m>10)dgEnd(false);return}if(m<6)return;if(dg.kind==="rng"){const o=rngCell(dg.cx,dg.cy);if(!o||o.dataset.d===dg.a)return}dgStart()}
  dgMove();
});
document.addEventListener("pointerup",()=>dgEnd(true));
document.addEventListener("pointercancel",()=>dgEnd(false));
document.addEventListener("touchmove",e=>{if(dg&&dg.on)e.preventDefault()},{passive:false});
document.addEventListener("contextmenu",e=>{if(dg&&dg.touch)e.preventDefault()});
document.addEventListener("dragstart",e=>{if(e.target.closest&&e.target.closest("[data-drag]"))e.preventDefault()});
window.addEventListener("click",e=>{if(performance.now()-dgClick<250){dgClick=0;e.stopPropagation();e.preventDefault()}},true);
window.addEventListener("blur",()=>dgEnd(false));
/* 일정을 다른 날로 */
function evMove(id,k,from){
  const e=S.events.find(v=>v.id===id);if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(k))return;const mu=evMulti(e),at=mu&&from&&evOn(e,from)?from:e.date,gap=dGap(at,k);if(!gap)return;
  const was=mu?{date:e.date,end:e.end}:{date:e.date},to=mu?{date:dAdd(e.date,gap),end:dAdd(e.end,gap)}:e.end?{date:k,end:""}:{date:k},big=ui.big,m=ui.month;
  const put=(v,s)=>{const n=S.events.find(x=>x.id===id);if(!n)return;Object.assign(n,v);patch("events",id,v);if(!big)ui.sel=s;renderCal();renderDay()};
  put(to,k);ui.month=m;logEv("evedit",e);renderCal();renderDay();toast("'"+(e.title.length>16?e.title.slice(0,15)+"…":e.title)+"' 일정을 "+(mu?rngText(to.date,to.end):longDate(k))+"로 옮겼어요.",()=>{const n=S.events.find(x=>x.id===id);if(n&&n.date===to.date&&(!mu||n.end===to.end))put(was,at);else if(n)toast(KEPT+".")});
}
function pkBtn(d,on){return '<button type="button" class="pk'+(on?" on":"")+'" data-act="pk" data-id="'+d.id+'" aria-pressed="'+!!on+'" aria-label="'+esc(d.title||"제목 없는 서류")+' 고르기">'+CHECK+"</button>"}

/* 화면의 단추를 누른 것과 똑같이 실행한다: 명령창·단축키·보드에서 쓴다 */
function run(act,ds){const b=document.createElement("button");b.type="button";b.hidden=true;b.dataset.act=act;Object.assign(b.dataset,ds||{});document.body.appendChild(b);b.click();b.remove()}
const PANELS=["feed","people","search","talk","menu","stats","trash","day","keys"];
function openPanel(k){PANELS.forEach(p=>{ui[p]=false});ui[k]=true;renderPanel()}
const segHtml=(act,cur,l)=>'<div class="sg" role="group">'+l.map(x=>'<button type="button" data-act="'+act+'" data-k="'+x[0]+'" aria-pressed="'+(cur===x[0])+'">'+x[1]+"</button>").join("")+"</div>";

/* ---------- 오늘: 할 일 모아 보기 + 한 일 정리 ---------- */
const dayMore=new Set();
/* 서류는 한 번씩만 나온다. 먼저 손대야 하는 묶음부터 차례로 담는다 */
function todoGroups(){
  const me=CFN.includes(ui.name)?ui.name:"",act=S.docs.filter(d=>!d.done),use=new Set(),take=(f,s)=>{const l=act.filter(d=>!use.has(d.id)&&f(d)).sort(s);l.forEach(d=>use.add(d.id));return l},old=(x,y)=>(x.date||"9").localeCompare(y.date||"9")||(x.ts||0)-(y.ts||0);
  return [
    {k:"fixed",n:"다시 볼 서류",s:"수정 표시가 모두 끝났어요. 원본에서 고쳐졌는지 다시 확인해 주세요",l:take(fixed,old)},
    {k:"chg",n:"확인한 뒤 바뀐 서류",s:"내가 확인자에 이름을 넣은 뒤 다른 사람이 내용을 바꿨어요",l:me?take(d=>cfOld(d,me),(x,y)=>y.vat-x.vat):[]},
    {k:"cal",n:"오늘 달력에 넣은 서류",s:"",l:take(d=>d.cal&&calDate(d)===TODAY,old)},
    {k:"mine",n:"내가 확인할 서류",s:"모든 종류의 검토중 서류 가운데 확인자에 "+me+ro2(me||"나")+" 안 넣은 것",l:me?take(d=>d.status==="review"&&!cfOf(d).includes(me)&&!(d.date&&d.date>TODAY),old):[]},
    {k:"wait",n:"반송하고 기다리는 서류",s:"오래 기다린 순서예요",l:take(d=>d.status==="return"&&!fixed(d),(x,y)=>(rtDays(y)||{n:0}).n-(rtDays(x)||{n:0}).n)},
    {k:"idle",n:"오래 그대로인 서류",s:"일주일 넘게 아무도 손대지 않았어요",l:take(d=>!!idleDays(d),(x,y)=>idleDays(y).n-idleDays(x).n)}
  ];
}
function dayHtml(){
  const t=ui.dayTab;let h='<div class="band neutral"><span>'+(t==="did"?"한 일 정리":"오늘 할 일")+'</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body">'+segHtml("daytab",t,[["todo","할 일"],["did","한 일"]]);
  return h+(t==="did"?didHtml():todoHtml())+"</div>";
}
function todoHtml(){
  if(!loaded("docs")||!loaded("events"))return '<p class="empty">불러오는 중…</p>';
  const tm=ymd(new Date(parse(TODAY).getTime()+36*36e5)),evs=k=>S.events.filter(e=>evOn(e,k)&&!e.done).sort(evCmp),a=evs(TODAY),b=evs(tm);
  const ev=e=>'<li class="ev"><button type="button" class="chk" data-act="evdone" data-id="'+e.id+'" aria-label="'+esc(e.title)+' 완료로 표시">'+CHECK+'</button><button type="button" class="txt" data-act="goto" data-d="'+esc(evOn(e,TODAY)?TODAY:e.date)+'">'+evTxt(e)+(evMulti(e)?'<small class="evr">'+rngText(e.date,evEnd(e))+"</small>":"")+"</button>"+(e.by?whoChip(e.by):"")+"</li>";
  const sec=(k,n,s,l,row)=>{if(!l.length)return "";const all=dayMore.has(k),m=all?l:l.slice(0,5);return '<section class="sr td"><h5>'+n+" <b>"+l.length+"</b>"+(s?"<small>"+s+"</small>":"")+"</h5><ul>"+m.map(row).join("")+"</ul>"+(l.length>5?'<button type="button" class="link" data-act="daymore" data-k="'+k+'">'+(all?"접기":l.length-5+"건 더 보기")+"</button>":"")+"</section>"};
  const doc=d=>{const r=rtDays(d)||idleDays(d),s=splitTitle(d.title);return '<li><button type="button" class="ev-doc" data-act="open" data-id="'+d.id+'"><span class="sq '+d.type+'"></span><span class="t">'+esc(s[1]||"제목 없는 서류")+"<small>"+esc([s[0],d.dept,d.date?shortDate(d.date)+" 처리":"",fixed(d)?"수정 표시 "+d.items.filter(i=>i.ok).length+"/"+d.items.length:""].filter(Boolean).join(" · "))+"</small></span>"+(r?'<small class="rd2">'+r.t+"</small>":"")+"</button></li>"};
  const g=todoGroups(),h=sec("ev","오늘 일정","",a,e=>ev(e))+g.slice(0,2).map(x=>sec(x.k,x.n,x.s,x.l,doc)).join("")+g.slice(2).map(x=>sec(x.k,x.n,x.s,x.l,doc)).join("")+(()=>{const l=pgTodo();return sec("pg","프로그램에서 챙길 일","날짜가 됐거나 지난 것",l,x=>'<li><button type="button" class="ev-doc" data-act="gopg" data-k="'+x.p.c+'"><span class="sq pgm"></span><span class="t">'+esc(x.i.t)+"<small>"+esc([x.p.n,shortDate(x.i.d)+"까지",x.i.by].filter(Boolean).join(" · "))+"</small></span>"+(x.i.d<TODAY?'<small class="rd2">날짜 지남</small>':"")+"</button></li>")})()+sec("tm","내일 일정","",b,e=>ev(e));
  return h||'<p class="empty">오늘 챙길 일이 없어요. 다 봤어요.</p>';
}
/* 한 일: 그날의 알림 기록을 읽어 글로 묶는다. 같은 서류는 가장 큰 일(완료 > 반송 > 등록 > 검토) 하나로만 적고, 바로 되돌린 일은 세지 않는다 */
function didLoad(){
  const day=ui.didDay,a=parse(day).getTime(),v=ui.did={day:day,l:null,bad:false};
  getDocs(query(collection(db,"rooms",ui.room,"log"),where("ts",">=",a),where("ts","<",a+864e5))).then(s=>{if(ui.did!==v)return;v.l=s.docs.map(x=>x.data()).sort((x,y)=>x.ts-y.ts);ui.didTx=null;if(ui.day)renderPanel(true)}).catch(e=>{console.warn(e);if(ui.did===v){v.bad=true;if(ui.day)renderPanel(true)}});
}
function didText(){
  const team=ui.didWho==="team"||!ui.name,l=ui.did.l.filter(x=>team||x.by===ui.name),m=new Map(),evs={ev:[],evdone:[]},pgs=new Map(),cms=new Map();
  l.forEach(x=>{if(x.kind==="ev"||x.kind==="evdone"){evs[x.kind].push(x);return}if(x.kind==="prog"||x.kind==="cmt"){const m=x.kind==="cmt"?cms:pgs,t=m.get(x.title)||[];(Array.isArray(x.w)?x.w:[]).forEach(w=>{if(!t.includes(w))t.push(w)});m.set(x.title,t);return}if(!x.ref||x.kind==="talk"||x.kind.slice(0,2)==="ev")return;
    const o=m.get(x.ref)||{k:{},r:[],by:new Set(),t:"",ty:x.type};o.t=x.title||o.t;if(x.by)o.by.add(x.by);
    if(x.kind==="undone")delete o.k.done;
    else if(x.kind==="status"){if(x.st==="return")o.r.push(x.ts);else if(o.r.length&&x.ts-o.r[o.r.length-1]<120000)o.r.pop();else o.k.edit=1}      /* 2분 안에 되돌린 반송은 잘못 누른 것으로 본다 */
    else o.k[x.kind]=1;m.set(x.ref,o)});
  const g={done:[],ret:[],"new":[],look:[]};m.forEach((o,id)=>{const d=docOf(id);if(o.k.del&&!d||!o.r.length&&!["done","new","edit","item","note"].some(k=>o.k[k]))return;
    const t=(d&&d.title||o.t||"제목 없는 서류")+(o.r.length>1?" ("+o.r.length+"회 반송)":"")+(team&&o.by.size?" ("+[...o.by].join(", ")+")":"");(o.k.done?g.done:o.r.length?g.ret:o.k["new"]?g["new"]:g.look).push(t)});
  const sec=(n,x)=>x.length?"\n■ "+n+" "+x.length+"건\n"+x.map(t=>" - "+t).join("\n")+"\n":"",et=x=>x.title+(x.date?" ("+evWhen(x)+")":"")+(team&&x.by?" ("+x.by+")":"");
  const b=sec("완료",g.done)+sec("반송",g.ret)+sec("새로 등록",g["new"])+sec("검토",g.look)+sec("프로그램",[...pgs].map(([t,w])=>t+(w.length?": "+w.join(", "):"")))+sec("위원회",[...cms].map(([t,w])=>t+(w.length?": "+w.join(", "):"")))+sec("끝낸 일정",evs.evdone.map(et))+sec("새 일정",evs.ev.map(et));
  const all=g.done.length+g.ret.length+g["new"].length+g.look.length;
  return b?longDate(ui.didDay)+" 업무 정리"+(team?" (팀)":ui.name?" ("+ui.name+")":"")+"\n"+(all?"처리한 서류 "+all+"건\n":"")+b:"";
}
function didHtml(){
  if(!ui.didDay)ui.didDay=TODAY;if(!ui.did||ui.did.day!==ui.didDay)didLoad();
  const v=ui.did;let h='<div class="dnv"><button type="button" class="ghost" data-act="didday" data-k="-1" aria-label="앞날">‹</button><b>'+longDate(ui.didDay)+(ui.didDay===TODAY?" · 오늘":"")+'</b><button type="button" class="ghost" data-act="didday" data-k="1" aria-label="다음 날"'+(ui.didDay>=TODAY?" disabled":"")+">›</button>"+(ui.name?segHtml("didwho",ui.didWho,[["me","내가 한 일"],["team","팀 전체"]]):"")+"</div>";
  if(v.bad)return h+'<p class="empty">기록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.</p>';
  if(!v.l)return h+'<p class="empty">불러오는 중…</p>';
  const t=ui.didTx!=null?ui.didTx:didText();
  if(!t)return h+'<p class="empty">이날 남은 기록이 없어요.'+(ui.name?"":" 이름을 저장해 두면 내가 한 일만 따로 볼 수 있어요.")+"</p>";
  return h+'<textarea id="didTx" class="didt" aria-label="한 일 정리한 글" rows="'+Math.min(18,t.split("\n").length+1)+'">'+esc(t)+'</textarea><button type="button" class="btn" data-act="didcopy">글 복사</button><p class="hint">서류를 등록·완료·반송하거나 고친 기록을 모았어요. 복사하기 전에 고쳐 적어도 돼요. 노트의 내용은 바뀌지 않아요.</p>';
}

/* ---------- 서류별 바뀐 기록 ---------- */
function histLoad(id){
  const v=ui.hist={id:id,l:null,bad:false};
  getDocs(query(collection(db,"rooms",ui.room,"log"),where("ref","==",id))).then(s=>{if(ui.hist!==v)return;v.l=s.docs.map(x=>x.data()).sort((x,y)=>y.ts-x.ts);if(ui.open===id)renderSheet(true)}).catch(e=>{console.warn(e);if(ui.hist===v){v.bad=true;if(ui.open===id)renderSheet(true)}});
}
function histHtml(d){
  if(ui.isNew)return "";const on=ui.hist&&ui.hist.id===d.id,v=ui.hist;
  let h='<div class="sec hist"><button type="button" class="pdn" data-act="hist" aria-expanded="'+!!on+'">'+CHEV+'바뀐 기록</button><button type="button" class="link dupb" data-act="dup">복제해서 새 서류</button>';
  if(on){
    if(v.bad)h+='<p class="empty">기록을 불러오지 못했어요.</p>';
    else if(!v.l)h+='<p class="empty">불러오는 중…</p>';
    else if(!v.l.length)h+='<p class="empty">아직 남은 기록이 없어요.</p>';
    else{let day="";h+='<ul class="hs-l">';v.l.slice(0,ui.histAll?999:15).forEach(l=>{const k=ymd(new Date(l.ts));if(k!==day){day=k;h+='<li class="hs-d">'+(k===TODAY?"오늘":longDate(k))+"</li>"}
      const t=new Date(l.ts),w=(Array.isArray(l.w)?l.w:[]).filter(x=>typeof x==="string");
      h+="<li><time>"+pad(t.getHours())+":"+pad(t.getMinutes())+"</time>"+(l.by?whoChip(l.by):'<span class="who">이름 없음</span>')+"<span>"+esc(l.kind==="status"?"상태를 '"+(STATUS[l.st]||"검토중")+"'"+ro(STATUS[l.st]||"검토중")+" 바꿈":HSHORT[l.kind]||"내용 수정")+(w.length?"<small>"+esc(w.join(" · "))+"</small>":"")+"</span></li>"});
      h+="</ul>"+(v.l.length>15&&!ui.histAll?'<button type="button" class="link" data-act="histall">'+(v.l.length-15)+"건 더 보기</button>":"");
      if(!v.l.some(l=>l.w))h+='<p class="hint">무엇을 고쳤는지는 12월 26일 이후에 바꾼 것부터 적혀요.</p>'}
  }
  return h+"</div>";
}
const HSHORT={"new":"서류 등록",edit:"내용 수정",item:"검토 사항 추가",note:"메모 추가",done:"완료로 표시",undone:"다시 진행 중으로",del:"삭제",prog:"진행 상황 고침",cmt:"위원회 현황 고침"};
/* 자동으로 남기는 '무엇을' 글에 쓰는 이름 */
const FNAME={title:"건명",dept:"부서",program:"프로그램",date:"처리일",due:"마감일",dueT:"마감 시간",memo:"메모"};
const cut=(s,n)=>{s=String(s||"").replace(/\s+/g," ").trim();return s.length>n?s.slice(0,n-1)+"…":s};

/* ---------- 월별 통계 ---------- */
function monData(){
  const g={};S.docs.filter(d=>ui.stType==="all"||d.type===ui.stType).forEach(d=>{const k=(d.date||(d.ts?ymd(new Date(d.ts)):"")).slice(0,7);if(k)(g[k]=g[k]||[]).push(d)});
  return Object.keys(g).sort().reverse().map(k=>({k:k,l:g[k],ret:g[k].filter(wasRet).length,done:g[k].filter(d=>d.done).length}));
}
const wasRet=d=>d.status==="return"||d.rat>0||rhOf(d).length>0;
function monHtml(){
  const m=monData();if(!raw.done)return '<p class="empty">완료 보관까지 불러오는 중…</p>';if(!m.length)return '<p class="empty">이 종류의 서류가 아직 없어요.</p>';
  if(!m.some(x=>x.k===ui.stMon))ui.stMon=(m.find(x=>x.k<=TODAY.slice(0,7))||m[0]).k;
  const max=Math.max.apply(null,m.map(x=>x.l.length)),pc=(a,b)=>b?Math.round(a/b*100)+"%":"—",cur=m.find(x=>x.k===ui.stMon);
  const by=(name,f)=>{const g={};cur.l.forEach(d=>f(d).forEach(n=>{const o=g[n]=g[n]||{n:0,r:0};o.n++;if(wasRet(d))o.r++}));const l=Object.keys(g).sort((x,y)=>g[y].n-g[x].n||x.localeCompare(y,"ko"));if(!l.length)return "";const mx=g[l[0]].n;
    return '<section class="sr"><h5>'+name+'</h5><table class="mt"><thead><tr><th></th><th></th><th>건수</th><th>반송</th></tr></thead><tbody>'+l.map(n=>"<tr><th>"+esc(n)+'</th><td class="mb2"><span class="sb"><i style="width:'+Math.max(3,Math.round(g[n].n/mx*100))+'%"></i></span></td><td>'+g[n].n+"</td><td>"+(g[n].r?g[n].r+"<small>"+pc(g[n].r,g[n].n)+"</small>":"—")+"</td></tr>").join("")+"</tbody></table></section>"};
  return '<table class="mt mm0"><thead><tr><th>달</th><th></th><th>들어온 서류</th><th>반송</th><th>완료</th></tr></thead><tbody>'+m.slice(0,18).map(x=>'<tr data-act="stmon" data-k="'+x.k+'"'+(x.k===ui.stMon?' class="on"':"")+'><th><button type="button" data-act="stmon" data-k="'+x.k+'" aria-pressed="'+(x.k===ui.stMon)+'">'+x.k.slice(0,4)+"년 "+ +x.k.slice(5)+'월</button></th><td class="mb2"><span class="sb"><i style="width:'+Math.max(3,Math.round(x.l.length/max*100))+'%"></i></span></td><td>'+x.l.length+"</td><td>"+x.ret+"<small>"+pc(x.ret,x.l.length)+"</small></td><td>"+x.done+"<small>"+pc(x.done,x.l.length)+"</small></td></tr>").join("")+"</tbody></table>"+
    '<h4 class="mh">'+cur.k.slice(0,4)+"년 "+ +cur.k.slice(5)+"월</h4>"+by("부서별",d=>deptList(d.dept).length?deptList(d.dept):["부서 없음"])+(ui.stType==="all"?by("서류 종류별",d=>[typeName(d.type)]):"")+(ui.stType==="all"||ui.stType==="exp"?by("비목별",d=>d.ckCat?[d.ckCat]:[]):"")+
    '<p class="hint">처리일이 든 달로 세었어요. 비율은 그 줄의 서류 수로 나눈 값이에요. 반송은 한 번이라도 반송한 서류이고, 여러 번 반송해도 1건으로 세요. 반송했다가 완료한 서류는 반송과 완료에 모두 들어가요. 부서가 둘인 서류는 양쪽에 모두 세요. 12월 27일 전에 반송했다가 검토중으로 되돌린 서류는 기록이 없어 빠져 있어요.</p>';
}

/* ---------- 반복 일정: 정한 날까지 일정을 하나씩 만들어 둔다. rg가 같으면 한 묶음 ---------- */
const REPS={w:"매주",w2:"2주마다",m:"매달",y:"매년"},REPMAX=60;
function repDates(from,rule,until){
  const l=[],s=parse(from);for(let i=0;i<REPMAX;i++){let d;
    if(rule==="w"||rule==="w2")d=new Date(s.getFullYear(),s.getMonth(),s.getDate()+i*(rule==="w"?7:14));
    else{const n=rule==="m"?i:i*12,e=new Date(s.getFullYear(),s.getMonth()+n+1,0).getDate();d=new Date(s.getFullYear(),s.getMonth()+n,Math.min(s.getDate(),e))}
    const k=ymd(d);if(k>until)break;l.push(k)}
  return l;
}
function repUntil(from,rule){const d=parse(from);if(rule==="w"||rule==="w2")d.setMonth(d.getMonth()+3);else if(rule==="m")d.setMonth(d.getMonth()+12);else d.setFullYear(d.getFullYear()+4);return ymd(d)}
function repPaint(f,reset){
  const r=f.elements.rp.value,w=f.querySelector(".ru"),u=f.elements.ru;w.hidden=!r;u.min=ui.sel;if(r&&(reset||!u.value||u.value<ui.sel))u.value=repUntil(ui.sel,r);
  const n=r&&/^\d{4}-\d{2}-\d{2}$/.test(u.value)?repDates(ui.sel,r,u.value):[];f.querySelector(".rn").textContent=r?(n.length?n.length+"번"+(n.length>=REPMAX?" (한 번에 "+REPMAX+"번까지)":""):"끝나는 날을 골라 주세요"):"";
}
function evAdd(f,v){
  const g=rngNow(),q=g?null:qspan(v),len=q?dGap(q.a,q.b):g&&g.b?dGap(g.a,g.b):0,at=q?q.a:ui.sel;
  if(q&&!q.t){$(f.id==="bevForm"?"bevInput":"evInput").value="";ui.month=q.a.slice(0,7);rngSet(q.a,q.b);toast("이 기간에 무슨 일정이 있는지 적어 주세요.");return false}if(q)v=q.t;
  if(g&&!g.b){f.elements.re.focus();toast("끝나는 날을 골라 주세요.");return false}
  const r=f.elements.rp?f.elements.rp.value:"",ds=r?repDates(at,r,f.elements.ru.value||""):[at];if(!ds.length){f.elements.ru.focus();toast("언제까지 반복할지 골라 주세요.");return false}
  const rg=ds.length>1?uid():"",l=ds.map((k,i)=>Object.assign({id:uid(),date:k,title:v,done:false,by:ui.name,ts:clock()+i},len?{end:dAdd(k,len)}:{},rg?{rg:rg,rp:r}:{}));ui.rng=null;if(q){ui.sel=at;ui.month=at.slice(0,7)}
  l.forEach(e=>{S.events.push(e);create("events",e)});logEv("ev",rg?Object.assign({},l[0],{title:v+" ("+REPS[r]+" "+l.length+"번)"}):l[0]);
  if(rg)toast(REPS[r]+" 일정 "+l.length+"개를 "+shortDate(ds[ds.length-1])+"까지 적었어요.",()=>{l.forEach(e=>{S.events=S.events.filter(x=>x.id!==e.id);remove("events",e.id)});renderCal();renderDay()});
  else if(len)toast("'"+cut(v,16)+"' 일정을 "+rngText(l[0].date,l[0].end)+"에 적었어요.",()=>{S.events=S.events.filter(x=>x.id!==l[0].id);remove("events",l[0].id);renderCal();renderDay()});
  if(f.elements.rp){f.elements.rp.value="";repPaint(f)}
  return true;
}
const repLater=e=>e.rg?S.events.filter(x=>x.rg===e.rg&&x.id!==e.id&&x.date>e.date&&!x.done):[];
function evDelMany(l){
  const s=new Set(l.map(e=>e.id));S.events=S.events.filter(v=>!s.has(v.id));l.forEach(e=>toss("events",e));logEv("evdel",l.length>1?Object.assign({},l[0],{title:l[0].title+" 외 "+(l.length-1)+"번"}):l[0]);renderCal();renderDay();
  toast(l.length>1?"반복 일정 "+l.length+"개를 삭제했어요.":"일정을 삭제했어요.",()=>{l.forEach(e=>untoss("events",e))});
}
function repAsk(e,n){
  $("ask").innerHTML='<h3 id="askT">반복 일정이에요</h3><p>'+esc(e.title)+" · "+shortDate(e.date)+" ("+(REPS[e.rp]||"반복")+')</p><div class="ask-b col"><button type="button" class="ghost" data-act="evdel1" data-id="'+e.id+'" autofocus>이날 것만 지우기</button><button type="button" class="ghost" data-act="evdeln" data-id="'+e.id+'">이날부터 뒤로 '+(n+1)+'개 모두 지우기</button><button type="button" class="link" data-act="askno">취소</button></div>';
  $("ask").showModal();
}

/* ---------- 일정 미리 알림: 사이트가 켜져 있는 동안 PC 알림으로 (이 기기에만) ---------- */
/* 일정 글에서 시각을 읽는다: 14:00, 오후 2시 30분, 2시 반. 오전·오후가 없으면 1~7시는 오후로 본다. 분으로 돌려준다 */
function evTime(t){
  const m=String(t||"").normalize("NFKC").match(/(오전|오후)?\s*(?:^|[^\d])?(\d{1,2})\s*(?::\s*([0-5]\d)(?!\d)|시(?!간)(?:\s*([0-5]?\d)\s*분|\s*(반))?)/);if(!m)return null;
  let h=+m[2];const n=m[5]?30:+(m[3]||m[4]||0);if(h>24)return null;if(m[1]==="오후"&&h<12)h+=12;else if(m[1]==="오전"&&h===12)h=0;else if(!m[1]&&h>=1&&h<=7)h+=12;return h*60+n;
}
const hm=n=>pad(Math.floor(n/60)%24)+":"+pad(n%60),REMB=10,remCan=()=>FINE&&"Notification" in window;
let REM=lsGet(KEY+"-remind")==="1";
function remOn(){return REM&&remCan()&&Notification.permission==="granted"}
function notify(t,b,tag,day){try{const n=new Notification(t,{body:b,tag:"upmu-"+tag});n.onclick=()=>{window.focus();n.close();if(day&&ui.room)run("goto",{d:day})};return true}catch(e){return false}}
function setRemind(){
  if(REM){REM=false;lsSet(KEY+"-remind",null);toast("일정 미리 알림을 껐어요.");renderDay();return}
  if(!remCan()){toast("이 브라우저에서는 PC 알림을 띄울 수 없어요.");return}
  if(Notification.permission==="denied"){toast("브라우저에서 이 사이트의 알림이 막혀 있어요. 주소창 왼쪽 단추를 눌러 알림을 허용해 주세요.");return}
  Promise.resolve(Notification.requestPermission()).then(p=>{if(p!=="granted"){toast("알림을 허용해야 켤 수 있어요.");return}REM=true;lsSet(KEY+"-remind","1");notify("일정 미리 알림을 켰어요","사이트가 켜져 있는 동안 이렇게 알려 드려요.","on");toast("시각을 적은 일정은 "+REMB+"분 전에, 나머지는 아침 9시에 한 번에 알려 드려요.");renderDay();if(ui.menu)renderPanel();remTick()});
}
function remTick(){
  if(!remOn()||!ui.room||!loaded("events"))return;const n=new Date(clock()),day=ymd(n),now=n.getHours()*60+n.getMinutes();let f=null;try{f=JSON.parse(lsGet(KEY+"-remf")||"null")}catch(e){}if(!f||f.d!==day)f={d:day,l:[]};
  const evs=S.events.filter(e=>evOn(e,day)&&!e.done),go=(k,t,b)=>{if(f.l.includes(k))return;f.l.push(k);lsSet(KEY+"-remf",JSON.stringify(f));notify(t,b,k,day)};      /* 창을 여러 개 켜 두어도 한 번만 */
  evs.forEach(e=>{const t=evTime(e.title);if(t!=null&&now>=t-REMB&&now<=t)go(e.id+":"+t,e.title,t-now>0?t-now+"분 뒤예요 ("+hm(t)+")":"지금이에요 ("+hm(t)+")")});
  const ds=S.docs.filter(d=>!d.done&&d.cal&&calDate(d)===day);if(now>=540&&now<1080&&evs.length+ds.length)go("day","오늘 일정 "+(evs.length+ds.length)+"건",evs.map(e=>e.title).concat(ds.map(d=>splitTitle(d.title)[1])).slice(0,4).join("\n")+(evs.length+ds.length>4?"\n외 "+(evs.length+ds.length-4)+"건":""));
}
setInterval(remTick,20000);

/* ---------- 한 줄 등록: '학습동아리 다과비 교수학습 12/28' 을 건명·비목·부서·날짜로 나눈다 ---------- */
const QTYPE={"추진계획":"plan","추진계획서":"plan","계획서":"plan","지출":"exp","지출결의서":"exp","결의서":"exp","예산청구서":"bud","청구서":"bud","기타":"etc","일정":"ev"};
function qdate(s,next){      /* 날짜로 읽히면 [날짜, 쓴 낱말 수] */
  const t=parse(TODAY),add=n=>ymd(new Date(t.getFullYear(),t.getMonth(),t.getDate()+n));let m;
  if(s==="오늘")return [TODAY,1];if(s==="내일")return [add(1),1];if(s==="모레")return [add(2),1];if(s==="어제")return [add(-1),1];
  const mk=(y,mo,d)=>{mo=+mo;d=+d;if(mo<1||mo>12||d<1||d>31)return "";if(y)return ymd(new Date(+y<100?2000+ +y:+y,mo-1,d));const c=[t.getFullYear()-1,t.getFullYear(),t.getFullYear()+1].map(v=>new Date(v,mo-1,d)).filter(v=>v.getMonth()===mo-1).sort((p,q)=>Math.abs(p-t)-Math.abs(q-t))[0];return c?ymd(c):""};
  if(m=s.match(/^(?:(\d{4}|\d{2})[-./])?(\d{1,2})[-./](\d{1,2})\.?(?:\([일월화수목금토]\))?$/)){const d=mk(m[1],m[2],m[3]);return d?[d,1]:null}
  if(m=s.match(/^(\d{1,2})월(\d{1,2})일$/)){const d=mk("",m[1],m[2]);return d?[d,1]:null}
  if((m=s.match(/^(\d{1,2})월$/))&&next&&/^\d{1,2}일$/.test(next)){const d=mk("",m[1],parseInt(next,10));return d?[d,2]:null}
  const wk=(w,n)=>add(DOW.indexOf(w)-t.getDay()+n*7+(DOW.indexOf(w)===0?7:0));      /* 한 주는 월요일부터 일요일 */
  if(m=s.match(/^(이번주|다음주)?([월화수목금토일])요일$/))return [m[1]?wk(m[2],m[1]==="다음주"?1:0):(()=>{const d=wk(m[2],0);return d<TODAY?wk(m[2],1):d})(),1];
  if(/^(이번주|다음주)$/.test(s)&&next&&(m=next.match(/^([월화수목금토일])요일?$/)))return [wk(m[1],s==="다음주"?1:0),2];
  return null;
}
/* 기간이 있고 비목이나 '지출결의서' 같은 말이 없으면 여러 날 일정으로 본다. r.alt는 서류로 등록하고 싶을 때의 해석 */
function qparse(q){
  const s=qspan(q),d=qparse1(q);if(!s||!s.t)return d;const r=qparse1(s.t);if(r.tx!=="ev"&&(r.tx||r.cat))return d;
  const t=s.t.split(" ").filter((x,i,l)=>x!=="일정"||l.length===1).join(" ");
  return Object.assign(r,{type:"ev",title:t.slice(0,80),date:s.a,end:s.b,sig:Math.max(2,r.sig+1),alt:r.tx?null:d});
}
function qparse1(q){
  const w=String(q||"").normalize("NFC").trim().split(/\s+/).filter(Boolean),r={title:"",dept:"",cat:"",type:"",date:"",rec:false,sig:0},rest=[],known=new Set(S.docs.flatMap(d=>deptList(d.dept)));
  for(let i=0;i<w.length;i++){const s=w[i];let x;
    if(!r.date&&(x=qdate(s,w[i+1]))){r.date=x[0];i+=x[1]-1;r.sig++;continue}
    if(!r.type&&QTYPE[s]&&w.length>1){r.type=r.tx=QTYPE[s];r.sig++;continue}
    x=deptOne(s);if(!r.dept&&s.length>1&&(DEPTS.includes(x)||known.has(s))&&!/_/.test(s)){r.dept=DEPTS.includes(x)?x:s;r.sig++;continue}
    if(!r.cat&&!/_/.test(s)&&s.length<=10&&(CKT[s]||CKW.some(c=>c[1].some(k=>k===s||s===k+"비")))){r.cat=CKT[s]?s:ckGuess(s);r.sig++;continue}
    rest.push(s)}
  let t=rest.join(" ");if(!r.cat&&t){r.cat=ckGuess(t)}
  if(!r.type)r.type=r.cat?"exp":noDoc()?"exp":ui.tab;
  if(r.type!=="exp"&&r.type!=="ev"&&r.cat&&t.indexOf(r.cat)<0)t=(t+" "+r.cat).trim();
  else if(r.type==="exp"&&r.cat&&!ckGuess(t))t=t?t+(t.length>5?"_":" ")+r.cat:r.dept?r.dept+" "+r.cat:r.cat;
  if(r.type==="ev"&&r.cat&&t.indexOf(r.cat)<0)t=(t+" "+r.cat).trim();
  r.title=t.slice(0,r.type==="ev"?80:120);
  if(r.type!=="ev"&&!r.dept&&t){const g=deptRec({id:"",title:t});if(g){r.dept=g;r.rec=true}}
  return r;
}
function quickAdd(p){
  if(p.type==="ev"){const e=Object.assign({id:uid(),date:p.date||TODAY,title:p.title,done:false,by:ui.name,ts:clock()},p.end?{end:p.end}:{});S.events.push(e);create("events",e);logEv("ev",e);ui.sel=e.date;ui.month=e.date.slice(0,7);renderCal();renderDay();return {ev:e}}
  const d={id:uid(),type:p.type,title:p.title,status:"review",dept:p.dept,program:"",date:p.date||TODAY,due:"",dueT:"",reason:"",done:false,cal:false,memo:"",items:[],notes:[],by:ui.name,ts:clock()};
  S.docs.push(d);create("docs",d);if(p.type==="exp"&&p.cat)ckSetCat(d,p.cat);logDoc("new",d);ui.seek=d.id;ui.tab=p.type;lsSet(KEY+"-tab",ui.tab);ui.lq=ui.fSt=ui.fDept="";ui.fMe=false;renderAll();return {doc:d};
}
function quickUndo(r){if(r.ev){S.events=S.events.filter(e=>e.id!==r.ev.id);toss("events",r.ev);renderCal();renderDay()}else{const d=docOf(r.doc.id);if(d){S.docs=S.docs.filter(x=>x!==d);toss("docs",d);logDoc("del",d);renderAll()}}}

/* ---------- 명령창 (Ctrl+K): 서류 찾기 · 한 줄 등록 · 기능 실행 ---------- */
const cm={mode:"find",q:"",i:0,l:[],did:[]};
const CMDS=()=>[
  ["새 서류","빈 서류 창 열기","N",()=>{if(noDoc())run("tab",{k:"exp"});run("new")}],
  ["오늘 할 일","일정과 챙길 서류 모아 보기","T",()=>run("day")],["오늘 한 일 정리","업무 보고에 쓸 글 만들기","",()=>run("day",{k:"did"})],
  ["여러 건 고르기","한꺼번에 완료·부서·처리일 바꾸기","",()=>{if(noDoc())run("tab",{k:"exp"});if(!ui.pick)run("pkstart")}],
  ["목록으로 보기","","V",()=>run("view",{k:"list"})],["표로 보기","칸 이름을 눌러 정렬","V",()=>run("view",{k:"table"})],["보드로 보기","끌어서 상태 바꾸기","V",()=>run("view",{k:"board"})],
  ["달력 월별로","","",()=>run("cv",{k:"month"})],["달력 주별로","","",()=>run("cv",{k:"week"})],["달력 일별로","","",()=>run("cv",{k:"day"})],["달력 크게 보기","일정을 끌어 날짜 옮기기","B",()=>openBig()],["월별 통계","달마다 건수와 반송","",()=>run("stats",{k:"mon"})],["자주 틀리는 항목","검토 사항을 묶어 보기","",()=>run("stats",{k:"cat"})],
  ["팀 대화","","",()=>run("talk")],["알림","","",()=>run("feed")],["사람별 진행 업무","","",()=>run("people")],["메뉴","꾸미기·엑셀·휴지통","",()=>run("menu")],["단축키 모음","","?",()=>openPanel("keys")]
].concat(TYPES.map(t=>[t.name+" 탭","","",()=>run("tab",{k:t.k})]),[["메모 탭","","",()=>run("tab",{k:MEMO})],[PNAME+" 탭","세부 프로그램 진행 상황","",()=>pgGo()],[CNAME+" 탭","회의, 챙길 서류, 위원 명단","",()=>cmGo()],["집행현황 열기","새 탭","",()=>window.open($("boardLink").href,"_blank","noopener")],["지침 챗봇 열기","새 탭","",()=>window.open($("guideLink").href,"_blank","noopener")]]);
function cmdOpen(mode){
  if(!ui.room||$("ask").open)return;cm.mode=mode;cm.q="";cm.i=0;cm.did=[];const c=$("cmd");
  c.innerHTML='<div class="cmq"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(mode==="add"?'<path d="M13 3 5 13.5h6L10.5 21 19 10.5h-6z"/>':'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/>')+'</svg><input id="cmdQ" type="text" autocomplete="off" maxlength="160" role="combobox" aria-expanded="true" aria-controls="cmdL" aria-label="'+(mode==="add"?"한 줄로 등록":"찾거나 실행하기")+'" placeholder="'+(mode==="add"?"예: 학습동아리 다과비 교수학습 12/28":"서류 찾기, 기능 실행, 한 줄 등록")+'"><button type="button" class="x" data-act="cmdx" aria-label="닫기">'+XICON+'</button></div><ul id="cmdL" role="listbox"></ul><p class="cmh" id="cmdH"></p>';
  if(!c.open)c.showModal();cmdRender();$("cmdQ").focus();
}
function cmdClose(){if($("cmd").open)$("cmd").close()}
/* 서류 창이 열려 있으면 저장하고 닫은 뒤에 실행한다 */
function cmdGo(fn){cmdClose();if(ui.open){closeDoc();if(ui.open)return}if(panelOn())closePanel();closeTopRes();fn()}
function cmdItems(){
  const q=cm.q.trim(),l=[],add=()=>{const p=qparse(q);if(!p.title)return;const chips=[p.type==="ev"?"일정":typeName(p.type),p.type!=="ev"&&p.dept?p.dept+(p.rec?" (지난번 부서)":""):"",p.type==="exp"?p.cat:"",p.end?rngText(p.date,p.end)+" · "+(dGap(p.date,p.end)+1)+"일":longDate(p.date||TODAY)+(p.date?"":" (오늘)")].filter(Boolean);
    l.push({g:"등록",h:"<b>"+esc(p.title)+"</b>"+chips.map(c=>'<span class="qc">'+esc(c)+"</span>").join(""),r:FINE?"Enter로 등록":"눌러서 등록",fn:()=>{const r=quickAdd(p);if(cm.mode==="add"){cm.did.unshift(r);cm.q="";$("cmdQ").value="";cm.i=0;cmdRender();return}cmdGo(()=>{if(r.doc)reveal(r.doc.id);toast(r.doc?"등록했어요.":"일정을 적었어요.",()=>quickUndo(r),"",r.doc?{lab:"열기",fn:()=>openDoc(r.doc.id,false)}:null)})}});
    if(p.alt)l.push({g:"등록",h:"<b>"+esc(p.alt.title)+"</b>"+[typeName(p.alt.type),p.alt.dept,longDate(p.alt.date||TODAY)+(p.alt.date?"":" (오늘)")].filter(Boolean).map(c=>'<span class="qc">'+esc(c)+"</span>").join(""),r:"서류로",fn:()=>{const r=quickAdd(p.alt);if(cm.mode==="add"){cm.did.unshift(r);cm.q="";$("cmdQ").value="";cm.i=0;cmdRender();return}cmdGo(()=>{reveal(r.doc.id);toast("등록했어요.",()=>quickUndo(r),"",{lab:"열기",fn:()=>openDoc(r.doc.id,false)})})}});
    if(p.type!=="ev"&&p.date&&!p.cat)l.push({g:"등록",h:"<b>"+esc(p.title)+'</b><span class="qc">일정</span><span class="qc">'+esc(longDate(p.date))+"</span>",r:"일정으로",fn:()=>{const r=quickAdd(Object.assign({},p,{type:"ev"}));if(cm.mode==="add"){cm.did.unshift(r);cm.q="";$("cmdQ").value="";cm.i=0;cmdRender();return}cmdGo(()=>toast("일정을 적었어요.",()=>quickUndo(r)))}})};
  if(cm.mode==="add"){if(q)add();return l}
  const ts=terms(q);
  if(!q){S.docs.filter(d=>!d.done).sort((x,y)=>lastAt(y)-lastAt(x)).slice(0,4).forEach(d=>l.push(cmdDoc(d,ts,"최근에 바뀐 서류")));CMDS().slice(0,9).forEach(c=>l.push(cmdCmd(c)));return l}
  const cs=CMDS().filter(c=>ts.every(t=>norm(c[0]+" "+c[1]).indexOf(t)>=0)||(/^[ㄱ-ㅎ]+$/.test(q)&&choOf(c[0].replace(/\s/g,"")).indexOf(q)>=0)),ds=S.docs.filter(d=>docFind(d,ts)).sort((x,y)=>(x.done-y.done)||(norm(y.title).indexOf(ts[0])>=0)-(norm(x.title).indexOf(ts[0])>=0)||(y.date||"").localeCompare(x.date||""));
  if(!raw.done&&!raw.fail)needDone(()=>{if($("cmd").open&&cm.mode==="find")cmdRender()});
  const p=qparse(q),first=p.sig>=2&&!ds.some(d=>!d.done);if(first)add();
  cs.slice(0,ds.length?4:9).forEach(c=>l.push(cmdCmd(c)));ds.slice(0,8).forEach(d=>l.push(cmdDoc(d,ts,"서류"+(ds.length>8?" (위에서 8건, 모두 "+ds.length+"건)":""))));
  S.events.filter(e=>{const x=norm(e.title);return ts.every(t=>x.indexOf(t)>=0)}).sort((x,y)=>y.date.localeCompare(x.date)).slice(0,4).forEach(e=>l.push({g:"일정",h:hl(e.title,ts)+"<small>"+(evMulti(e)?rngText(e.date,evEnd(e)):longDate(e.date))+(e.done?" · 완료":"")+"</small>",fn:()=>cmdGo(()=>run("goto",{d:e.date}))}));
  if(!first)add();return l;
}
function cmdDoc(d,ts,g){const s=splitTitle(d.title);return {g:g,c:d.type,h:'<span class="sq '+d.type+'"></span><span class="ct2">'+(ts.length?hl(s[1]||"제목 없는 서류",ts):esc(s[1]||"제목 없는 서류"))+"<small>"+[s[0]?(ts.length?hl(s[0],ts):esc(s[0])):"",esc(d.dept),d.done?"완료 보관":stName(d),d.date?shortDate(d.date):""].filter(Boolean).join(" · ")+"</small></span>",fn:()=>cmdGo(()=>{if(d.type!==ui.tab)run("tab",{k:d.type});openDoc(d.id,false)})}}
function cmdCmd(c){return {g:"기능",h:'<span class="ct2">'+esc(c[0])+(c[1]?"<small>"+esc(c[1])+"</small>":"")+"</span>",r:FINE?c[2]:"",fn:()=>cmdGo(c[3])}}
function cmdRender(){
  cm.l=cmdItems();cm.i=Math.max(0,Math.min(cm.i,cm.l.length-1));let g="",h="";
  cm.l.forEach((x,i)=>{if(x.g!==g){g=x.g;h+='<li class="cg" role="presentation">'+esc(g)+"</li>"}h+='<li role="option" id="cmd'+i+'" aria-selected="'+(i===cm.i)+'" data-act="cmdrun" data-n="'+i+'">'+x.h+(x.r?"<kbd>"+esc(x.r)+"</kbd>":"")+"</li>"});
  if(cm.mode==="add"&&cm.did.length)h+='<li class="cg" role="presentation">방금 등록</li>'+cm.did.map((r,i)=>'<li class="cd1">'+CHECK+"<span>"+esc((r.doc||r.ev).title)+"</span>"+(r.doc?'<button type="button" class="link" data-act="cmddo" data-k="open" data-n="'+i+'">열기</button>':"")+'<button type="button" class="link" data-act="cmddo" data-k="undo" data-n="'+i+'">되돌리기</button></li>').join("");
  if(!cm.l.length&&!(cm.mode==="add"&&cm.did.length))h+=cm.mode==="add"?'<li class="cmn">건명, 비목, 부서, 날짜를 한 줄에 적어 보세요. 순서는 상관없어요.<br>날짜는 12/28, 내일, 다음주 월요일처럼 적어요. 안 적으면 오늘이에요.<br>\'일정\'이라고 함께 적거나 1/7~1/8처럼 기간을 적으면 달력에 들어가요.</li>':'<li class="cmn">맞는 것이 없어요.</li>';
  const u=$("cmdL");u.innerHTML=h;const s=u.querySelector('[aria-selected="true"]');if(s)s.scrollIntoView({block:"nearest"});if(cm.i===0)u.scrollTop=0;
  $("cmdQ").setAttribute("aria-activedescendant",cm.l.length?"cmd"+cm.i:"");$("cmdH").textContent=FINE?(cm.mode==="add"?"Enter 등록하고 이어서 적기 · Esc 닫기":"↑↓ 고르기 · Enter 실행 · Esc 닫기"):"";
}

/* ---------- 단축키 ---------- */
const KEYL=[["찾고 움직이기",[["Ctrl + K","찾기·기능 실행·한 줄 등록"],["/","위쪽 검색칸으로"],["1 ~ 7","탭 옮기기"],["J / K","다음 서류 / 앞 서류로"],["↑ ↓","목록에서 위아래로 (서류를 고른 뒤)"],["Enter","고른 서류 열기"]]],["만들고 보기",[["N","새 서류"],["T","오늘 할 일"],["V","목록 → 표 → 보드 바꾸기"],["B","달력 크게 보기"],["날짜 끌기","달력에서 여러 날을 골라 일정 하나로 적기"],["Shift + 날짜","고른 날부터 누른 날까지 고르기"],["X","고른 서류를 여러 건 고르기에 넣기"],["Ctrl + Z","방금 한 일 되돌리기 (안내가 떠 있는 동안)"],["오른쪽 단추","서류 메뉴: 고정·복제·상태 바꾸기·삭제"]]],["서류 창 안에서",[["← →","앞 서류 / 다음 서류 (글을 적지 않을 때)"],["Enter","검토 사항·메모 추가"],["Shift + Enter","줄 바꾸기"],["Esc","저장하고 닫기"]]]];
function keysHtml(){return '<div class="band neutral"><span>단축키</span><button type="button" data-act="pclose" aria-label="닫기">'+XICON+'</button></div><div class="sheet-body" tabindex="0" role="region" aria-label="단축키 목록">'+KEYL.map(g=>'<section class="sr"><h5>'+g[0]+'</h5><dl class="kl">'+g[1].map(k=>"<dt>"+k[0].split(/( [/+~] | )/).map((x,i)=>i%2?(x.trim()?"<i>"+x.trim()+"</i>":" "):"<kbd>"+x+"</kbd>").join("")+"</dt><dd>"+k[1]+"</dd>").join("")+"</dl></section>").join("")+'<p class="hint">글을 적는 칸에 있을 때는 글자 단축키가 듣지 않아요. 한글 자판인 채로 눌러도 돼요.</p></div>'}
const typing=t=>!!t&&(/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable);
function rowBtns(){return [...$("rows").querySelectorAll(".row-main,.tt-b,.cd")]}
function rowStep(n){
  const l=rowBtns();if(!l.length)return false;const a=document.activeElement,i=l.indexOf(a),j=i<0?(n>0?0:l.length-1):Math.max(0,Math.min(l.length-1,i+n)),b=l[j];b.focus({preventScroll:true});
  const q=b.getBoundingClientRect(),top=$("listHead").getBoundingClientRect().bottom;if(q.top<Math.max(0,top)+8||q.bottom>innerHeight-70)b.scrollIntoView({block:"center"});return true;
}
function hotkey(e){
  if(e.isComposing&&!e.ctrlKey)return false;
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.code==="KeyK"){if(!ui.room)return false;if($("cmd").open)cmdClose();else cmdOpen("find");return true}
  if($("cmd").open){
    if(e.target.id!=="cmdQ"||e.isComposing)return false;
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){if(cm.l.length){cm.i=(cm.i+(e.key==="ArrowDown"?1:-1)+cm.l.length)%cm.l.length;cmdRender()}return true}
    if(e.key==="Enter"){const x=cm.l[cm.i];if(x)x.fn();return true}
    return false;
  }
  if(!$("ctx").hidden){
    if(e.key==="Escape")return ctxClose(true);const l=[...$("ctx").querySelectorAll("button")],i=l.indexOf(document.activeElement);
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){l[(i+(e.key==="ArrowDown"?1:-1)+l.length)%l.length].focus();return true}if(e.key==="Tab"){ctxClose(true);return true}if(e.key!=="Enter"&&e.key!==" ")ctxClose(true);return false}
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.code==="KeyZ"&&undoFn&&!typing(e.target)&&!$("toast").hidden){run("undo");return true}
  if(e.ctrlKey||e.metaKey||e.altKey||!ui.room||typing(e.target)||$("ask").open)return false;
  if(ui.open){if((e.key==="ArrowLeft"||e.key==="ArrowRight")&&!e.shiftKey){goDoc(e.key==="ArrowLeft"?-1:1);return true}return false}
  if(ui.big||panelOn())return false;
  if(e.key==="?"){openPanel("keys");return true}
  if((e.key==="ArrowDown"||e.key==="ArrowUp")&&rowBtns().includes(e.target))return rowStep(e.key==="ArrowDown"?1:-1);
  if(e.shiftKey||e.repeat&&!/^Key[JK]$/.test(e.code))return false;
  const m=/^(?:Digit|Numpad)([1-8])$/.exec(e.code);if(m){const t=$("tabs").querySelectorAll(".tab")[m[1]-1];if(t)t.click();return true}
  switch(e.code){
    case "KeyN":if(noDoc())return false;run("new");return true;
    case "KeyT":run("day");return true;
    case "KeyB":openBig();return true;
    case "KeyV":if(noDoc())return false;setView(VIEWS[(VIEWS.findIndex(v=>v[0]===ui.view)+1)%VIEWS.length][0]);return true;
    case "KeyJ":return rowStep(1);case "KeyK":return rowStep(-1);
    case "KeyX":{const b=document.activeElement;if(!b||!rowBtns().includes(b))return false;const id=b.dataset.id;if(!ui.pick)setPick(true);run("pk",{id:id});const n=rowBtns().find(x=>x.dataset.id===id);if(n)n.focus({preventScroll:true});return true}
  }
  return false;
}
/* 새 기능들의 단추 */
const ACT2={
  view:b=>{setView(b.dataset.k);const x=$("filt").querySelector('[data-act="view"][aria-pressed="true"]');if(x)x.focus()},
  tsort:b=>{const k=b.dataset.k,c=TCOL.find(x=>x.k===k),f=c.dn?-1:1;ui.sort=ui.sort.k!==k?{k:k,d:f}:ui.sort.d===f?{k:k,d:-f}:{k:"",d:1};lsSet(KEY+"-sort",ui.sort.k?ui.sort.k+":"+ui.sort.d:null);renderList();const x=$("rows").querySelector('[data-act="tsort"][data-k="'+k+'"]');if(x)x.focus()},
  fav:b=>{const f=favs[+b.dataset.n];if(!f)return;const same=favKey(f)===favKey(favNow());ui.tab=f.tab;ui.arch=false;ui.archM={};ui.pg=1;ui.fSt=same?"":f.st||"";ui.fDept=same?"":f.dept||"";ui.fMe=!same&&!!f.me;ui.lq=same?"":f.q||"";if(f.st&&ui.view==="board")ui.view="list";ui.favEd=null;lsSet(KEY+"-tab",ui.tab);renderTabs();renderList();tabIntoView();listStart();const x=$("filt").querySelector('[data-act="fav"][data-n="'+b.dataset.n+'"]');if(x)x.focus()},
  favadd:()=>{ui.favEd=favName(favNow());renderList();const x=$("favIn");if(x){x.focus();x.select()}},
  favno:()=>{ui.favEd=null;renderList()},
  favx:b=>{const f=favs[+b.dataset.n];if(!f)return;favs=favs.filter(x=>x!==f);saveFavs();renderList();toast("'"+f.n+"' 조건을 지웠어요.",()=>{favs=favs.concat([f]);saveFavs();renderList()})},
  pkstart:()=>{setPick(true)},pkend:()=>{setPick(false)},
  pk:(b,id)=>{if(!ui.pick||!docOf(id))return;if(ui.pick.has(id))ui.pick.delete(id);else ui.pick.add(id);renderList();renderPick();const a=[...document.querySelectorAll('#rows [data-act="pk"],#arch [data-act="pk"]')].find(x=>x.dataset.id===id&&x.tagName==="BUTTON");if(a&&document.activeElement===document.body)a.focus({preventScroll:true})},
  pkall:()=>{const l=pickShown(),every=l.length&&l.every(i=>ui.pick.has(i));l.forEach(i=>every?ui.pick.delete(i):ui.pick.add(i));renderList();renderPick()},
  pkdone:()=>bulkDone(),pkdoneok:()=>{$("ask").close();bulkOk=true;bulkDone()},
  pkundone:()=>{if(bulk(d=>d.done?{done:false}:null,n=>n+"건을 다시 진행 중으로 돌렸어요.","undone"))ui.pick.clear();renderList();renderPick()},
  pkpin:b=>{const on=b.dataset.k==="1";bulk(d=>!!d.pin===on?null:{pin:on},n=>n+"건을 "+(on?"맨 위에 고정했어요.":"고정에서 풀었어요."))},
  day:b=>{ui.dayTab=b.dataset.k==="did"?"did":"todo";if(ui.dayTab==="did"){ui.didDay=TODAY;ui.did=null;ui.didTx=null}openPanel("day")},
  daytab:b=>{ui.dayTab=b.dataset.k;if(ui.dayTab==="did"){ui.did=null;ui.didTx=null}renderPanel()},daymore:b=>{const k=b.dataset.k;if(dayMore.has(k))dayMore.delete(k);else dayMore.add(k);renderPanel()},
  didday:b=>{const d=parse(ui.didDay||TODAY);d.setDate(d.getDate()+ +b.dataset.k);const k=ymd(d);if(k>TODAY)return;ui.didDay=k;ui.did=null;ui.didTx=null;renderPanel()},
  didwho:b=>{ui.didWho=b.dataset.k;ui.didTx=null;renderPanel()},didcopy:()=>copyText($("didTx").value,"한 일을 정리한 글을 복사했어요."),
  hist:()=>{const d=docOf(ui.open);if(!d)return;if(ui.hist&&ui.hist.id===d.id)ui.hist=null;else{ui.histAll=false;histLoad(d.id)}renderSheet();const x=$("sheet").querySelector('[data-act="hist"]');if(x){x.focus({preventScroll:true});if(ui.hist)x.scrollIntoView({block:"nearest"})}},
  histall:()=>{ui.histAll=true;renderSheet()},
  sttab:b=>{ui.stTab=b.dataset.k;renderPanel()},stmon:b=>{ui.stMon=b.dataset.k;renderPanel()},
  rngt:b=>{const f=b.closest("form");ui.rng=rngNow()?null:{a:ui.sel,b:dAdd(ui.sel,1)};renderCal();renderBig();if(ui.rng)f.elements.re.focus()},
  rep:b=>{const f=b.closest("form"),r=f.querySelector(".repf"),on=r.hidden;r.hidden=!on;b.setAttribute("aria-expanded",on);if(on){if(!f.elements.rp.value)f.elements.rp.value="w";repPaint(f,true);f.elements.rp.focus()}else{f.elements.rp.value="";repPaint(f)}},
  evdel1:(b,id)=>{$("ask").close();const e=S.events.find(v=>v.id===id);if(e)evDelMany([e])},evdeln:(b,id)=>{$("ask").close();const e=S.events.find(v=>v.id===id);if(e)evDelMany([e].concat(repLater(e)))},
  remind:()=>{setRemind();if(ui.menu)renderPanel()},
  cmd:b=>{if(ui.menu)closePanel();cmdOpen(b.dataset.k==="add"?"add":"find")},cmdx:()=>cmdClose(),cmdrun:b=>{const x=cm.l[+b.dataset.n];if(x)x.fn()},
  cmddo:b=>{const r=cm.did[+b.dataset.n];if(!r)return;if(b.dataset.k==="open")cmdGo(()=>openDoc(r.doc.id,false));else{quickUndo(r);cm.did=cm.did.filter(x=>x!==r);cmdRender();$("cmdQ").focus()}},
  keys:()=>openPanel("keys"),
  fixall:(b,id)=>{$("ask").close();cardMove(id,"fixed",true)},fixopen:(b,id)=>{$("ask").close();openDoc(id,false)},
  rh:()=>{ui.rh=!ui.rh;renderSheet();const x=$("sheet").querySelector('[data-act="rh"]');if(x)x.focus({preventScroll:true})},
  cfre:()=>{const d=docOf(ui.open),k=ui.name;if(!d||!CFN.includes(k))return;const v={on:true,at:clock(),by:k},q={};d.cf=Object.assign({},d.cf,{[k]:v});Object.keys(v).forEach(f=>{q["cf."+k+"."+f]=v[f]});patch("docs",d.id,q);logDoc("edit",d,{w:["cf"+k,"확인자 "+k+" 다시 확인"]});renderAll();const x=$("sheet").querySelector('[data-act="cf"][data-k="'+k+'"]');if(x)x.focus()},
  lostcopy:()=>{const n=$("lostTx");if(!n)return;const no=()=>{n.focus();n.select();toast("복사하지 못했어요. 글을 직접 복사해 주세요.")};try{navigator.clipboard.writeText(n.value).then(()=>toast("적던 내용을 복사했어요."),no)}catch(e){no()}},
  lostback:(b,id)=>{$("ask").close();lostBack(id)},
  bkfile:b=>{b.disabled=true;bkFile().catch(e=>{console.error(e);toast("파일을 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.")}).then(()=>{b.disabled=false})},
  bkload:()=>{const n=$("bkIn");n.value="";n.click()},bkrestore:()=>{$("ask").close();bkRestore()}
};
$("cmd").addEventListener("click",e=>{if(e.target===$("cmd")&&downOn===e.target)cmdClose()});
document.addEventListener("change",e=>{
  const t=e.target;if(t.id==="bkIn"){if(t.files&&t.files[0])bkRead(t.files[0]).catch(x=>{console.error(x);toast("파일을 읽지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.")});return}if(t.name==="rp"){repPaint(t.form,true);return}if(t.name==="ru"){repPaint(t.form);return}
  if(t.name==="re"){const g=rngNow();if(g){g.b=/^20\d\d-\d{2}-\d{2}$/.test(t.value)&&t.value>g.a&&dGap(g.a,t.value)<RNGMAX?t.value:"";rngShow()}return}
  /* 일정 고치기에서 시작하는 날을 바꾸면 끝나는 날도 같은 길이만큼 따라간다 */
  if(t.name==="d"&&t.form&&t.form.classList.contains("evf")){const z=t.form.elements.e,o=t.dataset.o||t.defaultValue;if(/^20\d\d-\d{2}-\d{2}$/.test(t.value)){if(z.value&&z.value>=o)z.value=dAdd(t.value,dGap(o,z.value));t.dataset.o=t.value;if(ui.evEd){ui.evEd.date=t.value;ui.evEd.end=z.value}}return}
  if(t.id==="pkDept"&&t.value){const v=t.value;t.value="";bulk(d=>d.dept===v?null:{dept:v},n=>n+"건의 부서를 "+v+ro(v)+" 바꿨어요.","edit",(d,o)=>["dept","부서 "+(o.dept||"없음")+" → "+v],"고른 서류가 모두 이미 "+v+"예요.");return}
  if(t.id==="pkDate"&&/^20\d\d-\d{2}-\d{2}$/.test(t.value)){const v=t.value;t.value="";bulk(d=>d.date===v?null:{date:v},(n,l)=>{const c=l.filter(x=>{const d=docOf(x[0]);return d&&d.cal&&!d.due}).length;return n+"건의 처리일을 "+mdText(v)+"로 바꿨어요."+(c?" 달력에 넣은 "+c+"건도 그날로 옮겨졌어요.":"")},"edit",(d,o)=>["date","처리일 "+(o.date?shortDate(o.date):"없음")+" → "+shortDate(v)],"고른 서류가 모두 이미 그 날짜예요.")}
});

/* ---------- 달력 아래 목록: 하루 보기 · 한 주 보기 (기기마다 기억) ---------- */
/* 글 맨 앞이나 맨 뒤에 적은 시각을 떼어 앞에 따로 보여 준다: '팀 회의 14:00' → 14:00 | 팀 회의. 저장된 글은 그대로다 */
const ETK="(?:오전\\s*|오후\\s*)?\\d{1,2}(?::[0-5]\\d(?!\\d)|시(?!간)(?:\\s*[0-5]?\\d분|\\s*반(?![가-힣]))?)",ETR=ETK+"(?:\\s*[~∼-]\\s*"+ETK+")?",ET0=new RegExp("^("+ETR+")(?:에)?\\s+(\\S.*)$"),ET1=new RegExp("^(\\S.*?)\\s+("+ETR+")$");
function evSplit(t){t=String(t||"").trim();let m=ET0.exec(t);if(m&&evTime(m[1])!=null)return [m[1],m[2]];m=ET1.exec(t);return m&&evTime(m[2])!=null?[m[2],m[1]]:["",t]}
function evCmp(x,y){const a=evTime(evSplit(x.title)[0]||x.title),b=evTime(evSplit(y.title)[0]||y.title);return (y.pin?1:0)-(x.pin?1:0)||(a==null?9999:a)-(b==null?9999:b)||(x.ts||0)-(y.ts||0)}
function evTxt(e){const s=evSplit(e.title);return (s[0]?'<b class="et">'+esc(s[0])+"</b> ":"")+pen(e.pin,esc(s[1]))}
function evRow(e){
  if(ui.evEd&&ui.evEd.id===e.id)return evEdHtml();
  return '<li class="ev'+(e.pin?" pinned":"")+'" data-drag="ev" data-did="'+e.id+'"><button type="button" class="chk" data-act="evdone" data-id="'+e.id+'" aria-label="'+esc(e.title)+' 완료로 표시">'+CHECK+'</button><button type="button" class="txt" data-act="evedit" data-id="'+e.id+'" title="눌러서 내용이나 날짜 고치기">'+evTxt(e)+(evMulti(e)?'<small class="evr">'+rngText(e.date,evEnd(e))+"</small>":"")+(remOn()&&evTime(e.title)!=null&&evEnd(e)>=TODAY?'<small class="evt">'+hm(Math.max(0,evTime(e.title)-REMB))+" 알림</small>":"")+"</button>"+(e.rg?'<span class="ri" title="반복 일정 ('+(REPS[e.rp]||"반복")+')">'+REPI+"</span>":"")+(e.cm&&cmOf(e.cm)?'<button type="button" class="cmgo" data-act="gocm" data-k="'+esc(e.cm)+'" data-id="'+e.id+'" title="위원회 탭에서 보기" aria-label="'+esc(e.title)+' 위원회 탭에서 보기">'+PPLI+"</button>":"")+(e.by?whoChip(e.by):"")+(e.pin?pinBtn("events",e.id,e.pin,e.title):"")+'<button type="button" class="x" data-act="evdel" data-id="'+e.id+'" aria-label="'+esc(e.title)+' 삭제">'+XICON+"</button></li>";
}
function dayDocs(k){return S.docs.filter(d=>!d.done&&d.cal&&calDate(d)===k).sort((x,y)=>(x.dueT||"99").localeCompare(y.dueT||"99"))}
function weekOf(k){const d=parse(k);return Array.from({length:7},(_,i)=>ymd(new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay()+i)))}
function weekHtml(){
  return weekOf(ui.sel).map(k=>{const ev=S.events.filter(e=>evOn(e,k)&&!e.done).sort(evCmp),dc=dayDocs(k),h=holiday(k),w=parse(k).getDay();
    return '<li class="wkd'+(k===ui.sel?" sel":"")+(k===TODAY?" today":"")+(h||w===0?" sun":w===6?" sat":"")+'" data-drop="ev" data-d="'+k+'"><button type="button" class="wkn" data-act="pick" data-d="'+k+'" aria-label="'+longDate(k)+(h?", "+h:"")+'"'+(k===ui.sel?' aria-current="date"':"")+"><small>"+DOW[w]+"</small><b>"+ +k.slice(8)+'</b></button><ul class="wki">'+
      (h?'<li class="wkh">'+esc(h)+"</li>":"")+ev.map(evRow).join("")+dc.map(d=>'<li><button type="button" class="wkc '+d.type+'" data-act="open" data-id="'+d.id+'" title="'+esc(typeName(d.type)+" · "+d.title)+'">'+esc(splitTitle(d.title)[1]||"제목 없는 서류")+"</button></li>").join("")+
      (h||ev.length||dc.length?"":'<li class="wk0">일정 없음</li>')+"</ul></li>"}).join("");
}

/* ---------- 오른쪽 단추 메뉴 (PC) ---------- */
let cx=null;
function ctxClose(back){const m=$("ctx");if(m.hidden)return false;m.hidden=true;if(back&&cx&&cx.isConnected)cx.focus({preventScroll:true});cx=null;return true}
function ctxOpen(e,id,from){
  const d=docOf(id);if(!d)return;const m=$("ctx"),it=(k,t)=>'<button type="button" role="menuitem" data-act="ctx" data-k="'+k+'" data-id="'+id+'">'+t+"</button>",s=stKey(d);
  m.innerHTML=it("open","열기")+(d.done?it("undone","다시 진행 중으로"):it("done","완료로 표시")+(s!=="review"&&s!=="fixed"?it("review","검토중으로"):"")+(s==="review"?it("return","반송으로"):"")+it("pin",d.pin?"고정 풀기":"맨 위에 고정"))+"<hr>"+it("dup","복제해서 새 서류")+(ui.pick?"":it("pick","여러 건 고르기 시작"))+"<hr>"+it("del","삭제").replace("<button","<button class=\"dl2\"");
  m.hidden=false;cx=from;const r=from.getBoundingClientRect(),x=e.clientX||r.left+40,y=e.clientY||r.bottom;
  m.style.left=Math.max(8,Math.min(x,innerWidth-m.offsetWidth-8))+"px";m.style.top=Math.max(8,Math.min(y,innerHeight-m.offsetHeight-8))+"px";m.querySelector("button").focus({preventScroll:true});
}
document.addEventListener("contextmenu",e=>{
  if(!FINE||ui.open||panelOn()||$("cmd").open||$("ask").open||e.shiftKey)return;const s=window.getSelection();if(s&&String(s).trim())return;
  const r=e.target.closest&&e.target.closest("#rows .row,#rows .tb-l tr,#rows .cd,#arch li"),b=r&&(r.matches("[data-id]")&&r.tagName!=="TR"?r:r.querySelector('button[data-act="open"],button[data-act="pk"]'));
  if(!b||!docOf(b.dataset.id)){ctxClose();return}e.preventDefault();ctxOpen(e,b.dataset.id,b);
});
document.addEventListener("pointerdown",e=>{if(!$("ctx").hidden&&!e.target.closest("#ctx"))ctxClose()},true);
window.addEventListener("scroll",()=>ctxClose(),true);window.addEventListener("resize",()=>ctxClose());window.addEventListener("blur",()=>ctxClose());
/* 복제: 건명·부서·비목과 서류 목록만 가져오고, 확인 표시·날짜·검토 사항·메모는 비운다 */
function dupDoc(id){
  const o=docOf(id);if(!o)return;const ck={};Object.keys(o.ck||{}).forEach(k=>{const r=o.ck[k],q={};if(!r||!r.n||r.del)return;["n","o","own","p","x"].forEach(f=>{if(r[f]!==undefined)q[f]=r[f]});if(r.s==="no")q.s="no";ck[k]=q});
  const d={id:uid(),type:o.type,title:o.title,status:"review",dept:o.dept||"",program:o.program||"",date:TODAY,due:"",dueT:"",reason:"",done:false,cal:false,memo:"",items:[],notes:[],by:ui.name,ts:clock()};
  if(o.ckCat){d.ckCat=o.ckCat;d.ck=ck}
  S.docs.push(d);create("docs",d);ui.newDate=d.date;ui.seek=d.id;if(ui.tab!==d.type){ui.tab=d.type;lsSet(KEY+"-tab",ui.tab)}ui.lq=ui.fSt=ui.fDept="";ui.fMe=false;renderAll();openDoc(d.id,true);const t=$("fTitle");if(t){t.focus();t.select()}
  toast("복제했어요. 건명과 날짜를 확인해 주세요. 확인 표시와 검토 사항은 비워 두었어요.",()=>{const n=docOf(d.id);if(ui.open===d.id){ui.open=null;ui.isNew=false}S.docs=S.docs.filter(x=>x.id!==d.id);if(n)remove("docs",d.id);renderAll()},"복제 취소");
}
function delDoc(id){const d=docOf(id);if(!d)return;S.docs=S.docs.filter(v=>v!==d);toss("docs",d);logDoc("del",d);renderAll();toast("서류를 삭제했어요.",()=>{untoss("docs",d)})}
Object.assign(ACT2,{
  ctx:(b,id)=>{const k=b.dataset.k;ctxClose(true);if(!docOf(id))return;
    if(k==="open"||k==="undone")run(k,{id:id});else if(k==="done"||k==="review"||k==="return")cardMove(id,k);else if(k==="pin"){const d=docOf(id);d.pin=!d.pin;save("docs",id,{pin:d.pin});renderAll()}else if(k==="dup")dupDoc(id);else if(k==="del")delDoc(id);else if(k==="pick"){setPick(true);run("pk",{id:id})}},
  dup:(b,id)=>{const i=id||ui.open;closeDoc();if(ui.open)return;dupDoc(i)},
  skin:b=>{LOOK.cur.skin=b.dataset.k;setLook();const x=$("skinOpts").querySelector('[data-k="'+b.dataset.k+'"]');if(x)x.focus();if(ui.big)renderBig()}
});
/* ---------- 프로그램(사업단) 탭 ----------
   혁신사업단이 주관하는 세부 프로그램의 진행 상황. 한 문서(meta/progs)에 모아 둔다. 열쇠는 세부 프로그램 코드(N-3-4-1-1)
     m = 집행 현황판의 프로그램 목록에서 가져온 것 {n:이름, p:프로그램, pc:코드, t:세부과제, b:예산, k:성과지표, cd:협조부서, o:순서, gone:부서가 바뀜}
     e = 현황판에 등록된 문서 {n:[계획,청구,지출,결과 건수], d:[단계별 마지막 날짜], q:청구액, x:지출액}
     u = 이 노트에서 적은 것 {s:상태, w:{이름:true}, it:{id:{t,ok,d,by,at,del}}, nt:메모, by, at}
   다시 가져와도 u는 건드리지 않는다. 현황판 자료는 현황판에 들어가 본 기기에서만 읽을 수 있고(그 기기에 현황판 열쇠가 있다), 다른 기기는 마지막으로 가져온 것을 본다. */
const PNAME="프로그램(사업단)",PST=[["todo","시작 전"],["ing","진행 중"],["done","완료"],["off","보류"]],PSTEP=["계획","청구","지출","결과"],BOARDK="jiphaeng-board-team",OWN=/혁신사업단/;
const pgOpen=new Set(),pgDraft={};
let progOk=false,pgTried=0,pgBusy=false;
const noDoc=()=>ui.tab===MEMO||ui.tab===PROG||ui.tab===CMT;
function pgU(k){return (S.prog&&S.prog.u||{})[k]||{}}
function pgE(k){return (S.prog&&S.prog.e||{})[k]||{n:[0,0,0,0],d:["","","",""],q:0,x:0}}
function pgAuto(k){return pgE(k).n.some(n=>n>0)?"ing":"todo"}
function pgSt(k){const s=pgU(k).s;return PST.some(p=>p[0]===s)?s:pgAuto(k)}
function pgWho(k){const w=pgU(k).w||{};return CFN.filter(n=>w[n])}
function pgIts(k){const m=pgU(k).it||{};return Object.keys(m).filter(i=>m[i]&&!m[i].del&&typeof m[i].t==="string").map(i=>Object.assign({id:i},m[i])).sort((x,y)=>(x.at||0)-(y.at||0))}
function pgList(){const m=S.prog&&S.prog.m||{};return Object.keys(m).map(k=>Object.assign({c:k},m[k])).filter(p=>!p.gone||pgIts(p.c).length||pgU(p.c).nt||pgU(p.c).s).sort((x,y)=>(x.o||0)-(y.o||0)||x.c.localeCompare(y.c))}
const pgKey=s=>String(s||"").replace(/[^0-9A-Za-z가-힣]/g,"").toLowerCase();
/* 이 노트의 서류 가운데 건명이나 프로그램 칸에 세부 프로그램 이름이 들어 있는 것 */
function pgDocs(p){const k=pgKey(p.n);if(k.length<6)return [];return S.docs.filter(d=>pgKey(d.title).includes(k)||pgKey(d.program).includes(k)).sort((x,y)=>(x.done?1:0)-(y.done?1:0)||(y.date||"").localeCompare(x.date||""))}
/* 점으로 이어진 이름을 따라 화면의 값부터 바꾸고 저장한다. 글은 잠깐 모았다가 저장한다 */
function deepSet(o,path,v){const s=path.split(".");let q=o;while(s.length>1){const k=s.shift();q=q[k]=q[k]&&typeof q[k]==="object"&&!Array.isArray(q[k])?Object.assign({},q[k]):{}}q[s[0]]=v}
function pgPut(k,p,later){
  const q={};Object.keys(p).forEach(f=>{q["u."+k+"."+f]=p[f]});q["u."+k+".by"]=ui.name;q["u."+k+".at"]=clock();
  Object.keys(q).forEach(f=>deepSet(S.prog,f,q[f]));(later?patchLater:patch)("meta","progs",q);
}
function pgLog(k,w){const p=(S.prog.m||{})[k]||{};log("prog",{ref:k,title:p.n||k,w:w})}
function pgSnap(s){
  const v=s.exists()?s.data():null;S.prog=v?Object.assign({m:{},e:{},u:{}},v):null;if(S.prog&&pend.progs)Object.keys(pend.progs.patch).forEach(f=>deepSet(S.prog,f,pend.progs.patch[f]));progOk=true;
  renderTabs();whenUp("prog",()=>{if(ui.tab===PROG)renderList()});if(ui.day)renderPanel(true);if(ui.tab===PROG)pgAutoSync();
}
/* 집행 현황판에서 읽기: 프로그램 목록(주관이 혁신사업단인 것)과 그 프로그램에 등록된 문서의 건수·금액 */
const pgInt=v=>{const n=parseInt(String(v==null?"":v).replace(/[^0-9-]/g,""),10);return isFinite(n)?n:0};
function pgStep(t,title){return t==="report"||t==="notice"||t==="plan"?0:t==="request"?1:t==="expense"?2:t==="result"?3:-1}
async function pgRead(){
  const code=lsGet(BOARDK);if(!code)throw Object.assign(new Error("no board"),{nokey:true});
  const s=await getDoc(doc(db,"rooms",code,"meta","programs"));if(!s.exists())throw new Error("현황판 목록 없음");
  const all=JSON.parse(s.data().json||"[]"),own=all.filter(p=>p&&p.code&&OWN.test(p.dept||"")),m={},e={},col=collection(db,"rooms",code,"docs"),seen=new Map();
  own.forEach((p,i)=>{m[p.code]={n:String(p.name||""),p:String(p.pName||""),pc:String(p.pCode||""),t:String(p.tName||""),b:pgInt(p.budget),k:[p.kpi,p.kpiItem].filter(Boolean).join(" · "),cd:String(p.coDept||""),o:pgInt(p.no)||i};e[p.code]={n:[0,0,0,0],d:["","","",""],q:0,x:0}});
  if(!own.length)throw new Error("혁신사업단 프로그램 없음");
  const codes=Object.keys(m),qs=[];for(let i=0;i<codes.length;i+=30)qs.push(getDocs(query(col,where("programCode","in",codes.slice(i,i+30)))));qs.push(getDocs(query(col,where("shares","!=",null))));
  (await Promise.all(qs)).forEach(r=>r.docs.forEach(d=>seen.set(d.id,d.data())));
  seen.forEach(d=>{const i=pgStep(d.type,d.title);if(i<0)return;const sh=Array.isArray(d.shares)&&new Set(d.shares.map(x=>x&&x.programCode)).size>1?d.shares:[d];
    sh.forEach(x=>{const v=x&&e[x.programCode];if(!v)return;v.n[i]++;if(i===1)v.q+=pgInt(x.amount);if(i===2)v.x+=pgInt(x.amount);const t=String(d.date||"");if(t>v.d[i])v.d[i]=t})});
  return {m:m,e:e};
}
async function pgSync(say){
  if(pgBusy||!ui.room||!progOk)return;pgBusy=true;pgTried=Date.now();const room=ui.room;if(say&&ui.tab===PROG)renderProgs(true);
  try{
    const r=await pgRead();if(room!==ui.room)return;const old=S.prog?S.prog.m||{}:{};
    Object.keys(old).forEach(k=>{if(!r.m[k])r.m[k]=Object.assign({},old[k],{gone:true})});
    const add=Object.keys(r.m).filter(k=>!old[k]).length,now=clock();
    if(!S.prog){S.prog={m:r.m,e:r.e,u:{},sat:now,sby:ui.name};await track(setDoc(refOf("meta","progs"),{m:r.m,e:r.e,u:{},sat:now,sby:ui.name,ut:serverTimestamp()}))}
    else if(!alike(old,r.m)||!alike(S.prog.e,r.e)||now-(S.prog.sat||0)>216e5||say){Object.assign(S.prog,{m:r.m,e:r.e,sat:now,sby:ui.name});save("meta","progs",{m:r.m,e:r.e,sat:now,sby:ui.name})}
    if(say)toast(add?"집행 현황판에서 프로그램 "+add+"개를 가져왔어요.":"집행 현황판의 문서 단계와 금액을 새로 맞췄어요.");
  }catch(e){
    console.warn("[업무 노트] 현황판 읽기",e&&e.message);if(say)toast(e&&e.nokey?"이 기기에서는 아직 집행 현황판에 들어간 적이 없어요. 위쪽 '집행현황'을 눌러 한 번 들어간 뒤 다시 눌러 주세요.":"집행 현황판을 읽지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
  }finally{pgBusy=false;renderTabs();if(ui.tab===PROG){renderProgs();tabIntoView()}}
}
/* 탭을 열 때 한 번, 그 뒤로는 30분에 한 번만 저절로 맞춘다. 처음 가져오기는 단추를 눌러서 한다 */
function pgAutoSync(){if(S.prog&&!pgBusy&&lsGet(BOARDK)&&Date.now()-pgTried>18e5)setTimeout(()=>pgSync(false),400)}
const wonT=n=>Number(n||0).toLocaleString("ko-KR");
function pgBar(p){const e=pgE(p.c),b=p.b;if(!b)return '<span class="pg-m none">예산 없음</span>';const x=Math.round(e.x/b*100),q=Math.round(e.q/b*100);return '<span class="pg-m" title="예산 '+wonT(b)+"원 · 청구 "+wonT(e.q)+"원 · 지출 "+wonT(e.x)+'원"><span class="pg-t">지출 <b>'+x+'%</b></span><i class="pg-bar"><i style="width:'+Math.min(100,Math.max(0,q))+'%"></i><i class="x" style="width:'+Math.min(100,Math.max(0,x))+'%"></i></i></span>'}
function pgSteps(k){const e=pgE(k);return '<span class="pg-s" role="img" aria-label="현황판에 등록된 문서: '+PSTEP.map((s,i)=>s+" "+e.n[i]+"건").join(", ")+'">'+PSTEP.map((s,i)=>'<i class="'+(e.n[i]?"on":"")+'"><b>'+(e.n[i]||"")+"</b><small>"+s+"</small></i>").join("")+"</span>"}
function pgLate(i){return !i.ok&&i.d&&i.d<TODAY}
function pgBusyIn(){const e=document.activeElement;return !!(e&&$("rows").contains(e)&&/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName))}
function pgDetail(p){
  const k=p.c,u=pgU(k),e=pgE(k),its=pgIts(k),ds=pgDocs(p),w=pgWho(k);
  let h='<div class="pg2"><div class="pg-l"><div class="sec"><h4>챙길 일'+(its.length?"<small>"+its.filter(i=>i.ok).length+"/"+its.length+"</small>":"")+'</h4><ul class="items">';
  its.forEach(i=>{h+='<li class="it'+(i.ok?" on":"")+'"><button type="button" class="box'+(i.ok?" on":"")+'" data-act="pgtick" data-k="'+k+'" data-id="'+i.id+'" aria-pressed="'+!!i.ok+'" aria-label="'+esc(i.t)+'">'+CHECK+'</button><span class="txw"><textarea class="tx" rows="1" data-pi="'+i.id+'" data-k="'+k+'" maxlength="300" aria-label="챙길 일 고치기">'+esc(i.t)+"</textarea></span>"+(i.by?whoChip(i.by):"")+
    '<label class="pgd'+(i.d?" has":"")+(pgLate(i)?" late":"")+'" title="날짜 정하기"><span>'+(i.d?shortDate(i.d):"날짜")+'</span><input type="date" data-pd="'+i.id+'" data-k="'+k+'" value="'+esc(i.d||"")+'" aria-label="'+esc(i.t)+' 날짜"></label><button type="button" class="x" data-act="pgdel" data-k="'+k+'" data-id="'+i.id+'" aria-label="'+esc(i.t)+' 삭제">'+XICON+"</button></li>"});
  h+='</ul><form class="addit pgf" data-k="'+k+'" autocomplete="off"><input type="text" maxlength="300" placeholder="'+(FINE?"챙길 일 적고 Enter":"챙길 일 적기")+'" aria-label="챙길 일 적기" value="'+esc(pgDraft[k]||"")+'"><button class="btn" type="submit">추가</button></form></div>'+
    '<div class="sec stick"><h4>메모</h4><textarea class="pg-nt" rows="2" data-pn="'+k+'" maxlength="2000" placeholder="이 프로그램에 대해 적어 둘 것" aria-label="메모">'+esc(u.nt||"")+"</textarea></div></div>"+
    '<div class="pg-r"><div class="sec"><h4>담당</h4><div class="cfs" role="group" aria-label="담당">'+CFN.map(n=>{const y=w.includes(n);return '<button type="button" data-act="pgwho" data-k="'+k+'" data-n="'+n+'" aria-pressed="'+y+'"'+(y?whoStyle(n):"")+">"+n+"</button>"}).join("")+"</div></div>"+
    '<div class="sec"><h4>집행 현황판에 등록된 문서</h4><dl class="pg-dl">'+PSTEP.map((s,i)=>"<div"+(e.n[i]?"":' class="no"')+"><dt>"+s+"</dt><dd>"+(e.n[i]?e.n[i]+"건"+(i===1&&e.q?" · "+wonT(e.q)+"원":i===2&&e.x?" · "+wonT(e.x)+"원":"")+(e.d[i]?"<small>최근 "+esc(shortDate(e.d[i].replace(/\./g,"-").slice(0,10))||e.d[i])+"</small>":""):"아직 없음")+"</dd></div>").join("")+
    (p.b?"<div><dt>남은 예산</dt><dd>"+wonT(p.b-e.x)+"원<small>예산 "+wonT(p.b)+"원</small></dd></div>":"")+'</dl><a class="ghost pg-a" href="'+esc($("boardLink").href)+"#p-"+esc(k)+'" target="_blank" rel="noopener">집행 현황판에서 보기</a></div>'+
    '<div class="sec"><h4>이 노트의 서류'+(ds.length?"<small>"+ds.length+"건</small>":"")+"</h4>"+(ds.length?'<ul class="pg-ds">'+ds.slice(0,8).map(d=>'<li><button type="button" class="ev-doc" data-act="open" data-id="'+d.id+'"><span class="sq '+d.type+'"></span><span class="t">'+esc(splitTitle(d.title)[1]||d.title||"제목 없는 서류")+"<small>"+esc([typeName(d.type),d.done?"완료":stName(d),d.date?shortDate(d.date):""].filter(Boolean).join(" · "))+"</small></span></button></li>").join("")+"</ul>"+(ds.length>8?'<p class="hint">외 '+(ds.length-8)+"건</p>":""):'<p class="hint">건명에 이 프로그램 이름이 들어간 서류가 없어요.</p>')+"</div>"+
    (p.k||p.cd?'<p class="hint">'+esc([p.k?"성과지표 "+p.k:"",p.cd?"협조 "+p.cd:""].filter(Boolean).join(" · "))+"</p>":"")+(u.at?'<p class="hint">마지막으로 고침 '+esc(stampText(u.at)+(u.by?" "+u.by:""))+"</p>":"")+"</div></div>";
  return h;
}
function renderProgs(force){
  const all=pgList(),ts=terms(ui.lq);if(!force&&pgBusyIn())return;
  const hit=p=>{if(!ts.length)return true;const l=norm([p.n,p.c,p.p,p.t,pgU(p.c).nt||"",pgWho(p.c).join(" ")].concat(pgIts(p.c).map(i=>i.t)).join("\n"));return ts.every(t=>l.indexOf(t)>=0)};
  const base=all.filter(p=>hit(p)&&(!ui.pgB||p.b>0)),list=base.filter(p=>!ui.pgS||pgSt(p.c)===ui.pgS),n=k=>base.filter(p=>!k||pgSt(p.c)===k).length;
  $("paperTitle").innerHTML='<span class="tt">'+PNAME+"</span><small>"+(list.length!==all.length?list.length+" / ":"")+all.length+"개</small>";$("newBtn").hidden=$("quickBtn").hidden=true;setH($("arch"),"");$("arch").hidden=true;$("pager").hidden=true;$("rows").classList.remove("nodue","cf","memos");$("rows").dataset.v="prog";
  const key=!!lsGet(BOARDK),sb=(t,c)=>'<button type="button" class="'+c+'" data-act="pgsync"'+(pgBusy?" disabled":"")+">"+(pgBusy?"가져오는 중…":t)+"</button>";
  const fh=all.length?'<div class="fst" role="group" aria-label="상태로 걸러 보기">'+[["","전체"]].concat(PST).map(s=>'<button type="button" data-act="pgs" data-k="'+s[0]+'" aria-pressed="'+((ui.pgS||"")===s[0])+'">'+s[1]+" <b>"+n(s[0])+"</b></button>").join("")+'</div><div class="ftl"><button type="button" class="fme" data-act="pgb" aria-pressed="'+!!ui.pgB+'">예산 있는 것만</button>'+(key?sb("현황판 새로 맞추기","fsel"):"")+"</div>":"";
  setH($("filt"),fh);$("filt").dataset.h="";$("filt").hidden=!fh;
  let h="";
  if(!progOk)h='<li class="none-yet">불러오는 중…</li>';
  else if(!all.length)h='<li class="none-yet pg-0"><b>집행 현황판에서 혁신사업단 프로그램을 가져올 수 있어요.</b><span>주관 부서가 혁신사업단인 세부 프로그램의 이름과 예산, 등록된 문서 단계를 가져와요. 상태와 챙길 일은 여기서 적어요.</span>'+(key?sb("프로그램 가져오기","btn"):"<span>이 기기에서 위쪽 '집행현황'에 한 번 들어간 뒤 다시 열어 주세요.</span>")+"</li>";
  else{
    const tb=list.reduce((s,p)=>s+p.b,0),tx=list.reduce((s,p)=>s+pgE(p.c).x,0);
    h='<li class="pg-sum"><span>예산 <b>'+wonT(tb)+"원</b></span><span>지출 <b>"+wonT(tx)+"원</b>"+(tb?" ("+Math.round(tx/tb*100)+"%)":"")+"</span>"+(S.prog.sat?"<small>현황판 "+esc(stampText(S.prog.sat))+" 기준</small>":"")+"</li>";
    let g=null;list.forEach(p=>{
      if(p.pc!==g){g=p.pc;const l=list.filter(x=>x.pc===g);h+='<li class="grp pg-g"><span>'+esc(p.p||p.t||"그 밖")+"</span> <b>"+l.filter(x=>pgSt(x.c)==="done").length+"/"+l.length+" 완료</b></li>"}
      const k=p.c,s=pgSt(k),au=!pgU(k).s,its=pgIts(k),op=pgOpen.has(k),w=pgWho(k),late=its.filter(pgLate).length,nx=its.filter(i=>!i.ok&&i.d).map(i=>i.d).sort()[0];
      h+='<li class="pgr '+s+(op?" op":"")+'" data-k="'+k+'"><div class="pg1"><select class="pst '+s+(au?" au":"")+'" data-ps="'+k+'" aria-label="'+esc(p.n)+' 상태" title="'+(au?"현황판에 등록된 문서로 짐작한 상태예요. 눌러서 직접 정하세요":"상태 바꾸기")+'">'+PST.map(x=>'<option value="'+x[0]+'"'+(x[0]===s?" selected":"")+">"+x[1]+"</option>").join("")+'</select><button type="button" class="pg-b" data-act="pgo" data-k="'+k+'" aria-expanded="'+op+'"><span class="pg-n">'+(ts.length?hl(p.n,ts):esc(p.n))+'</span><small><span class="cd-c">'+esc(k)+"</span>"+(p.gone?'<span class="late">현황판에서 주관 부서가 바뀜</span>':"")+(its.length?"<span>챙길 일 "+its.filter(i=>i.ok).length+"/"+its.length+"</span>":"")+(late?'<span class="late">날짜 지남 '+late+"</span>":nx?"<span>"+shortDate(nx)+"까지</span>":"")+w.map(whoChip).join("")+"</small></button>"+pgSteps(k)+pgBar(p)+'<span class="pg-v" aria-hidden="true">'+CHEV+"</span></div>"+(op?pgDetail(p):"")+"</li>";
    });
    if(!list.length)h+='<li class="none-yet">고른 조건에 맞는 프로그램이 없어요. <button type="button" class="link" data-act="pgclear">모두 보기</button></li>';
  }
  if($("rows").__h!==h){setH($("rows"),h);$("rows").querySelectorAll("textarea").forEach(fit)}
}
/* 오늘 할 일에 넣을 것: 날짜가 됐거나 지난 챙길 일 */
function pgTodo(){return pgList().flatMap(p=>pgIts(p.c).filter(i=>!i.ok&&i.d&&i.d<=TODAY).map(i=>({p:p,i:i}))).sort((x,y)=>x.i.d.localeCompare(y.i.d))}
function pgRows(){return [["코드","세부 프로그램","프로그램","상태","담당","예산","청구","지출","계획 문서","청구 문서","지출 문서","결과 문서","챙길 일","메모"]].concat(pgList().map(p=>{const e=pgE(p.c);return [p.c,p.n,p.p,PST.find(s=>s[0]===pgSt(p.c))[1],pgWho(p.c).join(", "),p.b,e.q,e.x].concat(e.n,[pgIts(p.c).map(i=>(i.ok?"[끝] ":"")+i.t+(i.d?" ("+shortDate(i.d)+")":"")).join("\n"),pgU(p.c).nt||""])}))}
function pgGo(k){closeTopRes();if(panelOn())closePanel();ui.tab=PROG;lsSet(KEY+"-tab",PROG);ui.lq=ui.pgS="";ui.pgB=false;if(k)pgOpen.add(k);renderTabs();renderList();tabIntoView();const n=k&&$("rows").querySelector('.pgr[data-k="'+k+'"]');if(n){n.scrollIntoView({block:"center"});n.querySelector(".pg-b").focus({preventScroll:true})}}
Object.assign(ACT2,{
  pgo:b=>{const k=b.dataset.k;if(pgOpen.has(k))pgOpen.delete(k);else pgOpen.add(k);renderProgs(true)},
  pgs:b=>{ui.pgS=b.dataset.k;renderProgs(true);const x=$("filt").querySelector('[data-act="pgs"][aria-pressed="true"]');if(x)x.focus()},pgb:()=>{ui.pgB=!ui.pgB;renderProgs(true);const x=$("filt").querySelector('[data-act="pgb"]');if(x)x.focus()},
  pgclear:()=>{ui.pgS=ui.lq="";ui.pgB=false;renderList()},pgsync:()=>pgSync(true),
  pgwho:b=>{const k=b.dataset.k,n=b.dataset.n,on=!(pgU(k).w||{})[n];pgPut(k,{["w."+n]:on});pgLog(k,["w"+n,"담당 "+n+(on?"":" 빼기")]);renderProgs(true);const x=$("rows").querySelector('[data-act="pgwho"][data-k="'+k+'"][data-n="'+n+'"]');if(x)x.focus()},
  pgtick:(b,id)=>{const k=b.dataset.k,i=pgIts(k).find(x=>x.id===id);if(!i)return;pgPut(k,{["it."+id+".ok"]:!i.ok});pgLog(k,["t"+id,"챙길 일 ‘"+cut(i.t,24)+"’ "+(i.ok?"다시":"끝냄")]);renderProgs(true);const x=$("rows").querySelector('[data-act="pgtick"][data-id="'+id+'"]');if(x)x.focus()},
  pgdel:(b,id)=>{const k=b.dataset.k,i=pgIts(k).find(x=>x.id===id);if(!i)return;pgPut(k,{["it."+id+".del"]:true});renderProgs(true);toast("챙길 일을 지웠어요.",()=>{pgPut(k,{["it."+id+".del"]:false});if(ui.tab===PROG)renderProgs(true)})},
  gopg:b=>pgGo(b.dataset.k)
});
document.addEventListener("submit",e=>{const f=e.target;if(!f.classList.contains("pgf"))return;e.preventDefault();const k=f.dataset.k,n=f.querySelector("input"),v=n.value.trim();if(!v){n.focus();return}
  pgPut(k,{["it."+uid()]:{t:v,ok:false,d:"",by:ui.name,at:clock()}});pgLog(k,["n"+v,"챙길 일 추가 ‘"+cut(v,24)+"’"]);pgDraft[k]="";renderProgs(true);const x=$("rows").querySelector('.pgf[data-k="'+k+'"] input');if(x)x.focus()});
document.addEventListener("input",e=>{const t=e.target,ds=t.dataset||{};
  if(t.form&&t.form.classList&&t.form.classList.contains("pgf")){pgDraft[t.form.dataset.k]=t.value;return}
  if(ds.pi){fit(t);if(t.value.trim())pgPut(ds.k,{["it."+ds.pi+".t"]:t.value},true)}else if(ds.pn){fit(t);pgPut(ds.pn,{nt:t.value},true)}});
document.addEventListener("change",e=>{const t=e.target,ds=t.dataset||{};
  if(ds.ps){const k=ds.ps,was=pgSt(k),v=t.value;pgPut(k,{s:v});pgLog(k,["s","상태",PST.find(s=>s[0]===was)[1],PST.find(s=>s[0]===v)[1]]);renderTabs();t.blur();renderProgs(true);const x=$("rows").querySelector('[data-ps="'+k+'"]');if(x)x.focus({preventScroll:true})}
  else if(ds.pd&&(!t.value||/^20\d\d-\d{2}-\d{2}$/.test(t.value))){pgPut(ds.k,{["it."+ds.pd+".d"]:t.value});t.blur();renderProgs(true)}});
document.addEventListener("click",e=>{const l=e.target.closest&&e.target.closest(".pgd");if(!l)return;const n=l.querySelector("input");if(n&&e.target!==n||e.isTrusted)try{n.showPicker()}catch(x){n.focus()}});
document.addEventListener("focusout",e=>{const t=e.target;if(ui.tab!==PROG||!$("rows").contains(t)||!/^(INPUT|TEXTAREA)$/.test(t.tagName))return;const ds=t.dataset||{};if(ds.pi||ds.pn){flush("progs");if(ds.pi&&!t.value.trim()){pgPut(ds.k,{["it."+ds.pi+".del"]:true})}}setTimeout(()=>whenUp("prog",()=>{if(ui.tab===PROG)renderProgs()}),0)});

/* ---------- 위원회 탭 ----------
   위원회와 위원은 한 문서(meta/cmts)에 모아 둔다. 사람 이름이 들어 있어서 코드에는 아무것도 적지 않고 팀 저장소에만 둔다.
     c = {id:{n:이름, o:순서, g:한 해에 정해진 횟수, sz:정원, s·e:모두 같은 임기, ks:[{i,n}] 챙기는 서류, nt:메모}}
     p = {id:{c:위원회, o:연번, n:이름, b:소속, r:직위, s·e:이 사람만 다른 임기, x:비고}}   지우면 null로 바꿔 내용을 남기지 않는다
   회의는 달력 일정(events)에 칸을 더해 적는다: cm 위원회, no 차수, ag 안건, pl 시간·장소, rs 정해진 것, kd {서류:{on,by,at}}
   그래서 달력에서 옮기기·미리 알림·위젯·휴지통이 그대로 된다. 횟수는 사업연도(3월 1일~다음 해 2월 말일)로 센다. */
const CNAME="위원회",CMK=[["k1","계획보고"],["k2","개최 알림"],["k3","서명부"],["k4","회의록"],["k5","수당 지출"]],CMF=[["","전체"],["pl","회의 예정"],["dc","서류 남음"],["tm","임기 확인"]],CMSOON=60;
const PPLI='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.4 6-5.4s6 2.1 6 5.4M16 5.2a3 3 0 0 1 0 5.6M17.6 14c2 .7 3.4 2.5 3.4 5"/></svg>';
const cmOpen=new Set(),cmMore=new Set(),cmDraft={};
let cmOk=false,cmSet="",mtOpen="",mbOpen="",cmRead=null,cmInto="";
const isDay=k=>/^20\d\d-\d{2}-\d{2}$/.test(k||"");
const fyOf=k=>+k.slice(0,4)-(+k.slice(5,7)>=3?0:1),cmY=()=>ui.cmY||fyOf(TODAY),fyName=y=>y===fyOf(TODAY)?"올해":y+"년도";
function cmOf(id){const c=S.cmt&&S.cmt.c&&S.cmt.c[id];return c&&typeof c.n==="string"?Object.assign({id:id},c):null}
function cmAll(){return Object.keys(S.cmt&&S.cmt.c||{}).map(cmOf).filter(Boolean).sort((x,y)=>(x.o||0)-(y.o||0)||x.n.localeCompare(y.n,"ko"))}
function cmPpl(id){const m=S.cmt&&S.cmt.p||{};return Object.keys(m).filter(k=>m[k]&&m[k].c===id&&typeof m[k].n==="string").map(k=>Object.assign({id:k},m[k])).sort((x,y)=>(x.o||999)-(y.o||999)||(x.at||0)-(y.at||0))}
function cmKs(c){return Array.isArray(c.ks)?c.ks.filter(k=>k&&k.i&&k.n):CMK.map(k=>({i:k[0],n:k[1]}))}
function cmMeet(id,y){return S.events.filter(e=>e.cm===id&&isDay(e.date)&&(y==null||fyOf(e.date)===y)).sort((x,z)=>x.date.localeCompare(z.date)||(x.ts||0)-(z.ts||0))}
const cmHeld=e=>!!e.done||evEnd(e)<TODAY,cmHas=(e,k)=>!!(e.kd&&e.kd[k]&&e.kd[k].on);
function cmLeft(c,e){return cmKs(c).filter(k=>!cmHas(e,k.i))}
function cmTitle(c,no,pl){return (c.n+(no?" "+no+"차":"")+(pl?" "+pl:"")).slice(0,80)}
function cmTerm(p,c){const e=p&&p.e||c.e||"",s=p&&p.s||c.s||"";if(!isDay(e))return {s:s,e:e,k:""};const n=dGap(TODAY,e);return {s:s,e:e,n:n,k:n<0?"end":n<=CMSOON?"soon":""}}
const day2=k=>isDay(k)?k.slice(2,4)+"."+ +k.slice(5,7)+"."+ +k.slice(8):"";
const termText=t=>[day2(t.s),day2(t.e)].some(Boolean)?day2(t.s)+"~"+day2(t.e):"";
function cmTerms(c){const l=cmPpl(c.id),a=(l.length?l.map(p=>cmTerm(p,c)):[cmTerm(null,c)]);return {end:a.filter(t=>t.k==="end").length,soon:a.filter(t=>t.k==="soon").length,all:l.length}}
function cmPath(f){return f.split(".").reduce((o,k)=>o&&typeof o==="object"?o[k]:undefined,S.cmt||{})}
/* 바꾼 것만 저장하고, 되돌릴 때 쓸 예전 값을 돌려준다 */
function cmPut(q,later){
  const was={};Object.keys(q).forEach(f=>{const v=cmPath(f);was[f]=v===undefined?null:v});
  if(!S.cmt){S.cmt={c:{},p:{}};Object.keys(q).forEach(f=>deepSet(S.cmt,f,q[f]));track(setDoc(refOf("meta","cmts"),{c:S.cmt.c,p:S.cmt.p,ut:serverTimestamp()},{merge:true})).catch(werr);return was}
  Object.keys(q).forEach(f=>deepSet(S.cmt,f,q[f]));(later?patchLater:patch)("meta","cmts",q);return was;
}
function cmLog(id,w){const c=cmOf(id);log("cmt",{ref:id,title:c?c.n:"",w:w})}
function cmSnap(s){
  const v=s.exists()?s.data():null;S.cmt=v?Object.assign({c:{},p:{}},v):null;if(S.cmt&&pend.cmts)Object.keys(pend.cmts.patch).forEach(f=>deepSet(S.cmt,f,pend.cmts.patch[f]));cmOk=true;
  renderTabs();whenUp("cmt",()=>{if(ui.tab===CMT)renderList();renderDay()});
}
function cmNext(id){return cmMeet(id).find(e=>!cmHeld(e))}
function cmBar(c){
  const y=cmY(),n=cmMeet(c.id,y).filter(cmHeld).length,g=+c.g||0;
  return '<span class="pg-m cm-n"><span class="pg-t">'+fyName(y)+" <b>"+n+(g?"/"+g:"")+'번</b></span>'+(g?'<i class="pg-bar"><i class="x" style="width:'+Math.min(100,Math.round(n/g*100))+'%"></i></i>':"")+"</span>";
}
const cmWhen=e=>shortDate(e.date)+" "+DOW[parse(e.date).getDay()],cmD=e=>{const n=dGap(TODAY,e.date);return n<=0?"오늘":n===1?"내일":n+"일 뒤"};
function mtHtml(c,e){
  const ks=cmKs(c),held=cmHeld(e),left=cmLeft(c,e),op=mtOpen===e.id,own=e.title!==cmTitle(c,e.no,e.pl)?e.title:"";
  const st=!held?'<em class="mt-s nx">'+cmD(e)+"</em>":left.length?'<em class="mt-s left">서류 '+left.length+"개 남음</em>":ks.length?'<em class="mt-s ok">다 챙김</em>':"";
  let h='<li class="mt'+(held?" past":" next")+(op?" op":"")+'" data-mt="'+e.id+'"><div class="mt-h"><button type="button" class="mt-b" data-act="mto" data-id="'+e.id+'" aria-expanded="'+op+'"><span class="mt-l"><b>'+(e.no?esc(e.no)+"차":"회의")+"</b><span>"+cmWhen(e)+"</span>"+(e.pl?"<span>"+esc(e.pl)+"</span>":"")+'</span><span class="mt-a'+(e.ag?"":" no")+'">'+esc(e.ag||own||"안건을 아직 안 적었어요")+"</span></button>"+st+"</div>"+
    (ks.length?'<div class="mt-k" role="group" aria-label="챙기는 서류">'+ks.map(k=>{const v=(e.kd||{})[k.i]||{},on=cmHas(e,k.i);return '<button type="button" data-act="mtk" data-id="'+e.id+'" data-k="'+esc(k.i)+'" aria-pressed="'+on+'"'+(on&&(v.by||v.at)?' title="'+esc([v.by,v.at?stampText(v.at)+" 표시":""].filter(Boolean).join(" "))+'"':"")+">"+(on?CHECK:"")+esc(k.n)+"</button>"}).join("")+"</div>":"")+
    (!op&&e.rs?'<p class="mt-r">'+esc(e.rs)+"</p>":"");
  if(op){const f=(q,l,t,v,a)=>'<label class="cfd '+q+'"><span>'+l+'</span><input type="'+t+'" data-ce="'+e.id+'" data-cq="'+q+'" value="'+esc(v||"")+'"'+(a||"")+"></label>",x=(q,l,v,p)=>'<label class="cfd wide"><span>'+l+'</span><textarea rows="1" data-ce="'+e.id+'" data-cq="'+q+'" maxlength="2000" placeholder="'+p+'">'+esc(v||"")+"</textarea></label>";
    h+='<div class="mt-e">'+f("no","차수","text",e.no,' inputmode="numeric" maxlength="6"')+f("date","날짜","date",e.date)+f("pl","시간·장소","text",e.pl,' maxlength="40" placeholder="예: 14:00 본관 회의실"')+x("ag","안건",e.ag,"다룰 내용")+x("rs","정해진 것",e.rs,"결정한 것, 다음에 할 일")+
      '<div class="cm-bt"><button type="button" class="ghost" data-act="mto" data-id="'+e.id+'">접기</button><button type="button" class="ghost" data-act="goto" data-d="'+e.date+'">달력에서 보기</button><button type="button" class="link dl2" data-act="evdel" data-id="'+e.id+'">회의 지우기</button></div></div>'}
  return h+"</li>";
}
function mbHtml(c,p,i){
  const t=cmTerm(p,c),op=mbOpen===p.id,tx=t.k==="end"?"임기 끝남 "+day2(t.e):t.k==="soon"?"임기 "+(t.n?t.n+"일 남음":"오늘까지"):p.s||p.e?termText(t):"";
  let h='<li class="mb'+(op?" op":"")+'" data-mb="'+p.id+'"><button type="button" class="mb-b" data-act="mbo" data-id="'+p.id+'" aria-expanded="'+op+'"><i>'+(p.o||i+1)+"</i><b>"+esc(p.n||"이름 없음")+"</b>"+(p.r?"<span>"+esc(p.r)+"</span>":"")+(p.b?"<small>"+esc(p.b)+"</small>":"")+(p.x?'<small class="mb-x">'+esc(p.x)+"</small>":"")+(tx?'<em class="'+t.k+'">'+tx+"</em>":"")+"</button>";
  if(op){const f=(q,l,ty,v,m)=>'<label class="cfd '+q+'"><span>'+l+'</span><input type="'+(ty||"text")+'" data-cp="'+p.id+'" data-cq="'+q+'" value="'+esc(v||"")+'"'+(m?' maxlength="'+m+'"':"")+(q==="o"?' inputmode="numeric"':"")+"></label>";
    h+='<div class="mb-e">'+f("n","이름","",p.n,30)+f("r","직위","",p.r,30)+f("b","소속","",p.b,40)+f("s","임기 시작","date",p.s)+f("e","임기 끝","date",p.e)+f("o","연번","",p.o,3)+f("x","비고","",p.x,80)+'<div class="cm-bt"><button type="button" class="ghost" data-act="mbo" data-id="'+p.id+'">접기</button><button type="button" class="link dl2" data-act="mbdel" data-id="'+p.id+'">명단에서 빼기</button></div>'+(c.s||c.e?'<p class="hint">임기를 비워 두면 위원회 임기 '+esc(termText(cmTerm(null,c)))+"을 따라요.</p>":"")+"</div>"}
  return h+"</li>";
}
function cmDetail(c){
  const y=cmY(),k=c.id,all=cmMeet(k,y),nx=all.filter(e=>!cmHeld(e)),ps=all.filter(cmHeld).reverse(),pl=cmPpl(k),more=cmMore.has(k),show=more||pl.length<=12?pl:pl.slice(0,10),dr=cmDraft[k]||{},ct=cmTerm(null,c),set=cmSet===k;
  let h='<div class="pg2 cm2"><div class="pg-l"><div class="sec"><h4>회의<small>'+y+"년도 "+all.length+'번</small></h4><form class="cmf" data-k="'+k+'" autocomplete="off"><input type="date" name="d" value="'+esc(dr.d||"")+'" aria-label="회의 날짜" required><input type="text" name="a" maxlength="200" value="'+esc(dr.a||"")+'" placeholder="안건" aria-label="안건"><button class="btn" type="submit">회의 추가</button></form>'+
    (all.length?(nx.length?'<ul class="mts">'+nx.map(e=>mtHtml(c,e)).join("")+"</ul>":"")+(ps.length?(nx.length?'<p class="mt-g">지난 회의</p>':"")+'<ul class="mts">'+ps.map(e=>mtHtml(c,e)).join("")+"</ul>":""):'<p class="hint">'+y+"년도에 적은 회의가 없어요. 날짜를 고르고 추가하면 달력에도 같이 나와요.</p>")+"</div></div>";
  h+='<div class="pg-r"><div class="sec"><h4>위원<small>'+[pl.length?pl.length+"명":"",c.sz&&+c.sz!==pl.length?"정원 "+c.sz+"명":""].filter(Boolean).join(" · ")+'</small><button type="button" class="link" data-act="cmpaste" data-k="'+k+'">엑셀에서 붙여넣기</button></h4>'+
    (pl.length?'<ul class="mbs">'+show.map((p,i)=>mbHtml(c,p,i)).join("")+"</ul>"+(pl.length>12?'<button type="button" class="link" data-act="cmmore" data-k="'+k+'">'+(more?"접기":pl.length-show.length+"명 더 보기")+"</button>":""):'<p class="hint">이름은 아직 안 적었어요. 엑셀 명단을 복사해서 붙여넣거나 아래에 한 명씩 적으면 돼요.</p>')+
    '<form class="cmm" data-k="'+k+'" autocomplete="off"><input type="text" name="n" maxlength="30" value="'+esc(dr.n||"")+'" placeholder="위원 이름" aria-label="위원 이름"><input type="text" name="b" maxlength="40" value="'+esc(dr.b||"")+'" placeholder="소속" aria-label="소속"><button class="ghost" type="submit">추가</button></form><p class="hint">연락처나 주민등록번호는 적지 마세요.</p></div>'+
    '<div class="sec"><h4>정해 둔 것<button type="button" class="link" data-act="cmset" data-k="'+k+'" aria-expanded="'+set+'">'+(set?"접기":"고치기")+"</button></h4>";
  if(!set)h+='<dl class="pg-dl"><div'+(c.g?"":' class="no"')+"><dt>개최 횟수</dt><dd>"+(c.g?"한 해 "+c.g+"번":"아직 안 정함")+"</dd></div><div"+(termText(ct)?"":' class="no"')+"><dt>임기</dt><dd>"+(termText(ct)?esc(termText(ct))+(ct.k?'<small class="'+ct.k+'">'+(ct.k==="end"?"끝남":ct.n+"일 남음")+"</small>":""):"아직 안 정함")+"</dd></div><div><dt>챙길 서류</dt><dd>"+(esc(cmKs(c).map(x=>x.n).join(", "))||"없음")+"</dd></div></dl>";
  else{const f=(q,l,t,v,a)=>'<label class="cfd '+q+'"><span>'+l+'</span><input type="'+t+'" data-cc="'+k+'" data-cq="'+q+'" value="'+esc(v||"")+'"'+(a||"")+"></label>";
    h+='<div class="mb-e cm-e">'+f("n","위원회 이름","text",c.n,' maxlength="40"')+f("g","한 해 개최 횟수","text",c.g,' inputmode="numeric" maxlength="2" placeholder="예: 4"')+f("sz","정원","text",c.sz,' inputmode="numeric" maxlength="3"')+f("s","임기 시작","date",c.s)+f("e","임기 끝","date",c.e)+
      '<div class="cfd wide"><span>회의마다 챙길 서류</span><ul class="cm-ks">'+cmKs(c).map(x=>"<li>"+esc(x.n)+'<button type="button" class="x" data-act="cmkdel" data-k="'+k+'" data-id="'+esc(x.i)+'" aria-label="'+esc(x.n)+' 빼기">'+XICON+"</button></li>").join("")+'</ul><form class="cmk" data-k="'+k+'" autocomplete="off"><input type="text" maxlength="16" placeholder="서류 이름" aria-label="서류 이름"><button class="ghost" type="submit">추가</button></form></div>'+
      '<div class="cm-bt"><button type="button" class="link dl2" data-act="cmdel" data-k="'+k+'">위원회 지우기</button></div></div>'}
  return h+'</div><div class="sec stick"><h4>메모</h4><textarea class="pg-nt" rows="2" data-cc="'+k+'" data-cq="nt" maxlength="2000" placeholder="이 위원회에 대해 적어 둘 것" aria-label="메모">'+esc(c.nt||"")+"</textarea></div></div></div>";
}
function cmBusyIn(){const e=document.activeElement;return !!(e&&$("rows").contains(e)&&/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName))}
function cmText(c){return [c.n,c.nt||""].concat(cmPpl(c.id).map(p=>[p.n,p.b,p.r,p.x].filter(Boolean).join(" ")),cmMeet(c.id).map(e=>[e.title,e.ag,e.rs,e.pl].filter(Boolean).join(" "))).join("\n")}
function renderCmts(force){
  if(!force&&cmBusyIn())return;const all=cmAll(),ts=terms(ui.lq),y=cmY(),base=all.filter(c=>{if(!ts.length)return true;const l=norm(cmText(c));return ts.every(t=>l.indexOf(t)>=0)});
  const is={"":()=>true,pl:c=>!!cmNext(c.id),dc:c=>cmMeet(c.id,y).some(e=>cmHeld(e)&&cmLeft(c,e).length),tm:c=>{const t=cmTerms(c);return t.end+t.soon>0}},cur=is[ui.cmS]?ui.cmS:"",list=base.filter(is[cur]);
  $("paperTitle").innerHTML='<span class="tt">'+CNAME+"</span><small>"+(list.length!==all.length?list.length+" / ":"")+all.length+"개</small>";$("newBtn").hidden=$("quickBtn").hidden=true;setH($("arch"),"");$("arch").hidden=true;$("pager").hidden=true;$("rows").classList.remove("nodue","cf","memos");$("rows").dataset.v="cmt";
  const fh=all.length?'<div class="fst" role="group" aria-label="걸러 보기">'+CMF.map(s=>'<button type="button" data-act="cms" data-k="'+s[0]+'" aria-pressed="'+(cur===s[0])+'">'+s[1]+" <b>"+base.filter(is[s[0]]).length+"</b></button>").join("")+'</div><div class="ftl"><span class="cm-y" title="'+y+".3.1 ~ "+(y+1)+'.2월 말"><button type="button" data-act="cmy" data-k="-1" aria-label="앞 사업연도">‹</button><b>'+y+'년도</b><button type="button" data-act="cmy" data-k="1" aria-label="다음 사업연도">›</button></span><button type="button" class="fsel" data-act="cmpaste"><span class="cm-w">엑셀에서 </span>붙여넣기</button><button type="button" class="fsel" data-act="cmnew" aria-pressed="'+!!ui.cmNew+'">위원회 추가</button></div>':"";
  setH($("filt"),fh);$("filt").dataset.h="";$("filt").hidden=!fh;
  const nf='<form class="cmn" autocomplete="off"><input type="text" maxlength="40" placeholder="위원회 이름" aria-label="위원회 이름" value="'+esc(cmDraft.new||"")+'"><button class="btn" type="submit">추가</button></form>';let h="";
  if(!cmOk)h='<li class="none-yet">불러오는 중…</li>';
  else if(!all.length)h='<li class="none-yet pg-0"><b>위원회를 추가하면 회의, 챙길 서류, 위원 명단을 한곳에서 볼 수 있어요.</b>'+nf+'<span>엑셀에 정리해 둔 명단이 있으면 통째로 복사해서 붙여넣어도 돼요.</span><button type="button" class="ghost" data-act="cmpaste">엑셀에서 붙여넣기</button></li>';
  else{
    if(ui.cmNew)h+='<li class="cm-new">'+nf+"</li>";
    list.forEach(c=>{const k=c.id,op=cmOpen.has(k),n=cmPpl(k).length,nx=cmNext(k),t=cmTerms(c),dl=cmMeet(k,y).filter(e=>cmHeld(e)&&cmLeft(c,e).length).length;
      h+='<li class="pgr cmr'+(op?" op":"")+'" data-k="'+k+'"><div class="pg1"><button type="button" class="pg-b" data-act="cmo" data-k="'+k+'" aria-expanded="'+op+'"><span class="pg-n">'+(ts.length?hl(c.n,ts):esc(c.n))+"</span><small>"+(n||c.sz?"<span>위원 "+(n||c.sz)+"명</span>":"")+(dl?'<span class="late">서류 남은 회의 '+dl+"번</span>":"")+(t.end?'<span class="late">'+(t.end===t.all||!t.all?"임기 끝남":"임기 끝난 위원 "+t.end+"명")+"</span>":"")+(t.soon?'<span class="soon">'+(t.soon===t.all||!t.all?"임기 곧 끝남":"임기 곧 끝날 위원 "+t.soon+"명")+"</span>":"")+'</small></button><span class="cm-x">'+(nx?"<b>"+cmWhen(nx)+"</b><small>"+(nx.no?esc(nx.no)+"차 · ":"")+cmD(nx)+"</small>":"<small>잡힌 회의 없음</small>")+"</span>"+cmBar(c)+'<button type="button" class="pg-v" data-act="cmo" data-k="'+k+'" tabindex="-1" aria-hidden="true">'+CHEV+"</button></div>"+(op?cmDetail(c):"")+"</li>"});
    if(!list.length)h+='<li class="none-yet">고른 조건에 맞는 위원회가 없어요. <button type="button" class="link" data-act="cmclear">모두 보기</button></li>';
  }
  if($("rows").__h!==h){setH($("rows"),h);$("rows").querySelectorAll("textarea").forEach(fit)}
}
function cmGo(k,ev){
  closeTopRes();if(panelOn())closePanel();ui.tab=CMT;lsSet(KEY+"-tab",CMT);ui.lq=ui.cmS="";const e=ev&&S.events.find(x=>x.id===ev);if(k)cmOpen.add(k);if(e&&isDay(e.date)){ui.cmY=fyOf(e.date);mtOpen=ev}
  if(ui.big)closeBig();renderTabs();renderList();tabIntoView();const n=e&&$("rows").querySelector('[data-mt="'+ev+'"]')||k&&$("rows").querySelector('.cmr[data-k="'+k+'"]');if(n){n.scrollIntoView({block:"center"});n.querySelector("button").focus({preventScroll:true})}
}
/* 회의 칸 고치기. 달력에 보이는 이름은 '위원회 3차 14:00 본관'처럼 저절로 맞춘다. 달력에서 이름을 직접 고쳤으면 그대로 둔다 */
function mtPut(e,q,v,later){
  const c=cmOf(e.cm),au=c&&e.title===cmTitle(c,e.no,e.pl),p={[q]:v};e[q]=v;if(au&&(q==="no"||q==="pl")){e.title=cmTitle(c,e.no,e.pl);p.title=e.title}(later?patchLater:patch)("events",e.id,p);
}
/* 날짜는 자판으로 적으면 연·월·일마다 바뀌므로, 잠깐 기다렸다가(또는 칸을 벗어날 때) 한 번만 옮긴다 */
let mtT=0,mtQ=null;
function mtDate(){clearTimeout(mtT);const q=mtQ;mtQ=null;if(!q)return;const x=S.events.find(z=>z.id===q.id);if(!x||x.date===q.d)return;ui.month=q.d.slice(0,7);evMove(x.id,q.d);ui.cmY=fyOf(q.d);renderTabs()}
function cmAddMeet(k,d,a){
  const c=cmOf(k);if(!c)return;const y=fyOf(d),no=cmMeet(k,y).reduce((m,e)=>Math.max(m,parseInt(e.no,10)||0),0)+1;
  const e={id:uid(),date:d,title:cmTitle(c,no,""),done:false,by:ui.name,ts:clock(),cm:k,no:String(no),ag:a,pl:"",rs:"",kd:{}};
  S.events.push(e);create("events",e);logEv("ev",e);ui.cmY=y;ui.sel=d;ui.month=d.slice(0,7);ui.rng=null;mtOpen=e.id;renderCal();renderDay();renderTabs();renderCmts(true);
  toast(c.n+" "+no+"차를 "+md2(d)+" 달력에도 넣었어요.",()=>{S.events=S.events.filter(x=>x.id!==e.id);remove("events",e.id);renderCal();renderDay();renderTabs();renderCmts(true)});
}
/* ---------- 엑셀 명단 읽기 ----------
   복사한 칸은 탭으로 나뉜 글로 들어온다. 머리글이 있으면 그 이름대로, 없으면 내용으로 어느 칸인지 짐작한다.
   연락처·메일·주민등록번호·계좌처럼 보이는 칸은 읽지 않는다 */
const CMH=[["-",/연락처|전화|휴대|핸드폰|h\.?p|e-?mail|메일|주민|생년|계좌|은행|주소|학번|사번|서명/i],["c",/^위원회(명|이름)?$/],["o",/^(연번|번호|순번|순|no\.?)$/i],["s",/^(임기시작일?|위촉일자?|시작일)$/],["e",/^(임기(종료|만료|끝)일?|만료일자?|종료일)$/],["t",/^(임기|위촉기간|기간|활동기간)$/],["n",/^(성명|이름|성함|위원명|위원)$/],["b",/소속|부서|학과|기관|회사|업체/],["r",/직위|직책|직급|직함|역할|구분|신분/],["x",/비고|참고|기타/]],CMHN={c:"위원회",o:"연번",n:"이름",b:"소속",r:"직위",s:"임기 시작",e:"임기 끝",t:"임기",x:"비고"};
const CMBAD=/01[016-9][-.\s]?\d{3,4}[-.\s]?\d{4}|0\d{1,2}[-.)]\s?\d{3,4}[-.]\d{4}|\S@\S|\d{6}-?[1-4]\d{6}|\d{3,}-\d{2,}-\d{4,}|\d{9,}/;
const CMCN=/(위원회|서포터즈|협의회|자문단|평가단|추진단|협의체|실무단|기획단|위원단)$/;
function tsv(s){
  const R=[];let r=[],c="",q=false;s=String(s||"").replace(/\r\n?/g,"\n");
  for(let i=0;i<s.length;i++){const x=s[i];if(q){if(x==='"'){if(s[i+1]==='"'){c+='"';i++}else q=false}else c+=x}else if(x==='"'&&c==="")q=true;else if(x==="\t"){r.push(c);c=""}else if(x==="\n"){r.push(c);R.push(r);r=[];c=""}else c+=x}
  r.push(c);R.push(r);return R.map(l=>l.map(v=>v.normalize("NFC").replace(/\s+/g," ").trim())).filter(l=>l.some(Boolean));
}
function cmDate(s,last){
  s=String(s||"");let m=/((?:20)?\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*(?:[.\-\/월]\s*(\d{1,2}))?/.exec(s);if(!m)return "";const y=+m[1]<100?2000+ +m[1]:+m[1],mo=+m[2];if(mo<1||mo>12)return "";
  const z=new Date(y,mo,0).getDate(),d=m[3]?+m[3]:last?z:1;return d<1||d>z?"":y+"-"+pad(mo)+"-"+pad(d);
}
function cmParse(text,names,into){
  const rows=tsv(text),wide=Math.max(0,...rows.map(r=>r.length)),kind=v=>{const k=v.replace(/[\s()·*]/g,"");const h=CMH.find(x=>x[1].test(k));return k.length<=9&&h?h[0]:""},isHead=r=>{const f=r.filter(Boolean),n=f.filter(kind).length;return n>=2&&n>=f.length/2||f.length===1&&/^(위원회(명)?|성명|이름)$/.test(f[0])};
  let map=null,cur=into||"",skip=[];const seen=new Set(),out=new Map(),known=new Set(names||[]);
  const guess=()=>{const col=i=>rows.filter(r=>!isHead(r)).map(r=>r[i]||"").filter(Boolean),m=[],most=(l,f)=>l.length&&l.filter(f).length>=l.length*.6;let nm=false;
    for(let i=0;i<wide;i++){const l=col(i);m[i]=!l.length?"":most(l,v=>CMBAD.test(v))?"-":!m.includes("c")&&most(l,v=>known.has(v)||CMCN.test(v))?"c":!m.includes("o")&&!nm&&most(l,v=>/^\d{1,3}$/.test(v))?"o":most(l,v=>!!cmDate(v))?(m.includes("s")?"e":"s"):most(l,v=>/(위원장|위원|간사|교수|처장|단장|센터장|팀장|과장|부장|학생|대표|원장|소장|회장|주임|총장|직원|계장|실장)$/.test(v))?"r":!nm&&most(l,v=>/^[가-힣]{2,4}$/.test(v))&&new Set(l).size>=l.length*.7?(nm=true,"n"):most(l,v=>/[가-힣]/.test(v))?(m.includes("b")?"x":"b"):""}
    return m};
  rows.forEach(r=>{
    if(isHead(r)){map=r.map(kind);r.forEach((v,i)=>{if(v&&(!map[i]||map[i]==="-")&&!skip.includes(v))skip.push(v)});return}
    if(!map){map=guess();if(map.includes("-"))skip.push("연락처처럼 보이는 칸")}
    const g={};let bad=0;map.forEach((k,i)=>{const v=r[i]||"";if(!k||k==="-"||!v)return;if(CMBAD.test(v)){bad++;return}seen.add(k);if(k==="t"){const p=v.split(/~|∼|～|–|부터/);g.s=g.s||cmDate(p[0]);g.e=g.e||cmDate(p[1]||"",true)}else if(k==="s")g.s=cmDate(v);else if(k==="e")g.e=cmDate(v,true);else g[k]=g[k]?g[k]+" "+v:v});
    if(bad&&!skip.includes("연락처처럼 보이는 칸"))skip.push("연락처처럼 보이는 칸");
    if(g.c)cur=g.c;if(!cur||!g.n&&!g.o&&!g.c)return;const o=out.get(cur)||{n:cur,l:[],cnt:0};out.set(cur,o);o.cnt++;
    if(g.n&&/[가-힣A-Za-z]/.test(g.n))o.l.push({o:parseInt(g.o,10)||o.cnt,n:g.n.slice(0,30),b:(g.b||"").slice(0,40),r:(g.r||"").slice(0,30),s:g.s||"",e:g.e||"",x:(g.x||"").slice(0,80)})});
  return {l:[...out.values()],use:["c","o","n","b","r","t","s","e","x"].filter(k=>seen.has(k)).map(k=>CMHN[k]),skip:skip,rows:rows.length,noc:!cur};
}
/* 읽은 명단을 지금 있는 것과 맞춘다: 같은 위원회의 같은 이름은 새 내용으로 고치고, 없던 사람은 더한다. 명단에 없는 사람을 빼지는 않는다 */
function cmPlan(p){
  const q={},l=[],all=cmAll();let o=all.reduce((m,c)=>Math.max(m,c.o||0),0),t=clock();
  p.l.forEach(g=>{const old=all.find(c=>c.n.replace(/\s/g,"")===g.n.replace(/\s/g,"")),id=old?old.id:uid(),have=old?cmPpl(id):[],r={n:old?old.n:g.n,fresh:!old,add:0,fix:0,cnt:g.cnt,names:g.l.length};
    if(!old)q["c."+id]={n:g.n.slice(0,40),o:++o,at:t,sz:g.l.length?"":String(g.cnt)};else if(!g.l.length&&String(old.sz||"")!==String(g.cnt)){q["c."+id+".sz"]=String(g.cnt);r.fix++}
    const used=new Set();g.l.forEach(m=>{const h=have.find(x=>x.n===m.n&&!used.has(x.id)&&(x.b===m.b||!x.b||!m.b))||have.find(x=>x.n===m.n&&!used.has(x.id));
      if(h){used.add(h.id);const v={};["o","b","r","s","e","x"].forEach(f=>{if(m[f]&&m[f]!==h[f])v[f]=m[f]});if(Object.keys(v).length){r.fix++;Object.keys(v).forEach(f=>{q["p."+h.id+"."+f]=v[f]})}}
      else{r.add++;q["p."+uid()]=Object.assign({c:id,at:t++},m)}});
    r.rest=have.length-used.size;l.push(r)});
  return {q:q,l:l};
}
function cmPasteOpen(k){
  const c=k&&cmOf(k);cmInto=c?c.n:"";cmRead=null;$("ask").className="cmask";
  $("ask").innerHTML='<h3 id="askT">'+(c?esc(c.n)+" 명단":"위원 명단")+' 붙여넣기</h3><p>엑셀에서 '+(c?"이름이":"위원회와 이름이")+' 있는 칸을 머리글까지 통째로 복사해서 붙여넣으세요. 연락처, 메일, 주민등록번호, 계좌번호처럼 보이는 칸은 저장하지 않아요.</p><textarea id="cmTx" rows="6" aria-label="엑셀에서 복사한 명단" placeholder="여기에 붙여넣기" autofocus></textarea><div id="cmPv" aria-live="polite"></div><div class="ask-b"><button type="button" class="btn" data-act="cmapply" disabled>명단 넣기</button><button type="button" class="ghost" data-act="askno">취소</button></div>';
  $("ask").showModal();
}
function cmPreview(){
  const v=$("cmTx").value,b=$("ask").querySelector('[data-act="cmapply"]');if(!v.trim()){$("cmPv").innerHTML="";b.disabled=true;cmRead=null;return}
  const p=cmParse(v,cmAll().map(c=>c.n),cmInto),n=p.l.reduce((s,g)=>s+g.l.length,0),pl=cmPlan(p);cmRead=pl;const any=Object.keys(pl.q).length>0;b.disabled=!any;
  $("cmPv").innerHTML=p.l.length?"<p><b>위원회 "+p.l.length+"개, "+(n?"위원 "+n+"명":"이름 없이 인원만")+"</b>을 읽었어요.</p><ul>"+pl.l.slice(0,12).map(r=>"<li><span>"+esc(r.n)+"</span><small>"+[r.fresh?"새로 만들기":"",r.names?r.add?r.add+"명 추가":"":"정원 "+r.cnt+"명",r.names&&r.fix?r.fix+"명 고침":"",!r.fresh&&!r.add&&!r.fix?"바뀐 것 없음":"",r.names&&r.rest?"명단에 없는 "+r.rest+"명은 그대로":""].filter(Boolean).join(" · ")+"</small></li>").join("")+"</ul><small>읽은 칸: "+esc(p.use.join(", ")||"이름")+(p.skip.length?" / 넣지 않는 칸: "+esc(p.skip.join(", ")):"")+"</small>":'<p class="bad">'+(p.noc?"위원회 이름이 없어서 어디에 넣을지 모르겠어요. 위원회 이름이 있는 칸도 같이 복사해 주세요.":"이름이나 연번을 찾지 못했어요. 머리글까지 같이 복사해 주세요.")+"</p>";
}
function cmApply(){
  const r=cmRead;cmRead=null;$("ask").close();if(!r||!Object.keys(r.q).length)return;const a=r.l.reduce((s,x)=>s+x.add,0),f=r.l.reduce((s,x)=>s+(x.names?x.fix:0),0),nw=r.l.filter(x=>x.fresh).length,was=cmPut(r.q);ui.cmNew=false;ui.cmS="";
  r.l.forEach(x=>{const c=cmAll().find(v=>v.n===x.n);if(c)cmLog(c.id,["paste",x.add?"위원 "+x.add+"명 추가":x.fresh?"위원회 추가":"명단 고침"])});renderTabs();renderCmts(true);
  toast([nw?"위원회 "+nw+"개":"",a?"위원 "+a+"명":""].filter(Boolean).join(", ")+(nw||a?(a?"을":"를")+" 넣었어요.":"")+(f?(nw||a?" ":"")+f+"명은 내용을 고쳤어요.":!nw&&!a?"정원을 고쳤어요.":""),()=>{cmPut(was);renderTabs();if(ui.tab===CMT)renderCmts(true)});
}
/* 엑셀로 내보낼 표 세 장 */
function cmSheets(){
  const cs=cmAll();if(!cs.length)return [];const y=fyOf(TODAY);
  return [{name:"위원회",rows:[["위원회","위원 수","정원","한 해 개최 횟수",y+"년도에 연 횟수","다음 회의","임기 시작","임기 끝","챙길 서류","메모"]].concat(cs.map(c=>{const n=cmNext(c.id);return [c.n,cmPpl(c.id).length,c.sz||"",c.g||"",cmMeet(c.id,y).filter(cmHeld).length,n?n.date:"",c.s||"",c.e||"",cmKs(c).map(k=>k.n).join(", "),c.nt||""]}))},
    {name:"위원 명단",rows:[["위원회","연번","이름","소속","직위","임기 시작","임기 끝","비고"]].concat(cs.flatMap(c=>cmPpl(c.id).map((p,i)=>{const t=cmTerm(p,c);return [c.n,p.o||i+1,p.n,p.b||"",p.r||"",t.s,t.e,p.x||""]})))},
    {name:"위원회 회의",rows:[["위원회","사업연도","차수","날짜","시간·장소","안건","정해진 것","챙긴 서류","남은 서류"]].concat(cs.flatMap(c=>cmMeet(c.id).map(e=>[c.n,fyOf(e.date),e.no||"",e.date,e.pl||"",e.ag||e.title,e.rs||"",cmKs(c).filter(k=>cmHas(e,k.i)).map(k=>k.n).join(", "),cmLeft(c,e).map(k=>k.n).join(", ")])))}];
}
const cmFocus=s=>{const x=$("rows").querySelector(s);if(x)x.focus({preventScroll:true})};
Object.assign(ACT2,{
  cmo:b=>{const k=b.dataset.k;if(cmOpen.has(k))cmOpen.delete(k);else cmOpen.add(k);renderCmts(true)},
  cms:b=>{ui.cmS=b.dataset.k;renderCmts(true)},cmy:b=>{ui.cmY=cmY()+ +b.dataset.k;renderCmts(true)},cmclear:()=>{ui.cmS=ui.lq="";renderList()},
  cmnew:()=>{ui.cmNew=!ui.cmNew;renderCmts(true);if(ui.cmNew)cmFocus(".cmn input")},cmmore:b=>{const k=b.dataset.k;if(cmMore.has(k))cmMore.delete(k);else cmMore.add(k);renderCmts(true)},
  cmset:b=>{flush("cmts");cmSet=cmSet===b.dataset.k?"":b.dataset.k;renderCmts(true)},cmpaste:b=>cmPasteOpen(b.dataset.k),cmapply:()=>cmApply(),gocm:(b,id)=>cmGo(b.dataset.k,id),
  mto:(b,id)=>{flush(id);mtOpen=mtOpen===id?"":id;renderCmts(true)},mbo:(b,id)=>{flush("cmts");mbOpen=mbOpen===id?"":id;renderCmts(true)},
  mtk:(b,id)=>{const e=S.events.find(x=>x.id===id),c=e&&cmOf(e.cm),k=b.dataset.k;if(!c)return;const on=!cmHas(e,k),v={on:on,by:ui.name,at:clock()},n=(cmKs(c).find(x=>x.i===k)||{}).n||"";e.kd=Object.assign({},e.kd,{[k]:v});patch("events",id,{["kd."+k]:v});cmLog(c.id,["k"+id+k,(e.no?e.no+"차 ":"")+n+(on?" 챙김":" 표시 지움")]);renderCmts(true)},
  mbdel:(b,id)=>{const m=S.cmt.p[id];if(!m)return;mbOpen="";const pd=pend.cmts;if(pd)flush("cmts");const was=cmPut({["p."+id]:null});cmLog(m.c,["d"+id,"위원 1명 뺌"]);renderCmts(true);toast((m.n||"위원")+" 님을 명단에서 뺐어요.",()=>{cmPut(was);if(ui.tab===CMT)renderCmts(true)})},
  cmkdel:(b,id)=>{const k=b.dataset.k,c=cmOf(k);if(!c)return;const x=cmKs(c).find(v=>v.i===id),was=cmPut({["c."+k+".ks"]:cmKs(c).filter(v=>v.i!==id)});renderCmts(true);toast((x?x.n:"서류")+" 칸을 뺐어요.",()=>{cmPut(was);if(ui.tab===CMT)renderCmts(true)})},
  cmdel:b=>{const k=b.dataset.k,c=cmOf(k);if(!c)return;flush("cmts");const q={["c."+k]:null},m=cmMeet(k).length;cmPpl(k).forEach(p=>{q["p."+p.id]=null});cmLog(k,["del","위원회 지움"]);const was=cmPut(q);cmOpen.delete(k);cmSet="";renderTabs();renderCmts(true);renderDay();toast(c.n+ro2(c.n)+" 지웠어요."+(m?" 회의 "+m+"번은 달력에 일정으로 남아 있어요.":""),()=>{cmPut(was);renderTabs();renderDay();if(ui.tab===CMT)renderCmts(true)})}
});
document.addEventListener("submit",e=>{const f=e.target;if(!f.matches||!f.matches(".cmf,.cmm,.cmk,.cmn"))return;e.preventDefault();const k=f.dataset.k,n=f.querySelector("input[type=text]"),v=n.value.trim();
  if(f.matches(".cmf")){const d=f.elements.d.value;if(!isDay(d)){f.elements.d.focus();return}delete cmDraft[k];cmAddMeet(k,d,v);return}
  if(!v){n.focus();return}if(CMBAD.test(v)||f.elements.b&&CMBAD.test(f.elements.b.value)){toast("연락처나 번호는 적지 않아요. 이름과 소속만 적어 주세요.");return}
  if(f.matches(".cmm")){const l=cmPpl(k);cmPut({["p."+uid()]:{c:k,o:l.reduce((m,p)=>Math.max(m,+p.o||0),0)+1,n:v,b:f.elements.b.value.trim(),r:"",s:"",e:"",x:"",at:clock()}});cmLog(k,["m"+v,"위원 1명 추가"]);cmDraft[k]=Object.assign({},cmDraft[k],{n:"",b:""});if(l.length>=12)cmMore.add(k);renderCmts(true);cmFocus('.cmm[data-k="'+k+'"] [name=n]')}
  else if(f.matches(".cmk")){const c=cmOf(k);if(cmKs(c).some(x=>x.n===v)){n.select();return}cmPut({["c."+k+".ks"]:cmKs(c).concat([{i:uid(),n:v}])});renderCmts(true);cmFocus('.cmk[data-k="'+k+'"] input')}
  else{if(cmAll().some(c=>c.n===v)){toast("이미 있는 위원회예요.");n.select();return}const id=uid();cmPut({["c."+id]:{n:v,o:cmAll().reduce((m,c)=>Math.max(m,c.o||0),0)+1,at:clock()}});cmLog(id,["new","위원회 추가"]);cmDraft.new="";cmOpen.add(id);ui.cmNew=false;renderTabs();renderCmts(true);cmFocus('.cmr[data-k="'+id+'"] .pg-b')}});
document.addEventListener("input",e=>{const t=e.target,ds=t.dataset||{};if(t.id==="cmTx"){cmPreview();return}
  if(t.form&&t.form.matches&&t.form.matches(".cmf,.cmm")){const k=t.form.dataset.k;cmDraft[k]=Object.assign({},cmDraft[k],{[t.name]:t.value});return}if(t.form&&t.form.matches&&t.form.matches(".cmn")){cmDraft.new=t.value;return}
  if(!ds.cq)return;if(t.tagName==="TEXTAREA")fit(t);if(t.type==="date")return;const q=ds.cq;let v=t.value;if(q==="g"||q==="sz"||q==="o"){v=v.replace(/\D/g,"");if(v!==t.value)t.value=v;if(q==="o")v=+v||0}if(ds.cc&&q==="n")return;
  if(ds.cp&&CMBAD.test(String(v)))return;if(ds.cc)cmPut({["c."+ds.cc+"."+q]:v},true);else if(ds.cp)cmPut({["p."+ds.cp+"."+q]:v},true);else if(ds.ce){const x=S.events.find(z=>z.id===ds.ce);if(x)mtPut(x,q,v,true)}});
document.addEventListener("change",e=>{const t=e.target,ds=t.dataset||{};if(!ds.cq)return;const q=ds.cq,v=t.value;
  if(ds.cp&&CMBAD.test(v)){t.value="";cmPut({["p."+ds.cp+"."+q]:""});toast("연락처나 번호처럼 보여서 저장하지 않았어요.");return}
  if(ds.cc&&q==="n"){const c=cmOf(ds.cc),n=v.trim();if(!c)return;if(!n){t.value=c.n;return}if(n===c.n)return;const l=cmMeet(c.id).filter(x=>x.title===cmTitle(c,x.no,x.pl));cmPut({["c."+c.id+".n"]:n});l.forEach(x=>{x.title=cmTitle({n:n},x.no,x.pl);patch("events",x.id,{title:x.title})});cmLog(c.id,["n","이름 바꿈"]);renderCal();renderDay();return}
  if(t.type!=="date")return;if(ds.ce){const x=S.events.find(z=>z.id===ds.ce);if(!x)return;if(!isDay(v)){t.value=x.date;return}clearTimeout(mtT);mtQ={id:x.id,d:v};mtT=setTimeout(mtDate,900);return}
  if(v&&!isDay(v))return;cmPut({[(ds.cc?"c."+ds.cc:"p."+ds.cp)+"."+q]:v})});
document.addEventListener("focusout",e=>{const t=e.target;if(ui.tab!==CMT||!$("rows").contains(t)||!/^(INPUT|TEXTAREA)$/.test(t.tagName))return;const ds=t.dataset||{};if(ds.cc||ds.cp)flush("cmts");else if(ds.ce){if(ds.cq==="date")mtDate();else flush(ds.ce)}setTimeout(()=>whenUp("cmt",()=>{if(ui.tab===CMT)renderCmts()}),0)});

/* 서류 창 바깥을 눌렀을 때: 닫는 단추를 잠깐 밝혀 주고, 이 기기에서 처음이면 말로도 알려 준다 */
let nudgeT=null;
function outHint(){
  const b=$("sheet").querySelector(".acts .save");
  if(b){b.classList.remove("nudge");void b.offsetWidth;b.classList.add("nudge");clearTimeout(nudgeT);nudgeT=setTimeout(()=>{const n=$("sheet").querySelector(".save.nudge");if(n)n.classList.remove("nudge")},900)}
  if($("toast").hidden&&!lsGet(KEY+"-outhint")){lsSet(KEY+"-outhint","1");toast("서류 창은 바깥을 눌러도 닫히지 않아요. '저장하고 닫기'나 Esc로 닫아 주세요.")}
}

/* ---------- 동작 ---------- */
document.addEventListener("click",e=>{
  /* 어두운 바깥을 눌러 닫기는 누르기 시작한 곳도 바깥일 때만 친다. 칸 안에서 글자를 끌어 고르다 밖에서 손을 떼면 click이 바깥에 떨어져 창이 닫혔다.
     서류 창은 적는 중에 잘못 닫히지 않게 바깥을 눌러도 닫지 않고, 닫는 단추만 알려 준다 */
  if(e.target===$("scrim")){if(downOn===e.target)outHint();return}
  if(e.target===$("pscrim")){if(downOn===e.target)closePanel();return}
  if(e.target===$("bscrim")){if(downOn===e.target)closeBig();return}
  const b=e.target.closest("[data-act]");if(!b)return;
  const act=b.dataset.act,id=b.dataset.id;let d,ev,x;
  switch(act){
    case "startteam":startTeam();break;
    case "retrypass":passCode="";gateState(false,"",false);$("passInput").value="";$("passInput").focus();break;
    case "share":copyLink();if(ui.menu)closePanel();break;
    case "menu":ui.feed=false;ui.people=false;ui.search=false;ui.talk=false;ui.menu=true;renderPanel();break;
    case "stats":if(b.dataset.k)ui.stTab=b.dataset.k;needDone(()=>{if(ui.stats)renderPanel()});ui.menu=false;ui.stats=true;ui.stOpen="";renderPanel();break;
    case "sttype":ui.stType=b.dataset.k;ui.stOpen="";renderPanel();break;
    case "stdays":ui.stDays=+b.dataset.k;ui.stOpen="";renderPanel();break;
    case "stcat":ui.stOpen=ui.stOpen===b.dataset.k?"":b.dataset.k;renderPanel();break;
    case "calfold":lsSet(KEY+"-calfold",lsGet(KEY+"-calfold")==="open"?null:"open");renderCal();break;
    case "bigopen":openBig();break;
    case "bclose":closeBig();break;
    case "bprev":case "bnext":x=parse(ui.month+"-01");x.setMonth(x.getMonth()+(act==="bnext"?1:-1));ui.month=ymd(x).slice(0,7);renderCal();renderBig();break;
    case "btoday":ui.sel=TODAY;ui.month=TODAY.slice(0,7);ui.doneEv=false;renderCal();renderDay();break;
    case "bpick":if(e.shiftKey&&b.dataset.d!==ui.sel){rngSet(ui.sel,b.dataset.d);break}ui.rng=null;ui.evEd=null;ui.sel=b.dataset.d;ui.month=ui.sel.slice(0,7);ui.doneEv=false;renderCal();renderDay();x=$("bGrid").querySelector('.bn[data-d="'+ui.sel+'"]');if(x)x.focus();break;
    case "cv":ui.cv=CV.includes(b.dataset.k)?b.dataset.k:"month";lsSet(KEY+"-cv",ui.cv);ui.month=ui.sel.slice(0,7);ui.evEd=null;renderCal();renderDay();break;
    case "talk":ui.feed=false;ui.people=false;ui.search=false;ui.talk=true;renderPanel();break;
    case "tkdel":if(S.talk.some(m=>m.id===id&&m.dev===DEV))deleteDoc(doc(db,"rooms",ui.room,"talk",id)).catch(werr);break;
    case "people":needDone(()=>{if(ui.people)renderPanel()});ui.feed=false;ui.people=true;renderPanel();break;
    case "ptog":x=b.dataset.k;if(pOpen.has(x))pOpen.delete(x);else pOpen.add(x);renderPanel();break;
    case "pdtog":x=b.dataset.k;if(pDone.has(x))pDone.delete(x);else pDone.add(x);renderPanel();break;
    case "pptog":x=b.dataset.k;if(pPast.has(x))pPast.delete(x);else pPast.add(x);renderPanel();break;
    case "feed":ui.people=false;ui.feed=true;renderPanel();break;
    case "readall":markSeen();renderPanel();if(ui.tab!==MEMO)renderList();break;
    case "feedgo":x=S.log.find(l=>l.id===id);if(!x)break;markRead(String(b.dataset.ids||id).split(","));
      if(x.kind==="prog"){pgGo(x.ref);break}
      if(x.kind==="cmt"){cmGo(cmOf(x.ref)?x.ref:"");break}
      if(x.kind==="talk"){closePanel();ui.talk=true;renderPanel();break}
      if(x.kind.slice(0,2)==="ev"){closePanel();if(/^\d{4}-\d{2}-\d{2}$/.test(x.date||"")){ui.sel=x.date;ui.month=x.date.slice(0,7);ui.doneEv=false;renderCal();renderDay();document.querySelector(".cal").scrollIntoView({block:"start"})}}
      else if(x.ref&&x.kind!=="del"&&x.kind.slice(0,2)!=="ev"&&(docOf(x.ref)||!raw.done)){closePanel();openDoc(x.ref,false)}
      else{renderPanel();toast("지금은 없는 서류예요.")}
      break;
    case "pclose":closePanel();break;
    case "qclear":closeTopRes(true);$("topQ").focus();break;
    case "gomemo":closeTopRes();closePanel();ui.tab=MEMO;lsSet(KEY+"-tab",MEMO);renderTabs();renderList();renderMemos(true);x=$("rows").querySelector('[data-memo="'+id+'"]');if(x){x.closest("li").scrollIntoView({block:"center"});x.focus()}break;
    case "memorm":x=S.memos.find(m=>m.id===id);if(x){const keep=Object.assign({},x);S.memos=S.memos.filter(m=>m.id!==id);toss("memos",keep);renderTabs();renderMemos(true);toast("메모를 지웠어요.",()=>{untoss("memos",keep)})}break;
    case "goto":closePanel();closeTopRes();x=b.dataset.d;if(/^\d{4}-\d{2}-\d{2}$/.test(x)){ui.sel=x;ui.month=x.slice(0,7);ui.doneEv=false;renderCal();renderDay();document.querySelector(".cal").scrollIntoView({block:"start"})}break;
    case "offk":setOffk();break;
    case "leave":
      if(!ui.leaveAsk){ui.leaveAsk=true;b.textContent="한 번 더 누르면 나가요. 다시 들어올 때 팀 암호가 필요해요";break}
      /* 저장이 다 닿은 뒤에 나간다. 3초 안에 안 닿으면(인터넷 끊김) 나가지 않고 알려 준다 */
      if(ui.leaving)break;flushAll();{ui.leaving=true;b.textContent="저장을 마치는 중…";const t0=Date.now(),go=()=>{if(unsent()&&Date.now()-t0<3000){setTimeout(go,100);return}ui.leaving=ui.leaveAsk=false;
        if(unsent()){if(panelOn())renderPanel();toast("아직 올라가지 않은 내용이 있어서 나가지 않았어요. 인터넷이 연결된 뒤에 다시 눌러 주세요.");return}
        lsSet(TEAM,null);if(OFFK){lsSet(KEY+"-offline",null);lsSet(KEY+"-wipe","1");restart("")}else showGate()};go()}break;
    case "skipname":ui.nameSkip=true;lsSet(KEY+"-name-skip","1");renderName();break;
    case "prev":case "next":
      if(cvNow()!=="month"){x=parse(ui.sel);x.setDate(x.getDate()+(act==="next"?1:-1)*(cvNow()==="week"?7:1));ui.evEd=null;ui.sel=ymd(x);ui.month=ui.sel.slice(0,7);ui.doneEv=false;renderCal();renderDay();break}
      x=parse(ui.month+"-01");x.setMonth(x.getMonth()+(act==="next"?1:-1));ui.month=ymd(x).slice(0,7);renderCal();break;
    case "today":ui.evEd=null;ui.month=TODAY.slice(0,7);ui.sel=TODAY;ui.doneEv=false;renderCal();renderDay();break;
    case "pick":if(e.shiftKey&&b.dataset.d!==ui.sel){rngSet(ui.sel,b.dataset.d);break}ui.rng=null;ui.evEd=null;ui.sel=b.dataset.d;ui.month=ui.sel.slice(0,7);ui.doneEv=false;renderCal();renderDay();break;
    case "evdone":ev=S.events.find(v=>v.id===id);if(ev){ev.done=true;patch("events",id,{done:true});logEv("evdone",ev);renderCal();renderDay();toast("일정을 완료로 표시했어요.",()=>{patch("events",id,{done:false})})}break;
    case "evundo":ev=S.events.find(v=>v.id===id);if(ev){ev.done=false;patch("events",id,{done:false});renderCal();renderDay()}break;
    case "evedit":ev=S.events.find(v=>v.id===id);if(ev){ui.evEd={id:id,title:ev.title,date:ev.date,end:evMulti(ev)?ev.end:""};renderDay();evFocus(id,"[name=t]")}break;
    case "evcancel":ui.evEd=null;renderDay();x=b.closest(".evf");evFocus(x?x.dataset.id:"");break;
    case "evdel":ev=S.events.find(v=>v.id===id);if(ev){x=repLater(ev).length;if(x)repAsk(ev,x);else evDelMany([ev])}break;
    case "toggledone":ui.doneEv=!ui.doneEv;renderDay();break;
    case "tab":ui.tab=b.dataset.k;ui.favEd=null;if(ui.pick)ui.pick.clear();ui.arch=false;ui.fSt=ui.fDept=ui.lq="";ui.fMe=false;ui.pg=1;ui.archM={};lsSet(KEY+"-tab",ui.tab);renderTabs();renderList();
      if(ui.pick)renderPick();tabIntoView();break;
    case "ckchg":ui.ckChg=!ui.ckChg;renderSheet();x=$("sheet").querySelector('[data-act="ckchg"]');if(x)x.focus();break;
    case "ckcat":d=docOf(ui.open);if(!d||!CKT[b.dataset.k])break;ui.ckChg=false;if(d.ckCat===b.dataset.k){renderSheet();break}
      {const was={ck:d.ck,ckCat:d.ckCat,cko:d.cko,items:d.items},did=d.id,gone=ckSetCat(d,b.dataset.k),now={ck:d.ck,ckCat:d.ckCat};logDoc("edit",d,{w:["cat","비목",was.ckCat||"없음",b.dataset.k]});renderAll();
      if(!was.ckCat&&FINE){x=$("sheet").querySelector(".ckd");if(x)x.focus()}
      if(was.ckCat)toast("비목을 "+b.dataset.k+ro(b.dataset.k)+" 바꿨어요."+(gone.length?" 새 비목에 없어서 빠진 서류 "+gone.length+"건의 표시와 메모는 보관해 뒀어요. 비목을 되돌리면 다시 나와요.":""),()=>{const n=docOf(did);if(!n)return;
        if(n.ckCat!==now.ckCat){toast(KEPT+".");return}
        if(!alike(n.ck,now.ck)){ckSetCat(n,was.ckCat);renderAll();toast("비목을 되돌렸어요. 그사이 다른 사람이 바꾼 표시는 살려 뒀어요.");return}
        n.ck=was.ck;n.ckCat=was.ckCat;n.cko=was.cko||[];patch("docs",did,Object.assign({ck:was.ck,ckCat:was.ckCat,cko:n.cko},putArr(n,"items",n.items.map(i=>{const o=was.items.find(v=>v.id===i.id);if(!o)return i;const z=Object.assign({},i,{ck:o.ck||null});if(o.cn)z.cn=o.cn;else delete z.cn;return z}))));renderAll()})}break;
    case "cks":d=docOf(ui.open);x=d&&(d.ck||{})[id];if(x){const s=(x.x?"no":x.s)===b.dataset.k?"":b.dataset.k;const was=x.x?"no":x.s||"",q=ckPut(d,id,Object.assign({s:s},x.x?{x:false}:{}));const me=s&&!was&&ckRows(d).every(r=>r.s)?autoCf(d,q):"";patch("docs",d.id,Object.assign(q,ckLink(d,id,was)));logDoc(s==="re"?"item":"edit",d,{w:["s"+id,x.n+" "+({ok:"확인",re:"재검토",no:"해당 없음"}[s]||"표시 지움")]});renderAll();if(me)cfToast("제출 서류를 다 봐서",d.id);
      x=$("sheet").querySelector(s==="re"&&!ckMs(d.ck[id]).length?'[data-ck="'+id+'"]':'[data-act="cks"][data-id="'+id+'"][data-k="'+b.dataset.k+'"]');if(x)x.focus()}break;
    case "ckm":d=docOf(ui.open);if(!d||!(d.ck||{})[id])break;      /* 누를 때마다 새 메모 칸. 적던 칸이 있으면 먼저 등록하고, 빈 칸이 이미 있으면 그 칸으로 간다 */
      {const l=[...$("sheet").querySelectorAll(".ckmemo")].filter(n=>n.dataset.ck===id);l.filter(n=>n.value.trim()).map(n=>n.dataset.mk).forEach(k=>ckMemoOk(id,k));
      const e=l.find(n=>!n.value.trim()),k=e?e.dataset.mk:"m_"+uid();ckOpen.add(id+"|"+k);renderSheet();x=ckIn(id,k);if(x)x.focus()}break;
    case "cke":ckOpen.add(id+"|"+b.dataset.k);renderSheet();x=ckIn(id,b.dataset.k);if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}break;
    case "ckmd":d=docOf(ui.open);x=d&&(d.ck||{})[id];
      if(x){const k=b.dataset.k,t=x[k],did=d.id,was=d.items,q=ckPut(d,id,{[k]:""});Object.assign(q,ckUnlink(d,id,k));patch("docs",did,q);logDoc("edit",d);renderAll();
      const gone=was.filter(i=>!d.items.includes(i));
      toast("메모를 지웠어요.",()=>{const n=docOf(did);if(!n||!(n.ck||{})[id])return;const q=ckPut(n,id,{[k]:t});if(gone.length)Object.assign(q,putArr(n,"items",n.items.filter(i=>!gone.some(g=>g.id===i.id)).concat(gone)));patch("docs",did,q);renderAll()});
      x=$("sheet").querySelector('.mb[data-id="'+id+'"]');if(x)x.focus()}break;
    case "ckx":d=docOf(ui.open);x=d&&(d.ck||{})[id];if(x){const s=x.x||x.s==="no"?"":"no";const was=x.x?"no":x.s||"",q=ckPut(d,id,Object.assign({s:s},x.x?{x:false}:{}));patch("docs",d.id,Object.assign(q,ckLink(d,id,was)));logDoc("edit",d,{w:["s"+id,x.n+" "+(s?"해당 없음":"해당 없음 풀기")]});renderAll();
      x=$("sheet").querySelector('[data-act="ckx"][data-id="'+id+'"]');if(x)x.focus()}break;
    case "ckdel":d=docOf(ui.open);x=d&&(d.ck||{})[id];if(x&&x.own){const did=d.id;patch("docs",did,ckPut(d,id,{del:true}));logDoc("edit",d);renderAll();toast("'"+x.n+"' 줄을 지웠어요.",()=>{const n=docOf(did);if(n){patch("docs",did,ckPut(n,id,{del:false}));renderAll()}})}break;
    case "ckleft":ui.ckLeft=!ui.ckLeft;ckTouch.clear();lsSet(KEY+"-ckleft",ui.ckLeft?"1":null);renderSheet();x=$("sheet").querySelector(".ckl");if(x)x.focus();break;
    case "ckall":d=docOf(ui.open);if(d){const ids=ckRows(d).filter(r=>!r.s).map(r=>r.id),did=d.id,q={};if(!ids.length)break;ids.forEach(i=>Object.assign(q,ckPut(d,i,{s:"ok"})));const me=autoCf(d,q);patch("docs",did,q);logDoc("edit",d,{w:["all","서류 "+ids.length+"개 확인"]});renderAll();
      toast("서류 "+ids.length+"개를 확인으로 표시했어요."+(me?" 확인자에 "+me+"도 넣었어요.":""),()=>{const n=docOf(did);if(!n)return;const u={};if(me)autoCf(n,u,false);ids.forEach(i=>{if((n.ck[i]||{}).s==="ok")Object.assign(u,ckPut(n,i,{s:""}))});if(Object.keys(u).length)patch("docs",did,u);renderAll()})}break;
    case "ckmok":ckMemoOk(id,b.dataset.k);break;
    case "reload":reloadNew(b);break;
    case "wdl":toast("위젯 설치 파일을 받는 중이에요. 실행할 때 보호 경고가 뜨면 멈추고 담당자에게 확인해 주세요.");break;
    case "ckadd":x=$("ckNew");if(x){x.scrollIntoView({block:"center"});x.focus()}break;
    case "cksend":d=docOf(ui.open);if(d){const l=ckUnsent(d),q={};if(!l.length)break;l.forEach(r=>Object.assign(q,ckLink(d,r.id,"")));patch("docs",d.id,q);logDoc("item",d);renderAll();toast("검토 사항에 "+l.length+"건을 넣었어요.")}break;
    case "deptrec":setDept(b.dataset.k);$("fDept").focus();hideDepts();break;
    case "dept":pickDept(b.dataset.k);$("fDept").focus();hideDepts();break;
    case "fst":ui.fSt=b.dataset.k;ui.pg=1;renderList();listStart();x=$("filt").querySelector('[data-act="fst"][aria-pressed="true"]');if(x)x.focus();break;
    case "fclear":ui.fSt=ui.fDept=ui.lq="";ui.fMe=false;ui.pg=1;renderList();listStart();break;
    case "pg":ui.pg=+b.dataset.n;renderList();document.querySelector(".docs").scrollIntoView({block:"start"});x=$("pager").querySelector("[aria-current]");if(x)x.focus({preventScroll:true});break;
    case "fme":ui.fMe=!ui.fMe;ui.pg=1;renderList();listStart();x=$("filt").querySelector('[data-act="fme"]');if(x)x.focus();break;
    case "lqx":ui.lq="";ui.pg=1;renderList();$("listQ").focus();break;
    case "lqall":ui.q=ui.lq;$("topQ").value=ui.q;window.scrollTo(0,0);$("topQ").focus();renderTopRes();break;
    case "listup":window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});break;
    case "archm":x=b.dataset.k;ui.archM[x]=b.getAttribute("aria-expanded")!=="true";renderList();x=[...$("arch").querySelectorAll(".arch-m")].find(n=>n.dataset.k===b.dataset.k);if(x)x.focus();break;
    case "trash":ui.menu=false;ui.trash=true;trashList=null;renderPanel();loadTrash();break;
    case "trback":x=(trashList||[]).find(t=>t.id===id);if(x){untoss(x.c,Object.assign({},x.data,{id:x.id}));trashList=trashList.filter(t=>t!==x);renderPanel();toast("되살렸어요.")}break;
    case "bkget":b.disabled=true;getBackup(b.dataset.k).catch(e=>{console.error(e);toast("백업을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.")}).then(()=>{b.disabled=false});break;
    case "arch":ui.arch=!ui.arch;renderList();break;
    case "archre":raw.fail=false;needDone();renderList();break;
    case "new":d={id:uid(),type:ui.tab,title:"",status:"review",dept:"",program:"",date:TODAY,due:"",dueT:"",reason:"",done:false,cal:false,memo:"",items:[],notes:[],by:ui.name,ts:clock()};S.docs.push(d);create("docs",d);ui.newDate=d.date;ui.seek=d.id;ui.lq="";renderAll();openDoc(d.id,true);nameHint();break;
    case "open":if(ui.feed)closePanel();closeTopRes();openDoc(id,false);break;
    case "close":closeDoc();break;
    case "sib":closeDoc();if(!ui.open)openDoc(id,false);break;
    case "dprev":goDoc(-1);break;
    case "dnext":goDoc(1);break;
    case "save":d=docOf(ui.open);if(!d)break;commitDrafts(d);
      if(!d.title.trim()){renderSheet();toast("건명을 적어 주세요.");x=$("fTitle");if(x)x.focus();break}
      x=ui.isNew;closeDoc();if(!x)toast("저장했어요.");break;
    case "askno":$("ask").close();break;
    case "askyes":$("ask").close();doneOk=id;
    case "done":d=docOf(id);if(d){if(doneOk!==id&&askDone(d))break;doneOk="";if(ui.open===id){commitDrafts(d);if(ui.isNew){ui.isNew=false;logDoc("new",d)}}const n=ui.open===id?navAt():null,nx=n&&n.i>=0?n.l.slice(n.i+1).concat(n.l.slice(0,n.i).reverse()).find(k=>!docOf(k).done):"";
      d.done=true;patch("docs",id,{done:true});logDoc("done",d);ui.open=null;renderAll();
      if(nx){ui.nav=ui.nav.filter(k=>k!==id)}
      toast("완료 보관으로 옮겼어요.",()=>{const n=docOf(id);patch("docs",id,{done:false});if(n)logDoc("undone",n)},"",nx?{lab:"다음 서류 열기",fn:()=>{if(docOf(nx))openDoc(nx,false,true)}}:null)}break;
    case "pin":{const c=b.dataset.c||"docs",o=c==="docs"?docOf(id):S[c].find(v=>v.id===id);if(o){o.pin=!o.pin;save(c,id,{pin:o.pin});
      if(c==="events")renderDay();else if(c==="memos")renderMemos(true);else renderList();x=document.querySelector('.pin[data-c="'+c+'"][data-id="'+id+'"]');if(x)x.focus()}}break;
    case "memotick":x=S.memos.find(m=>m.id===id);if(x){x.done=!x.done;save("memos",id,{done:x.done});renderMemos(true);x=$("rows").querySelector('[data-act="memotick"][data-id="'+id+'"]');if(x)x.focus()}break;
    case "undone":d=docOf(id);if(d){d.done=false;patch("docs",id,{done:false});logDoc("undone",d);renderAll()}break;
    case "cf":d=docOf(ui.open);if(d&&CFN.includes(b.dataset.k)){const k=b.dataset.k,v={on:!cfOf(d).includes(k),at:clock(),by:ui.name},q={};d.cf=Object.assign({},d.cf,{[k]:v});Object.keys(v).forEach(f=>{q["cf."+k+"."+f]=v[f]});
      patch("docs",d.id,q);logDoc("edit",d,{w:["cf"+k,"확인자 "+k+(v.on?" 표시":" 풀기")]});renderAll();x=$("sheet").querySelector('[data-act="cf"][data-k="'+k+'"]');if(x)x.focus()}break;
    case "status":d=docOf(ui.open);if(d&&d.status!==b.dataset.k){d.status=b.dataset.k;d.rat=d.status==="return"?clock():0;const q={status:d.status,rat:d.rat};if(d.status==="return")rhNew(d,q);const me=d.status==="return"?autoCf(d,q):"";patch("docs",d.id,q);logDoc("status",d,{st:d.status});renderAll();if(d.status==="return"&&!makeSend(d,"반송으로 바꾸고 부서에 보낼 글을 복사했어요."+(me?" 확인자에 "+me+"도 넣었어요.":""))&&me)cfToast("반송으로 바꾸고",d.id)}break;
    case "dwsend":d=docOf(ui.open);if(d){x=dwSend(d);renderAll();if(x)toast("안 맞는 곳 "+x+"건을 검토 사항에 넣었어요.")}break;
    case "dupgo":d=docOf(ui.open);if(d&&ui.isNew&&!d.items.length&&!d.notes.length&&!d.ckCat){S.docs=S.docs.filter(v=>v!==d);remove("docs",d.id);ui.isNew=false;ui.open=null}else closeDoc(true);openDoc(id,false);break;
    case "sendmk":d=docOf(ui.open);if(d){commitDrafts(d);renderAll();if(!makeSend(d,"부서에 보낼 글을 복사했어요. 붙여넣기만 하면 돼요."))toast("보낼 검토 사항이 없어요.")}break;
    case "sendcopy":x=ui.open;copyText($("sendTx").value,"고친 글을 복사했어요.",()=>sentLog(x));break;
    case "sendclose":ui.send="";renderSheet();break;
    case "cal":d=docOf(ui.open);if(d){d.cal=!d.cal;patch("docs",d.id,{cal:d.cal});logDoc("edit",d,{w:["cal","달력 표시 "+(d.cal?"켬":"끔")]});renderAll();x=$("sheet").querySelector('[data-act="cal"]');if(x)x.focus()}break;
    case "tick":d=docOf(ui.open);if(d){x=d.items.find(i=>i.id===id);if(!x)break;const on=!x.ok,q=putArr(d,"items",d.items.map(i=>i.id===id?Object.assign({},i,{ok:on}):i)),r=x.ck&&(d.ck||{})[x.ck];
      if(r&&(r.s||"")===(on?"re":"ok")&&(!on||d.items.every(i=>i.ck!==x.ck||i.ok)))Object.assign(q,ckPut(d,x.ck,{s:on?"ok":"re"}));   /* 재검토에서 온 줄은 서류 표시도 같이 바꾼다. 메모가 여러 개면 그 서류의 줄이 모두 끝났을 때 '확인'이 된다 */
      patch("docs",d.id,q);logDoc("edit",d,{w:["t"+id,"‘"+cut(x.text,24)+"’ "+(on?"수정 확인":"체크 풀기")]});renderAll()}break;
    case "itdel":d=docOf(ui.open);if(d){x=d.items.find(i=>i.id===id);patch("docs",d.id,putArr(d,"items",d.items.filter(i=>i.id!==id)));logDoc("edit",d,{w:["x"+id,"검토 사항 삭제 ‘"+cut(x&&x.text,24)+"’"]});renderAll()}break;
    case "notedel":d=docOf(ui.open);if(d){patch("docs",d.id,putArr(d,"notes",d.notes.filter(n=>n.id!==id)));logDoc("edit",d,{w:["x"+id,"메모 삭제"]});renderAll()}break;
    case "memodel":d=docOf(ui.open);if(d){d.memo="";patch("docs",d.id,{memo:""});logDoc("edit",d);renderAll()}break;
    case "del":ui.confirmDel=true;renderSheet();break;
    case "delno":ui.confirmDel=false;renderSheet();break;
    case "delyes":d=docOf(ui.open);if(d){S.docs=S.docs.filter(v=>v!==d);toss("docs",d);logDoc("del",d);ui.open=null;renderAll();toast("서류를 삭제했어요.",()=>{untoss("docs",d)})}break;
    case "export":needDone(exportXlsx);if(ui.menu)closePanel();break;
    case "look":if(ui.menu)closePanel();x=$("dock");x.hidden=!x.hidden;document.body.classList.toggle("docked",!x.hidden);break;
    case "pal":LOOK.cur.pal=b.dataset.k;setLook();break;
    case "mycol":if(!ui.name){toast("이름을 먼저 저장해 주세요. 바로 위 칸에 적으면 돼요.");x=$("nameInput2");if(x)x.focus();break}
      lsSet(KEY+"-mycol",b.dataset.k);saveColor(b.dataset.k);renderDock();renderAll();toast("'"+ui.name+"' 이름 색을 "+PCOL[b.dataset.k][0]+ro(PCOL[b.dataset.k][0])+" 바꿨어요.");break;
    case "pen":setPen(b.dataset.k);renderDock();x=$("penOpts").querySelector('[aria-pressed="true"]');if(x)x.focus();break;
    case "theme":LOOK.cur.th=b.dataset.k;setLook();x=$("thOpts").querySelector('[data-k="'+b.dataset.k+'"]');if(x)x.focus();break;
    case "font":LOOK.cur.font=b.dataset.k;setLook();break;
    case "tgo":x=goFn;offToast();if(x)x();break;
    case "undo":x=undoFn;offToast();if(x)x();break;
    default:if(ACT2[act])ACT2[act](b,id,e);
  }
  if(ui.day&&!$("pscrim").hidden)renderPanel(true);
});
function editLine(t,final){
  const d=docOf(ui.open),key=t.dataset.it?"items":"notes",id=t.dataset.it||t.dataset.note;if(!d)return;
  const cur=d[key].find(i=>i.id===id);if(!cur)return;
  const v=final?t.value.trim():t.value;
  if(!v.trim()){if(final){t.value=cur.text;fit(t)}return}      /* 다 지운 채로는 저장하지 않는다 (삭제는 × 버튼) */
  if(final&&t.value!==v){t.value=v;fit(t)}
  if(v===cur.text)return;
  patchLater("docs",d.id,putArr(d,key,d[key].map(i=>i.id===id?Object.assign({},i,{text:v},ui.name&&ui.name!==i.by?{eby:ui.name,eat:clock()}:{}):i)));logDoc("edit",d,{w:["e"+id,key==="items"?"검토 사항 고침":"메모 고침"]});
}
document.addEventListener("input",e=>{
  const t=e.target,ds=t.dataset||{};
  if(t.id==="tkInput"){fit(t);return}
  if(t.id==="evInput"||t.id==="bevInput"){rngShow();return}
  if(t.id==="cmdQ"){cm.q=t.value;cm.i=0;cmdRender();return}
  if(t.id==="favIn"){ui.favEd=t.value;return}
  if(t.id==="didTx"){ui.didTx=t.value;return}
  if(ui.evEd&&t.closest(".evf")){if(t.name==="t")ui.evEd.title=t.value;else if(t.name==="e")ui.evEd.end=t.value;else if(t.value)ui.evEd.date=t.value;return}
  if(t.id==="tkQ"){ui.tq=t.value;const l=$("tkList");if(l){l.innerHTML=talkHtml();if(ui.tq.trim())l.scrollTop=0;else talkBottom()}return}
  if(t.id==="listQ"){ui.lq=t.value;ui.pg=1;renderList();if(ui.tab===MEMO)renderMemos(true);listStart();return}
  if(t.id==="topQ"){ui.q=t.value;renderTopRes();$("topRes").scrollTop=0;return}
  if(t.id==="memoAdd"){fit(t);return}
  if(ds.memo){fit(t);const m=S.memos.find(x=>x.id===ds.memo);if(m&&t.value!==m.text){m.text=t.value;const p={text:t.value};if(ui.name&&ui.name!==m.by){m.eby=ui.name;m.eat=clock();p.eby=m.eby;p.eat=m.eat}patchLater("memos",m.id,p)}return}
  if(t.id==="srInput"){ui.q=t.value;const r=$("srRes");if(r){r.innerHTML=searchHtml();r.scrollTop=0}return}
  if(t.tagName==="TEXTAREA"&&$("sheet").contains(t))fit(t);
  if(t.id==="sendTx"){ui.send=t.value;return}
  if(ds.it||ds.note){editLine(t,false);return}
  if(ds.ckd){const d=docOf(ui.open);if(d&&(d.ck||{})[ds.ckd]){patchLater("docs",d.id,ckPut(d,ds.ckd,{[ds.dk||"d"]:t.value}));logDoc("edit",d,{w:["d"+ds.ckd,d.ck[ds.ckd].n+" 날짜"]})}return}
  if(ds.ck){ckOpen.add(ds.ck+"|"+ds.mk);const d=docOf(ui.open);if(d&&(d.ck||{})[ds.ck]){patchLater("docs",d.id,ckPut(d,ds.ck,{[ds.mk]:t.value}));logDoc("edit",d,{w:["m"+ds.ck,d.ck[ds.ck].n+" 메모"]})}return}
  if(t.id==="fTitle"&&/\n/.test(t.value)){t.value=t.value.replace(/\s*\n\s*/g," ");fit(t)}
  const f=ds.f;if(!f)return;
  const d=docOf(ui.open);if(!d)return;
  const was=d[f];d[f]=t.value;patchLater("docs",d.id,{[f]:t.value});logDoc("edit",d,{w:f==="date"||f==="due"?[f,FNAME[f],was?shortDate(was):"없음",t.value?shortDate(t.value):"없음"]:[f,f==="dept"&&t.value.trim()?"부서 "+cut(t.value,30):FNAME[f]||""]});listSoon();
  if(f==="title"&&$("bandTt"))$("bandTt").innerHTML=bandTitle(d);
  if(f==="title"&&$("dupBox")){$("dupBox").outerHTML=dupHtml(d);if(ui.isNew&&!raw.done&&flat(d.title).length>7)needDone(()=>{const n=docOf(ui.open);if(n&&$("dupBox"))$("dupBox").outerHTML=dupHtml(n)})}
  if(f==="title"&&d.type==="exp"&&!d.ckCat&&!d.done){const c=$("sheet").querySelector(".ck.pick");if(c)c.outerHTML=ckPick(d)}
  if(f==="dept"&&document.activeElement===t)showDepts();
  if(f==="due"||f==="date"){const hn=$("calHint");if(hn)hn.textContent=calHint(d)}
});
document.addEventListener("change",e=>{if(e.target.id!=="fType")return;const d=docOf(ui.open),k=e.target.value;if(!d||k===d.type)return;const was=d.type,did=d.id,go=(t)=>{const n=docOf(did);if(!n)return;n.type=t;patch("docs",did,{type:t});ui.tab=t;renderAll()};
  go(k);logDoc("edit",d,{w:["type","종류",typeName(was),typeName(k)]});toast("'"+typeName(k)+"' 탭으로 옮겼어요.",()=>go(was))});
document.addEventListener("change",e=>{if(e.target.id==="fDeptSel"){ui.fDept=e.target.value;ui.pg=1;renderList();listStart();const s=$("fDeptSel");if(s)s.focus()}});
document.addEventListener("focusin",e=>{if(e.target.id==="fDept")showDepts()});
document.addEventListener("mousedown",e=>{if(e.target.closest("#dpick,[data-act=dwsend]"))e.preventDefault();else if(e.target.id==="fDept"&&document.activeElement===e.target)showDepts()});
document.addEventListener("focusout",e=>{if(e.target.id==="fDept"&&e.target.isConnected){setDept(deptFix(e.target.value));whenUp("dept",()=>{if(document.activeElement!==$("fDept"))hideDepts()})}});
document.addEventListener("focusout",e=>{const ds=e.target.dataset||{};if(ds.ckd&&e.target.isConnected)whenUp("dates",paintDates);if(ds.it||ds.note)editLine(e.target,true);
  if(ds.memo){const m=S.memos.find(x=>x.id===ds.memo);if(m&&!m.text.trim()){S.memos=S.memos.filter(x=>x!==m);remove("memos",m.id);renderTabs()}else flush(ds.memo);setTimeout(()=>whenUp("memo",()=>{if(ui.tab===MEMO)renderMemos()}),0)}});
$("ask").addEventListener("click",e=>{if(e.target===$("ask"))$("ask").close()});
document.addEventListener("focusin",e=>{if(e.target.id==="topQ"&&ui.q.trim())renderTopRes()});
document.addEventListener("pointerdown",e=>{if(!$("topRes").hidden&&!e.target.closest("#topQw"))closeTopRes()});
document.addEventListener("submit",e=>{
  e.preventDefault();
  const f=e.target,inp=f.querySelector("input[type=text],textarea"),v=inp?inp.value.trim():"";
  if(f.id==="passForm"){if(!$("passBtn").disabled&&$("gateNew").hidden)tryPass($("passInput").value.trim());return}
  if(f.id==="nameBar"||f.id==="nameForm2"){saveName(v);return}
  if(f.id==="ckForm"){const d=docOf(ui.open);if(!d)return;if(!v){inp.focus();return}inp.value="";ckAdd(d,v);renderAll();const n=$("ckNew");if(n)n.focus();return}
  if(f.id==="memoForm"){if(!v){inp.focus();return}const m={id:uid(),text:v,by:ui.name,ts:clock()};S.memos.push(m);create("memos",m);inp.value="";ui.lq="";$("listQ").value="";$("listQx").hidden=true;renderTabs();renderMemos(true);nameHint();$("memoAdd").focus();return}
  if(f.id==="talkForm"){if(!v){inp.focus();return}const now=clock();inp.value="";fit(inp);
    setDoc(doc(db,"rooms",ui.room,"talk",uid()),{ts:now,by:ui.name,dev:DEV,text:v}).catch(werr);log("talk",{ref:"",title:v.replace(/\s+/g," ").slice(0,80)});nameHint();talkBottom();inp.focus();return}
  if(f.id==="favForm"){if(!v){inp.focus();return}favs=favs.concat([Object.assign(favNow(),{n:v})]).slice(0,12);saveFavs();ui.favEd=null;inp.blur();renderList();toast("조건을 저장했어요. 위쪽 단추를 누르면 바로 불러와요.");return}
  if(f.classList.contains("evf")){evSave(f);return}
  if(f.id==="evForm"||f.id==="bevForm"){if(!v){inp.focus();return}if(!evAdd(f,v))return;inp.value="";renderCal();renderDay();nameHint();return}
  if(f.classList.contains("addit")){
    const d=docOf(ui.open),sec=f.dataset.sec;if(!d)return;if(!v){inp.focus();return}
    inp.value="";
    if(sec==="note"){patch("docs",d.id,putArr(d,"notes",d.notes.concat([{id:uid(),text:v,by:ui.name,at:TODAY}])));logDoc("note",d,{w:["n"+uid(),"‘"+cut(v,40)+"’"]})}
    else{patch("docs",d.id,putArr(d,"items",d.items.concat([{id:uid(),sec:sec,text:v,by:ui.name,ok:false}])));logDoc("item",d,{w:["i"+uid(),"‘"+cut(v,40)+"’"]})}
    renderAll();
    const n=$("add-"+sec);if(n)n.focus();
  }
});
/* 마우스나 손가락으로 누른 단추에는 초점 테두리를 그리지 않는다. 자판을 쓰면 다시 보인다 */
document.addEventListener("pointerdown",()=>document.documentElement.classList.add("ptr"),true);
document.addEventListener("keydown",e=>{if(!/^(Control|Shift|Alt|Meta)$/.test(e.key))document.documentElement.classList.remove("ptr")},true);
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&dg&&dg.on){e.preventDefault();dgEnd(false);return}
  if(e.key==="Escape"&&!e.isComposing&&rngNow()&&!panelOn()&&!ui.open&&!$("cmd").open&&!$("ask").open&&$("ctx").hidden&&(e.target===document.body||e.target.closest("#cal,#bscrim"))&&!e.target.closest(".evf")){e.preventDefault();ui.rng=null;renderCal();renderBig();return}
  if(hotkey(e)){e.preventDefault();return}
  if(e.target.id==="fTitle"&&e.key==="Enter"&&!e.isComposing){e.preventDefault();if(ui.isNew&&FINE&&!$("fDept").value)$("fDept").focus();else e.target.blur();return}
  if(e.key==="Enter"&&!e.isComposing&&e.target.dataset&&e.target.dataset.ckd){   /* 날짜 칸에서 엔터: 다음 서류의 날짜 칸으로 */
    e.preventDefault();const l=[...$("sheet").querySelectorAll(".ckd")].filter(x=>x.offsetParent),n=l[l.indexOf(e.target)+1];if(n){n.focus();n.select()}else e.target.blur();return}
  if(e.key==="Enter"&&!e.isComposing&&e.target.dataset&&e.target.dataset.ck){e.preventDefault();ckMemoOk(e.target.dataset.ck,e.target.dataset.mk);return}
  if(e.target.id==="fDept"&&!e.isComposing){
    if(e.key==="Enter"){e.preventDefault();const t=deptParts().last,h=t&&!DEPTS.includes(t)?deptHits(t):[],rec=e.target.value.trim()?"":deptRec(docOf(ui.open));if(rec&&!$("dpick").hidden){setDept(rec);hideDepts()}else if(h.length)pickDept(h[0]);else{hideDepts();if(ui.isNew&&FINE)nextField()}return}
    if(e.key==="Escape"&&!$("dpick").hidden){hideDepts();return}
  }
  /* 검토 사항·서류 메모·대화: 엔터로 추가, 줄 바꿈은 Shift+Enter. 휴대폰 자판에는 Shift+Enter가 없어 줄 바꿈 그대로 둔다 */
  if(e.key==="Enter"&&FINE&&!e.shiftKey&&!e.altKey&&!e.isComposing&&/^(add-(first|note)|tkInput|memoAdd)$/.test(e.target.id)){e.preventDefault();if(e.target.value.trim())e.target.closest("form").requestSubmit();return}
  if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.isComposing){const f=e.target.closest&&e.target.closest(".addit,#talkForm");if(f){e.preventDefault();f.requestSubmit()}return}
  if(e.key==="/"&&ui.room&&!ui.open&&!ui.big&&!panelOn()&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){e.preventDefault();$("topQ").focus();$("topQ").select();return}
  if(e.key==="Escape"&&ui.evEd&&e.target.closest&&e.target.closest(".evf")){const k=ui.evEd.id;ui.evEd=null;e.target.blur();renderDay();evFocus(k);return}
  if($("ask").open||$("cmd").open)return;      /* 물어보는 창은 Esc로 그 창만 닫힌다 */
  if(e.key!=="Escape"||e.isComposing)return;      /* 한글을 조합하는 중의 Esc는 글자만 취소하고 창은 닫지 않는다 */
  if(e.target.id==="favIn"){ui.favEd=null;e.target.blur();renderList();return}
  if(e.target.id==="listQ"){if(ui.lq){ui.lq="";ui.pg=1;renderList();if(ui.tab===MEMO)renderMemos(true)}else e.target.blur();return}
  if(e.target.id==="topQ"||!$("topRes").hidden){closeTopRes(e.target.id==="topQ"&&$("topRes").hidden);if(e.target.id==="topQ"&&!ui.q)e.target.blur();return}
  if(ui.open)closeDoc();else if(panelOn())closePanel();else if(ui.big)closeBig();else if(ui.pick)setPick(false)});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flushAll()});
window.addEventListener("pagehide",flushAll);
window.addEventListener("beforeunload",e=>{if(!busy())return;flushAll();if(OFFK)return;e.preventDefault();e.returnValue=""});      /* 아직 저장되지 않은 것이 있을 때만 '나가시겠어요?'가 뜬다 */
setInterval(()=>{const t=ymd(new Date(clock()));if(t===TODAY||!ui.room)return;if(ui.sel===TODAY){ui.sel=t;ui.month=t.slice(0,7)}TODAY=t;renderSoon()},6e4);      /* 켜 둔 채 자정이 지나면 오늘을 바꾼다 */
window.addEventListener("resize",()=>{if(ui.open){fitAll();bandMark()}});
/* 글꼴은 글자 묶음별로 늦게 온다. 새 묶음이 도착해 줄이 바뀌면 칸 높이를 다시 맞춘다(안 하면 둘째 줄이 잘린다) */
function refit(){if(ui.open)fitAll();if(ui.room&&noDoc())$("rows").querySelectorAll("textarea").forEach(fit)}
if(document.fonts&&document.fonts.ready){document.fonts.ready.then(refit);if(document.fonts.addEventListener)document.fonts.addEventListener("loadingdone",refit)}
NARROW.addEventListener("change",()=>{if(!ui.room)return;renderCal();renderDay();if(ui.tab!==MEMO)renderList()});
/* 목록 윗줄: 붙었는지(맨 위로 단추·모서리)와 높이(칸 이름 줄이 붙을 자리)를 챙긴다 */
new IntersectionObserver(l=>{const e=l[l.length-1];$("listHead").classList.toggle("stuck",!e.isIntersecting&&e.boundingClientRect.top<0)}).observe($("lhTop"));
new ResizeObserver(()=>{document.body.style.setProperty("--dh",$("dock").offsetHeight+"px")}).observe($("dock"));
new ResizeObserver(()=>{$("main").style.setProperty("--tabh",$("tabs").offsetHeight+"px")}).observe($("tabs"));
new ResizeObserver(()=>{$("paper").style.setProperty("--lh",$("listHead").offsetHeight+"px")}).observe($("listHead"));
/* 한 기기에서 창을 둘 열어 두면: 한쪽에서 본 서류·읽은 알림을 다른 쪽에도 맞춘다 */
window.addEventListener("storage",e=>{
  if(e.key===KEY+"-dseen"){dSeen=null;if(ui.room)renderSoon()}
  else if(e.key===KEY+"-seen"){seen=+e.newValue||0;renderBell()}
  else if(e.key===KEY+"-read"){readIds.clear();String(e.newValue||"").split(",").filter(Boolean).forEach(i=>readIds.add(i));renderBell()}
});
window.addEventListener("online",setSync);window.addEventListener("offline",setSync);
$("passShow").addEventListener("change",e=>{$("passInput").type=e.target.checked?"text":"password"});

let clockAt=0;
async function syncClock(){
  if(Date.now()-clockAt<36e5)return;
  try{
    const t0=Date.now(),r=await fetch(location.pathname+"?t="+t0,{method:"HEAD",cache:"no-store"}),t1=Date.now();
    const d=Date.parse(r.headers.get("date")||""),age=+(r.headers.get("age")||0)||0;
    if(!d)return;
    clockAt=t1;
    const off=d+age*1000+500-(t0+t1)/2,was=TODAY;
    OFF=Math.abs(off)>60000?Math.round(off):0;      /* 1분 안쪽 차이는 그대로 둔다 */
    TODAY=ymd(new Date(clock()));
    if(TODAY!==was){if(ui.sel===was){ui.sel=TODAY;ui.month=TODAY.slice(0,7)}}
    if(ui.room)renderAll(true);
  }catch(e){}
}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")syncClock()});

/* ---------- 새 버전 안내: 10분마다, 그리고 창으로 돌아올 때 사이트의 버전을 확인한다 ---------- */
const MYV=+((import.meta.url.match(/[?&]v=(\d+)/)||[])[1]||0);let verAt=Date.now(),newV=0;
async function checkVer(){
  if(!MYV||newV||document.visibilityState!=="visible"||Date.now()-verAt<12e4)return;
  verAt=Date.now();
  try{const t=await(await fetch(location.pathname+"?t="+verAt,{cache:"no-store"})).text(),v=+((t.match(/app\.js\?v=(\d+)/)||[])[1]||0);
    if(v>MYV){newV=v;$("verBar").hidden=false}}catch(e){}
}
setInterval(checkVer,6e5);document.addEventListener("visibilitychange",checkVer);
async function reloadNew(b){
  b.disabled=true;flushAll();
  for(let i=0;i<30&&(busy()||[meta.docs,meta.events,meta.done].some(m=>m&&m.hasPendingWrites));i++)await new Promise(r=>setTimeout(r,100));   /* 저장이 끝난 뒤에 새로 연다 */
  location.replace(location.pathname+"?r="+newV);
}

/* ---------- 시작 ---------- */
renderDock();
/* 끊겨도 남기기를 켠 기기에서는 서류와 아직 못 보낸 변경을 이 기기(IndexedDB)에 저장해 둔다. 끄거나 나갈 때 표시(-wipe)를 남기고 다음에 열 때 지운다 */
try{
  const app=initializeApp(CFG);
  if(lsGet(KEY+"-wipe")){try{const old=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});try{await clearIndexedDbPersistence(old);lsSet(KEY+"-wipe",null)}finally{await terminate(old)}}catch(e){console.warn("[업무 노트] 이 기기에 남긴 자료는 다음에 열 때 지워요",e.code||e)}
    db=getFirestore(app)}
  else db=OFFK?initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})}):getFirestore(app);
}catch(e){console.error("[검토노트] 시작 실패",e);failed=e}
const OLD=oldRooms();
const first=readCode(lsGet(TEAM));
/* ---------- 뒤로 가기: 창이 떠 있으면 사이트를 나가지 않고 맨 위 창 하나만 닫는다 ----------
   창이 뜰 때마다 방문 기록에 한 칸을 넣고(state.ov = 떠 있는 창 수), 단추나 Esc로 닫으면 그 칸을 도로 뺀다.
   창을 여닫는 곳이 많아서 일일이 고치지 않고, 창이 보이고 사라지는 것을 지켜보다가 맞춘다 */
const OVS=["dock","bscrim","pscrim","scrim"];
let ovTo=-1,ovT=0;      /* ovTo: 우리가 스스로 되돌아가는 중일 때 도착할 칸 (-1이면 아님) */
function ovs(){return OVS.filter(k=>!$(k).hidden).length+["ask","cmd"].filter(k=>$(k).open).length}
function ovAt(){return (history.state&&+history.state.ov)||0}
function ovClose(){
  const n=ovs();
  if($("ask").open)$("ask").close();else if($("cmd").open)cmdClose();else if(!$("scrim").hidden)closeDoc();else if(!$("pscrim").hidden)closePanel();else if(!$("bscrim").hidden)closeBig();
  else{$("dock").hidden=true;document.body.classList.remove("docked")}
  return ovs()<n;      /* 건명이 비어 닫히지 않은 때는 거짓 */
}
/* 몇 칸 뒤로(go)가 아니라 정해진 자리로 간다. 사용자가 막 누른 뒤로 가기와 겹쳐도 지나쳐서 사이트를 나가는 일이 없다. 이 기능이 없는 예전 브라우저만 go를 쓴다 */
function ovGo(k){
  const v=window.navigation,e=v&&v.currentEntry&&v.entries()[v.currentEntry.index-k];
  if(e){const r=v.traverseTo(e.key);[r.committed,r.finished].forEach(p=>p.catch(()=>{}))}else history.go(-k);
}
function ovSync(){
  if(ovTo>=0)return;const n=ovs(),at=ovAt();clearTimeout(ovT);
  if(n>at){try{history.scrollRestoration="manual";for(let i=at+1;i<=n;i++)history.pushState({ov:i},"")}catch(e){}}      /* manual: 닫을 때 목록이 예전 자리로 튀지 않게 */
  else if(n<at)ovT=setTimeout(()=>{      /* 잠깐 기다렸다 뺀다: 닫자마자 다른 서류를 열거나 뒤로 가기가 막 들어온 때와 엇갈리지 않게 */
    const m=ovs(),h=ovAt();if(ovTo>=0)return;if(m>=h){ovSync();return}
    ovTo=m;ovGo(h-m);ovT=setTimeout(()=>{ovTo=-1;ovSync()},1500)},60);
  else if(!n)ovT=setTimeout(()=>{if(!ovAt()&&!ovs())history.scrollRestoration="auto"},300);
}
window.addEventListener("popstate",()=>{
  const at=ovAt();
  if(ovTo>=0){if(at>ovTo)return;ovTo=-1}      /* 우리가 간 것: 그사이 새로 연 창은 닫지 않는다 */
  else while(ovs()>at&&ovClose());
  ovSync();
});
{const m=new MutationObserver(ovSync);OVS.forEach(k=>m.observe($(k),{attributes:true,attributeFilter:["hidden"]}));["ask","cmd"].forEach(k=>m.observe($(k),{attributes:true,attributeFilter:["open"]}))}
if(ovAt())ovSync();      /* 창을 띄운 채 새로고침했으면 남은 칸을 뺀다 */

window.__up=1;{const b=$("bootBar");if(b)b.hidden=true}      /* 프로그램이 떴다: 불러오기 안내를 치운다 (index.html 맨 아래) */
if(first)enter(first);else showGate();
try{const m=sessionStorage.getItem(KEY+"-say");if(m){sessionStorage.removeItem(KEY+"-say");toast(m)}}catch(e){}
syncClock();
