// Native AWS SigV4 query-string signatures for private Cloudflare R2. No secrets reach client.
const crypto=require('node:crypto');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const hmac=(key,s)=>crypto.createHmac('sha256',key).update(s).digest();
const uriEncode=s=>encodeURIComponent(String(s)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
function config(env=process.env){
 const account=env.R2_ACCOUNT_ID,bucket=env.R2_MEDIA_BUCKET,key=env.R2_ACCESS_KEY_ID,secret=env.R2_SECRET_ACCESS_KEY;
 if(!/^[a-f0-9]{32}$/i.test(String(account||''))||!/^[a-z0-9][a-z0-9-]{2,62}$/.test(String(bucket||''))||!key||!secret)
  throw Error('Private R2 media storage is not fully configured');
 return {account,bucket,key,secret};
}
function presign({method='GET',key,expires=600,now=new Date(),env=process.env}){
 const c=config(env);
 if(!['GET','PUT','HEAD'].includes(method)||!key||key.includes('..')||key.startsWith('/')||!Number.isInteger(expires)||expires<1||expires>3600)
  throw Error('Invalid signed media request');
 const host=c.account+'.r2.cloudflarestorage.com',date=now.toISOString().replace(/[:-]|\.\d{3}/g,'').slice(0,15)+'Z',day=date.slice(0,8);
 const scope=day+'/auto/s3/aws4_request',path='/'+[c.bucket,...key.split('/')].map(uriEncode).join('/');
 const query={
  'X-Amz-Algorithm':'AWS4-HMAC-SHA256',
  'X-Amz-Credential':c.key+'/'+scope,
  'X-Amz-Date':date,
  'X-Amz-Expires':String(expires),
  'X-Amz-SignedHeaders':'host',
  'X-Amz-Content-Sha256':'UNSIGNED-PAYLOAD'
 };
 const canonicalQuery=Object.entries(query).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>uriEncode(k)+'='+uriEncode(v)).join('&');
 const canonical=[method,path,canonicalQuery,'host:'+host+'\n','host','UNSIGNED-PAYLOAD'].join('\n');
 const string=['AWS4-HMAC-SHA256',date,scope,sha(canonical)].join('\n');
 let signing=hmac('AWS4'+c.secret,day);
 for(const scopePart of ['auto','s3','aws4_request'])signing=hmac(signing,scopePart);
 const signature=hmac(signing,string).toString('hex');
 return 'https://'+host+path+'?'+canonicalQuery+'&X-Amz-Signature='+signature;
}
module.exports={presign,config};
