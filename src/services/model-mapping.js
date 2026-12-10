// Optional AI providers receive ONLY header labels and allowed field identifiers.
// Model outputs are treated as suggestions, validated against the source headings.
let daily={day:'',calls:0};
function budget(){
 const day=new Date().toISOString().slice(0,10),max=Number(process.env.AI_MAX_MAPPING_CALLS_PER_DAY||30);
 if(daily.day!==day)daily={day,calls:0};
 if(daily.calls>=Math.min(500,Math.max(0,max)))return false;
 daily.calls++;return true;
}
function parseMapping(text){
 const payload=typeof text==='string'?JSON.parse(text):text;
 return payload&&typeof payload.mapping==='object'&&payload.mapping&&!Array.isArray(payload.mapping)?payload.mapping:{};
}
async function inferMapping(headers,fields){
 const provider=(process.env.AI_PROVIDER||'rules').toLowerCase();
 if(provider==='rules')return {source:'rules',mapping:{}};
 if(!budget())return {source:'rules-budget-limit',mapping:{}};
 const payload={headers:headers.slice(0,100).map(String),fields,task:'Return JSON: {"mapping":{"standardField":"exact supplied column header"}}. Leave uncertain fields unmapped. Never invent headers.'};
 const prompt='Map employee spreadsheet COLUMN HEADERS into schema field names. Only use the provided header strings exactly. Return a JSON object with a mapping key. Data fields: '+JSON.stringify(payload);
 let response,raw;
 if(provider==='gemini'&&process.env.GEMINI_API_KEY&&process.env.AI_MODEL){
  const model=encodeURIComponent(process.env.AI_MODEL);
  response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
   method:'POST',headers:{'content-type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
   body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:1024}}),
   signal:AbortSignal.timeout(6500)
  });
  if(!response.ok)throw Error('Model unavailable');
  const data=await response.json();
  raw=data.candidates?.[0]?.content?.parts?.find(x=>x.text)?.text;
 }else if(provider==='openai'&&process.env.OPENAI_API_KEY&&process.env.AI_MODEL){
  response=await fetch('https://api.openai.com/v1/responses',{
   method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+process.env.OPENAI_API_KEY},
   body:JSON.stringify({model:process.env.AI_MODEL,input:prompt,text:{format:{type:'json_object'}},max_output_tokens:1024}),
   signal:AbortSignal.timeout(6500)
  });
  if(!response.ok)throw Error('Model unavailable');
  const data=await response.json();
  raw=data.output?.flatMap(x=>x.content||[])?.map(x=>x.text||'')?.join('')||data.output_text;
 }else if(provider==='external'&&process.env.AI_MAPPING_ENDPOINT&&process.env.AI_MAPPING_TOKEN){
  response=await fetch(process.env.AI_MAPPING_ENDPOINT,{
   method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+process.env.AI_MAPPING_TOKEN},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(6500)
  });
  if(!response.ok)throw Error('Mapping service unavailable');
  raw=await response.json();
 }else return {source:'rules-no-key',mapping:{}};
 return {source:provider+'-assisted',mapping:parseMapping(raw)};
}
module.exports={inferMapping};
