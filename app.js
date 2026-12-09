import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const $=id=>document.getElementById(id);
const U="billix_url",K="billix_key";
let db=null,user=null,business=null,businesses=[],items=[],tx=[],mode="login",submitAction=null,recoveryMode=false;
const money=n=>new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY"}).format(Number(n)||0);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>new Date().toISOString().slice(0,10);
function say(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(say.timer);say.timer=setTimeout(()=>$("toast").classList.remove("show"),3000)}
function fail(e){let m=e?.message||"Bir hata oluştu.";if(/Invalid login credentials/i.test(m))m="E-posta veya şifre hatalı.";if(/Email not confirmed/i.test(m))m="Önce e-posta adresini doğrula.";say(m);console.error(e)}
function connect(){let u=localStorage.getItem(U),k=localStorage.getItem(K);if(!u||!k){$("setup").classList.remove("hide");$("auth").classList.add("hide");return false}try{db=createClient(u,k);return true}catch(e){fail(e);return false}}
$("setupForm").onsubmit=e=>{e.preventDefault();let u=$("sbUrl").value.trim().replace(/\/$/,""),k=$("sbKey").value.trim();if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(u)){say("Supabase URL biçimini kontrol et.");return}localStorage.setItem(U,u);localStorage.setItem(K,k);location.reload()};
function authMode(m){mode=m;let s=m==="signup";$("authTitle").textContent=s?"Hesabını oluştur":"Tekrar hoş geldin";$("authInfo").textContent=s?"İşletme finansını takip etmeye başla.":"İşletme paneline devam etmek için giriş yap.";$("nameWrap").classList.toggle("hide",!s);$("fullName").required=s;$("authSubmit").textContent=s?"Hesap oluştur →":"Giriş yap →";$("switchInfo").textContent=s?"Zaten hesabın var mı?":"Henüz hesabın yok mu?";$("switchAuth").textContent=s?"Giriş yap":"Hesap oluştur"}
$("switchAuth").onclick=()=>authMode(mode==="login"?"signup":"login");
function showRecoveryScreen(){
 recoveryMode=true;
 $("app").classList.add("hide");
 $("setup").classList.add("hide");
 $("auth").classList.remove("hide");
 $("authTitle").textContent="Yeni şifre belirle";
 $("authInfo").textContent="Hesabın için yeni bir şifre oluştur.";
 $("authForm").classList.add("hide");
 $("switchAuth").classList.add("hide");
 $("switchInfo").classList.add("hide");
 $("forgotPassword").classList.add("hide");
 $("resetForm").classList.remove("hide");
}
$("forgotPassword").onclick=async()=>{
 const email=$("email").value.trim();
 if(!email){say("Önce e-posta adresini yaz.");$("email").focus();return}
 const b=$("forgotPassword");b.disabled=true;
 try{
  const r=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});
  if(r.error)throw r.error;
  say("Şifre sıfırlama bağlantısı gönderildi. Gelen kutunu ve spam klasörünü kontrol et.");
 }catch(e){fail(e)}finally{b.disabled=false}
};
$("resetForm").onsubmit=async e=>{
 e.preventDefault();
 const p=$("newPassword").value;
 if(p.length<6){say("Şifre en az 6 karakter olmalı.");return}
 const b=$("resetForm").querySelector('button[type="submit"],button:not([type])');
 if(b)b.disabled=true;
 try{
  const r=await db.auth.updateUser({password:p});
  if(r.error)throw r.error;
  recoveryMode=false;
  await db.auth.signOut();
  $("resetForm").classList.add("hide");
  $("authForm").classList.remove("hide");
  $("switchAuth").classList.remove("hide");
  $("switchInfo").classList.remove("hide");
  $("forgotPassword").classList.remove("hide");
  $("newPassword").value="";
  authMode("login");
  $("authInfo").textContent="Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.";
  history.replaceState(null,"",window.location.pathname);
  say("Şifren başarıyla güncellendi. Şimdi giriş yapabilirsin.");
 }catch(e){fail(e)}finally{if(b)b.disabled=false}
};

$("authForm").onsubmit=async e=>{e.preventDefault();$("authSubmit").disabled=true;try{let r;if(mode==="signup")r=await db.auth.signUp({email:$("email").value.trim(),password:$("password").value,options:{data:{full_name:$("fullName").value.trim()}}});else r=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(r.error)throw r.error;if(mode==="signup"&&!r.data.session){say("Kayıt başarılı. E-postanı doğrula, ardından giriş yap.");return}user=r.data.user;await loadBusinesses()}catch(e){fail(e)}finally{$("authSubmit").disabled=false}};

