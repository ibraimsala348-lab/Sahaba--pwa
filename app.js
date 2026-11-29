const KEY="sahaba_pwa_v1";
const emptyState={businessName:"",openingCash:0,products:[],movements:[]};
let state=load();
function load(){try{return {...emptyState,...JSON.parse(localStorage.getItem(KEY)||"{}")}}catch(e){return structuredClone(emptyState)}}
function save(){localStorage.setItem(KEY,JSON.stringify(state));render()}
const money=n=>new Intl.NumberFormat("ar-EG",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)||0)+" ج.م";
const cash=()=>Number(state.openingCash||0)+state.movements.reduce((s,m)=>s+(m.type==="in"?m.amount:-m.amount),0);
const stock=()=>state.products.reduce((s,p)=>s+p.cost*p.qty,0);
function showPage(id){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===id));document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===id));}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.go)));
function render(){
 document.getElementById("cashValue").textContent=money(cash());
 document.getElementById("cashValue2").textContent=money(cash());
 document.getElementById("stockValue").textContent=money(stock());
 document.getElementById("productCount").textContent=state.products.length;
 document.getElementById("movementCount").textContent=state.movements.length;
 document.getElementById("rProducts").textContent=state.products.length;
 document.getElementById("rUnits").textContent=state.products.reduce((s,p)=>s+p.qty,0);
 document.getElementById("rStock").textContent=money(stock());
 document.getElementById("rOpening").textContent=money(state.openingCash);
 document.getElementById("rIn").textContent=money(state.movements.filter(m=>m.type==="in").reduce((s,m)=>s+m.amount,0));
 document.getElementById("rOut").textContent=money(state.movements.filter(m=>m.type==="out").reduce((s,m)=>s+m.amount,0));
 document.getElementById("rCash").textContent=money(cash());
 document.getElementById("businessName").value=state.businessName||"";
 document.getElementById("openingCash").value=state.openingCash||0;
 const filter=(document.getElementById("productSearch").value||"").trim().toLowerCase();
 const ps=state.products.filter(p=>p.name.toLowerCase().includes(filter));
 document.getElementById("productsList").className=ps.length?"stack":"stack empty";
 document.getElementById("productsList").innerHTML=ps.length?ps.map((p)=>`<article class="item"><div><div class="item-title">${esc(p.name)}</div><div class="item-meta">شراء: ${money(p.cost)} • بيع: ${money(p.price)}<br>الكمية: ${p.qty}</div></div><div class="item-value">${money(p.cost*p.qty)}</div></article>`).join(""):"لا توجد أصناف مطابقة. أضف صنفاً جديداً.";
 const ms=[...state.movements].reverse();
 document.getElementById("movementsList").className=ms.length?"stack":"stack empty";
 document.getElementById("movementsList").innerHTML=ms.length?ms.map(m=>movementHtml(m)).join(""):"لا توجد حركات مسجلة.";
 document.getElementById("recentMovements").className=ms.length?"stack":"empty";
 document.getElementById("recentMovements").innerHTML=ms.length?ms.slice(0,4).map(m=>movementHtml(m)).join(""):"لسه مفيش حركات مسجلة";
}
function movementHtml(m){return `<article class="item"><div><div class="item-title">${esc(m.category|| (m.type==="in"?"توريد":"سحب"))}</div><div class="item-meta">${esc(m.note||"بدون ملاحظات")} • ${new Date(m.date).toLocaleDateString("ar-EG")}</div></div><div class="item-value ${m.type==="in"?"positive":"negative"}">${m.type==="in"?"+":"−"}${money(m.amount)}</div></article>`}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const pd=document.getElementById("productDialog"), pf=document.getElementById("productForm");
document.getElementById("addProductBtn").onclick=()=>pd.showModal();
pf.addEventListener("submit",e=>{e.preventDefault();const f=new FormData(pf);state.products.push({name:f.get("name").trim(),cost:Number(f.get("cost")),price:Number(f.get("price")),qty:Number(f.get("qty"))});save();pf.reset();pd.close()});
const md=document.getElementById("movementDialog"), mf=document.getElementById("movementForm");
document.getElementById("addMovementBtn").onclick=()=>md.showModal();
mf.addEventListener("submit",e=>{e.preventDefault();const f=new FormData(mf);const amount=Number(f.get("amount"));if(f.get("type")==="out"&&amount>cash()){alert("المبلغ أكبر من السيولة المتاحة.");return}state.movements.push({type:f.get("type"),amount,category:f.get("category"),note:f.get("note"),date:new Date().toISOString()});save();mf.reset();md.close()});
document.getElementById("saveSettings").onclick=()=>{const val=Number(document.getElementById("openingCash").value);if(val<0||!Number.isFinite(val)){alert("أدخل مبلغاً صحيحاً");return}state.openingCash=val;state.businessName=document.getElementById("businessName").value.trim();save();alert("تم حفظ الإعدادات")};
document.getElementById("productSearch").addEventListener("input",render);
function downloadBackup(){const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="SAHABA-backup.json";a.click();URL.revokeObjectURL(a.href)}
document.getElementById("exportBtn").onclick=downloadBackup;document.getElementById("backupBtn").onclick=downloadBackup;
document.getElementById("importFile").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.products)||!Array.isArray(data.movements))throw Error();state={...emptyState,...data};save();alert("تم استيراد النسخة الاحتياطية")}catch(err){alert("ملف النسخة الاحتياطية غير صالح")}e.target.value=""};
document.getElementById("resetBtn").onclick=()=>{if(confirm("متأكد إنك عايز تمسح كل بيانات SAHABA من هذا الجهاز؟")){state=structuredClone(emptyState);save();alert("تم مسح البيانات")}};
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();