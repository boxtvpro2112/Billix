import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const $=id=>document.getElementById(id);
const retryConfig=document.getElementById("retryConfig");
if(retryConfig)retryConfig.addEventListener("click",()=>location.reload());

let db=null,user=null,business=null,businesses=[],items=[],tx=[],partnerInvites=[],scheduledTransactions=[],mode="login",submitAction=null,recoveryMode=false;
const currencyOptions=[["TRY","Türk lirası (TRY)"],["USD","ABD doları (USD)"],["EUR","Euro (EUR)"],["GBP","İngiliz sterlini (GBP)"],["CAD","Kanada doları (CAD)"],["AUD","Avustralya doları (AUD)"],["CHF","İsviçre frangı (CHF)"],["JPY","Japon yeni (JPY)"],["CNY","Çin yuanı (CNY)"],["INR","Hindistan rupisi (INR)"],["AED","BAE dirhemi (AED)"],["SAR","Suudi Arabistan riyali (SAR)"]];
const currencySymbol=code=>({TRY:"₺",USD:"$",EUR:"€",GBP:"£",CAD:"C$",AUD:"A$",CHF:"CHF",JPY:"¥",CNY:"¥",INR:"₹",AED:"د.إ",SAR:"﷼"})[code]||code;
const money=n=>{const code=currencyOptions.some(x=>x[0]===(business?.currency||"TRY"))?(business?.currency||"TRY"):"TRY";try{return new Intl.NumberFormat(uiLocale(),{style:"currency",currency:code,maximumFractionDigits:["JPY","CNY"].includes(code)?0:2}).format(Number(n)||0)}catch{return new Intl.NumberFormat("en-US",{style:"currency",currency:code}).format(Number(n)||0)}};
const TURNSTILE_SITE_KEY="0x4AAAAAAGrE9hTMZ1nYcbYo";
let turnstileWidgetId=null,turnstileToken="",turnstileReady=null;
function loadTurnstile(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(turnstileReady)return turnstileReady;
 turnstileReady=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async=true;script.defer=true;
  script.onload=()=>window.turnstile?resolve(window.turnstile):reject(new Error("Robot doğrulaması yüklenemedi."));
  script.onerror=()=>reject(new Error("Robot doğrulaması yüklenemedi. İnternet bağlantını kontrol et."));
  document.head.appendChild(script);
 });
 return turnstileReady;
}
async function initCaptcha(){
 try{
  const ts=await loadTurnstile();
  if(turnstileWidgetId!==null)return;
  turnstileWidgetId=ts.render("#turnstileWidget",{
   sitekey:TURNSTILE_SITE_KEY,theme:"dark",size:"flexible",
   callback:token=>{turnstileToken=token},
   "expired-callback":()=>{turnstileToken=""},
   "error-callback":()=>{turnstileToken="";say("Robot doğrulaması yüklenemedi. Sayfayı yenileyip tekrar dene.")}
  });
 }catch(e){console.error(e);say(e.message||"Robot doğrulaması yüklenemedi.")}
}
async function getCaptchaToken(){
 if(!turnstileToken)throw new Error("Lütfen önce robot doğrulamasını tamamla.");
 return turnstileToken;
}
function resetCaptcha(){
 turnstileToken="";
 if(turnstileWidgetId!==null&&window.turnstile)window.turnstile.reset(turnstileWidgetId);
}

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>new Date().toISOString().slice(0,10);
function say(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(say.timer);say.timer=setTimeout(()=>$("toast").classList.remove("show"),3000)}
function fail(e){let m=e?.message||"Bir hata oluştu.";if(/Invalid login credentials/i.test(m))m="E-posta veya şifre hatalı.";if(/Email not confirmed/i.test(m))m="Önce e-posta adresini doğrula.";say(m);console.error(e)}
function showBillixLoading(){const el=$("billixLoading");if(el)el.classList.remove("hide")}
function hideBillixLoading(){const el=$("billixLoading");if(el)el.classList.add("hide")}
async function connect(){
 $("setup").classList.add("hide");
 $("auth").classList.add("hide");
 try{
  const response=await fetch("/api/config",{method:"GET",cache:"no-store",headers:{"Accept":"application/json"}});
  const config=await response.json();
  if(!response.ok||!config.url||!config.anonKey)throw new Error(config.error||"Billix bağlantısı şu anda hazır değil. Lütfen daha sonra tekrar dene.");
  db=createClient(config.url,config.anonKey);
  // Bağlantı başarılıysa giriş ekranını tekrar görünür yap.
  $("setup").classList.add("hide");
  $("auth").classList.remove("hide");
  return true;
 }catch(e){
  $("setup").classList.remove("hide");
  $("setup").querySelector("h2").textContent="Billix şu anda kullanılamıyor";
  $("setup").querySelector("p").textContent="Teknik bir bağlantı sorunu oluştu. Lütfen birkaç dakika sonra tekrar dene.";
  console.error("Billix configuration:",e);
  return false;
 }
}
function showWelcome(){hideBillixLoading();$("app").classList.add("hide");$("auth").classList.add("hide");$("welcomeModal").classList.remove("hide")}
$("welcomeContinue").onclick=async()=>{const b=$("welcomeContinue");b.disabled=true;try{$("welcomeModal").classList.add("hide");await beginRecoveryEnrollment()}catch(e){$("welcomeModal").classList.remove("hide");fail(e)}finally{b.disabled=false}};
function passwordStrength(value){
 const p=String(value||"");
 if(!p)return {level:0,label:"Kötü",hint:"Daha güçlü bir şifre oluştur."};
 const lower=p.toLowerCase();
 const common=["123456","12345678","password","qwerty","asdfgh","iloveyou","admin","111111","000000","abc123","parola","sifre","şifre"];
 if(p.length<8||common.some(x=>lower===x)||/^(.)\1+$/.test(p)||/^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654)/.test(p))return {level:0,label:"Kötü",hint:"En az 8 karakter kullan; tahmin edilebilir dizilerden kaçın."};
 let score=0;
 if(p.length>=8)score++;
 if(p.length>=12)score++;
 if(p.length>=16)score++;
 const kinds=[/[a-z]/.test(p),/[A-Z]/.test(p),/[0-9]/.test(p),/[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
 score+=Math.max(0,kinds-1);
 if(/(.)\1{2,}/.test(p))score--;
 if(/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(p))score--;
 if(score<=1)return {level:0,label:"Kötü",hint:"Büyük-küçük harf, sayı ve sembol ekleyerek güçlendir."};
 if(score<=4)return {level:1,label:"Orta",hint:"Kabul edilebilir. Daha uzun ve çeşitli bir şifre daha güvenli olur."};
 return {level:2,label:"Yüksek",hint:"Güçlü görünüyor. Bu şifreyi başka yerde kullanma."};
}
function renderPasswordStrength(inputId,boxId,labelId,hintId){
 const input=$(inputId),box=$(boxId);if(!input||!box)return;
 const result=passwordStrength(input.value);
 box.classList.toggle("is-weak",result.level===0);box.classList.toggle("is-medium",result.level===1);box.classList.toggle("is-strong",result.level===2);
 $(labelId).textContent=result.label;$(hintId).textContent=result.hint;
 box.querySelectorAll(".strength-track span").forEach((bar,i)=>bar.classList.toggle("filled",i<=result.level&&!!input.value));
 return result;
}
$("password").addEventListener("input",()=>renderPasswordStrength("password","passwordStrength","passwordStrengthLabel","passwordStrengthHint"));
$("newPassword").addEventListener("input",()=>renderPasswordStrength("newPassword","newPasswordStrength","newPasswordStrengthLabel","newPasswordStrengthHint"));
function authMode(m){mode=m;resetCaptcha();let s=m==="signup";$("passwordStrength").classList.toggle("hide",!s);renderPasswordStrength("password","passwordStrength","passwordStrengthLabel","passwordStrengthHint");$("authTitle").textContent=s?"Hesabını oluştur":"Tekrar hoş geldin";$("authInfo").textContent=s?"İşletme finansını takip etmeye başla.":"İşletme paneline devam etmek için giriş yap.";$("nameWrap").classList.toggle("hide",!s);$("fullName").required=s;$("authSubmit").textContent=s?"Hesap oluştur →":"Giriş yap →";$("switchInfo").textContent=s?"Zaten hesabın var mı?":"Henüz hesabın yok mu?";$("switchAuth").textContent=s?"Giriş yap":"Hesap oluştur"}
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
 $("googleSignIn").classList.add("hide");
}
$("forgotPassword").onclick=async()=>{
 const email=$("email").value.trim();
 if(!email){say("Önce e-posta adresini yaz.");$("email").focus();return}
 const b=$("forgotPassword");b.disabled=true;
 try{
  const captchaToken=await getCaptchaToken();
  const r=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin,captchaToken});
  if(r.error)throw r.error;
  say("Şifre sıfırlama bağlantısı gönderildi. Gelen kutunu ve spam klasörünü kontrol et.");
 }catch(e){fail(e)}finally{b.disabled=false;resetCaptcha()}
};
$("resetForm").onsubmit=async e=>{
 e.preventDefault();
 const p=$("newPassword").value;
 const strength=renderPasswordStrength("newPassword","newPasswordStrength","newPasswordStrengthLabel","newPasswordStrengthHint");
 if(!strength||strength.level===0){say("Zayıf şifre kabul edilmiyor. En az orta güvenlikte bir şifre oluştur.");$("newPassword").focus();return}
 const b=$("resetForm").querySelector('button[type="submit"],button:not([type])');
 if(b)b.disabled=true;
 try{
  const r=await db.auth.updateUser({password:p});
  if(r.error)throw r.error;
  recoveryMode=false;
  await db.auth.signOut();
  $("resetForm").classList.add("hide");
  $("authForm").classList.remove("hide");
  $("googleSignIn").classList.remove("hide");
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

$("authForm").onsubmit=async e=>{
 e.preventDefault();
 showBillixLoading();
 if(mode==="signup"){const strength=renderPasswordStrength("password","passwordStrength","passwordStrengthLabel","passwordStrengthHint");if(!strength||strength.level===0){say("Zayıf şifre kabul edilmiyor. En az orta güvenlikte bir şifre oluştur.");$("password").focus();return}}
 $("authSubmit").disabled=true;
 try{
  const captchaToken=await getCaptchaToken();
  let r;
  if(mode==="signup")r=await db.auth.signUp({email:$("email").value.trim(),password:$("password").value,options:{data:{full_name:$("fullName").value.trim(),billix_welcome_pending:true},captchaToken}});
  else r=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value,options:{captchaToken}});
  if(r.error)throw r.error;
  if(mode==="signup"&&!r.data.session){say("Kayıt başarılı. E-postanı doğrula, ardından giriş yap.");return}
  user=r.data.user;if(user?.user_metadata?.billix_welcome_pending){showWelcome();return}if(!(await enforceMfa()))return;await trackLoginAlert();await loadBusinesses();
 }catch(e){fail(e)}finally{$("authSubmit").disabled=false;resetCaptcha();hideBillixLoading()}
};


