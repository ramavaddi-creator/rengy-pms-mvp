// Public website branding ONLY. HTTPS fetches are pinned to DNS-resolved public IPv4
// addresses to avoid SSRF, private network access and DNS rebinding.
const dns=require('node:dns').promises;
const http=require('node:http'),https=require('node:https'),{isIP}=require('node:net');
const DEFAULT={brandName:'PMS · Performance & Learning',primary:'#087B81',accent:'#66C6AE',background:'#F4F7FA',surface:'#FFFFFF',text:'#1C3043'};
function color(value){
 if(typeof value!=='string')return null;
 const v=value.trim().toUpperCase();
 if(/^#[0-9A-F]{3}$/.test(v))return '#'+[1,2,3].map(i=>v[i]+v[i]).join('');
 if(/^#[0-9A-F]{6}$/.test(v))return v;
 const m=v.match(/^RGB\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
 if(m&&m.slice(1).every(x=>+x<=255))return '#'+m.slice(1).map(x=>(+x).toString(16).padStart(2,'0').toUpperCase()).join('');
 return null;
}
function channels(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);}
function luminance(hex){return channels(hex).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0);}
function contrast(a,b){let aa=luminance(a),bb=luminance(b);return (Math.max(aa,bb)+.05)/(Math.min(aa,bb)+.05);}
function onPrimary(hex){return contrast(hex,'#FFFFFF')>=contrast(hex,'#152C3A')?'#FFFFFF':'#152C3A';}
function safeUrl(raw){
 if(typeof raw!=='string'||raw.length>350)throw Error('Enter a valid public HTTPS website URL');
 let u;try{if(raw.includes('://')&&!/^https?:\/\//i.test(raw))throw Error('Unsupported scheme');u=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);}catch(e){throw Error('Invalid website URL');}
 if(u.protocol!=='https:'&&u.protocol!=='http:')throw Error('Only HTTPS or HTTP websites are supported');
 if(u.username||u.password||u.port&& !((u.protocol==='https:'&&u.port==='443')||(u.protocol==='http:'&&u.port==='80')))throw Error('Website address includes unsupported credentials or port');
 if(isIP(u.hostname)||!u.hostname.includes('.')||/(\.local|\.internal|\.test|\.localhost|\.example|\.invalid)$/i.test(u.hostname))throw Error('Website must be a public domain');
 u.hash='';return u;
}
function publicIPv4(ip){
 const parts=ip.split('.').map(Number),[a,b,c]=parts;
 if(parts.length!==4||parts.some(x=>!Number.isInteger(x)||x<0||x>255))return false;
 if(a===0||a===10||a===127||a>=224||a===255||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168)return false;
 if(a===100&&b>=64&&b<=127||a===198&&b===18||a===198&&b===19||a===192&&b===0||a===192&&b===88&&c===99||a===192&&b===0&&c===2||a===198&&b===51&&c===100||a===203&&b===0&&c===113)return false;
 return true;
}
async function fetchPublic(url,bytes=300000){
 const u=safeUrl(url);
 const addresses=await dns.resolve4(u.hostname);
 if(!addresses.length||!addresses.every(publicIPv4))throw Error('Website address is not public');
 const pinned=addresses[0],lib=u.protocol==='https:'?https:http;
 return new Promise((resolve,reject)=>{
  const req=lib.request({protocol:u.protocol,hostname:u.hostname,port:u.port||undefined,path:u.pathname+u.search,
   method:'GET',headers:{'user-agent':'PMSBrandPreview/1.0 (read-only)','accept':'text/html,text/css;q=0.8,*/*;q=0.4'},
   lookup:(host,options,cb)=>cb(null,pinned,4),timeout:6500,maxHeaderSize:12000},res=>{
    const type=String(res.headers['content-type']||'');
    if(res.statusCode!==200|| !/text\/(html|css)/i.test(type)){res.resume();reject(Error('Website did not return public HTML/CSS'));return;}
    if(Number(res.headers['content-length'])>bytes){res.resume();reject(Error('Website response too large'));return;}
    let size=0,chunks=[];res.on('data',chunk=>{size+=chunk.length;if(size>bytes){res.destroy(Error('Website response too large'));return;}chunks.push(chunk);});
    res.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
    res.on('error',reject);
   });
  req.on('timeout',()=>req.destroy(Error('Website request timed out')));
  req.on('error',reject);req.end();
 });
}
function decode(s){return String(s||'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim();}
function analyze(html,css='',url=''){
 const joined=(html+'\n'+css).slice(0,750000);
 const theme=html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)/i)||html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']theme-color["']/i);
 const site=html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i);
 const title=html.match(/<title[^>]*>([^<]{1,140})<\/title>/i);
 let brandName=decode(site?.[1]||title?.[1]||new URL(url||'https://demo.example.com').hostname).slice(0,70);
 brandName=brandName.replace(/\s+[\-|–|•]\s+.+$/,'').trim()||DEFAULT.brandName;
 const named=[...joined.matchAll(/--(?:brand|primary|main|accent|secondary)(?:-[a-z]+)?\s*:\s*(#[a-f0-9]{3,6}\b|rgb\([^)]+\))/ig)]
  .map(m=>({value:color(m[1]),source:m[0].split(':')[0].trim()})).filter(x=>x.value);
 const defs=[...joined.matchAll(/(?:background-color|color|border-color)\s*:\s*(#[a-f0-9]{3,6}\b|rgb\([^)]+\))/ig)]
  .map(m=>color(m[1])).filter(Boolean);
 const counts=new Map();for(const c of [...named.map(n=>n.value),...defs])counts.set(c,(counts.get(c)||0)+1);
 const saturation=c=>{const a=channels(c),hi=Math.max(...a),lo=Math.min(...a);return hi? (hi-lo)/hi:0;};
 const candidate=[color(theme?.[1]),...named.map(x=>x.value),...[...counts].sort((a,b)=>b[1]-a[1]).map(x=>x[0])]
  .filter(Boolean);
 const primary=candidate.find(c=>saturation(c)>.22&&contrast(c,'#FFFFFF')>=2.6)||candidate.find(c=>saturation(c)>.18)||DEFAULT.primary;
 const accent=candidate.find(c=>c!==primary&&saturation(c)>.25)||DEFAULT.accent;
 return {brandName,website:url,primary,accent,background:DEFAULT.background,surface:DEFAULT.surface,text:DEFAULT.text,
  onPrimary:onPrimary(primary),candidateColors:[...new Set(candidate)].slice(0,10),
  contrastRatio:Math.round(contrast(primary,onPrimary(primary))*100)/100,
  confidence:theme?.[1]||named.length?'high':'heuristic',note:'Suggested colors require review before application.'};
}
async function inspect(rawUrl){
 const url=safeUrl(rawUrl);const html=await fetchPublic(url.toString());
 const match=[...html.matchAll(/<link\b[^>]*>/gi)].map(x=>x[0]).filter(x=>/rel\s*=\s*["'][^"']*stylesheet/i.test(x));
 let css='';
 for(const link of match.slice(0,3)){
  const href=link.match(/href\s*=\s*["']([^"']+)/i)?.[1];
  if(!href)continue;
  try{
   const u=new URL(decode(href),url);
   if(u.origin!==url.origin||!/\.css(?:$|\?)/i.test(u.pathname+u.search))continue;
   css+='\n'+await fetchPublic(u.toString(),120000);
  }catch(e){/* external and unsafe stylesheets are ignored */}
 }
 return analyze(html,css,url.origin+url.pathname);
}
function validateTheme(input){
 const primary=color(input.primary),accent=color(input.accent);
 if(!primary||!accent)throw Error('Select valid hex colors');
 const brandName=String(input.brandName||'').trim().slice(0,70);
 if(!brandName)throw Error('Company name is required');
 const website=input.website?String(safeUrl(input.website)):'';
 return {brandName,website,primary,accent,background:DEFAULT.background,surface:DEFAULT.surface,text:DEFAULT.text,onPrimary:onPrimary(primary)};
}
module.exports={inspect,analyze,validateTheme,safeUrl,publicIPv4,color,onPrimary,contrast,DEFAULT};
