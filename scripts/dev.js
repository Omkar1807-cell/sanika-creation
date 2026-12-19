import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { createShop } from '../server/shop.js';
import { productionDb } from '../server/db.js';
const database=process.env.DATABASE_URL?null:new PGlite('.local-db');
if(database)await database.exec(await readFile(new URL('../server/schema.sql',import.meta.url),'utf8'));
const db=database?{query:async (s,p)=> (await database.query(s,p)).rows}:productionDb();
const handler=createShop(db,{passwordHash:process.env.ADMIN_PASSWORD_HASH,secure:false});
const root=resolve('public'),port=Number(process.env.PORT||3000);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.txt':'text/plain'};
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost:'+port);
    if(url.pathname==='/api/shop'){
      const chunks=[];let size=0;
      for await(const c of req){size+=c.length;if(size>750000){res.writeHead(413);res.end();return;}chunks.push(c);}
      const headers=new Headers(req.headers);headers.delete('x-vercel-forwarded-for');headers.set('x-real-ip',req.socket.remoteAddress||'local');
      const response=await handler(new Request(url,{method:req.method,headers,body:req.method==='GET'||req.method==='HEAD'?undefined:Buffer.concat(chunks)}));
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
    if(!path.startsWith(root+sep))throw new Error('Not found');
    const content=await readFile(path);res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'});res.end(content);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Sanika Creation: http://localhost:'+port+(database?' (local persistent database)':'')));