$("googleSignIn").onclick=async()=>{
 const button=$("googleSignIn");
 if(!db){say("Billix bağlantısı hazır değil. Sayfayı yenileyip tekrar dene.");return}
 button.disabled=true;
 button.classList.add("is-loading");
 try{
  const result=await db.auth.signInWithOAuth({
   provider:"google",
   options:{redirectTo:window.location.origin}
  });
  if(result.error)throw result.error;
 }catch(error){
  fail(error);
  button.disabled=false;
  button.classList.remove("is-loading");
 }
};

$("linkedinSignIn").onclick=async()=>{
 const button=$("linkedinSignIn");
 if(!db){say("Billix bağlantısı hazır değil. Sayfayı yenileyip tekrar dene.");return}
 button.disabled=true;
 button.classList.add("is-loading");
 try{
  const result=await db.auth.signInWithOAuth({
   provider:"linkedin_oidc",
   options:{redirectTo:window.location.origin}
  });
  if(result.error)throw result.error;
 }catch(error){
  fail(error);
  button.disabled=false;
  button.classList.remove("is-loading");
 }
};


async function start(){
 showBillixLoading();
 initCaptcha();
 try{
  if(!(await connect()))return;
  // Supabase recovery links return to this page with type=recovery in the URL hash.
  if(new URLSearchParams(window.location.hash.slice(1)).get("type")==="recovery")showRecoveryScreen();
  // Subscribe before getSession so the PASSWORD_RECOVERY event cannot be missed.
  db.auth.onAuthStateChange((ev,session)=>{
   if(ev==="PASSWORD_RECOVERY"){hideBillixLoading();showRecoveryScreen()}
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
   if(user?.user_metadata?.billix_welcome_pending){showWelcome();return}
   if(!(await enforceMfa()))return;
   await trackLoginAlert();
   await loadBusinesses();
  }
 }catch(e){fail(e)}
 finally{hideBillixLoading()}
}

let mfaPendingFactor=null,mfaChallengeId=null;
let recoveryEnrollFactor=null,recoveryEnrollChallenge=null,recoveryCodesReady=false;
function closeRecoverySetup(){
 $("recoverySetupModal").classList.add("hide");
 $("recoverySetupForm").classList.remove("hide");
 $("recoverySetupResult").classList.add("hide");
 $("recoverySetupCopy").classList.add("hide");
 $("recoveryContinue").classList.add("hide");
 $("recoverySetupCode").value="";
 recoveryEnrollFactor=null;recoveryEnrollChallenge=null;recoveryCodesReady=false;
}
$("recoverySetupCopy").onclick=async()=>{
 try{await navigator.clipboard.writeText($("recoverySetupResult").textContent);say("Yeni kurtarma kodları kopyalandı.");}
 catch(e){say("Kopyalama desteklenmedi. Kodları seçip elle kopyalayabilirsin.");}
};
$("recoveryContinue").onclick=async()=>{
 if(!recoveryCodesReady)return;
 closeRecoverySetup();
 await trackLoginAlert();
 await loadBusinesses();
};
$("recoverySetupForm").onsubmit=async e=>{
 e.preventDefault();
 const code=$("recoverySetupCode").value.trim();
 if(!recoveryEnrollFactor||!recoveryEnrollChallenge){say("Yeni doğrulama kurulumu bulunamadı. Tekrar giriş yap.");return}
 if(!/^[0-9]{6}$/.test(code)){say("Authenticator uygulamasındaki 6 haneli kodu gir.");return}
 const b=$("recoverySetupForm").querySelector("button");b.disabled=true;
 try{
  const verified=await db.auth.mfa.verify({factorId:recoveryEnrollFactor,challengeId:recoveryEnrollChallenge,code});
  if(verified.error)throw verified.error;
  const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assurance.error)throw assurance.error;
  if(assurance.data?.currentLevel!=="aal2")throw new Error("Yeni Authenticator doğrulandı ancak güvenlik seviyesi yükselmedi. Tekrar giriş yapıp kontrol et.");
   const metadataUpdate=await db.auth.updateUser({data:{billix_welcome_pending:false}});if(metadataUpdate.error)throw metadataUpdate.error;
  const listed=await db.auth.mfa.listFactors();if(listed.error)throw listed.error;
  const others=(listed.data?.totp||[]).filter(f=>f.status==="verified"&&f.id!==recoveryEnrollFactor);
  for(const factor of others){
   const removed=await db.auth.mfa.unenroll({factorId:factor.id});
   if(removed.error)console.warn("Eski MFA faktörü kaldırılamadı:",removed.error);
  }
  const session=(await db.auth.getSession()).data?.session;
  const response=await fetch("/api/recovery-codes",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({action:"generate"})});
  const result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error||"Yeni kurtarma kodları üretilemedi. Hesabın yeni Authenticator ile korunuyor; kodları Hesap güvenliği bölümünden üretebilirsin.");
  $("recoverySetupForm").classList.add("hide");
  $("recoverySetupResult").textContent=result.codes.join("\n");
  $("recoverySetupResult").classList.remove("hide");
  $("recoverySetupCopy").classList.remove("hide");
  $("recoveryContinue").classList.remove("hide");
  recoveryCodesReady=true;
  say("Yeni Authenticator etkin. Eski doğrulama faktörleri kaldırıldı.");
 }catch(err){fail(err)}finally{b.disabled=false}
};
$("mfaClose").onclick=closeMfa;
$("mfaModal").onclick=e=>{if(e.target===$("mfaModal"))closeMfa()};
function closeMfa(){$("mfaModal").classList.add("hide");$("mfaSetup").classList.add("hide");$("mfaManage").classList.add("hide");mfaPendingFactor=null;mfaChallengeId=null;$("mfaCode").value=""}
async function openMfa(){
 if(!user?.id){say("Önce hesabına giriş yap.");return}
 $("mfaModal").classList.remove("hide");$("mfaStatus").textContent="İki aşamalı doğrulama durumu kontrol ediliyor…";
 $("mfaSetup").classList.add("hide");$("mfaManage").classList.add("hide");
 try{
  const r=await db.auth.mfa.listFactors();if(r.error)throw r.error;
  const verified=(r.data?.totp||[]).find(f=>f.status==="verified");
  const pending=(r.data?.all||[]).find(f=>f.factor_type==="totp"&&f.status==="unverified");
  if(verified){$("mfaStatus").textContent="Etkin: Authenticator doğrulaması açık.";$("mfaManage").classList.remove("hide");$("recoveryOutput").classList.add("hide");$("recoveryCopy").classList.add("hide");$("recoveryNotice").textContent="Kodları oluşturduğunda yalnızca bir kez görüntülenir. Güvenli bir yere kaydet.";return}
  $("mfaSetup").classList.remove("hide");
  if(pending){mfaPendingFactor=pending.id;$("mfaStatus").textContent="Kurulum beklemede. Authenticator uygulamasındaki kodu girerek tamamla."}
  else{
   $("mfaStatus").textContent="Henüz etkin değil. QR kodunu tara ve devam et.";
   const e=await db.auth.mfa.enroll({factorType:"totp",friendlyName:"Billix Authenticator"});if(e.error)throw e.error;
   mfaPendingFactor=e.data.id;$("mfaQr").src=e.data.totp.qr_code;$("mfaSecret").textContent=e.data.totp.secret;
  }
  const c=await db.auth.mfa.challenge({factorId:mfaPendingFactor});if(c.error)throw c.error;mfaChallengeId=c.data.id;
 }catch(e){$("mfaStatus").textContent="Kurulum yapılamadı: "+(e.message||"Bilinmeyen hata")+". Supabase Dashboard > Authentication > MFA bölümünde TOTP faktörünü etkinleştir.";console.error(e)}
}
$("mfaVerifyForm").onsubmit=async e=>{
 e.preventDefault();const code=$("mfaCode").value.trim();
 if(!mfaPendingFactor||!mfaChallengeId){say("Doğrulama oturumu bulunamadı. Pencereyi kapatıp tekrar aç.");return}
 const b=$("mfaVerifyForm").querySelector("button");b.disabled=true;
 try{const r=await db.auth.mfa.verify({factorId:mfaPendingFactor,challengeId:mfaChallengeId,code});if(r.error)throw r.error;say("İki aşamalı doğrulama etkinleştirildi.");await openMfa()}
 catch(e){fail(e)}finally{b.disabled=false}
};
$("recoveryGenerate").onclick=async()=>{
 if(!confirm("Yeni 10 kurtarma kodu oluşturulsun mu? Önceki tüm kodlar geçersiz olacak."))return;
 const b=$("recoveryGenerate");b.disabled=true;
 try{
  const session=(await db.auth.getSession()).data?.session;
  if(!session?.access_token)throw new Error("Oturum bulunamadı. Yeniden giriş yap.");
  const response=await fetch("/api/recovery-codes",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({action:"generate"})});
  const result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error||"Kurtarma kodları oluşturulamadı.");
  $("recoveryOutput").textContent=result.codes.join("\n");
  $("recoveryOutput").classList.remove("hide");$("recoveryCopy").classList.remove("hide");
  $("recoveryNotice").textContent="Bu 10 kod yalnızca şimdi gösteriliyor. Güvenli bir yere kaydet; tekrar görüntülenemez. Her kod tek kullanımlıktır.";
  say("10 yeni kurtarma kodu oluşturuldu.");
 }catch(e){fail(e)}finally{b.disabled=false}
};
$("recoveryCopy").onclick=async()=>{
 try{await navigator.clipboard.writeText($("recoveryOutput").textContent);say("Kurtarma kodları kopyalandı.");}
 catch(e){say("Kopyalama desteklenmedi. Kodları seçip elle kopyalayabilirsin.");}
};
$("mfaDisable").onclick=async()=>{
 if(!confirm("Authenticator doğrulamasını kapatmak istediğine emin misin?"))return;
 $("mfaDisable").disabled=true;
 try{
  const r=await db.auth.mfa.listFactors();if(r.error)throw r.error;
  const f=(r.data?.totp||[]).find(x=>x.status==="verified");if(!f)throw new Error("Etkin doğrulama faktörü bulunamadı.");
  const c=await db.auth.mfa.challenge({factorId:f.id});if(c.error)throw c.error;
  const code=prompt("Authenticator uygulamandaki güncel 6 haneli kodu gir:");
  if(!code||!/^[0-9]{6}$/.test(code))throw new Error("Geçerli 6 haneli kod girilmedi.");
  const v=await db.auth.mfa.verify({factorId:f.id,challengeId:c.data.id,code});if(v.error)throw v.error;
  const d=await db.auth.mfa.unenroll({factorId:f.id});if(d.error)throw d.error;
  say("İki aşamalı doğrulama kapatıldı.");await openMfa();
 }catch(e){fail(e)}finally{$("mfaDisable").disabled=false}
};


