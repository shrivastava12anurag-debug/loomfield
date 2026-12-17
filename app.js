const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money=n=>'₹'+Math.round(n).toLocaleString('en-IN');
const palette=['#315e4b','#95a783','#cbad75','#ab786a','#808eaa','#c2b399'];
const swatches={Sage:'#9cae89',Indigo:'#4a5a80',Ecru:'#dfd5bc',Rose:'#b47e7e',Olive:'#82875f',Black:'#424742'};
const stockkey='loomfield.india.v1',local=location.protocol==='file:';
const blank=()=>({products:[],brands:[],pins:[]});
let state=blank(),mode='demo',brand='',day='',category='',query='',page=0;
const cats=['Casual shirts','T-shirts','Trousers','Ethnic wear','Tops','Dresses'];
const names=['Oxford shirt','Jersey tee','Pleated trouser','Woven kurta','Relaxed blouse','Midi dress'];
const demo=[];for(const [d,qty] of [['2026-12-01',54],['2026-12-08',66],['2026-12-15',78]])for(let i=0;i<qty;i++){
 const c=[0,1,2,3,0,4,1,5,2,0,3][i%11],colour=Object.keys(swatches)[(i*5+Math.floor(i/6))%6],b=i%2?'Westside':'Zara';
 demo.push({date:d,brand:b,sku:'DEMO-'+(1001+i),name:colour+' '+names[c],category:cats[c],colour,price:(b==='Zara'?1990:999)+(i%5)*300-(d==='2026-12-15'&&i%7===0?200:0),department:c>3?'Women':c===3?'Women':'Men',fabric:['Cotton','Linen blend','Viscose'][i%3],pattern:'Solid',fit:i%2?'Regular':'Relaxed',sizes:'S–XL',stock:'Listed',season:'Winter',product_url:''})}