$("forgotPassword").onclick=async()=>{let email=$("email").value.trim();if(!email){say("Önce e-posta adresini yaz.");$("email").focus();return}let b=$("forgotPassword");b.disabled=true;try{let r=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});if(r.error)throw r.error;say("Şifre sıfırlama bağlantısı e-posta adresine gönderildi.")}catch(e){fail(e)}finally{b.disabled=false}};
$("resetForm").onsubmit=async e=>{e.preventDefault();let p=$("newPassword").value;if(p.length<6){say("Şifre en az 6 karakter olmalı.");return}try{let r=await db.auth.updateUser({password:p});if(r.error)throw r.error;say("Şifren güncellendi. Şimdi giriş yapabilirsin.");recoveryMode=false;await db.auth.signOut();$("resetForm").classList.add("hide");$("authForm").classList.remove("hide");$("switchAuth").classList.remove("hide");$("switchInfo").classList.remove("hide");$("forgotPassword").classList.remove("hide");$("authTitle").textContent="Tekrar hoş geldin";$("authInfo").textContent="İşletme paneline devam etmek için giriş yap.";authMode("login")}catch(e){fail(e)}};

async function start(){
 if(!connect())return;
 // Supabase recovery links return to this page with type=recovery in the URL hash.
 if(new URLSearchParams(window.location.hash.slice(1)).get("type")==="recovery")showRecoveryScreen();
 // Subscribe before getSession so the PASSWORD_RECOVERY event cannot be missed.
 db.auth.onAuthStateChange((ev,session)=>{
  if(ev==="PASSWORD_RECOVERY")showRecoveryScreen();
  if(ev==="SIGNED_OUT"&&!recoveryMode){
   user=null;
   $("app").classList.add("hide");
   $("auth").classList.remove("hide");
  }
 });
 const r=await db.auth.getSession();
 if(r.error){fail(r.error);return}
 if(r.data.session&&!recoveryMode){
  user=r.data.session.user;
  await loadBusinesses();
 }
}
async function loadBusinesses(){ $("setup").classList.add("hide");$("auth").classList.add("hide");$("app").classList.remove("hide");$("userEmail").textContent=user.email||"";$("welcome").textContent="Merhaba, "+(user.user_metadata?.full_name||user.email.split("@")[0]);let r=await db.from("businesses").select("*").order("created_at");if(r.error){fail(r.error);return}businesses=r.data||[];if(!businesses.length){business=null;paintBusinessSelect();businessModal();return}business=businesses.find(x=>x.id===localStorage.getItem("billix_biz"))||businesses[0];localStorage.setItem("billix_biz",business.id);paintBusinessSelect();await loadData()}
function paintBusinessSelect(){$("businessSelect").innerHTML=businesses.map(b=>'<option value="'+b.id+'">'+esc(b.name)+'</option>').join("");if(business)$("businessSelect").value=business.id}
$("businessSelect").onchange=async()=>{business=businesses.find(b=>b.id===$("businessSelect").value);if(business){localStorage.setItem("billix_biz",business.id);await loadData()}};
$("addBusiness").onclick=businessModal;
function businessModal(){modal("İşletme oluştur","İŞLETME BİLGİLERİ",[{n:"name",l:"İşletme adı",p:"Örn. Foto Market",req:true,full:true},{n:"sector",l:"Sektör (isteğe bağlı)",p:"Örn. Perakende",full:true}],async v=>{let r=await db.from("businesses").insert({user_id:user.id,name:v.name.trim(),sector:v.sector.trim()||null}).select().single();if(r.error)throw r.error;businesses.push(r.data);business=r.data;localStorage.setItem("billix_biz",business.id);paintBusinessSelect();await loadData();say("İşletme oluşturuldu.")})}
function modal(title,sub,fields,action){$("modalTitle").textContent=title;$("modalFields").innerHTML=fields.map(f=>{let cls=f.full?"full":"";let c=f.opts?'<select name="'+f.n+'">'+f.opts.map(o=>'<option value="'+o.v+'" '+(o.v===f.val?"selected":"")+'>'+esc(o.t)+'</option>').join("")+'</select>':'<input name="'+f.n+'" type="'+(f.type||"text")+'" value="'+esc(f.val??"")+'" placeholder="'+esc(f.p||"")+'" '+(f.req?"required":"")+' '+(f.min!==undefined?'min="'+f.min+'"':"")+' step="0.01">';return '<label class="'+cls+'">'+esc(f.l)+c+'</label>'}).join("");$("modal").classList.remove("hide");submitAction=action}
function closeModal(){$("modal").classList.add("hide");submitAction=null}
$("closeModal").onclick=$("cancelModal").onclick=closeModal;$("modal").onclick=e=>{if(e.target===$("modal"))closeModal()};
$("modalForm").onsubmit=async e=>{e.preventDefault();if(!submitAction)return;$("saveModal").disabled=true;try{let v=Object.fromEntries(new FormData(e.currentTarget));await submitAction(v);closeModal()}catch(e){fail(e)}finally{$("saveModal").disabled=false}};
function itemModal(old){let f=[{n:"name",l:"Kalem adı",val:old?.name,p:"Ürün A, kira, elektrik",req:true,full:true},{n:"kind",l:"Tür",opts:[{v:"income",t:"Gelir kalemi"},{v:"expense",t:"Gider kalemi"}],val:old?.kind||"expense"},{n:"unit_price",l:"Birim fiyatı (₺)",type:"number",val:old?.unit_price??"",req:true,min:0},{n:"unit",l:"Birim",val:old?.unit||"adet",p:"adet, saat, ay"},{n:"note",l:"Açıklama",val:old?.note||"",p:"İsteğe bağlı",full:true}];modal(old?"Kalemi düzenle":"Yeni kalem","ÜRÜN / HİZMET / GİDER",f,async v=>{let p={business_id:business.id,name:v.name.trim(),kind:v.kind,unit_price:Number(v.unit_price),unit:v.unit.trim()||"adet",note:v.note.trim()||null};let r=old?await db.from("items").update(p).eq("id",old.id).select().single():await db.from("items").insert(p).select().single();if(r.error)throw r.error;if(old)items=items.map(x=>x.id===old.id?r.data:x);else items.unshift(r.data);render();say("Kalem kaydedildi.")})}
$("itemAdd").onclick=$("addItem").onclick=()=>itemModal(null);
$("itemCards").onclick=async e=>{let b=e.target.closest("button[data-action]");if(!b)return;let i=items.find(x=>x.id===b.dataset.id);if(b.dataset.action==="edit")itemModal(i);if(b.dataset.action==="delete"&&confirm("Kalem silinsin mi? Geçmiş işlemler korunur.")){let r=await db.from("items").delete().eq("id",i.id);if(r.error)fail(r.error);else{items=items.filter(x=>x.id!==i.id);render()}}};
async function loadData(){if(!business)return;let a=await db.from("items").select("*").eq("business_id",business.id).order("created_at",{ascending:false});let b=await db.from("transactions").select("*").eq("business_id",business.id).order("transaction_date",{ascending:false}).order("created_at",{ascending:false});if(a.error||b.error){fail(a.error||b.error);return}items=a.data||[];tx=b.data||[];render()}
function txModal(kind,old){let f=[{n:"kind",l:"İşlem türü",opts:[{v:"income",t:"Gelir"},{v:"expense",t:"Gider"}],val:old?.kind||kind||"income"},{n:"item_id",l:"Tanımlı kalem",opts:[{v:"",t:"Manuel işlem"},...items.map(i=>({v:i.id,t:i.name+" — "+money(i.unit_price)}))],val:old?.item_id||""},{n:"description",l:"İşlem adı",val:old?.description||"",p:"Örn. Ürün A satışı",req:true,full:true},{n:"quantity",l:"Miktar",type:"number",val:old?.quantity||1,req:true,min:.001},{n:"unit_price",l:"Birim fiyatı (₺)",type:"number",val:old?.unit_price??"",req:true,min:0},{n:"transaction_date",l:"Tarih",type:"date",val:old?.transaction_date||today(),req:true},{n:"note",l:"Açıklama",val:old?.note||"",p:"İsteğe bağlı",full:true}];modal(old?"İşlemi düzenle":"Yeni işlem","GELİR / GİDER KAYDI",f,async v=>{let p={business_id:business.id,item_id:v.item_id||null,kind:v.kind,description:v.description.trim(),quantity:Number(v.quantity),unit_price:Number(v.unit_price),transaction_date:v.transaction_date,note:v.note.trim()||null};let r=old?await db.from("transactions").update(p).eq("id",old.id).select().single():await db.from("transactions").insert(p).select().single();if(r.error)throw r.error;if(old)tx=tx.map(x=>x.id===old.id?r.data:x);else tx.unshift(r.data);render();say("İşlem kaydedildi.")})}
$("newTx").onclick=$("txAdd").onclick=$("addIncome").onclick=()=>txModal("income");$("addExpense").onclick=()=>txModal("expense");
$("txRows").onclick=async e=>{let b=e.target.closest("button[data-action]");if(!b)return;let t=tx.find(x=>x.id===b.dataset.id);if(b.dataset.action==="edit")txModal(t.kind,t);if(b.dataset.action==="delete"&&confirm("Bu işlem silinsin mi?")){let r=await db.from("transactions").delete().eq("id",t.id);if(r.error)fail(r.error);else{tx=tx.filter(x=>x.id!==t.id);render()}}};
function filtered(p){let d=new Date(),s=tx;if(p==="today")s=s.filter(t=>t.transaction_date===today());if(p==="month")s=s.filter(t=>t.transaction_date.slice(0,7)===today().slice(0,7));if(p==="year")s=s.filter(t=>t.transaction_date.slice(0,4)===today().slice(0,4));return s}
function sums(a){return a.reduce((o,t)=>{o[t.kind]+=Number(t.total_amount)||Number(t.quantity)*Number(t.unit_price);return o},{income:0,expense:0})}
function render(){renderOverview();renderTx();renderItems();renderReports()}
function renderOverview(){let a=filtered($("period").value),s=sums(a),p=s.income-s.expense;$("income").textContent=money(s.income);$("expense").textContent=money(s.expense);$("profit").textContent=money(p);$("profit").style.color=p<0?"var(--red)":"var(--green)";$("count").textContent=a.length;let recent=[...tx].slice(0,5);$("recent").innerHTML=recent.length?recent.map(t=>'<div class="recent-row"><i class="'+(t.kind==="expense"?"exp":"")+'">'+(t.kind==="income"?"↗":"↘")+'</i><div><b>'+esc(t.description)+'</b><small>'+t.transaction_date+' · '+t.quantity+' × '+money(t.unit_price)+'</small></div><strong style="color:'+(t.kind==="income"?"var(--green)":"var(--red)")+'">'+(t.kind==="income"?"+":"−")+money(t.total_amount)+'</strong></div>').join(""):'<div class="empty">Henüz işlem yok.</div>';draw($("chart"),monthly(6))}
function renderTx(){let q=$("searchTx").value.toLocaleLowerCase("tr-TR"),k=$("typeFilter").value,a=tx.filter(t=>(k==="all"||t.kind===k)&&(t.description+" "+(t.note||"")).toLocaleLowerCase("tr-TR").includes(q));$("txRows").innerHTML=a.map(t=>'<tr><td><b>'+esc(t.description)+'</b></td><td>'+ (t.kind==="income"?"Gelir":"Gider")+'</td><td>'+t.quantity+'</td><td>'+money(t.unit_price)+'</td><td><b>'+money(t.total_amount)+'</b></td><td>'+t.transaction_date+'</td><td><button data-action="edit" data-id="'+t.id+'">Düzenle</button><button class="delete" data-action="delete" data-id="'+t.id+'">Sil</button></td></tr>').join("");$("txEmpty").classList.toggle("hide",a.length>0)}
$("searchTx").oninput=$("typeFilter").onchange=renderTx;
function renderItems(){$("itemCards").innerHTML=items.map(i=>'<article class="item-card"><span class="pill">'+(i.kind==="income"?"Gelir kalemi":"Gider kalemi")+'</span><h3>'+esc(i.name)+'</h3><p>'+esc(i.note||i.unit)+'</p><strong>'+money(i.unit_price)+' / '+esc(i.unit)+'</strong><button data-action="edit" data-id="'+i.id+'">Düzenle</button><button class="delete" data-action="delete" data-id="'+i.id+'">Sil</button></article>').join("");$("itemEmpty").classList.toggle("hide",items.length>0)}
function monthly(n){let a=[],now=new Date();for(let j=n-1;j>=0;j--){let d=new Date(now.getFullYear(),now.getMonth()-j,1),key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),s=sums(tx.filter(t=>t.transaction_date.startsWith(key)));a.push({label:d.toLocaleDateString("tr-TR",{month:"short"}),income:s.income,expense:s.expense})}return a}
function draw(c,a){if(!c)return;let w=c.clientWidth||500,h=230,dpr=devicePixelRatio||1;c.width=w*dpr;c.height=h*dpr;let x=c.getContext("2d");x.scale(dpr,dpr);let max=Math.max(1,...a.flatMap(v=>[v.income,v.expense]))*1.2,step=(w-30)/a.length;x.font="10px DM Sans";x.textAlign="center";a.forEach((v,i)=>{let mid=15+step*i+step/2,bw=Math.min(18,step*.25),hi=v.income/max*175,he=v.expense/max*175;x.fillStyle="#f5c542";x.fillRect(mid-bw-2,190-hi,bw,hi);x.fillStyle="#ff7187";x.fillRect(mid+2,190-he,bw,he);x.fillStyle="#93899f";x.fillText(v.label,mid,215)})}
function renderReports(){let a=filtered($("reportPeriod").value),s=sums(a);$("rIncome").textContent=money(s.income);$("rExpense").textContent=money(s.expense);$("rProfit").textContent=money(s.income-s.expense);draw($("reportChart"),monthly(12));for(let pair of [["topExpense","expense"],["topIncome","income"]]){let m={};a.filter(t=>t.kind===pair[1]).forEach(t=>m[t.description]=(m[t.description]||0)+Number(t.total_amount));let rows=Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,6);$(pair[0]).innerHTML=rows.map(r=>'<p class="rank">'+esc(r[0])+' <b>'+money(r[1])+'</b></p>').join("")||'<div class="empty">Bu dönemde kayıt yok.</div>'}}
$("period").onchange=renderOverview;$("reportPeriod").onchange=renderReports;
function go(v){document.querySelectorAll(".view").forEach(x=>x.classList.add("hide"));$(v).classList.remove("hide");document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===v));$("pageTitle").textContent=({overview:"Genel bakış",transactions:"İşlemler",items:"Ürün ve kalemler",reports:"Raporlar",community:"Topluluk"})[v];$("sidebar").classList.remove("open")}
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>go(b.dataset.view));$("menu").onclick=()=>$("sidebar").classList.toggle("open");$("settings").onclick=()=>{if(confirm("Supabase bağlantı bilgilerini sıfırlayıp yeniden kurmak istiyor musun?")){localStorage.removeItem(U);localStorage.removeItem(K);location.reload()}};$("logout").onclick=async()=>{await db.auth.signOut();$("app").classList.add("hide");$("auth").classList.remove("hide")};window.onresize=()=>{if(!$("overview").classList.contains("hide"))draw($("chart"),monthly(6));if(!$("reports").classList.contains("hide"))draw($("reportChart"),monthly(12))};

