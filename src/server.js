require('dotenv').config();
const fs=require('node:fs'),crypto=require('node:crypto');
const express=require('express'),cors=require('cors'),morgan=require('morgan'),path=require('path');
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw Error('JWT_SECRET 32+ characters required');
if(process.env.NODE_ENV==='production'&&!process.env.CORS_ORIGINS)throw Error('CORS_ORIGINS required for production');
const app=express(),origins=(process.env.CORS_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
app.disable('x-powered-by');
// Hash the bundled inline application script so production CSP need not permit arbitrary inline JavaScript.
const content=fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8');
const inline=content.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);
const inlineHash=inline?'sha256-'+crypto.createHash('sha256').update(inline[1]).digest('base64'):null;
app.use((req,res,next)=>{
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 if(process.env.NODE_ENV==='production')res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
 const csp=[
  "default-src 'self'","base-uri 'self'","object-src 'none'","frame-ancestors 'none'",
  "form-action 'self'","img-src 'self' https: data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' "+(inlineHash?"'"+inlineHash+"'":"'none'"),
  "connect-src 'self' https://*.r2.cloudflarestorage.com",
  "media-src 'self' https: blob:","frame-src 'none'"
 ].join('; ');
 res.setHeader('Content-Security-Policy',csp);
 if(req.path.startsWith('/api/'))res.setHeader('Cache-Control','no-store, max-age=0');
 next();
});
app.use(cors({origin(origin,callback){if(!origin||process.env.NODE_ENV!=='production'||origins.includes(origin))return callback(null,true);callback(Error('CORS origin rejected'));}}));
app.use(express.json({limit:'12mb',verify(req,res,bytes){
 if(req.originalUrl==='/api/integrations/evidence'||/^\/api\/scanner\/[^/]+\/scan-result$/.test(req.originalUrl)||/^\/api\/evidence-scanner\/[^/]+\/scan-result$/.test(req.originalUrl))req.rawBody=Buffer.from(bytes);
}}));
app.use(morgan(process.env.NODE_ENV==='production'?'tiny':'dev'));
app.use(express.static(path.join(__dirname,'..','public')));
app.get('/api/health',(req,res)=>res.json({ok:true,service:'pms-api',version:'1.2'}));
app.use('/api/integrations',require('./routes/integrations').router);
app.use('/api/auth',require('./routes/auth'));
app.use('/api/employees',require('./routes/employees'));
if(process.env.NODE_ENV!=='production'&&process.env.ENABLE_SETUP_ROUTE==='true')app.use('/api/setup',require('./routes/setup'));
app.use('/api/branding',require('./routes/branding'));
app.use('/api/settings',require('./routes/settings'));
app.use('/api/training-workflows',require('./routes/training-workflows'));
app.use('/api/goals',require('./routes/goals'));
app.use('/api/agent',require('./routes/agent'));
app.use('/api/learning-evidence',require('./routes/learning-evidence'));
app.use('/api/review-mom',require('./routes/review-mom'));
app.use('/api/reports',require('./routes/reports'));
app.use('/api/ops',require('./routes/ops'));
app.use('/api/import',require('./routes/import'));
app.use('/api/training-media',require('./routes/training-media'));
app.use('/api/scanner',require('./routes/media-scanner'));
app.use('/api/evidence-scanner',require('./routes/evidence-scanner'));
app.use('/api/evidence-files',require('./routes/evidence-files'));
app.use('/api/training',require('./routes/training'));
app.use('/api/intelligence',require('./routes/intelligence'));
app.use('/api',require('./routes/pms'));
app.use((err,req,res,next)=>{
 const status=err.type==='entity.too.large'?413:500;
 const category=err.code&&['ECONNREFUSED','ETIMEDOUT','53300','57P01','08006','08001'].includes(err.code)?'db_connection':'app_error';
 console.error('PMS request failure',req.method,req.route?.path||'unmatched',err.code||err.name);
 if(status===500)require('./services/incident-engine').report(category,err.code||err.name,'Request failure at '+(req.route?.path||'unknown')).catch(()=>{});
 res.status(status).json({error:'Request could not be processed'});
});
app.listen(process.env.PORT||4000,()=>console.log('PMS listening on '+(process.env.PORT||4000)));
require('./services/monitor').startMonitor();
require('./services/training-workflows').start();
require('./services/self-heal').start();
