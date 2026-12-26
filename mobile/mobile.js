import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const $=id=>document.getElementById(id);
const slides=[{title:"Finansını<br><em>tek yerden yönet.</em>",desc:"Gelirini, giderini ve işletmenin gerçek durumunu sade bir ekranda takip et.",amount:"₺48.290",income:"₺72.450",change:"+%18,6"},{title:"Gelirini ve giderini<br><em>anında gör.</em>",desc:"İşlemlerini kaydet, dönemleri karşılaştır ve finansal hareketlerini kolayca izle.",amount:"₺72.450",income:"₺24.160",change:"+%12,4"},{title:"Kontrol daima<br><em>senin elinde.</em>",desc:"İşletmelerini tek hesapta yönet. Raporlarına ve güvenlik ayarlarına mobil cihazından ulaş.",amount:"₺48.290",income:"12 rapor",change:"GÜVENLİ"}];
let step=0,mode="login",db=null,captchaToken="",captchaReady=false,currentFactor=null,currentChallenge=null;
function toast(message){const t=$("toast");t.textContent=message;t.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove("show"),3600)}
function show(id){["onboarding","onboardingFooter","authScreen","mfaScreen","dashboardScreen","dashModal"].forEach(x=>$(x)?.classList.add("hidden"));$(id).classList.remove("hidden");$("skip").classList.toggle("hidden",id!=="onboarding")}
function render(){const s=slides[step];$("title").innerHTML=s.title;$("desc").textContent=s.desc;$("amount").innerHTML=s.amount+"<span>,00</span>";$("income").textContent=s.income;$("change").textContent=s.change;document.querySelectorAll(".dots i").forEach((e,i)=>e.classList.toggle("on",i===step));$("back").style.visibility=step?"visible":"hidden";$("next").innerHTML=step===2?"Giriş yap <b>→</b>":'Devam et <b>→</b>'}
function openAuth(){show("authScreen");setMode("login")}
function setMode(next){mode=next;$("authTitle").textContent=mode==="signup"?"Hesabını oluştur.":"Tekrar hoş geldin.";$("authSubtitle").textContent=mode==="signup"?"Billix hesabını güvenle oluştur.":"İşletme finansına güvenle devam et.";$("nameField").classList.toggle("hidden",mode!=="signup");$("fullName").required=mode==="signup";$("password").autocomplete=mode==="signup"?"new-password":"current-password";$("strengthBox").classList.toggle("hidden",mode!=="signup");$("authSubmit").innerHTML=mode==="signup"?'Hesap oluştur <b>→</b>':'Giriş yap <b>→</b>';$("switchMode").textContent=mode==="signup"?"Giriş yap":"Hesap oluştur";$("authNotice").classList.add("hidden")}
function passwordScore(p){if(p.length<8)return 0;let n=[/[a-z]/.test(p),/[A-Z]/.test(p),/[0-9]/.test(p),/[^A-Za-z0-9]/.test(p)].filter(Boolean).length;return p.length>=12&&n>=3?2:n>=2?1:0}
function updateStrength(){const p=$("password").value,n=passwordScore(p),box=$("strengthBox");box.className="strength "+(n===2?"high":n===1?"mid":"low");$("strengthText").textContent=!p?"En az 8 karakter kullan":n===2?"Güçlü şifre":n===1?"Orta güvenlik":"Zayıf şifre"}
function notice(message){$("authNotice").textContent=message;$("authNotice").classList.remove("hidden")}
function showMfa(){show("mfaScreen");$("mfaCode").value="";$("mfaCode").focus()}
async function showSuccess(user){await openDashboard(user);}
let resumeRefreshAt=0;
async function refreshSessionOnResume(){
 if(!db||document.visibilityState==="hidden"||Date.now()-resumeRefreshAt<12000)return;
 resumeRefreshAt=Date.now();
 try{
  const current=await db.auth.getSession();
  if(current.error)throw current.error;
  const session=current.data?.session;
  if(!session)return;
  const expiresAt=Number(session.expires_at||0)*1000;
  if(expiresAt&&expiresAt<Date.now()+5*60*1000){
   const refreshed=await db.auth.refreshSession();
   if(refreshed.error)throw refreshed.error;
  }
 }catch(error){console.warn("Oturum devam ettirme denemesi başarısız; yerel oturum korunuyor.",error)}
}
async function boot(){
 try{
  const res=await fetch("https://billix-seven.vercel.app/api/config",{cache:"no-store"});
  const cfg=await res.json();
  if(!res.ok||!cfg.url||!cfg.anonKey)throw new Error(cfg.error||"Billix bağlantısı kurulamadı.");
  db=createClient(cfg.url,cfg.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}});
  const s=await db.auth.getSession();
  if(s.data?.session){
   const expiresAt=Number(s.data.session.expires_at||0)*1000;
   if(expiresAt&&expiresAt<Date.now()+5*60*1000){
    const refreshed=await db.auth.refreshSession();
    if(refreshed.error)throw refreshed.error;
    if(refreshed.data?.session)await continueAfterAuth(refreshed.data.session.user);
    else await continueAfterAuth(s.data.session.user);
   }else await continueAfterAuth(s.data.session.user);
   return;
  }
 }catch(e){console.error(e);notice(e.message||"Bağlantı kurulamadı.")}
}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshSessionOnResume()});
window.addEventListener("pageshow",refreshSessionOnResume);
window.addEventListener("resume",refreshSessionOnResume);
window.addEventListener("message",e=>{if(!["capacitor://localhost","http://localhost","https://localhost","https://billix-seven.vercel.app"].includes(e.origin))return;if(e.data?.type==="BILLIX_CAPTCHA_TOKEN"){captchaToken=e.data.token||"";captchaReady=!!captchaToken}if(e.data?.type==="BILLIX_CAPTCHA_ERROR"){captchaReady=false;toast("Robot doğrulaması yüklenemedi.")}});
$("password").addEventListener("input",updateStrength);
$("next").onclick=()=>{if(step<2){step++;render()}else openAuth()};$("back").onclick=()=>{if(step){step--;render()}};$("skip").onclick=openAuth;
$("switchMode").onclick=()=>setMode(mode==="login"?"signup":"login");
$("authForm").onsubmit=async e=>{e.preventDefault();if(!db){notice("Billix bağlantısı hazırlanıyor. Biraz sonra tekrar dene.");return}if(mode==="signup"&&passwordScore($("password").value)===0){notice("Zayıf şifre kabul edilmiyor. Harf, sayı ve sembol kullan.");return}if(!captchaReady||!captchaToken){notice("Lütfen robot doğrulamasını tamamla.");return}
const b=$("authSubmit");b.disabled=true;
try{let result;if(mode==="signup"){result=await db.auth.signUp({email:$("email").value.trim(),password:$("password").value,options:{data:{full_name:$("fullName").value.trim(),billix_welcome_pending:true},captchaToken}})}else{result=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value,options:{captchaToken}})}if(result.error)throw result.error;if(mode==="signup"&&!result.data.session){notice("Kayıt başarılı. E-posta adresini doğrula, ardından giriş yap.");return}await continueAfterAuth(result.data.user)}catch(err){notice(err.message||"İşlem tamamlanamadı.");}finally{b.disabled=false;captchaToken="";captchaReady=false;document.querySelector("#captchaFrame").contentWindow?.postMessage({type:"BILLIX_CAPTCHA_RESET"},"*")}};
async function continueAfterAuth(user){if(user?.user_metadata?.billix_welcome_pending){notice("Hesabın oluşturuldu. İlk güvenlik kurulumu web sürümünde tamamlanmalı.");return}const factors=await db.auth.mfa.listFactors();if(factors.error)throw factors.error;const factor=(factors.data?.totp||[]).find(x=>x.status==="verified");if(!factor){notice("Bu hesap için Authenticator kurulumu gerekiyor. Güvenlik kurulumu bir sonraki adımda eklenecek.");return}const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error)throw assurance.error;if(assurance.data?.currentLevel==="aal2"){await trackLogin(user);await showSuccess(user);return}const challenge=await db.auth.mfa.challenge({factorId:factor.id});if(challenge.error)throw challenge.error;currentFactor=factor.id;currentChallenge=challenge.data.id;showMfa()}
$("mfaForm").onsubmit=async e=>{e.preventDefault();const code=$("mfaCode").value.trim();if(!/^[0-9]{6}$/.test(code)){toast("6 haneli kodu gir.");return}const b=e.currentTarget.querySelector("button");b.disabled=true;try{const v=await db.auth.mfa.verify({factorId:currentFactor,challengeId:currentChallenge,code});if(v.error)throw v.error;const user=(await db.auth.getUser()).data.user;await trackLogin(user);await showSuccess(user)}catch(err){toast(err.message||"Doğrulama başarısız.")}finally{b.disabled=false}};
async function trackLogin(user){try{const s=(await db.auth.getSession()).data?.session;if(!s?.access_token)return;let deviceId=localStorage.getItem("billix_device_id");if(!deviceId){deviceId=crypto.randomUUID();localStorage.setItem("billix_device_id",deviceId)}await fetch("https://billix-seven.vercel.app/api/security-login",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+s.access_token},body:JSON.stringify({deviceId,deviceLabel:"Billix Android · "+navigator.userAgent})})}catch(e){console.warn("Security event could not be recorded",e)}}
$("cancelMfa").onclick=async()=>{try{await db.auth.signOut()}catch{}show("authScreen")};
$("dashSignOut").onclick=async()=>{if(db)await db.auth.signOut();openAuth()};
$("forgot").onclick=()=>notice("Şifre sıfırlama bağlantısı için şimdilik web sürümündeki “Şifremi unuttum” ekranını kullan.");

