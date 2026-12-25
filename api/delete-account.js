const json=(res,status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(data));};
module.exports=async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return json(res,405,{error:"Method not allowed"});}
 const supabaseUrl=process.env.SUPABASE_URL,anonKey=process.env.SUPABASE_ANON_KEY,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!supabaseUrl||!anonKey||!serviceKey)return json(res,503,{error:"Account deletion is not configured."});
 const auth=String(req.headers.authorization||"").match(/^Bearer\s+(.+)$/i);
 if(!auth)return json(res,401,{error:"Authentication required."});
 try{
  const verified=await fetch(supabaseUrl+"/auth/v1/user",{headers:{apikey:anonKey,Authorization:"Bearer "+auth[1]}});
  if(!verified.ok)return json(res,401,{error:"Invalid session."});
  const user=await verified.json();
  if(!user?.id||!user?.email)return json(res,401,{error:"Could not verify account."});
  const parts=auth[1].split(".");
  if(parts.length!==3)return json(res,401,{error:"Invalid session token."});
  let claims;
  try{claims=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));}catch{return json(res,401,{error:"Invalid session token."});}
  if(claims.aal!=="aal2"||!claims.sub||claims.sub!==user.id)return json(res,403,{error:"Complete two-factor authentication before deleting your account."});
  const body=typeof req.body==="object"&&req.body?req.body:JSON.parse(req.body||"{}");
  if(String(body.confirmation||"")!=="BILLIX-DELETE"||String(body.email||"").trim().toLowerCase()!==user.email.toLowerCase())return json(res,400,{error:"Account deletion confirmation did not match."});
  const deleted=await fetch(supabaseUrl+"/auth/v1/admin/users/"+encodeURIComponent(user.id),{method:"DELETE",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}});
  if(!deleted.ok){const detail=(await deleted.text()).slice(0,300);console.error("Account deletion failed:",deleted.status,detail);return json(res,500,{error:"Account could not be deleted. Please contact support."});}
  return json(res,200,{ok:true});
 }catch(error){console.error("delete-account:",error);return json(res,500,{error:"Account deletion could not be completed."});}
};
