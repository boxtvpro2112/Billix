const json=(res,status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.end(JSON.stringify(data));};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
module.exports=async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return json(res,405,{error:"Method not allowed"});}
 const supabaseUrl=process.env.SUPABASE_URL;
 const anonKey=process.env.SUPABASE_ANON_KEY;
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!supabaseUrl||!anonKey||!serviceKey)return json(res,503,{error:"Security tracking is not configured on the server."});
 const auth=(req.headers.authorization||"").match(/^Bearer\s+(.+)$/i);
 if(!auth)return json(res,401,{error:"Authentication required."});
 try{
  const userResponse=await fetch(supabaseUrl+"/auth/v1/user",{headers:{apikey:anonKey,Authorization:"Bearer "+auth[1]}});
  if(!userResponse.ok)return json(res,401,{error:"Invalid session."});
  const user=await userResponse.json();
  if(!user?.id||!user?.email)return json(res,401,{error:"Could not verify account."});
  const body=typeof req.body==="object"&&req.body?req.body:JSON.parse(req.body||"{}");
  const deviceId=String(body.deviceId||"");
  if(!/^[a-zA-Z0-9-]{12,100}$/.test(deviceId))return json(res,400,{error:"Invalid device identifier."});
  const deviceLabel=String(body.deviceLabel||"Unknown device").slice(0,500);
  const forwarded=(req.headers["x-forwarded-for"]||"").toString().split(",")[0].trim();
  const ip=(forwarded||req.headers["x-real-ip"]||"unknown").toString().slice(0,64);
  const rest=supabaseUrl+"/rest/v1/security_login_events";
  const headers={apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"};
  const historyResponse=await fetch(rest+"?user_id=eq."+encodeURIComponent(user.id)+"&select=device_id,ip_address,created_at&order=created_at.desc&limit=30",{headers});
  if(!historyResponse.ok)throw new Error("Could not read security history.");
  const history=await historyResponse.json();
  const newDevice=history.length>0&&!history.some(x=>x.device_id===deviceId);
  const ipChanged=history.length>0&&history[0].ip_address&&ip!=="unknown"&&history[0].ip_address!==ip;
  const suspicious=Boolean(newDevice||ipChanged);
  const insert=await fetch(rest,{method:"POST",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify({user_id:user.id,device_id:deviceId,device_label:deviceLabel,ip_address:ip,user_agent:deviceLabel})});
  if(!insert.ok)throw new Error("Could not save security event.");
  let emailSent=false;
  const resendKey=process.env.RESEND_API_KEY;
  const from=process.env.BILLIX_EMAIL_FROM;
  if(suspicious&&resendKey&&from){
   const reasons=[newDevice?"Yeni cihaz":"",ipChanged?"Yeni IP adresi":""] .filter(Boolean).join(" ve ");
   const html="<div style='font-family:Arial,sans-serif;color:#171717;max-width:560px'><h2>Billix güvenlik bildirimi</h2><p>Hesabında "+esc(reasons)+" ile bir giriş algılandı.</p><p><b>Zaman:</b> "+esc(new Date().toISOString())+" (UTC)</p><p><b>IP adresi:</b> "+esc(ip)+"</p><p><b>Cihaz / tarayıcı:</b><br>"+esc(deviceLabel)+"</p><p>Bu giriş sana ait değilse hemen Billix hesabına gir, şifreni değiştir ve diğer oturumlarını sonlandır.</p></div>";
   const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:[user.email],subject:"Billix: Şüpheli giriş bildirimi",html})});
   emailSent=mail.ok;
   if(!mail.ok)console.error("Resend notification failed:",await mail.text());
  }
  return json(res,200,{ok:true,suspicious,newDevice,ipChanged,emailSent});
 }catch(error){console.error("security-login:",error);return json(res,500,{error:"Security notification could not be processed."});}
};