async function trackLoginAlert(){
 try{
  const sessionResult=await db.auth.getSession();
  const session=sessionResult.data?.session;
  if(!session?.access_token)return;
  let deviceId=localStorage.getItem("billix_device_id");
  if(!deviceId){
   deviceId=typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():("billix-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
   localStorage.setItem("billix_device_id",deviceId);
  }
  const response=await fetch("/api/security-login",{
   method:"POST",
   headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
   body:JSON.stringify({deviceId,deviceLabel:navigator.userAgent||"Bilinmeyen cihaz"})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){console.warn("Billix security alert:",result.error||response.status);return}
  if(result.suspicious){
   say(result.emailSent?(result.newDevice?"Yeni cihazdan giriş algılandı. E-posta uyarısı gönderildi.":"Yeni ağdan giriş algılandı. E-posta uyarısı gönderildi."):"Şüpheli giriş algılandı. E-posta uyarısı için sunucu ayarları eksik.");
  }
 }catch(e){console.warn("Giriş güvenlik bildirimi gönderilemedi:",e)}
}

async function beginRecoveryEnrollment(){
 // Reuse an unfinished setup instead of creating duplicate TOTP factors.
 const listed=await db.auth.mfa.listFactors();
 if(listed.error)throw listed.error;
 const pending=(listed.data?.totp||[]).find(f=>f.status==="unverified"&&f.friendly_name==="Billix Yeni Authenticator");
 let factorId=pending?.id,totpData=null;
 if(!pending){
  // Supabase requires friendly names to be unique for a user; suffix each new enrollment.
  const friendlyName="Billix Yeni Authenticator "+Date.now().toString(36);
  const enrollment=await db.auth.mfa.enroll({factorType:"totp",friendlyName});
  if(enrollment.error)throw enrollment.error;
  factorId=enrollment.data.id;
  totpData=enrollment.data.totp;
 }
 recoveryEnrollFactor=factorId;
 if(totpData){
  $("recoveryNewQr").src=totpData.qr_code;
  $("recoveryNewSecret").textContent=totpData.secret;
 }else{
  $("recoveryNewQr").removeAttribute("src");
  $("recoveryNewSecret").textContent="Önceki kurulum beklemede. Authenticator uygulamanızdaki mevcut Billix kaydını kullanın.";
 }
 const challenge=await db.auth.mfa.challenge({factorId:recoveryEnrollFactor});
 if(challenge.error)throw challenge.error;
 recoveryEnrollChallenge=challenge.data.id;
 $("recoverySetupModal").classList.remove("hide");
 $("recoverySetupForm").classList.remove("hide");
 $("recoverySetupResult").classList.add("hide");
 $("recoveryContinue").classList.add("hide");
 $("recoverySetupCode").value="";
 $("recoverySetupCode").focus();
}
async function enforceMfa(){
 const factors=await db.auth.mfa.listFactors();if(factors.error)throw factors.error;
 const factor=(factors.data?.totp||[]).filter(x=>x.status==="verified").sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))[0];
 if(!factor){await beginRecoveryEnrollment();return false}
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error)throw assurance.error;
 const state=assurance.data||{};
 if(state.currentLevel==="aal2")return true;
 const challenge=await db.auth.mfa.challenge({factorId:factor.id});if(challenge.error)throw challenge.error;
 const code=prompt("Billix iki aşamalı doğrulama: Authenticator kodunu veya kurtarma kodunu gir.");
 if(!code){await db.auth.signOut();throw new Error("İki aşamalı doğrulama tamamlanmadı. Yeniden giriş yapabilirsin.")}
 if(/^[0-9a-f]{8}(?:-[0-9a-f]{8}){3}$/i.test(code.trim())){
  const session=(await db.auth.getSession()).data?.session;
  if(!session?.access_token)throw new Error("Oturum bulunamadı. Yeniden giriş yap.");
  const response=await fetch("/api/recovery-codes",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({action:"verify",code:code.trim()})});
  const result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error||"Kurtarma doğrulaması başarısız.");
  if(!result.valid)throw new Error("Kurtarma kodu geçersiz, daha önce kullanılmış veya deneme sınırı aşılmış.");
  await beginRecoveryEnrollment();
  return false;
 }
 if(!/^[0-9]{6}$/.test(code.trim())){await db.auth.signOut();throw new Error("6 haneli Authenticator kodu veya geçerli kurtarma kodu gir.")}
 const verified=await db.auth.mfa.verify({factorId:factor.id,challengeId:challenge.data.id,code:code.trim()});if(verified.error)throw verified.error;
 return true;
}