const communities={
 girisimcilik:{name:"girisimcilik",description:"Türkiye'den girişimcilik deneyimleri, iş kurma ve büyütme üzerine paylaşımlar.",url:"https://www.reddit.com/r/girisimcilik/"},
 Entrepreneur:{name:"Entrepreneur",description:"İş kurma, girişimcilik, büyüme stratejileri ve kurucu deneyimleri.",url:"https://www.reddit.com/r/Entrepreneur/"},
 smallbusiness:{name:"smallbusiness",description:"Küçük işletme yönetimi, müşteri bulma, operasyon ve finans üzerine tartışmalar.",url:"https://www.reddit.com/r/smallbusiness/"}
};
function updateCommunity(){let key=$("communitySelect").value,c=communities[key];if(!c)return;$("communityName").textContent=c.name;$("communityDescription").textContent=c.description;$("communityOpen").href=c.url;$("communityFallback").href=c.url}
$("communitySelect").onchange=updateCommunity;

updateCommunity();
start();
$("modalFields").addEventListener("change",e=>{if(e.target.name==="item_id"&&e.target.value){let item=items.find(x=>x.id===e.target.value);if(item){let d=$("modalFields").querySelector('[name="description"]'),p=$("modalFields").querySelector('[name="unit_price"]');if(d&&!d.value)d.value=item.name;if(p)p.value=item.unit_price}}});
