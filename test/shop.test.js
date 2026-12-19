import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createShop } from '../server/shop.js';
import { makePasswordHash } from '../server/auth.js';
let db,handle,cookie,product,order,enquiry,envelope;
const origin='https://shop.example';
const pass='test-only-password-not-for-deployment';
async function call(a,data={},opts={}){
 const headers={'content-type':'application/json',origin,'x-vercel-forwarded-for':opts.ip||'192.0.2.1',...(opts.cookie?{cookie:opts.cookie}:{}),...opts.headers};
 const r=await handle(new Request(origin+'/api/shop',{method:'POST',headers,body:JSON.stringify({a,...data})}));
 return {status:r.status,headers:r.headers,body:await r.json()};
}
before(async()=>{
 db=new PGlite();await db.exec(await readFile(new URL('../server/schema.sql',import.meta.url),'utf8'));
 handle=createShop({query:async(s,p)=>(await db.query(s,p)).rows},{passwordHash:await makePasswordHash(pass)});
});
after(async()=>{await db?.close()});
test('original 19 products served, including price-on-request',async()=>{
 const r=await call('products');assert.equal(r.status,200);assert.equal(r.body.length,19);assert.equal(r.body.find(x=>x.id===7).price,0);assert.match(r.body[0].image,/^\/assets\//);
});
test('admin writes and private reads require authenticated session',async()=>{
 for(const a of ['add','edit','del','orders','enquiries','lifafas','okOrder','okLifafa','session'])assert.equal((await call(a)).status,401);
 assert.equal((await call('login',{p:'bad'})).status,401);
 const r=await call('login',{p:pass});assert.equal(r.status,200);const c=r.headers.get('set-cookie');assert.match(c,/HttpOnly/);assert.match(c,/SameSite=Strict/);assert.match(c,/Secure/);cookie=c.split(';')[0];
 assert.equal((await call('session',{}, {cookie})).status,200);assert.equal((await call('session',{}, {cookie:cookie+'x'})).status,401);
});
test('cross-site and malformed requests rejected',async()=>{
 assert.equal((await call('del',{id:1},{cookie,headers:{origin:'https://attacker.example'}})).status,403);
 assert.equal((await call('products',{}, {headers:{'content-type':'text/plain'}})).status,415);
});
test('add image, edit starter and newly added product, invalid image and price rejected',async()=>{
 const sample=await readFile(new URL('../public/assets/edac025538942bca.jpg',import.meta.url));
 const base={name:'Test product',cat:'Clothing',price:120,desc:'Description',img:'data:image/jpeg;base64,'+sample.toString('base64')};
 const r=await call('add',base,{cookie});assert.equal(r.status,201,JSON.stringify(r.body));product=r.body.id;
 assert.equal((await call('add',{...base,img:'data:image/jpeg;base64,AAAA'},{cookie})).status,400);
 assert.equal((await call('add',{...base,price:-1},{cookie})).status,400);
 const img=await handle(new Request(origin+'/api/shop?img='+product));assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/jpeg');assert.deepEqual(Buffer.from(await img.arrayBuffer()),sample);
 const e=await call('edit',{id:1,name:'Original edited',cat:'Clothing',price:150,desc:'Updated'},{cookie});assert.equal(e.status,200);
 const updated=await call('edit',{...base,id:product,price:135,img:''},{cookie});assert.equal(updated.status,200);
 const l=(await call('products')).body;assert.equal(l.find(p=>p.id===1).price,150);assert.equal(l.find(p=>p.id===product).price,135);
});
test('order snapshots real prices, rejects unavailable items and duplicate quantities, idempotent and concurrent',async()=>{
 const key=randomUUID(),data={key,items:[{id:product,qty:2,price:1,name:'tampered'},{id:1,qty:1,price:1}]};
 const r=await call('order',data);assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.total,420);order=r.body.id;
 assert.equal((await call('order',data)).body.id,order);
 assert.equal((await call('order',{key:randomUUID(),items:[{id:7,qty:1}]})).status,409);
 assert.equal((await call('order',{key:randomUUID(),items:[{id:1,qty:0}]})).status,400);
 const other=await Promise.all([1,2,3].map(()=>call('order',{key:randomUUID(),items:[{id:1,qty:1}]})));
 assert.ok(other.every(x=>x.status===201));assert.equal((await call('orders',{}, {cookie})).body.length,4);
 assert.equal((await call('orderStatus',{id:order,status:'confirmed'},{cookie})).status,200);
 assert.equal((await call('okOrder',{id:order,paid:true},{cookie})).status,200);
 const saved=(await call('orders',{}, {cookie})).body.find(x=>x.id===order);assert.equal(saved.status,'confirmed');assert.equal(saved.paid,true);
});
test('enquiries store product/general refs and owner can mark handled',async()=>{
 const r=await call('enquiry',{id:7});assert.equal(r.status,201);enquiry=r.body.id;
 assert.equal((await call('enquiry')).status,201);
 assert.equal((await call('enquiryStatus',{id:enquiry,status:'handled'},{cookie})).status,200);
 assert.equal((await call('enquiries',{}, {cookie})).body.find(x=>x.id===enquiry).status,'handled');
});
test('private envelopes generated with local QR, approval required, owner can revoke',async()=>{
 const data={key:randomUUID(),to:'Recipient',from:'Sender',msg:'A private message'};
 const r=await call('lifafa',data);assert.equal(r.status,201);assert.match(r.body.qr,/^data:image\/png;base64,/);envelope=r.body.id;
 assert.equal((await call('lifafa',data)).body.id,envelope);
 assert.deepEqual((await call('lifafaGet',{id:envelope})).body,{ok:false});
 assert.equal((await call('okLifafa',{id:envelope,ok:true},{cookie})).status,200);
 assert.equal((await call('lifafaGet',{id:envelope})).body.msg,data.msg);
 assert.equal((await call('okLifafa',{id:envelope,ok:false},{cookie})).status,200);
 assert.deepEqual((await call('lifafaGet',{id:envelope})).body,{ok:false});
});
test('archive and re-run migration without resurrecting removed starter',async()=>{
 assert.equal((await call('del',{id:1},{cookie})).status,200);
 await db.exec(await readFile(new URL('../server/schema.sql',import.meta.url),'utf8'));
 assert.ok(!(await call('products')).body.some(p=>p.id===1));
 assert.equal((await call('order',{key:randomUUID(),items:[{id:1,qty:1}]})).status,409);
});
test('rate limiting is per-IP and cannot lock the whole website',async()=>{
 for(let i=0;i<5;i++)assert.equal((await call('login',{p:'bad'},{ip:'192.0.2.2'})).status,401);
 assert.equal((await call('login',{p:pass},{ip:'192.0.2.2'})).status,429);
 assert.equal((await call('products',{}, {ip:'192.0.2.2'})).status,200);
 assert.equal((await call('login',{p:pass},{ip:'192.0.2.3'})).status,200);
});
test('logout revokes token and expired sessions rejected',async()=>{
 assert.equal((await call('logout',{}, {cookie})).status,200);
 assert.equal((await call('session',{}, {cookie})).status,401);
 const r=await call('login',{p:pass});cookie=r.headers.get('set-cookie').split(';')[0];
 await db.query("UPDATE admin_sessions SET expires_at=now()-interval '1 second'");
 assert.equal((await call('session',{}, {cookie})).status,401);
});