async function loadBusinesses(){if(!user?.id){fail(new Error("Oturum bilgisi alınamadı. Lütfen tekrar giriş yap."));return}$("setup").classList.add("hide");$("auth").classList.add("hide");$("app").classList.remove("hide");$("userEmail").textContent=user.email||"";$("welcome").textContent="Merhaba, "+(user.user_metadata?.full_name||user.email.split("@")[0]);let r=await db.from("businesses").select("*").order("created_at");if(r.error){fail(r.error);return}businesses=r.data||[];await loadPartnerships();if(!businesses.length){business=null;paintBusinessSelect();paintMoneyRain();go("partners");return}const rememberedBusinessId=localStorage.getItem("billix_biz");const ownedBusinesses=businesses.filter(x=>x.user_id===user.id);business=ownedBusinesses.find(x=>x.id===rememberedBusinessId)||ownedBusinesses[0]||businesses.find(x=>x.id===rememberedBusinessId)||businesses[0];localStorage.setItem("billix_biz",business.id);paintBusinessSelect();paintMoneyRain();await loadData()}
function paintBusinessSelect(){$("businessSelect").innerHTML=businesses.map(b=>'<option value="'+b.id+'">'+esc(b.name)+(b.user_id===user?.id?"":" · Ortak")+"</option>").join("");if(business)$("businessSelect").value=business.id}
$("addBusiness").onclick=businessModal;
function currencyField(value){return {n:"currency",l:"Para birimi",opts:currencyOptions.map(([v,t])=>({v,t})),val:value||"TRY",full:true}}
function businessModal(){const initialCurrency=$("welcomeCurrency")?.value||"TRY";modal("İşletme oluştur","İŞLETME BİLGİLERİ",[{n:"name",l:"İşletme adı",p:"Örn. Foto Market",req:true,full:true},{n:"sector",l:"Sektör (isteğe bağlı)",p:"Örn. Perakende",full:true},currencyField(initialCurrency)],async v=>{if(!user?.id)throw new Error("Oturum bulunamadı. Lütfen çıkış yapıp tekrar giriş yap.");let r=await db.from("businesses").insert({user_id:user.id,name:v.name.trim(),sector:v.sector.trim()||null,currency:v.currency||"TRY"}).select().single();if(r.error)throw r.error;if(!r.data?.id)throw new Error("İşletme kaydı oluşturulamadı.");businesses.push(r.data);business=r.data;localStorage.setItem("billix_biz",business.id);paintBusinessSelect();paintMoneyRain();await loadData();say("İşletme oluşturuldu.")})}
function editBusinessCurrency(){if(!business?.id)return;if(business.user_id!==user?.id){say("Para birimini yalnızca şirket sahibi değiştirebilir.");return}const target=business;modal("İşletme para birimi","Para birimini değiştirmek geçmiş kayıtların sayısal tutarlarını dönüştürmez.",[currencyField(target.currency)],async v=>{const r=await db.from("businesses").update({currency:v.currency}).eq("id",target.id).select().single();if(r.error)throw r.error;business=r.data;businesses=businesses.map(x=>x.id===target.id?r.data:x);paintMoneyRain();render();say("İşletme para birimi güncellendi.")})}
$("editBusinessCurrency").onclick=editBusinessCurrency;
function modal(title,sub,fields,action){$("modalTitle").textContent=title;$("modalFields").innerHTML=fields.map(f=>{let cls=f.full?"full":"";let c=f.opts?'<select name="'+f.n+'">'+f.opts.map(o=>'<option value="'+o.v+'" '+(o.v===f.val?"selected":"")+'>'+esc(o.t)+'</option>').join("")+'</select>':'<input name="'+f.n+'" type="'+(f.type||"text")+'" value="'+esc(f.val??"")+'" placeholder="'+esc(f.p||"")+'" '+(f.req?"required":"")+' '+(f.min!==undefined?'min="'+f.min+'"':"")+' step="0.01">';return '<label class="'+cls+'">'+esc(f.l)+c+'</label>'}).join("");$("modal").classList.remove("hide");submitAction=action}
function closeModal(){$("modal").classList.add("hide");submitAction=null}
$("closeModal").onclick=$("cancelModal").onclick=closeModal;$("modal").onclick=e=>{if(e.target===$("modal"))closeModal()};
$("modalForm").onsubmit=async e=>{e.preventDefault();if(!submitAction)return;$("saveModal").disabled=true;try{let v=Object.fromEntries(new FormData(e.currentTarget));await submitAction(v);closeModal()}catch(e){fail(e)}finally{$("saveModal").disabled=false}};
function itemModal(old){const targetBusiness=business;if(!targetBusiness?.id){say("Önce bir işletme oluşturmalısın.");businessModal();return}let f=[{n:"name",l:"Kalem adı",val:old?.name,p:"Ürün A, kira, elektrik",req:true,full:true},{n:"kind",l:"Tür",opts:[{v:"income",t:"Gelir kalemi"},{v:"expense",t:"Gider kalemi"}],val:old?.kind||"expense"},{n:"unit_price",l:"Birim fiyatı",type:"number",val:old?.unit_price??"",req:true,min:0},{n:"unit",l:"Birim",val:old?.unit||"adet",p:"adet, saat, ay"},{n:"note",l:"Açıklama",val:old?.note||"",p:"İsteğe bağlı",full:true}];modal(old?"Kalemi düzenle":"Yeni kalem","ÜRÜN / HİZMET / GİDER",f,async v=>{if(!targetBusiness?.id)throw new Error("İşletme seçili değil. Önce bir işletme oluştur.");let p={business_id:targetBusiness.id,name:v.name.trim(),kind:v.kind,unit_price:Number(v.unit_price),unit:v.unit.trim()||"adet",note:v.note.trim()||null};let r=old?await db.from("items").update(p).eq("id",old.id).select().single():await db.from("items").insert(p).select().single();if(r.error)throw r.error;if(old)items=items.map(x=>x.id===old.id?r.data:x);else items.unshift(r.data);render();say("Kalem kaydedildi.")})}
$("itemAdd").onclick=$("addItem").onclick=()=>itemModal(null);
$("itemCards").onclick=async e=>{let b=e.target.closest("button[data-action]");if(!b)return;let i=items.find(x=>x.id===b.dataset.id);if(b.dataset.action==="edit")itemModal(i);if(b.dataset.action==="delete"&&confirm("Kalem silinsin mi? Geçmiş işlemler korunur.")){let r=await db.from("items").delete().eq("id",i.id);if(r.error)fail(r.error);else{items=items.filter(x=>x.id!==i.id);render()}}};
async function loadPartnerships(){const r=await db.from("business_partner_invites").select("*").order("created_at",{ascending:false});if(r.error){if(/does not exist|schema cache/i.test(r.error.message||"")){console.warn("Ortaklık SQL kurulumu henüz uygulanmamış:",r.error);partnerInvites=[];return}throw r.error}partnerInvites=r.data||[];if(!$("partners").classList.contains("hide"))renderPartnerships()}
function partnerInviteModal(){if(!business?.id){say("Önce bir işletme oluştur.");return}if(business.user_id!==user?.id){say("Ortaklık davetini yalnızca şirket sahibi gönderebilir.");return}const target=business;modal("İş ortaklığı daveti","Şirketine ortak etmek istediğin kişinin Billix hesabındaki e-posta adresini yaz.",[{n:"email",l:"Ortağın e-posta adresi",type:"email",p:"ornek@mail.com",req:true,full:true}],async v=>{const r=await db.rpc("billix_send_partner_invite",{p_business_id:target.id,p_email:v.email.trim()});if(r.error)throw r.error;await loadPartnerships();say("İş ortaklığı isteği gönderildi.")})}
async function respondPartnerInvite(id,accept){const r=await db.rpc("billix_respond_partner_invite",{p_invite_id:id,p_accept:accept});if(r.error)throw r.error;await loadPartnerships();if(accept){await loadBusinesses();const invite=partnerInvites.find(x=>x.id===id);if(invite){business=businesses.find(x=>x.id===invite.business_id)||business;if(business){localStorage.setItem("billix_biz",business.id);paintBusinessSelect();paintMoneyRain();await loadData()}}say("Ortaklık kabul edildi. Şirket finansallarına erişebilirsin.")}else say("İş ortaklığı isteği reddedildi.");renderPartnerships()}
async function revokePartnerInvite(id){if(!confirm("Bu kullanıcının şirket erişimini kaldırmak istediğine emin misin?"))return;const r=await db.rpc("billix_revoke_partner_invite",{p_invite_id:id});if(r.error)throw r.error;await loadPartnerships();await loadBusinesses();renderPartnerships();say("Ortaklık erişimi kaldırıldı.")}
function renderPartnerships(){const root=$("partnerContent");if(!root)return;const email=(user?.email||"").toLowerCase();const incoming=partnerInvites.filter(x=>x.status==="pending"&&x.invited_email.toLowerCase()===email);const current=business;const owned=current?.user_id===user?.id;const companyRows=partnerInvites.filter(x=>current&&x.business_id===current.id);let out='<div class="partner-section"><h3>Gelen ortaklık istekleri</h3>';out+=incoming.length?incoming.map(x=>'<article class="partner-card"><div><b>'+esc(x.business_name)+'</b><small>'+esc(x.invited_email)+' · '+new Date(x.created_at).toLocaleDateString(uiLocale())+'</small></div><div class="partner-actions"><button class="primary" data-partner-action="accept" data-id="'+x.id+'">Kabul et</button><button class="secondary" data-partner-action="decline" data-id="'+x.id+'">Reddet</button></div></article>').join(""):'<p class="partner-empty">Bekleyen ortaklık isteğin yok.</p>';out+='</div>';out+='<div class="partner-section"><div class="partner-heading"><div><h3>Seçili şirketin ortakları</h3><p>'+esc(current?.name||"Henüz şirket seçilmedi")+'</p></div>'+(owned?'<button id="partnerInviteButton" class="primary" type="button">＋ Ortak davet et</button>':"")+'</div>';out+=companyRows.length?companyRows.map(x=>'<article class="partner-card"><div><b>'+esc(x.invited_email)+'</b><small>'+({pending:"İstek gönderildi",accepted:"Aktif ortak",declined:"Reddedildi",revoked:"Erişim kaldırıldı"}[x.status]||x.status)+'</small></div><div class="partner-actions">'+(owned&&["pending","accepted"].includes(x.status)?'<button class="secondary" data-partner-action="revoke" data-id="'+x.id+'">'+(x.status==="accepted"?"Erişimi kaldır":"Daveti iptal et")+'</button>':"")+'</div></article>').join(""):'<p class="partner-empty">Bu şirket için henüz ortaklık kaydı yok.</p>';out+='</div><div class="partner-security-note">Ortaklar kabul ettikleri şirketin gelirlerini, giderlerini, ürün ve kalemlerini ve raporlarını görüntüleyebilir, düzenleyebilir ve silebilir. Şirket sahibi ve ortak davetlerini yönetme yetkisi yalnızca şirket sahibindedir. Tüm finansal erişimler iki aşamalı doğrulamaya tabidir.</div>';root.innerHTML=out;const invite=$("partnerInviteButton");if(invite)invite.onclick=partnerInviteModal}
$("partnerContent").addEventListener("click",async e=>{const b=e.target.closest("button[data-partner-action]");if(!b)return;b.disabled=true;try{if(b.dataset.partnerAction==="accept")await respondPartnerInvite(b.dataset.id,true);else if(b.dataset.partnerAction==="decline")await respondPartnerInvite(b.dataset.id,false);else if(b.dataset.partnerAction==="revoke")await revokePartnerInvite(b.dataset.id)}catch(err){fail(err)}finally{b.disabled=false}});
$("businessSelect").onchange=async()=>{business=businesses.find(b=>b.id===$("businessSelect").value);if(business){localStorage.setItem("billix_biz",business.id);paintMoneyRain();await loadData();if(!$("partners").classList.contains("hide"))renderPartnerships()}};
async function loadData(){if(!business)return;let a=await db.from("items").select("*").eq("business_id",business.id).order("created_at",{ascending:false});let b=await db.from("transactions").select("*").eq("business_id",business.id).order("transaction_date",{ascending:false}).order("created_at",{ascending:false});let c=await db.from("scheduled_transactions").select("*").eq("business_id",business.id).order("scheduled_at",{ascending:true});if(a.error||b.error||c.error){fail(a.error||b.error||c.error);return}items=a.data||[];tx=b.data||[];scheduledTransactions=c.data||[];render()}
function localDateTimeInputValue(date=new Date()){const d=new Date(date.getTime()-date.getTimezoneOffset()*60000);return d.toISOString().slice(0,16)}
function automationModal(){const targetBusiness=business;if(!targetBusiness?.id){say("Önce bir işletme oluştur veya seç.");businessModal();return}const min=localDateTimeInputValue(new Date(Date.now()+60000));const fields=[{n:"kind",l:"İşlem türü",opts:[{v:"income",t:"Gelir"},{v:"expense",t:"Gider"}],val:"income"},{n:"amount",l:"Tutar",type:"number",val:"",req:true,min:0.01},{n:"description",l:"İşlem adı",val:"",p:"Örn. Müşteri ödemesi",req:true,full:true},{n:"scheduled_at",l:"Çalışma tarihi ve saati",type:"datetime-local",val:min,req:true,min,full:true},{n:"note",l:"Açıklama",val:"",p:"İsteğe bağlı",full:true}];modal("Yeni otomasyon","Belirlediğin tarih ve saatte işlem otomatik kaydedilir.",fields,async v=>{if(!targetBusiness?.id)throw new Error("İşletme seçili değil.");const amount=Number(v.amount);const when=new Date(v.scheduled_at);if(!Number.isFinite(amount)||amount<=0)throw new Error("Geçerli bir tutar gir.");if(Number.isNaN(when.getTime())||when.getTime()<=Date.now())throw new Error("Lütfen gelecekte bir tarih ve saat seç.");const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||"Europe/Istanbul";const r=await db.from("scheduled_transactions").insert({business_id:targetBusiness.id,kind:v.kind,description:v.description.trim(),amount,scheduled_at:when.toISOString(),timezone_name:timezone,note:v.note.trim()||null}).select().single();if(r.error)throw r.error;scheduledTransactions.unshift(r.data);renderAutomations();say("Planlı işlem kaydedildi.")})}
function renderAutomations(){const root=$("automationList");if(!root)return;const statusText={pending:"Bekliyor",completed:"Tamamlandı",cancelled:"İptal edildi"};root.innerHTML=scheduledTransactions.length?scheduledTransactions.map(a=>{const status=a.status||"pending";const date=new Date(a.scheduled_at);const dateText=Number.isNaN(date.getTime())?a.scheduled_at:date.toLocaleString(uiLocale(),{dateStyle:"medium",timeStyle:"short"});return '<article class="automation-card"><div class="automation-main"><div class="automation-title"><b>'+esc(a.description)+'</b><span class="automation-status '+status+'">'+(statusText[status]||status)+'</span></div><p>'+dateText+' · '+(a.kind==="income"?"Gelir":"Gider")+'</p>'+(a.note?'<small>'+esc(a.note)+'</small>':"")+'</div><strong class="'+(a.kind==="income"?"income":"expense")+'">'+(a.kind==="income"?"+":"−")+money(a.amount)+'</strong><div class="automation-actions">'+(status==="pending"?'<button class="delete" data-automation-action="cancel" data-id="'+a.id+'">İptal et</button>':status==="cancelled"?'<button class="delete" data-automation-action="delete" data-id="'+a.id+'">Sil</button>':'<span>İşlem kaydedildi</span>')+'</div></article>'}).join(""):'<div class="empty">Henüz planlı işlem yok.</div>'}
$("automationAdd").onclick=automationModal;
$("automationList").onclick=async e=>{const b=e.target.closest("button[data-automation-action]");if(!b)return;const a=scheduledTransactions.find(x=>x.id===b.dataset.id);if(!a)return;if(b.dataset.automationAction==="cancel"){if(!confirm("Bu otomasyon iptal edilsin mi?"))return;const r=await db.from("scheduled_transactions").update({status:"cancelled"}).eq("id",a.id).eq("status","pending");if(r.error){fail(r.error);return}}else{if(!confirm("Bu otomasyon silinsin mi?"))return;const r=await db.from("scheduled_transactions").delete().eq("id",a.id).eq("status","cancelled");if(r.error){fail(r.error);return}}await loadData();say(b.dataset.automationAction==="cancel"?"İşlem otomasyonu iptal edildi.":"Otomasyon silindi.")};
function txModal(kind,old){const targetBusiness=business;if(!targetBusiness?.id){say("Önce bir işletme oluştur veya seç.");businessModal();return}let f=[{n:"kind",l:"İşlem türü",opts:[{v:"income",t:"Gelir"},{v:"expense",t:"Gider"}],val:old?.kind||kind||"income"},{n:"item_id",l:"Tanımlı kalem",opts:[{v:"",t:"Manuel işlem"},...items.map(i=>({v:i.id,t:i.name+" — "+money(i.unit_price)}))],val:old?.item_id||""},{n:"description",l:"İşlem adı",val:old?.description||"",p:"Örn. Ürün A satışı",req:true,full:true},{n:"quantity",l:"Miktar",type:"number",val:old?.quantity||1,req:true,min:.001},{n:"unit_price",l:"Birim fiyatı",type:"number",val:old?.unit_price??"",req:true,min:0},{n:"transaction_date",l:"Tarih",type:"date",val:old?.transaction_date||today(),req:true},{n:"note",l:"Açıklama",val:old?.note||"",p:"İsteğe bağlı",full:true}];modal(old?"İşlemi düzenle":"Yeni işlem","GELİR / GİDER KAYDI",f,async v=>{if(!targetBusiness?.id)throw new Error("İşletme seçili değil. Önce bir işletme oluştur.");let p={business_id:targetBusiness.id,item_id:v.item_id||null,kind:v.kind,description:v.description.trim(),quantity:Number(v.quantity),unit_price:Number(v.unit_price),transaction_date:v.transaction_date,note:v.note.trim()||null};let r=old?await db.from("transactions").update(p).eq("id",old.id).select().single():await db.from("transactions").insert(p).select().single();if(r.error)throw r.error;if(old)tx=tx.map(x=>x.id===old.id?r.data:x);else tx.unshift(r.data);render();say("İşlem kaydedildi.")})}
$("newTx").onclick=$("txAdd").onclick=$("addIncome").onclick=()=>txModal("income");$("addExpense").onclick=()=>txModal("expense");
$("txRows").onclick=async e=>{let b=e.target.closest("button[data-action]");if(!b)return;let t=tx.find(x=>x.id===b.dataset.id);if(b.dataset.action==="edit")txModal(t.kind,t);if(b.dataset.action==="delete"&&confirm("Bu işlem silinsin mi?")){let r=await db.from("transactions").delete().eq("id",t.id);if(r.error)fail(r.error);else{tx=tx.filter(x=>x.id!==t.id);render()}}};
function filtered(p){let d=new Date(),s=tx;if(p==="today")s=s.filter(t=>t.transaction_date===today());if(p==="month")s=s.filter(t=>t.transaction_date.slice(0,7)===today().slice(0,7));if(p==="year")s=s.filter(t=>t.transaction_date.slice(0,4)===today().slice(0,4));return s}
function sums(a){return a.reduce((o,t)=>{o[t.kind]+=Number(t.total_amount)||Number(t.quantity)*Number(t.unit_price);return o},{income:0,expense:0})}
function paintMoneyRain(){const selected=currencySymbol(business?.currency||"TRY");document.querySelectorAll(".money-rain").forEach(rain=>{[...rain.children].forEach(node=>{node.textContent=selected})})}
function render(){renderOverview();renderTx();renderItems();renderReports();renderAutomations()}
function renderOverview(){let a=filtered($("period").value),s=sums(a),p=s.income-s.expense;$("income").textContent=money(s.income);$("expense").textContent=money(s.expense);$("profit").textContent=money(p);$("profit").style.color=p<0?"var(--red)":"var(--green)";$("count").textContent=a.length;let recent=[...tx].slice(0,5);$("recent").innerHTML=recent.length?recent.map(t=>'<div class="recent-row"><i class="'+(t.kind==="expense"?"exp":"")+'">'+(t.kind==="income"?"↗":"↘")+'</i><div><b>'+esc(t.description)+'</b><small>'+t.transaction_date+' · '+t.quantity+' × '+money(t.unit_price)+'</small></div><strong style="color:'+(t.kind==="income"?"var(--green)":"var(--red)")+'">'+(t.kind==="income"?"+":"−")+money(t.total_amount)+'</strong></div>').join(""):'<div class="empty">Henüz işlem yok.</div>';draw($("chart"),monthly(6))}
function renderTx(){let q=$("searchTx").value.toLocaleLowerCase("tr-TR"),k=$("typeFilter").value,a=tx.filter(t=>(k==="all"||t.kind===k)&&(t.description+" "+(t.note||"")).toLocaleLowerCase("tr-TR").includes(q));$("txRows").innerHTML=a.map(t=>'<tr><td><b>'+esc(t.description)+'</b></td><td>'+ (t.kind==="income"?"Gelir":"Gider")+'</td><td>'+t.quantity+'</td><td>'+money(t.unit_price)+'</td><td><b>'+money(t.total_amount)+'</b></td><td>'+t.transaction_date+'</td><td><button data-action="edit" data-id="'+t.id+'">Düzenle</button><button class="delete" data-action="delete" data-id="'+t.id+'">Sil</button></td></tr>').join("");$("txEmpty").classList.toggle("hide",a.length>0)}
$("searchTx").oninput=$("typeFilter").onchange=renderTx;
function renderItems(){$("itemCards").innerHTML=items.map(i=>'<article class="item-card"><span class="pill">'+(i.kind==="income"?"Gelir kalemi":"Gider kalemi")+'</span><h3>'+esc(i.name)+'</h3><p>'+esc(i.note||i.unit)+'</p><strong>'+money(i.unit_price)+' / '+esc(i.unit)+'</strong><button data-action="edit" data-id="'+i.id+'">Düzenle</button><button class="delete" data-action="delete" data-id="'+i.id+'">Sil</button></article>').join("");$("itemEmpty").classList.toggle("hide",items.length>0)}
function uiLocale(){return ({tr:"tr-TR",en:"en-US",de:"de-DE",fr:"fr-FR",es:"es-ES",ar:"ar-SA",ru:"ru-RU",zh:"zh-CN",ja:"ja-JP",pt:"pt-PT",it:"it-IT",hi:"hi-IN"})[window.BillixI18n?.getLanguage?.()||"tr"]||"tr-TR"}
function monthly(n){let a=[],now=new Date();for(let j=n-1;j>=0;j--){let d=new Date(now.getFullYear(),now.getMonth()-j,1),key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),s=sums(tx.filter(t=>t.transaction_date.startsWith(key)));a.push({label:d.toLocaleDateString(uiLocale(),{month:"short"}),income:s.income,expense:s.expense})}return a}
function setupCanvas(c,height){if(!c)return null;let w=Math.max(240,c.clientWidth||500),dpr=window.devicePixelRatio||1;c.width=w*dpr;c.height=height*dpr;let x=c.getContext("2d");x.setTransform(dpr,0,0,dpr,0,0);return {x,w,h:height}}
function draw(c,a){let z=setupCanvas(c,230);if(!z)return;let {x,w}=z,max=Math.max(1,...a.flatMap(v=>[v.income,v.expense]))*1.2,step=(w-30)/Math.max(1,a.length);x.clearRect(0,0,w,230);x.font="10px DM Sans";x.textAlign="center";a.forEach((v,i)=>{let mid=15+step*i+step/2,bw=Math.min(18,step*.25),hi=v.income/max*175,he=v.expense/max*175;x.fillStyle="#f5c542";x.fillRect(mid-bw-2,190-hi,bw,hi);x.fillStyle="#ff7187";x.fillRect(mid+2,190-he,bw,he);x.fillStyle="#93899f";x.fillText(v.label,mid,215)})}
function dateKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function trendBuckets(kind){
 let out=[],now=new Date(),count=kind==="daily"?30:kind==="monthly"?12:5;
 for(let i=count-1;i>=0;i--){
  let start,label,key;
  if(kind==="daily"){start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);key=dateKey(start);label=start.toLocaleDateString(uiLocale(),{day:"2-digit",month:"short"})}
  else if(kind==="monthly"){start=new Date(now.getFullYear(),now.getMonth()-i,1);key=start.getFullYear()+"-"+String(start.getMonth()+1).padStart(2,"0");label=start.toLocaleDateString(uiLocale(),{month:"short"})}
  else{start=new Date(now.getFullYear()-i,0,1);key=String(start.getFullYear());label=key}
  let group=tx.filter(t=>kind==="daily"?t.transaction_date===key:kind==="monthly"?t.transaction_date.slice(0,7)===key:t.transaction_date.slice(0,4)===key);
  let totals=sums(group);out.push({label,key,value:totals.income-totals.expense,income:totals.income,expense:totals.expense});
 }
 return out;
}
function drawProfitLine(){
 let a=trendBuckets($("trendPeriod").value),z=setupCanvas($("profitLine"),290);if(!z)return;
 let {x,w}=z,h=290,left=48,right=14,top=18,bottom=42,plotW=w-left-right,plotH=h-top-bottom;
 x.clearRect(0,0,w,h);
 let max=Math.max(1,...a.map(v=>Math.abs(v.value)))*1.18;
 const y=v=>top+(max-v)/(max*2)*plotH;
 x.font="10px DM Sans";x.textAlign="right";x.fillStyle="#93899f";
 for(let i=-2;i<=2;i++){let val=max*i/2,yy=y(val);x.strokeStyle=i===0?"#8b8060":"#292929";x.lineWidth=i===0?1.4:1;x.beginPath();x.moveTo(left,yy);x.lineTo(w-right,yy);x.stroke();x.fillText(money(val).replace(",00 ₺",""),left-7,yy+3)}
 x.beginPath();a.forEach((v,i)=>{let xx=left+(a.length===1?plotW/2:i/(a.length-1)*plotW),yy=y(v.value);if(i===0)x.moveTo(xx,yy);else x.lineTo(xx,yy)});x.strokeStyle="#f5c542";x.lineWidth=2.5;x.lineJoin="round";x.lineCap="round";x.stroke();
 a.forEach((v,i)=>{let xx=left+(a.length===1?plotW/2:i/(a.length-1)*plotW),yy=y(v.value);x.beginPath();x.arc(xx,yy,3.5,0,Math.PI*2);x.fillStyle=v.value>=0?"#f5c542":"#ff7187";x.fill()});
 x.fillStyle="#93899f";x.textAlign="center";let stride=a.length>20?5:a.length>12?3:1;a.forEach((v,i)=>{if(i%stride===0||i===a.length-1){let xx=left+(a.length===1?plotW/2:i/(a.length-1)*plotW);x.fillText(v.label,xx,h-17)}});
}
function drawProfitPie(income,expense){
 let z=setupCanvas($("profitPie"),240);if(!z)return;let {x,w}=z,h=240,cx=w/2,cy=116,r=Math.min(82,w*.27),inner=r*.62,profit=income-expense;
 x.clearRect(0,0,w,h);
 let parts=income>0&&profit>=0?[{v:expense,c:"#ff7187",name:"Gider"},{v:profit,c:"#f5c542",name:"Net kâr"}]:[{v:income,c:"#f5c542",name:"Gelir"},{v:expense,c:"#ff7187",name:"Gider"}];
 let total=parts.reduce((n,p)=>n+p.v,0);
 if(total<=0){x.beginPath();x.arc(cx,cy,r,0,Math.PI*2);x.strokeStyle="#343434";x.lineWidth=r-inner;x.stroke();x.fillStyle="#a59bad";x.font="12px DM Sans";x.textAlign="center";x.fillText("Veri yok",cx,cy+4);$("pieLegend").innerHTML="";$("pieNote").textContent="Grafiği oluşturmak için gelir veya gider kaydı ekle.";return}
 let angle=-Math.PI/2;
 parts.forEach(p=>{if(p.v<=0)return;let next=angle+p.v/total*Math.PI*2;x.beginPath();x.arc(cx,cy,r,angle,next);x.arc(cx,cy,inner,next,angle,true);x.closePath();x.fillStyle=p.c;x.fill();angle=next});
 x.fillStyle="#f4f0e8";x.textAlign="center";x.font="700 12px Manrope";x.fillText(window.BillixI18n?.translate(profit>=0?"NET KÂR":"NET ZARAR")||(profit>=0?"NET KÂR":"NET ZARAR"),cx,cy-5);x.font="800 14px Manrope";x.fillText(money(Math.abs(profit)),cx,cy+17);
 $("pieLegend").innerHTML=parts.filter(p=>p.v>0).map(p=>'<span><i class="pie-dot" style="background:'+p.c+'"></i>'+p.name+' · '+(p.v/total*100).toFixed(1).replace(".",",")+'%</span>').join("");
 $("pieNote").textContent=profit>=0?"Gelirin ne kadarının giderlere gittiği ve ne kadarının kâr olarak kaldığı gösterilir.":"Giderler gelirleri aştığı için dönem zararla kapandı.";
}
function renderReports(){
 let a=filtered($("reportPeriod").value),s=sums(a),profit=s.income-s.expense;
 $("rIncome").textContent=money(s.income);$("rExpense").textContent=money(s.expense);$("rProfit").textContent=money(profit);$("rProfit").style.color=profit<0?"var(--red)":"var(--green)";
 drawProfitPie(s.income,s.expense);drawProfitLine();
 for(let pair of [["topExpense","expense"],["topIncome","income"]]){
  let m={};a.filter(t=>t.kind===pair[1]).forEach(t=>m[t.description]=(m[t.description]||0)+(Number(t.total_amount)||Number(t.quantity)*Number(t.unit_price)));
  let rows=Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,6);
  $(pair[0]).innerHTML=rows.map(r=>'<p class="rank">'+esc(r[0])+' <b>'+money(r[1])+'</b></p>').join("")||'<div class="empty">Bu dönemde kayıt yok.</div>';
 }
}
$("period").onchange=renderOverview;$("reportPeriod").onchange=renderReports;$("trendPeriod").onchange=drawProfitLine;
function setSidebar(open){$("sidebar").classList.toggle("open",open);$("sidebarBackdrop").classList.toggle("show",open);$("menu").setAttribute("aria-expanded",String(open));}
function renderAccountSettings(){
 if(!user)return;
 $("profileName").value=user.user_metadata?.full_name||"";
 $("currentEmail").value=user.email||"";
 $("newEmail").value="";
 $("deleteAccountEmail").value="";
 $("deleteAccountPhrase").value="";
 $("settingsNewPassword").value="";
 $("settingsPasswordConfirm").value="";
 const result=passwordStrength("");
 $("settingsPasswordStrength").classList.remove("is-medium","is-strong");
 $("settingsPasswordStrength").classList.add("is-weak");
 $("settingsPasswordStrengthLabel").textContent=result.label;
 $("settingsPasswordStrengthHint").textContent=result.hint;
 $("settingsPasswordStrength").querySelectorAll(".strength-track span").forEach(x=>x.classList.remove("filled"));
}
$("profileForm").onsubmit=async e=>{
 e.preventDefault();const name=$("profileName").value.trim();if(name.length<2||name.length>80){say("Ad en az 2, en fazla 80 karakter olmalı.");return}
 const b=e.currentTarget.querySelector("button");b.disabled=true;
 try{const r=await db.auth.updateUser({data:{...(user.user_metadata||{}),full_name:name}});if(r.error)throw r.error;user=r.data.user||user;$("welcome").textContent="Merhaba, "+name;say("Hesap adın güncellendi.");}
 catch(err){fail(err)}finally{b.disabled=false}
};
$("emailChangeForm").onsubmit=async e=>{
 e.preventDefault();const email=$("newEmail").value.trim().toLowerCase();if(!email||email===(user?.email||"").toLowerCase()){say("Farklı bir e-posta adresi gir.");return}
 const b=e.currentTarget.querySelector("button");b.disabled=true;
 try{const r=await db.auth.updateUser({email});if(r.error)throw r.error;say("E-posta değişikliği için doğrulama bağlantısı gönderildi. Gelen kutunu kontrol et.");$("newEmail").value="";}
 catch(err){fail(err)}finally{b.disabled=false}
};
$("settingsNewPassword").addEventListener("input",()=>{
 const value=$("settingsNewPassword").value,result=passwordStrength(value),box=$("settingsPasswordStrength");
 box.classList.toggle("is-weak",result.level===0);box.classList.toggle("is-medium",result.level===1);box.classList.toggle("is-strong",result.level===2);
 $("settingsPasswordStrengthLabel").textContent=result.label;$("settingsPasswordStrengthHint").textContent=result.hint;
 box.querySelectorAll(".strength-track span").forEach((bar,i)=>bar.classList.toggle("filled",i<=result.level&&!!value));
});
$("settingsPasswordForm").onsubmit=async e=>{
 e.preventDefault();const password=$("settingsNewPassword").value,confirmPassword=$("settingsPasswordConfirm").value,result=passwordStrength(password);
 if(result.level===0){say("Zayıf şifre kabul edilmiyor. En az orta güvenlikte bir şifre oluştur.");return}
 if(password!==confirmPassword){say("Şifreler birbiriyle eşleşmiyor.");$("settingsPasswordConfirm").focus();return}
 const b=e.currentTarget.querySelector("button");b.disabled=true;
 try{const r=await db.auth.updateUser({password});if(r.error)throw r.error;$("settingsNewPassword").value="";$("settingsPasswordConfirm").value="";say("Şifren güncellendi.");}
 catch(err){fail(err)}finally{b.disabled=false}
};
$("deleteAccountForm").onsubmit=async e=>{
 e.preventDefault();
 const email=$("deleteAccountEmail").value.trim().toLowerCase(),phrase=$("deleteAccountPhrase").value.trim();
 if(email!==(user?.email||"").toLowerCase()){say("Girdiğin e-posta adresi hesabınla eşleşmiyor.");return}
 if(phrase!=="BILLIX-DELETE"){say("Onay metnini tam olarak BILLIX-DELETE şeklinde yaz.");return}
 if(!confirm("Hesabın, işletmelerin ve finans kayıtların kalıcı olarak silinecek. Bu işlem geri alınamaz. Devam edilsin mi?"))return;
 const b=e.currentTarget.querySelector("button");b.disabled=true;
 try{
  const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error)throw assurance.error;
  if(assurance.data?.currentLevel!=="aal2")throw new Error("Hesap silme için Authenticator doğrulamasını yeniden tamamlayarak giriş yap.");
  const session=(await db.auth.getSession()).data?.session;if(!session?.access_token)throw new Error("Oturum bulunamadı. Yeniden giriş yap.");
  const response=await fetch("/api/delete-account",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({email,confirmation:phrase})});
  const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||"Hesap silinemedi.");
  user=null;business=null;businesses=[];items=[];tx=[];partnerInvites=[];scheduledTransactions=[];
  localStorage.removeItem("billix_biz");localStorage.removeItem("billix_device_id");
  try{await db.auth.signOut({scope:"local"})}catch{}
  $("app").classList.add("hide");$("auth").classList.remove("hide");authMode("login");say("Hesabın ve bağlı verilerin silindi.");
 }catch(err){fail(err)}finally{b.disabled=false}
};
function go(v){document.querySelectorAll(".view").forEach(x=>x.classList.add("hide"));$(v).classList.remove("hide");document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===v));$("pageTitle").textContent=({overview:"Genel bakış",transactions:"İşlemler",items:"Ürün ve kalemler",reports:"Raporlar",community:"Topluluk",partners:"İş ortakları",automations:"İşlem otomasyonu",accountSettings:"Ayarlar"})[v];setSidebar(false);if(v==="reports")renderReports();if(v==="community")loadCommunity();if(v==="partners"){loadPartnerships().then(renderPartnerships).catch(fail)}if(v==="automations")loadData().catch(fail);if(v==="accountSettings")renderAccountSettings()}
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>go(b.dataset.view));$("menu").onclick=()=>setSidebar(!$("sidebar").classList.contains("open"));$("sidebarClose").onclick=()=>setSidebar(false);$("sidebarBackdrop").onclick=()=>setSidebar(false);$("securitySettings").onclick=openMfa;$("settings").onclick=()=>say("Billix bağlantısı merkezi olarak yönetilir.");
async function logout(){try{const r=await db.auth.signOut();if(r.error)throw r.error;user=null;business=null;businesses=[];items=[];tx=[];partnerInvites=[];$("app").classList.add("hide");$("auth").classList.remove("hide");resetCaptcha();say("Güvenli çıkış yapıldı.")}catch(e){fail(e)}}$("logout").onclick=logout;$("headerLogout").onclick=logout;window.onresize=()=>{if(!$("overview").classList.contains("hide"))draw($("chart"),monthly(6));if(!$("reports").classList.contains("hide")){let rs=sums(filtered($("reportPeriod").value));drawProfitPie(rs.income,rs.expense);drawProfitLine()}};