const screens={overview:['Market overview','Explore the assortment, palette and pricing behind your next collection.'],products:['Product library','Inspect observations by brand, product and SKU.'],brands:['Brand manager','Manage the retailers in your research workspace.'],shortlist:['Sampling shortlist','Revisit the products you saved for sampling and development.']};
const counts=(arr,field)=>Object.entries(arr.reduce((o,p)=>(o[p[field]]=(o[p[field]]||0)+1,o),Object.create(null))).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
const median=a=>{if(!a.length)return null;const v=a.map(p=>p.price).sort((a,b)=>a-b),m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2};
const selected=(x,y)=>x===y?' selected':'';
function options(arr,current){return arr.map(x=>`<option${selected(x,current)}>${esc(x)}</option>`).join('')}
function safeUrl(x){try{const u=new URL(x);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
function toast(s){$('#notice').textContent=s;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#notice').textContent='',3500)}
function modal(html){$('#modalbody').innerHTML=html;if(!$('#modal').open)$('#modal').showModal()}
function download(name,txt){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',txt],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function csv(rows){return [fields,...rows.map(p=>fields.map(k=>p[k]??''))].map(r=>r.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')}
async function save(action,body){if(local){const next=JSON.parse(localStorage.getItem(stockkey)||JSON.stringify(blank()));
 if(action==='import'){next.products=merge(next.products,readCSV(body.csv));for(const p of next.products)if(!next.brands.some(b=>b.name.toLowerCase()===p.brand.toLowerCase()))next.brands.push({name:p.brand,url:''})}
 if(action==='brand'){next.brands=next.brands.filter(b=>b.name.toLowerCase()!==body.name.toLowerCase());next.brands.push(body)}
 if(action==='pin')next.pins=body.on?[...new Set([...next.pins,body.id])]:next.pins.filter(x=>x!==body.id);
 localStorage.setItem(stockkey,JSON.stringify(next));state=next;
 }else{const res=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const out=await res.json();if(!res.ok)throw Error(out.error||'Save failed.');state=out}}
function dataset(){return mode==='demo'?demo:state.products}
function bars(items){const max=Math.max(1,...items.map(x=>x[1]));return items.map(([n,v],i)=>`<div class="barrow"><span>${esc(n)}</span><div class="track"><div class="bar" style="width:${v*100/max}%;background:${palette[i%6]}"></div></div><b>${v}</b></div>`).join('')}
function overview(rows,previous,prevDay){
 const colours=counts(rows,'colour'),categories=counts(rows,'category'),med=median(rows),prior=new Map(previous.map(p=>[keyOf(p),p]));
 const added=rows.filter(p=>!prior.has(keyOf(p))).length,drops=rows.filter(p=>prior.has(keyOf(p))&&prior.get(keyOf(p)).price>p.price).length;
 const stats=[['Tracked SKUs',rows.length,'In selected snapshot'],['Median retail price',med===null?'—':money(med),'Across listed SKUs'],['Newly observed',prevDay?added:'—',prevDay?'Since '+prevDay:'Needs an earlier snapshot'],['Price drops',prevDay?drops:'—','Matching brand and SKU']];
 let at=0;const bands=colours.map(([c,n],i)=>{let start=at;at+=100*n/rows.length;return `${Object.hasOwn(swatches,c)?swatches[c]:palette[i%6]} ${start}% ${at}%`});
 const ranges=[['Under ₹1,500',0,1500],['₹1,500–2,499',1500,2500],['₹2,500–3,499',2500,3500],['₹3,500+',3500,Infinity]];
 return `<div class="banner"><div><small>ASSORTMENT BRIEF &nbsp; / &nbsp; ${esc(day||'—')}</small><h2>${rows.length?esc(categories[0][0])+' lead the assortment':'Your first assortment brief'}</h2><small>${rows.length?categories[0][1]+' of '+rows.length+' observed SKUs · '+esc(colours[0][0])+' is the most listed colour.':'Import a dated product file to begin.'}</small></div><div class="fabric"></div></div><div class="stats">${stats.map(([l,v,n])=>`<div class="stat"><span>${l}</span><strong>${v}</strong><small>${n}</small></div>`).join('')}</div>
 <div class="grid"><article class="card"><h2>Category mix</h2><p class="meta">Listed SKUs by product category</p>${bars(categories)}</article><article class="card"><h2>Colour palette</h2><p class="meta">Share of the observed assortment</p>${rows.length?`<div class="donutwrap"><div class="donut" style="background:conic-gradient(${bands.join(',')})"><i>${colours.length}</i></div><div class="legend">${colours.map(([c,n],i)=>`<div><i class="dot" style="background:${Object.hasOwn(swatches,c)?swatches[c]:palette[i%6]}"></i>${esc(c)}<b>${Math.round(n*100/rows.length)}%</b></div>`).join('')}</div></div>`:''}</article></div>
 <div class="grid"><article class="card"><h2>Price segments</h2><p class="meta">Product counts in Indian retail price bands</p>${bars(ranges.map(([label,lo,hi])=>[label,rows.filter(p=>p.price>=lo&&p.price<hi).length]))}</article><article class="card"><h2>Brand comparison</h2><p class="meta">Assortment breadth and typical ticket price</p><table><tr><th>Retailer</th><th>SKUs</th><th>Median</th></tr>${counts(rows,'brand').map(([b,n])=>`<tr><td>${esc(b)}</td><td>${n}</td><td>${money(median(rows.filter(p=>p.brand===b)))}</td></tr>`).join('')}</table></article></div>`}
function historyPanel(rows,previous){
 const groups=a=>a.reduce((map,p)=>{const k=JSON.stringify([p.category,p.colour]);map.set(k,(map.get(k)||0)+1);return map},new Map());
 const before=groups(previous);
 const changes=[...groups(rows)].map(([k,n])=>({pair:JSON.parse(k),n,old:before.get(k)||0,delta:n/rows.length-(before.get(k)||0)/previous.length})).filter(x=>x.delta>0.00001).sort((a,b)=>b.delta-a.delta).slice(0,3);
 const history=new Map();
 for(const p of dataset()){if(p.date>day||(brand&&p.brand!==brand)||(category&&p.category!==category))continue;if(!history.has(p.date))history.set(p.date,[]);history.get(p.date).push(p)}
 const dates=[...history.keys()].sort().slice(-6);
 return `<div class="grid"><article class="card"><h2>Sampling opportunities</h2><p class="meta">Category and colour combinations gaining share since the previous snapshot.</p>${previous.length&&changes.length?changes.map(x=>`<div class="signal"><strong>${esc(x.pair.join(' · '))}</strong><span>${x.old} → ${x.n} SKUs &nbsp; / &nbsp; +${(100*x.delta).toFixed(1)} percentage points</span></div>`).join(''):'<p class="empty">No measurable share gains across comparable observations.</p>'}</article><article class="card"><h2>Snapshot history</h2><p class="meta">Most recent observations through the selected date.</p><table><tr><th>Date</th><th>Listed SKUs</th><th>Median price</th></tr>${dates.reverse().map(d=>`<tr><td>${esc(d)}</td><td>${history.get(d).length}</td><td>${money(median(history.get(d)))}</td></tr>`).join('')}</table></article></div>`;
}
function researchPanel(){
 const params=new URLSearchParams(location.search);
 const requested=params.get('research')||'';
 return `<article class="card research"><h2>Research a brand</h2><p>Look up Indian retail listings and save a dated sample to My research.</p><form id="research-form" class="stack"><label>Retailer or brand name<input name="name" required maxlength="90" list="research-names" placeholder="e.g. Westside" value="${esc(requested)}"></label><datalist id="research-names">${options([...new Set(['Westside','Zara',...state.brands.map(b=>b.name)])],'')}</datalist><details${params.get('site')?' open':''}><summary>Retailer website for a new brand</summary><label>Official collection or product URL<input type="url" name="site" placeholder="https://" value="${esc(params.get('site')||'')}"></label></details><div><button class="primary">${local?'Find research':'Collect live results'}</button></div><small>${local?'This file can open saved research. Live collection runs in the local server.':'Westside works by name. For another store, enter its website once. Shopping search is available when a provider key is configured.'}</small><div id="research-status" role="status" aria-live="polite"></div></form></article>`;
}
function bindResearch(){
 const form=$('#research-form'),out=$('#research-status'),button=form.querySelector('button');
 form.onsubmit=async e=>{
  e.preventDefault();const data=new FormData(form),name=data.get('name').trim(),saved=state.brands.find(b=>b.name.toLowerCase()===name.toLowerCase()),url=data.get('site').trim()||saved?.url||'';
  if(!name)return;
  if(local){const target=new URL('http://127.0.0.1:4180/');target.searchParams.set('research',name);if(url)target.searchParams.set('site',url);target.hash='brands';
   const cached=name.toLowerCase()==='westside'&&typeof savedWestside!=='undefined'&&!data.get('site').trim();
   const existing=state.products.filter(p=>p.brand.toLowerCase()===name.toLowerCase());
   out.innerHTML=`<p>For fresh listings, start <b>Launch Loomfield.cmd</b> and open the live workspace.</p><a href="${esc(target.href)}">Open live research for ${esc(name)}</a>${cached?`<p>Saved Westside sample · ${esc(savedWestside.date)} · ${savedWestside.rows.length} SKUs</p><button type="button" id="cached">Use this dated sample</button>`:''}${existing.length?'<button type="button" id="existing">View my saved results</button>':''}`;
   if(cached)$('#cached').onclick=async()=>{try{await save('import',{csv:csv(savedWestside.rows)});showResearch('Westside',savedWestside.date,'Saved Westside sample · '+savedWestside.rows.length+' SKUs')}catch(err){out.textContent=err.message}};
   if(existing.length)$('#existing').onclick=()=>showResearch(existing[0].brand,existing.map(p=>p.date).sort().pop(),'Showing your saved observations.');
   return;
  }
  button.disabled=true;out.textContent='Reading the source and checking INR prices. This can take a minute.';
  try{const response=await fetch('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,url})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Research failed.');
   state=result.workspace;showResearch(result.brand,result.date,`${result.count} listings saved from ${result.source}.${result.skipped?' Pages without usable offers: '+result.skipped+'.':''}`);
  }catch(err){out.textContent=err.message;form.querySelector('details').open=true}finally{button.disabled=false}
 };
}
function showResearch(name,date,message){
 mode='real';brand=name;day=date;category=query='';page=0;location.hash='products';render();toast(message);
}
function render(){
 const view=Object.hasOwn(screens,location.hash.slice(1))?location.hash.slice(1):'overview';const all=dataset(),dates=[...new Set(all.map(p=>p.date))].sort().reverse(),brands=[...new Set(all.map(p=>p.brand))].sort();if(!dates.includes(day))day=dates[0]||'';
 for(const a of document.querySelectorAll('nav a'))a.classList.toggle('active',a.hash==='#'+view);
 $('#title').textContent=$('#crumb').textContent=screens[view][0];$('#intro').textContent=screens[view][1];
 const select=(id,label,opts)=>`<label>${label}<select id="${id}">${opts}</select></label>`;
 $('#filters').innerHTML=select('mode','Dataset',`<option value="demo"${selected(mode,'demo')}>Demonstration data</option><option value="real"${selected(mode,'real')}>My research</option>`)+(view==='brands'?'':select('day','Snapshot',options(dates,day))+select('brand','Retailer','<option value="">All retailers</option>'+options(brands,brand))+select('cat','Category','<option value="">All categories</option>'+options([...new Set(all.map(p=>p.category))].sort(),category)));
 $('#mode').onchange=e=>{mode=e.target.value;brand=category=day=query='';page=0;render()};
 const match=p=>(!brand||brand===p.brand)&&(!category||category===p.category);
 const rows=all.filter(p=>p.date===day&&match(p)),prevDay=dates[dates.indexOf(day)+1],previous=all.filter(p=>p.date===prevDay&&match(p));
 if(view!=='brands'){for(const id of ['day','brand','cat'])$('#'+id).onchange=e=>{if(id==='day')day=e.target.value;if(id==='brand')brand=e.target.value;if(id==='cat')category=e.target.value;page=0;render()}}
 const screen=$('#screen');if(view==='overview'){screen.innerHTML=overview(rows,previous,prevDay)+historyPanel(rows,previous);return}
 if(view==='brands'){const list=mode==='demo'?['Zara','Westside'].map(name=>({name,url:''})):state.brands;
 screen.innerHTML=researchPanel()+`<article class="card"><div class="cardhead"><h2>Tracked retailers</h2><button id="add">Add retailer</button></div><div class="scroll"><table><tr><th>Retailer</th><th>Website</th><th>Latest observation</th></tr>${list.map(b=>`<tr><td>${esc(b.name)}</td><td>${safeUrl(b.url)?`<a href="${esc(safeUrl(b.url))}" target="_blank" rel="noreferrer">${esc(new URL(b.url).hostname)}</a>`:'—'}</td><td>${esc(all.filter(p=>p.brand.toLowerCase()===b.name.toLowerCase()).map(p=>p.date).sort().pop()||'Awaiting import')}</td></tr>`).join('')}</table></div></article>`;$('#add').onclick=addRetailer;bindResearch();return}
 const pin=p=>mode+':'+keyOf(p),filtered=rows.filter(p=>(view!=='shortlist'||state.pins.includes(pin(p)))&&[p.name,p.sku,p.fabric,p.colour].join(' ').toLowerCase().includes(query.toLowerCase()));
 page=Math.max(0,Math.min(page,Math.ceil(filtered.length/20)-1));const slice=filtered.slice(page*20,page*20+20);
 screen.innerHTML=`<article class="card"><div class="actions"><input id="search" aria-label="Search products" placeholder="Search name, SKU, fabric or colour" value="${esc(query)}"><button id="export">Export CSV</button></div><div class="scroll"><table><tr><th>Product / SKU</th><th>Retailer</th><th>Category</th><th>Colour</th><th>Price</th><th>Sample</th></tr>${slice.map((p,i)=>`<tr><td><button class="detail" data-i="${i}">${esc(p.name)}</button><small>${esc(p.sku)}</small></td><td>${esc(p.brand)}</td><td>${esc(p.category)}</td><td>${esc(p.colour)}</td><td>${money(p.price)}</td><td><button class="pin" data-i="${i}" aria-pressed="${state.pins.includes(pin(p))}">${state.pins.includes(pin(p))?'★ Saved':'☆ Save'}</button></td></tr>`).join('')}</table></div>${filtered.length?'':'<p class="empty">No matching products in this snapshot.</p>'}<div class="actions"><small>${filtered.length} products · Page ${page+1} of ${Math.max(1,Math.ceil(filtered.length/20))}</small><div><button id="prev" ${page?'':'disabled'}>Previous</button> <button id="next" ${(page+1)*20>=filtered.length?'disabled':''}>Next</button></div></div></article>`;
 $('#search').oninput=e=>{query=e.target.value;page=0;render();$('#search').focus()};$('#prev').onclick=()=>{page--;render()};$('#next').onclick=()=>{page++;render()};$('#export').onclick=()=>download(`loomfield-${mode}-${day}.csv`,csv(filtered));
 for(const btn of screen.querySelectorAll('.pin'))btn.onclick=async()=>{const id=pin(slice[+btn.dataset.i]);btn.disabled=true;try{await save('pin',{id,on:!state.pins.includes(id)});render()}catch(e){btn.disabled=false;toast(e.message)}};
 for(const btn of screen.querySelectorAll('.detail'))btn.onclick=()=>{const p=slice[+btn.dataset.i];modal(`<h2>${esc(p.name)}</h2><table>${fields.filter(k=>p[k]&&k!=='product_url').map(k=>`<tr><th>${esc(k.replace('_',' '))}</th><td>${esc(p[k])}</td></tr>`).join('')}</table>${safeUrl(p.product_url)?`<a href="${esc(safeUrl(p.product_url))}" target="_blank" rel="noreferrer">Retailer product page</a>`:''}`)};
}
function addRetailer(){modal('<h2>Add retailer</h2><p>Save a retailer to My research. Its products appear after a feed or CSV import.</p><form id="addform" class="stack"><label>Retailer name<input name="name" required maxlength="90"></label><label>Website (optional)<input name="url" type="url" placeholder="https://"></label><button class="primary">Save retailer</button><div class="error"></div></form>');
 $('#addform').onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target),name=f.get('name').trim(),url=f.get('url').trim();if(!name||url&&!safeUrl(url))throw Error('Enter a retailer name and a valid website.');await save('brand',{name,url});mode='real';brand=category='';$('#modal').close();render()}catch(err){$('.error').textContent=err.message}}}
