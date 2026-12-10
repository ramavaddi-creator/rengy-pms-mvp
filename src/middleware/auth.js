const jwt=require('jsonwebtoken');
const db=require('../db/pool');
const {reportsTo}=require('../services/reporting');
function secret(){if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw Error('JWT_SECRET must be at least 32 characters');return process.env.JWT_SECRET;}
async function requireAuth(req,res,next){
 const token=(req.headers.authorization||'').replace(/^Bearer /,'');
 if(!token)return res.status(401).json({error:'Missing token'});
 try{
  const claims=jwt.verify(token,secret(),{algorithms:['HS256']});
  const r=await db.query('SELECT id,name,dept_id,role,is_hr_admin,manager_id,status,password_reset_required,session_version FROM employees WHERE id=$1',[claims.id]);
  const e=r.rows[0];
  if(!e||e.status!=='active')return res.status(401).json({error:'Inactive or invalid account'});
  if(claims.sv!==e.session_version)return res.status(401).json({error:'Session expired; sign in again'});
  if(e.password_reset_required&&req.originalUrl!=='/api/auth/change-password')return res.status(403).json({error:'Password setup/change required',code:'PASSWORD_RESET_REQUIRED'});

  req.user={id:e.id,name:e.name,dept:e.dept_id,role:e.role,isHRAdmin:e.is_hr_admin,managerId:e.manager_id};
  next();
 }catch(err){if(['JsonWebTokenError','TokenExpiredError','NotBeforeError'].includes(err.name))return res.status(401).json({error:'Invalid or expired token'});next(err);}
}
function isAdmin(u){return Boolean(u&&u.isHRAdmin===true);}
function requireRole(...roles){return (req,res,next)=>{
 if(!req.user)return res.status(401).json({error:'Not authenticated'});
 if((roles.includes('admin')&&isAdmin(req.user))||roles.includes(req.user.role))return next();
 res.status(403).json({error:'Not authorized'});
};}
async function canAccessEmployee(u,id){
 if(isAdmin(u)||u.id===id)return true;
 if(u.role!=='manager')return false;
 return reportsTo(id,u.id);
}
module.exports={requireAuth,requireRole,isAdmin,canAccessEmployee,secret};