const communities={
 girisimcilik:{name:"girisimcilik",description:"Türkiye'den girişimcilik deneyimleri, iş kurma ve büyütme üzerine paylaşımlar.",url:"https://www.reddit.com/r/girisimcilik/"},
 Entrepreneur:{name:"Entrepreneur",description:"İş kurma, girişimcilik, büyüme stratejileri ve kurucu deneyimleri.",url:"https://www.reddit.com/r/Entrepreneur/"},
 smallbusiness:{name:"smallbusiness",description:"Küçük işletme yönetimi, müşteri bulma, operasyon ve finans üzerine tartışmalar.",url:"https://www.reddit.com/r/smallbusiness/"}
};
function loadCommunity(){
 let key=$("communitySelect").value,c=communities[key];if(!c)return;
 $("communityName").textContent="r/"+c.name;
 $("communityDescription").textContent=c.description;
 $("communityOpen").href=c.url;
 $("communityFeed").innerHTML='<div class="community-empty"><span>◎</span><h3>r/'+esc(c.name)+' topluluğu</h3><p>'+esc(c.description)+'</p><p>Reddit, Billix için API erişimini henüz sağlamadığı için gönderileri burada otomatik listeleyemiyoruz. Topluluğun güncel gönderilerini güvenli şekilde Reddit üzerinde görüntüleyebilirsin.</p><a class="community-fallback" href="'+c.url+'" target="_blank" rel="noopener noreferrer">Gönderileri Reddit’te görüntüle ↗</a></div>';
}
function updateCommunity(){loadCommunity()}
$("communitySelect").onchange=updateCommunity;
updateCommunity();


