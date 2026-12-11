const express=require('express');
const {requireAuth,requireRole}=require('../middleware/auth');
const reports=require('../services/report-insights');
const router=express.Router();router.use(requireAuth,requireRole('admin'));
function input(req){
 const year=Number(req.query.year||2027),basis=String(req.query.basis||'calendar');
 return {year,basis};
}
router.get('/annual',async(req,res,next)=>{
 try{
  const {year,basis}=input(req),r=await reports.annual(year,basis);
  res.json(r);
 }catch(e){if(/supported reporting year|calendar\/fiscal basis|fiscal start month/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
router.get('/annual.csv',async(req,res,next)=>{
 try{
  const {year,basis}=input(req),r=await reports.annual(year,basis);
  const safe=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const rows=[
   ['Department','Active staff now','KPI observations','Target attainment %','Completed reviews','Assigned training','Completed training','Verified work tasks','Approved evidence','Approved meeting minutes'],
   ...r.departments.map(d=>[d.name,d.active,d.kpis,d.suppressed?'Suppressed':d.attainment,d.reviews,
    d.assigned,d.completed,d.verifiedTasks,d.approvedEvidence,d.approvedMom])
  ];
  const csv='\uFEFF'+rows.map(r=>r.map(safe).join(',')).join('\r\n');
  res.type('text/csv; charset=utf-8').set('Content-Disposition','attachment; filename="PMS-'+r.period.label+'-aggregate.csv"').send(csv);
 }catch(e){if(/supported reporting year|calendar\/fiscal basis|fiscal start month/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
module.exports=router;
