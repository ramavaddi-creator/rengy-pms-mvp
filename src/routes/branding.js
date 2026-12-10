const express=require('express'),pool=require('../db/pool');
const {requireAuth,requireRole}=require('../middleware/auth');
const {DEFAULT,inspect,validateTheme}=require('../services/brand-extract');
const router=express.Router();router.use(requireAuth);
router.get('/',async(req,res,next)=>{
 try{const r=await pool.query('SELECT website,brand_name,primary_color,accent_color,updated_at FROM branding_settings WHERE id=1');
  const row=r.rows[0];res.json(row?{brandName:row.brand_name,website:row.website,primary:row.primary_color,accent:row.accent_color,background:DEFAULT.background,surface:DEFAULT.surface,text:DEFAULT.text}:DEFAULT);
 }catch(e){next(e);}
});
router.post('/inspect',requireRole('admin'),async(req,res)=>{
 try{res.json(await inspect(req.body.website));}
 catch(e){res.status(422).json({error:'Could not analyze website: '+e.message+'. Enter colors manually instead.'});}
});
router.put('/',requireRole('admin'),async(req,res,next)=>{
 try{const t=validateTheme(req.body);
  const r=await pool.query('INSERT INTO branding_settings(id,website,brand_name,primary_color,accent_color,updated_by) VALUES(1,$1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET website=$1,brand_name=$2,primary_color=$3,accent_color=$4,updated_by=$5,updated_at=now() RETURNING *',
    [t.website,t.brandName,t.primary,t.accent,req.user.id]);
  await pool.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[req.user.id,'branding.update','branding_settings','1',JSON.stringify({brandName:t.brandName,website:t.website,primary:t.primary,accent:t.accent})]);
  res.json({...t,updatedAt:r.rows[0].updated_at});
 }catch(e){if(/invalid|color|Company|valid public|Website|Only HTTPS/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
router.post('/reset',requireRole('admin'),async(req,res,next)=>{
 try{await pool.query('DELETE FROM branding_settings WHERE id=1');await pool.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4)',[req.user.id,'branding.reset','branding_settings','1']);res.json(DEFAULT);}catch(e){next(e);}
});
module.exports=router;