const themeStorageKey="billix_theme";
const themeOrder=["default","christmas","night"];
const themeLabels={
 tr:["☀ Normal tema","❄ Christmas teması","❄ Gece kışı teması"],
 en:["☀ Default theme","❄ Christmas theme","❄ Winter night theme"],
 de:["☀ Standarddesign","❄ Weihnachtsthema","❄ Winternacht"],
 fr:["☀ Thème normal","❄ Thème de Noël","❄ Nuit d’hiver"],
 es:["☀ Tema normal","❄ Tema navideño","❄ Noche de invierno"],
 ar:["☀ السمة العادية","❄ سمة عيد الميلاد","❄ ليلة شتوية"],
 ru:["☀ Обычная тема","❄ Рождественская тема","❄ Зимняя ночь"],
 zh:["☀ 默认主题","❄ 圣诞主题","❄ 冬夜主题"],
 ja:["☀ 通常テーマ","❄ クリスマステーマ","❄ 冬の夜テーマ"],
 pt:["☀ Tema normal","❄ Tema de Natal","❄ Noite de inverno"],
 it:["☀ Tema normale","❄ Tema natalizio","❄ Notte d’inverno"],
 hi:["☀ सामान्य थीम","❄ क्रिसमस थीम","❄ सर्द रात थीम"]
};
function setBillixTheme(theme){
 const selected=themeOrder.includes(theme)?theme:"default";
 document.body.classList.toggle("christmas-theme",selected==="christmas");
 document.body.classList.toggle("night-theme",selected==="night");
 localStorage.setItem(themeStorageKey,selected);
 const button=$("themeToggle");
 if(button){
  const lang=window.BillixI18n?.getLanguage?.()||"tr";
  const labels=themeLabels[lang]||themeLabels.tr;
  const next=themeOrder[(themeOrder.indexOf(selected)+1)%themeOrder.length];
  const label=labels[themeOrder.indexOf(selected)];
  button.textContent=label;
  button.setAttribute("aria-label",label.replace(/^\S+\s*/,""));
  button.title=label.replace(/^\S+\s*/,"");
  button.setAttribute("aria-pressed",String(selected!=="default"));
  button.dataset.theme=selected;
 }
}
const savedTheme=localStorage.getItem(themeStorageKey)||"default";
setBillixTheme(savedTheme);
$("themeToggle")?.addEventListener("click",()=>{
 const current=localStorage.getItem(themeStorageKey)||"default";
 setBillixTheme(themeOrder[(themeOrder.indexOf(current)+1)%themeOrder.length]);
});
window.addEventListener("billix-language-change",()=>setBillixTheme(localStorage.getItem(themeStorageKey)||"default"));


start();
$("modalFields").addEventListener("change",e=>{if(e.target.name==="item_id"&&e.target.value){let item=items.find(x=>x.id===e.target.value);if(item){let d=$("modalFields").querySelector('[name="description"]'),p=$("modalFields").querySelector('[name="unit_price"]');if(d&&!d.value)d.value=item.name;if(p)p.value=item.unit_price}}});
