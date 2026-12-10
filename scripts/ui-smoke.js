const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const originalPath=path.resolve(__dirname,'../demo/index.html');
const temporaryPath=path.resolve(__dirname,'../demo/.ui-smoke.html');
const candidates=['google-chrome','google-chrome-stable','chromium','chromium-browser'];
const chrome=candidates.find(candidate=>spawnSync('which',[candidate],{encoding:'utf8'}).status===0);
if(!chrome)throw Error('Chromium browser executable required for UI test');
const src=fs.readFileSync(originalPath,'utf8');
const probe=[
'<script>setTimeout(()=>{',
'const workspace=document.getElementById("workspace");',
'const visible=workspace&&!workspace.classList.contains("hidden");',
'const user=document.getElementById("who").textContent.includes("Demo Administrator");',
'const tabs=document.querySelectorAll("nav [data-tab]").length>=6;',
'const first=document.querySelector("#departmentTable td");',
'const narrow=window.innerWidth<=760;',
'const cardsOK=!narrow||(first&&getComputedStyle(first).display==="flex");',
'const noOverflow=document.documentElement.scrollWidth<=window.innerWidth+2;',
'document.documentElement.setAttribute("data-ui-result",visible&&user&&tabs&&cardsOK&&noOverflow?"pass":"fail");',
'document.documentElement.setAttribute("data-ui-width",window.innerWidth);',
'document.documentElement.setAttribute("data-ui-scroll",document.documentElement.scrollWidth);',
'document.documentElement.setAttribute("data-ui-visible",visible);',
'document.documentElement.setAttribute("data-ui-cards",cardsOK);',
'},1800);</script>'
].join('');
if(!src.includes('</body>'))throw Error('Demo missing closing body');
fs.writeFileSync(temporaryPath,src.replace('</body>',probe+'</body>'));
try{
 for(const [label,width,height] of [['phone',390,844],['desktop',1280,840]]){
  const args=['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--no-default-browser-check','--hide-scrollbars','--force-device-scale-factor=1','--window-size='+width+','+height,'--virtual-time-budget=4500','--dump-dom','file://'+temporaryPath];
  const run=spawnSync(chrome,args,{encoding:'utf8',timeout:45000,maxBuffer:4*1024*1024});
  const text=run.stdout||'',result=text.match(/data-ui-result="([^"]+)"/)?.[1],actual=text.match(/data-ui-width="([^"]+)"/)?.[1],scroll=text.match(/data-ui-scroll="([^"]+)"/)?.[1];
  console.log(label+' layout: '+result+' width='+actual+' scroll='+scroll);
  if(run.status!==0||result!=='pass')throw Error(label+' interactive demo failed (exit='+run.status+') '+String(run.stderr||'').slice(-700));
 }
}finally{fs.rmSync(temporaryPath,{force:true});}