let dashUser=null,dashBusiness=null,dashBusinesses=[],dashTransactions=[],dashPeriod="month",dashKind="income",dashFilter="all",dashTab="home";
const dashCurrency=code=>({TRY:"TRY",USD:"USD",EUR:"EUR",GBP:"GBP",CAD:"CAD",AUD:"AUD",CHF:"CHF",JPY:"JPY",CNY:"CNY",INR:"INR",AED:"AED",SAR:"SAR"})[code]||"TRY";
function dashMoney(n){try{return new Intl.NumberFormat("tr-TR",{style:"currency",currency:dashCurrency(dashBusiness?.currency||"TRY"),maximumFractionDigits:["JPY","CNY"].includes(dashBusiness?.currency)?0:2}).format(Number(n)||0)}catch{return (Number(n)||0).toFixed(2)}}
function dashToday(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function dashEsc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function dashFiltered(){return dashTransactions.filter(t=>{const d=t.transaction_date||"";if(dashPeriod==="today")return d===dashToday();if(dashPeriod==="month")return d.slice(0,7)===dashToday().slice(0,7);if(dashPeriod==="year")return d.slice(0,4)===dashToday().slice(0,4);return true})}
function dashTotals(rows){return rows.reduce((a,t)=>{const amount=Number(t.total_amount)||Number(t.quantity)*Number(t.unit_price)||0;a[t.kind]+=amount;return a},{income:0,expense:0})}
async function openDashboard(user){dashUser=user;show("dashboardScreen");$("dashUserName").textContent=user?.user_metadata?.full_name||user?.email?.split("@")[0]||"!";$("dashSettingsName").textContent=user?.user_metadata?.full_name||"Billix kullanıcısı";$("dashSettingsEmail").textContent=user?.email||"";await dashLoadBusinesses()}
async function dashLoadBusinesses(){const r=await db.from("businesses").select("*").order("created_at",{ascending:true});if(r.error)throw r.error;dashBusinesses=r.data||[];const owned=dashBusinesses.filter(b=>b.user_id===dashUser.id);const remembered=localStorage.getItem("billix_biz");dashBusiness=owned.find(b=>b.id===remembered)||owned[0]||dashBusinesses.find(b=>b.id===remembered)||dashBusinesses[0]||null;const select=$("dashBusinessSelect");select.innerHTML=dashBusinesses.map(b=>'<option value="'+b.id+'">'+dashEsc(b.name)+(b.user_id===dashUser.id?"":" · Ortak")+'</option>').join("");if(dashBusiness){select.value=dashBusiness.id;select.parentElement.parentElement.classList.remove("hidden");$("dashAddBusiness").classList.remove("hidden");$("dashNoBusiness").classList.add("hidden");$("dashContent").classList.remove("hidden");await dashLoadData()}else{$("dashContent").classList.add("hidden");$("dashNoBusiness").classList.remove("hidden");select.parentElement.parentElement.classList.add("hidden")}}
async function dashLoadData(){if(!dashBusiness)return;localStorage.setItem("billix_biz",dashBusiness.id);const r=await db.from("transactions").select("*").eq("business_id",dashBusiness.id).order("transaction_date",{ascending:false}).order("created_at",{ascending:false});if(r.error)throw r.error;dashTransactions=r.data||[];dashRender()}
function dashRender(){const rows=dashFiltered(),tot=dashTotals(rows),profit=tot.income-tot.expense;$("dashIncome").textContent=dashMoney(tot.income);$("dashExpense").textContent=dashMoney(tot.expense);$("dashProfit").textContent=dashMoney(profit);$("dashProfit").classList.toggle("negative",profit<0);$("dashCount").textContent=rows.length+" işlem kaydı";$("dashRecent").innerHTML=dashTransactions.slice(0,5).map(dashTransactionHtml).join("")||'<div class="dash-empty">Henüz işlem yok. İlk gelir veya gider kaydını ekleyebilirsin.</div>';dashRenderTransactions();dashRenderReport()}
function dashTransactionHtml(t){const income=t.kind==="income",amount=Number(t.total_amount)||Number(t.quantity)*Number(t.unit_price)||0;return '<article class="dash-transaction"><div class="tx-symbol '+(income?"income":"expense")+'">'+(income?"↗":"↘")+'</div><div class="tx-info"><b>'+dashEsc(t.description)+'</b><small>'+dashEsc(t.transaction_date||"")+'</small></div><strong class="'+(income?"income":"expense")+'">'+(income?"+":"−")+dashMoney(amount)+'</strong></article>'}
function dashRenderTransactions(){const rows=dashTransactions.filter(t=>dashFilter==="all"||t.kind===dashFilter);$("dashTransactionList").innerHTML=rows.map(dashTransactionHtml).join("")||'<div class="dash-empty">Bu kategoride işlem bulunmuyor.</div>'}
function dashRenderReport(){const rows=dashTransactions.filter(t=>(t.transaction_date||"").slice(0,7)===dashToday().slice(0,7)),tot=dashTotals(rows),profit=tot.income-tot.expense;$("reportProfit").textContent=dashMoney(profit);$("reportProfit").classList.toggle("negative",profit<0);$("reportIncome").textContent=dashMoney(tot.income);$("reportExpense").textContent=dashMoney(tot.expense);const max=Math.max(1,tot.income,tot.expense);$("reportIncomeBar").style.width=(tot.income/max*100)+"%";$("reportExpenseBar").style.width=(tot.expense/max*100)+"%"}
function dashSetTab(tab){dashTab=tab;$("dashContent").classList.toggle("hidden",tab!=="home");$("dashTransactions").classList.toggle("hidden",tab!=="transactions");$("dashReports").classList.toggle("hidden",tab!=="reports");$("dashSettings").classList.toggle("hidden",tab!=="settings");document.querySelectorAll(".bottom-tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));if(tab==="transactions")dashRenderTransactions();if(tab==="reports")dashRenderReport()}
function dashOpenTx(kind="income"){$("dashTxForm").reset();dashKind=kind;document.querySelectorAll(".tx-kind-switch button").forEach(b=>b.classList.toggle("selected",b.dataset.kind===kind));$("dashTxDate").value=dashToday();$("dashModal").classList.remove("hidden")}
function dashCloseTx(){$("dashModal").classList.add("hidden")}
$("dashBusinessSelect").onchange=async()=>{dashBusiness=dashBusinesses.find(b=>b.id===$("dashBusinessSelect").value)||null;try{await dashLoadData()}catch(e){toast(e.message||"İşletme verileri yüklenemedi.")}};
$("dashRefresh").onclick=async()=>{const b=$("dashRefresh");b.disabled=true;try{await dashLoadData();toast("Finansal veriler güncellendi.")}catch(e){toast(e.message||"Yenileme başarısız.")}finally{b.disabled=false}};
$("dashAddBusiness").onclick=()=>{$("dashNoBusiness").classList.remove("hidden");$("dashContent").classList.add("hidden");$("dashBusinessName").focus()};
$("dashBusinessForm").onsubmit=async e=>{e.preventDefault();const name=$("dashBusinessName").value.trim();if(!name)return;const b=e.currentTarget.querySelector("button");b.disabled=true;try{const r=await db.from("businesses").insert({user_id:dashUser.id,name,currency:$("dashCurrency").value}).select().single();if(r.error)throw r.error;dashBusinesses.push(r.data);dashBusiness=r.data;$("dashBusinessName").value="";await dashLoadBusinesses();toast("İşletmen oluşturuldu.")}catch(err){toast(err.message||"İşletme oluşturulamadı.")}finally{b.disabled=false}};
document.querySelectorAll(".period-btn").forEach(b=>b.onclick=()=>{dashPeriod=b.dataset.period;document.querySelectorAll(".period-btn").forEach(x=>x.classList.toggle("active",x===b));dashRender()});
document.querySelectorAll(".bottom-tab").forEach(b=>b.onclick=()=>dashSetTab(b.dataset.tab));
document.querySelectorAll(".tx-filter").forEach(b=>b.onclick=()=>{dashFilter=b.dataset.filter;document.querySelectorAll(".tx-filter").forEach(x=>x.classList.toggle("active",x===b));dashRenderTransactions()});
$("dashIncomeAdd").onclick=$("dashNewTransaction").onclick=()=>dashOpenTx("income");$("dashExpenseAdd").onclick=()=>dashOpenTx("expense");$("dashSeeAll").onclick=()=>dashSetTab("transactions");$("dashProfile").onclick=()=>dashSetTab("settings");
document.querySelectorAll(".tx-kind-switch button").forEach(b=>b.onclick=()=>{dashKind=b.dataset.kind;document.querySelectorAll(".tx-kind-switch button").forEach(x=>x.classList.toggle("selected",x===b))});
$("dashModalClose").onclick=dashCloseTx;$("dashModal").onclick=e=>{if(e.target===$("dashModal"))dashCloseTx()};
$("dashTxForm").onsubmit=async e=>{e.preventDefault();if(!dashBusiness){toast("Önce işletme oluştur.");return}const name=$("dashTxName").value.trim(),amount=Number($("dashTxAmount").value),date=$("dashTxDate").value;if(!name||!Number.isFinite(amount)||amount<=0||!date){toast("İşlem bilgilerini kontrol et.");return}const b=$("dashTxSave");b.disabled=true;try{const r=await db.from("transactions").insert({business_id:dashBusiness.id,kind:dashKind,description:name,quantity:1,unit_price:amount,transaction_date:date,note:$("dashTxNote").value.trim()||null}).select().single();if(r.error)throw r.error;dashTransactions.unshift(r.data);dashTransactions.sort((a,b)=>(b.transaction_date||"").localeCompare(a.transaction_date||""));dashRender();dashCloseTx();dashSetTab("home");toast("İşlem kaydedildi.")}catch(err){toast(err.message||"İşlem kaydedilemedi.")}finally{b.disabled=false}};
$("dashSecurityInfo").onclick=()=>toast("Oturumun Supabase tarafından korunuyor. İki aşamalı doğrulama etkin.");

render();boot();