const express=require('express'), bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),crypto=require('crypto');
const pool=require('../db/pool');
const {requireAuth,secret}=require('../middleware/auth');
const router=express.Router(), attempts=new Map();
function limiter(req,res,next){
 const key=req.ip+':'+req.path+':'+String((req.body||{}).email||(req.body||{}).contact||'');
 const now=Date.now(),prior=attempts.get(key);
 if(prior&&prior.until>now&&prior.n>=8)return res.status(429).json({error:'Too many attempts'});
 attempts.set(key,prior&&prior.until>now?{n:prior.n+1,until:prior.until}:{n:1,until:now+900000});
 if(attempts.size>5000){for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);}
 next();
}
function userOut(e){return {id:e.id,name:e.name,code:e.code,email:e.email,dept:e.dept_id,role:e.role,isHRAdmin:e.is_hr_admin};}
function tokenFor(e,purpose){return jwt.sign({id:e.id,sv:e.session_version,purpose:purpose||'password'},secret(),{algorithm:'HS256',expiresIn:'8h'});}
async function getContact(contact){
 const r=await pool.query('SELECT * FROM employees WHERE (lower(email)=lower($1) OR phone=$1) AND status=$2',[contact,'active']);
 return r.rows.length===1?r.rows[0]:null;
}
router.post('/request-otp',limiter,async(req,res,next)=>{
 if(!process.env.OTP_DELIVERY_URL||!process.env.OTP_DELIVERY_TOKEN)return res.status(503).json({error:'OTP provider not configured'});
 try{
  const contact=String(req.body.contact||'').trim();if(!contact)return res.status(400).json({error:'Contact required'});
  const e=await getContact(contact);if(!e)return res.json({ok:true});
  const code=String(crypto.randomInt(100000,1000000));
  const delivery=await fetch(process.env.OTP_DELIVERY_URL,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.OTP_DELIVERY_TOKEN},body:JSON.stringify({contact,code}),signal:AbortSignal.timeout(8000)});
  if(!delivery.ok)throw Error('OTP delivery failed');
  const hash=await bcrypt.hash(code,10);
  await pool.query("INSERT INTO otp_codes(contact,code,expires_at) VALUES ($1,$2,now()+interval '5 minutes') ON CONFLICT(contact) DO UPDATE SET code=$2,expires_at=now()+interval '5 minutes'",[contact,hash]);
  res.json({ok:true});
 }catch(e){next(e);}
});
router.post('/verify-otp',limiter,async(req,res,next)=>{
 try{
  const contact=String(req.body.contact||'').trim(),employeeId=String(req.body.employeeId||''),code=String(req.body.code||'');
  const e=await getContact(contact);
  if(!e||e.id!==employeeId)return res.status(401).json({error:'Invalid verification'});
  const row=(await pool.query('SELECT * FROM otp_codes WHERE contact=$1',[contact])).rows[0];
  if(!row||new Date(row.expires_at)<=new Date()||!await bcrypt.compare(code,row.code))return res.status(401).json({error:'Invalid verification'});
  await pool.query('DELETE FROM otp_codes WHERE contact=$1',[contact]);
  res.json({token:tokenFor(e,'otp-verified'),employee:userOut(e),requiresPasswordReset:e.password_reset_required===true});
 }catch(e){next(e);}
});
router.post('/login-password',limiter,async(req,res,next)=>{
 try{
  const email=String(req.body.email||'').trim().toLowerCase(),password=String(req.body.password||'');
  if(!email||!password)return res.status(400).json({error:'Credentials required'});
  const e=(await pool.query('SELECT * FROM employees WHERE lower(email)=$1 AND status=$2',[email,'active'])).rows[0];
  if(!e||!e.password_hash||!await bcrypt.compare(password,e.password_hash))return res.status(401).json({error:'Invalid credentials'});
  if(process.env.NODE_ENV==='production'&&['Rengy@123','Welcome@Rengy2026'].includes(password))return res.status(403).json({error:'Demo password disabled in production'});
  res.json({token:tokenFor(e,'password'),employee:userOut(e),requiresPasswordReset:e.password_reset_required===true});
 }catch(e){next(e);}
});
router.post('/change-password',requireAuth,async(req,res,next)=>{
 try{
  const nextPass=String(req.body.newPassword||'');
  if(nextPass.length<12||nextPass.length>128)return res.status(400).json({error:'Password must be 12-128 characters'});
  const e=(await pool.query('SELECT password_hash,session_version FROM employees WHERE id=$1',[req.user.id])).rows[0];
  if(!e)return res.status(403).json({error:'Account unavailable'});
  const claims=jwt.verify((req.headers.authorization||'').replace(/^Bearer /,''),secret(),{algorithms:['HS256']});
  if(e.password_hash&&!await bcrypt.compare(String(req.body.currentPassword||''),e.password_hash))return res.status(403).json({error:'Current password incorrect'});
  if(!e.password_hash&&claims.purpose!=='otp-verified')return res.status(403).json({error:'Verify company OTP before setting your first password'});

  const hash=await bcrypt.hash(nextPass,12);
  const r=await pool.query('UPDATE employees SET password_hash=$1,password_reset_required=false,session_version=session_version+1 WHERE id=$2 RETURNING *',[hash,req.user.id]);
  res.json({ok:true,token:tokenFor(r.rows[0],'password'),employee:userOut(r.rows[0])});
 }catch(e){next(e);}
});
module.exports=router;
