const fields=['date','brand','sku','name','category','colour','price','department','fabric','pattern','fit','sizes','stock','list_price','season','product_url'];
function readCSV(raw){
 const rows=[];let row=[],cell='',quoted=false;
 const data=raw.replace(/^\uFEFF/,'');
 for(let i=0;i<data.length;i++){const ch=data[i];if(ch==='"'){if(quoted&&data[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
 else if(ch===','&&!quoted){row.push(cell.trim());cell=''}
 else if(ch==='\n'&&!quoted){row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell=''}else cell+=ch}
 if(quoted)throw Error('An opening quote is missing its closing quote.');
 row.push(cell.trim());if(row.some(Boolean))rows.push(row);
 const header=(rows.shift()||[]).map(s=>s.toLowerCase());for(const key of fields.slice(0,7))if(!header.includes(key))throw Error('Missing column: '+key);
 if(!rows.length)throw Error('Add at least one product row.');
 return rows.map((r,i)=>{const item=Object.fromEntries(fields.map(k=>[k,r[header.indexOf(k)]||'']));
 const date=new Date(item.date+'T00:00:00Z');
 if(r.length!==header.length||!fields.slice(0,7).every(k=>item[k])||!Number.isFinite(+item.price)||+item.price<=0||!/^\d{4}-\d{2}-\d{2}$/.test(item.date)||isNaN(date)||date.toISOString().slice(0,10)!==item.date)throw Error('Check row '+(i+2)+' for missing fields, a valid date and a positive INR price.');
 item.price=+item.price;return item});
}
const keyOf=p=>JSON.stringify([p.brand.toLowerCase(),p.sku]);
function merge(a,b){const map=new Map();for(const p of [...a,...b])map.set(JSON.stringify([p.date,keyOf(p)]),p);return [...map.values()]}
if(typeof module!=='undefined')module.exports={readCSV,merge,fields};
