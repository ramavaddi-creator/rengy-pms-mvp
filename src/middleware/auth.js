const jwt=require('jsonwebtoken');
const db=require('../db/pool');
function secret(){if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw Error('JWT_SECRET must be at least 32 characters');return process.env.JWT_SECRET;}
async function requireAuth(req,res,next){
 const token=(req.headers.authorization||'').replace(/^Bearer /,'');
 if(!token)return res.status(401).json({error:'Missing token'});
 try{
  const claims=jwt.verify(token,secret(),{algorithms:['HS256']});
  const r=await db.query('SELECT id,name,dept_id,role,is_hr_admin,manager_id,status FROM employees WHERE id=$1',[claims.id]);
  const e=r.rows[0];
  if(!e||e.status!=='active')return res.status(401).json({error:'Inactive or invalid account'});
  req.user={id:e.id,name:e.name,dept:e.dept_id,role:e.role,isHRAdmin:e.is_hr_admin,managerId:e.manager_id};
  next();
 }catch(err){if(['JsonWebTokenError','TokenExpiredError','NotBeforeError'].includes(err.name))return res.status(401).json({error:'Invalid or expired token'});next(err);}
}
function isAdmin(u){return Boolean(u&&(u.dept==='EXEC'||u.isHRAdmin));}
function requireRole(...roles){return (req,res,next)=>{
 if(!req.user)return res.status(401).json({error:'Not authenticated'});
 if((roles.includes('admin')&&isAdmin(req.user))||roles.includes(req.user.role))return next();
 res.status(403).json({error:'Not authorized'});
};}
async function canAccessEmployee(u,id){
 if(isAdmin(u)||u.id===id)return true;
 if(u.role!=='manager')return false;
 const r=await db.query('SELECT 1 FROM employees WHERE id=$1 AND manager_id=$2 AND status=$3',[id,u.id,'active']);
 return r.rowCount>0;
}
module.exports={requireAuth,requireRole,isAdmin,canAccessEmployee,secret};
