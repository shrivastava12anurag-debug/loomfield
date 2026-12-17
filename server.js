const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {readCSV}=require('./data.js');
const {collect,shopping}=require('./research.js');
const runningResearch=new Set();
const base=__dirname;
const db=new DatabaseSync(process.env.LOOMFIELD_DB||path.join(base,'loomfield.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS products(day TEXT,brand TEXT,sku TEXT,payload TEXT,PRIMARY KEY(day,brand,sku)); CREATE TABLE IF NOT EXISTS brands(name TEXT PRIMARY KEY COLLATE NOCASE, url TEXT); CREATE TABLE IF NOT EXISTS pins(id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS syncs(name TEXT PRIMARY KEY, day TEXT)');
const insert=db.prepare('INSERT OR REPLACE INTO products VALUES(?,?,?,?)');
const addBrand=db.prepare('INSERT OR IGNORE INTO brands VALUES(?,?)');
function importRows(rows){db.exec('BEGIN');try{for(const p of rows){insert.run(p.date,p.brand.toLowerCase(),p.sku,JSON.stringify(p));addBrand.run(p.brand,'')}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
function state(){return {products:db.prepare('SELECT payload FROM products').all().map(r=>JSON.parse(r.payload)),brands:db.prepare('SELECT * FROM brands ORDER BY name').all(),pins:db.prepare('SELECT id FROM pins').all().map(r=>r.id)}}
const port=Number(process.env.PORT||4180);
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/data.js':'data.js','/app.js':'app.js','/westside-snapshot.js':'westside-snapshot.js'};
http.createServer(async(req,res)=>{try{
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){const f=files[req.url];res.setHeader('Content-Type',({'html':'text/html','css':'text/css','js':'text/javascript'})[f.split('.').pop()]+'; charset=utf-8');return res.end(fs.readFileSync(path.join(base,f)))}
 res.setHeader('Content-Type','application/json');
 if(req.method==='GET'&&req.url==='/api/state')return res.end(JSON.stringify(state()));
 if(req.method!=='POST'||!['/api/import','/api/brand','/api/pin','/api/research'].includes(req.url)){res.writeHead(404);return res.end('{}')}
 if(req.headers.origin!==`http://127.0.0.1:${port}`&&req.headers.origin!==`http://localhost:${port}`){res.writeHead(403);return res.end('{}')}
 let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>8e6)throw Error('Import limit is 8 MB.');chunks.push(c)}const body=JSON.parse(Buffer.concat(chunks).toString());
 if(req.url==='/api/import')importRows(readCSV(body.csv));
 if(req.url==='/api/research'){
  const input=typeof body.name==='string'?body.name.trim():'';
  if(!input||input.length>90)throw Error('Enter a retailer name of up to 90 characters.');
  const saved=db.prepare('SELECT * FROM brands WHERE name=? COLLATE NOCASE').get(input);
  const key=input.toLowerCase(),name=saved?.name||(key==='westside'?'Westside':key==='zara'?'Zara':input);
  if(runningResearch.has(key))throw Error('Research for this brand is already running.');
  runningResearch.add(key);
  try {
   const url=body.url?.trim()||saved?.url||(key==='westside'?'https://www.westside.com/':'');
   const useShopping=key==='zara'||(url&&/(^|\.)zara\.com$/i.test(new URL(url).hostname));
   if(useShopping&&!process.env.SERPAPI_KEY)throw Error('For Zara, configure SERPAPI_KEY for Indian shopping results or import an approved catalogue CSV.');
   const result=url&&!useShopping?await collect(name,url):await shopping(name);
   importRows(result.rows);
   if(result.url)db.prepare('UPDATE brands SET url=? WHERE name=? COLLATE NOCASE').run(result.url,name);
   return res.end(JSON.stringify({workspace:state(),brand:name,date:result.date,count:result.rows.length,skipped:result.skipped,source:result.source}));
  }finally{runningResearch.delete(key)}
 }
 if(req.url==='/api/brand'){if(!body.name?.trim())throw Error('Enter a brand name.');db.prepare('INSERT INTO brands VALUES(?,?) ON CONFLICT(name) DO UPDATE SET url=excluded.url').run(body.name.trim(),body.url||'')}
 if(req.url==='/api/pin'){if(typeof body.id!=='string')throw Error('Missing product.');db.prepare(body.on?'INSERT OR IGNORE INTO pins VALUES(?)':'DELETE FROM pins WHERE id=?').run(body.id)}
 res.end(JSON.stringify(state()));
 }catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}))}
}).listen(port,'127.0.0.1',()=>console.log(`Loomfield: http://127.0.0.1:${port}`));
let syncing=false;
async function sync(){const file=path.join(base,'feeds.json');if(syncing||!fs.existsSync(file))return;syncing=true;
 try{for(const feed of JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))){try{const day=new Date().toISOString().slice(0,10);
 if(db.prepare('SELECT day FROM syncs WHERE name=?').get(feed.url)?.day===day)continue;
 if(new URL(feed.url).protocol!=='https:')throw Error('Feed must use HTTPS.');
 const response=await fetch(feed.url,{signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error('HTTP '+response.status);
 const rows=readCSV(await response.text());importRows(rows);db.prepare('INSERT OR REPLACE INTO syncs VALUES(?,?)').run(feed.url,day)
 }catch(e){console.error('Feed import failed:',e.message)}}
 }catch(e){console.error('Feed configuration:',e.message)}finally{syncing=false}}
sync();setInterval(sync,3600000).unref();