$('#import').onclick=()=>{modal('<h2>Import a snapshot</h2><p>Upload a UTF-8 CSV with one row per brand and SKU per date. Re-importing a matching row updates that observation.</p><div class="stack"><button id="template">Download example CSV</button><label>CSV file<input type="file" id="file" accept=".csv,text/csv"></label><small>Required columns: date, brand, sku, name, category, colour, price. Prices are in INR.</small><div id="result" role="status"></div><button id="commit" class="primary" disabled>Import to My research</button></div>');let raw='';
 $('#template').onclick=()=>download('snapshot-example.csv',csv([{date:'2026-12-15',brand:'Example Mill',sku:'S001',name:'Cotton shirt',category:'Casual shirts',colour:'Sage',price:1990,fabric:'Cotton'}]));
 $('#file').onchange=async e=>{const file=e.target.files[0];$('#commit').disabled=true;try{if(!file)return;if(file.size>7500000)throw Error('Choose a CSV smaller than 7.5 MB.');raw=await file.text();const rows=readCSV(raw);$('#result').textContent=rows.length+' valid observations ready to import.';$('#commit').disabled=false}catch(err){$('#result').textContent=err.message}};
 $('#commit').onclick=async()=>{try{$('#commit').disabled=true;await save('import',{csv:raw});mode='real';brand=category=day=query='';page=0;$('#modal').close();render();toast('Snapshot imported into My research.')}catch(err){$('#result').textContent=err.message;$('#commit').disabled=false}}};
window.onhashchange=()=>{page=0;query='';render()};
(async()=>{try{state=local?JSON.parse(localStorage.getItem(stockkey)||JSON.stringify(blank())):await(await fetch('/api/state')).json();mode=state.products.length||state.brands.length?'real':'demo';render()}catch(e){$('#intro').textContent='Unable to load the research workspace. '+e.message}})();

