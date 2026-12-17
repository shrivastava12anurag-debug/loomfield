const https=require('node:https');
const dns=require('node:dns').promises;
const net=require('node:net');
const {setTimeout:pause}=require('node:timers/promises');
const agent='LoomfieldResearch';
const maxPages=12;
function publicAddress(ip){
 if(net.isIPv4(ip)===false)return false;
 const [a,b]=ip.split('.').map(Number);
 return a>0&&a<224&&![10,127].includes(a)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<32)&&!(a===192&&[0,168].includes(b))&&!(a===100&&b>=64&&b<=127)&&!(a===198&&[18,19].includes(b));
}
async function reader(site){
 if(site.protocol!=='https:'||site.port||site.username||site.password||!site.hostname.includes('.')||net.isIP(site.hostname))throw Error('Enter the public HTTPS address of the retailer.');
 const {address}=await dns.lookup(site.hostname,{family:4});
 if(!publicAddress(address))throw Error('A public retailer address is required.');
 return url=>new Promise((resolve,reject)=>{
  if(url.origin!==site.origin)return reject(Error('Use the final retailer website address.'));
  const request=https.get(url,{agent:false,family:4,autoSelectFamily:false,lookup:(_host,_opts,cb)=>cb(null,address,4),signal:AbortSignal.timeout(13000),headers:{'User-Agent':agent+'/1.0','Accept':'text/html,text/plain'}},response=>{
   const chunks=[];let size=0;response.on('data',chunk=>{size+=chunk.length;if(size>5e6)response.destroy(Error('Product page exceeded the size limit.'));else chunks.push(chunk)});
   response.on('error',reject);response.on('end',()=>resolve({status:response.statusCode,text:Buffer.concat(chunks).toString('utf8')}));
  });request.on('error',reject)
 });
}
function policy(text){
 const groups=[];let group=null;
 for(const line of text.split(/\r?\n/)){const match=line.split('#')[0].trim().match(/^([\w-]+)\s*:\s*(.*)$/);if(!match)continue;
 const [,key,val]=match;if(key.toLowerCase()==='user-agent'){if(!group||group.rules.length){group={agents:[],rules:[]};groups.push(group)}group.agents.push(val.trim().toLowerCase())}
 else if(group)group.rules.push([key.toLowerCase(),val.trim()])}
 let relevant=groups.filter(g=>g.agents.some(a=>a!=='*'&&a&&agent.toLowerCase().includes(a)));if(!relevant.length)relevant=groups.filter(g=>g.agents.includes('*'));
 const rules=relevant.flatMap(g=>g.rules);
 return {delay:Math.max(600,...rules.filter(([k,v])=>k==='crawl-delay'&&Number.isFinite(+v)).map(([,v])=>1000*Number(v))),allows(url){let weight=-1,allow=true;
 for(const [k,v] of rules){if(!v||!['allow','disallow'].includes(k))continue;const exact=v.endsWith('$'),pattern=exact?v.slice(0,-1):v;
 const regex=pattern.split('*').map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*');
 if(new RegExp('^'+regex+(exact?'$':'')).test(url.pathname+url.search)&&(v.length>weight||v.length===weight&&k==='allow')){allow=k==='allow';weight=v.length}}
 return allow}};
}
function extract(html,url,name,date){
 const rows=[];function walk(p){if(Array.isArray(p)){p.forEach(walk);return}if(!p||typeof p!=='object')return;
 if(p['@graph'])walk(p['@graph']);if(p.hasVariant)walk(p.hasVariant);
 if(![p['@type']].flat().includes('Product')||typeof p.name!=='string')return;
 const offer=[p.offers].flat().find(o=>o?.priceCurrency==='INR'&&Number(o.price)>0&&Number.isFinite(+o.price));if(!offer)return;
 const attr=v=>typeof v==='string'?v:typeof v?.name==='string'?v.name:'';
 rows.push({date,brand:name,sku:String(p.sku||p.productID||url.pathname),name:p.name,price:+offer.price,colour:attr(p.color)||'Unspecified',category:attr(p.category)||'Unspecified',product_url:url.href,stock:attr(offer.availability).split('/').pop(),fabric:attr(p.material),sizes:attr(p.size),pattern:attr(p.pattern)});
 }
 for(const m of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){let doc;try{doc=JSON.parse(m[1])}catch{continue}walk(doc)}return rows;
}
async function collect(name,website,makeReader=reader){
 const root=new URL(website);root.hash='';const read=await makeReader(root);
 const robots=await read(new URL('/robots.txt',root));if(robots.status!==200&&robots.status!==404)throw Error('This retailer could not be read. Use its approved CSV feed.');
 const rules=policy(robots.status===200?robots.text:'');if(!rules.allows(root)||rules.delay>10000)throw Error('This source requires a retailer feed.');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const landing=await read(root);if(landing.status!==200)throw Error('The retailer returned HTTP '+landing.status+'. Check the final website address or use a retailer feed.');
 const results=extract(landing.text,root,name,date),links=new Set();let skipped=0;
 if(!results.length)for(const m of landing.text.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["']/gi)){let u;try{u=new URL(m[1].replaceAll('&amp;','&'),root)}catch{continue}
 if(u.origin!==root.origin||!/(\/products?\/|\/p\/|-p\d+\.html)/i.test(u.pathname))continue;
 u.hash='';u.search='';if(rules.allows(u))links.add(u.href);if(links.size===maxPages)break}
 for(const href of links){await pause(rules.delay);const u=new URL(href);const response=await read(u);
 if([403,429].includes(response.status))throw Error('The retailer has limited collection. Try later or use its approved feed.');
 if(response.status!==200){skipped++;continue}const batch=extract(response.text,u,name,date);if(!batch.length)skipped++;results.push(...batch)}
 if(!results.length)throw Error('No INR product offers were found. Try an official collection or product URL, or import the retailer’s feed.');
 return {rows:[...new Map(results.map(p=>[p.sku,p])).values()],url:root.href,skipped,date,source:'Retailer product pages'};
}
async function shopping(name){
 const key=process.env.SERPAPI_KEY;if(!key)throw Error('Enter this retailer’s official product or collection URL once. Its name will work for future searches.');
 const url=new URL('https://serpapi.com/search.json');url.search=new URLSearchParams({engine:'google_shopping',q:name+' clothing',gl:'in',hl:'en',location:'India',api_key:key});
 const r=await fetch(url,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('Shopping search returned HTTP '+r.status+'. Try the retailer URL.');const data=await r.json();
 if(data.error)throw Error('Shopping search is unavailable. Check the provider account or enter a retailer URL.');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
 const normalize=s=>' '+String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
 const rows=(data.shopping_results||[]).filter(p=>(normalize(p.title).includes(normalize(name))||normalize(p.source)===normalize(name))&&/₹|\bINR\b/i.test(p.price)&&Number(p.extracted_price)>0&&p.product_id&&p.product_link).map(p=>({date,brand:name,sku:'Shopping-'+p.product_id+'-'+p.source,name:p.title,category:'Unspecified',colour:'Unspecified',price:Number(p.extracted_price),product_url:p.product_link}));
 if(!rows.length)throw Error('No matching INR shopping listings were found. Try the retailer’s collection URL.');
 return {rows:[...new Map(rows.map(p=>[p.sku,p])).values()],source:'Google Shopping listings',date,skipped:0,url:''};
}
module.exports={collect,shopping};
