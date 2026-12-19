import { randomUUID, randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { hashToken, newToken, sessionToken, sessionCookie, verifyPassword } from './auth.js';
const categories = ['Clothing','Personalized Gifts','Resin Art','Bouquets','Accessories','Gift Hampers','Chocolates'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const envelopeId = /^[a-f0-9]{32}$/;
const publicFields = 'id,name,cat,price,description AS "desc",asset,image_version,(image_data IS NOT NULL) AS img';
const json = (obj, status = 200, extra = {}) => Response.json(obj, {status, headers: {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff', ...extra}});
class Bad extends Error { constructor(message,status=400){super(message);this.status=status;} }
function str(v,max,label,required=false) {
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw new Bad(label + ' is invalid.');
  return v.trim();
}
function id(v) {if (!Number.isSafeInteger(v) || v <= 0 || v > 2147483647) throw new Bad('Invalid product ID.');return v;}
function ref(v) {if(typeof v!=='string'||!uuid.test(v))throw new Bad('Invalid reference.');return v;}
function photo(v) {
  if (typeof v !== 'string' || v.length > 700000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)) throw new Bad('Upload a valid JPEG under 500 KB.');
  const data = Buffer.from(v.slice(23), 'base64');
  if (data.length < 30 || data.length > 500000 || data[0] !== 255 || data[1] !== 216 || data[2] !== 255 || data.at(-2) !== 255 || data.at(-1) !== 217) throw new Bad('Invalid JPEG image.');
  // Require valid frame dimensions; refuse oversized/decompression-bomb images.
  let i=2, dimensions=false;
  while(i+4<data.length && data[i]===255){
    while(data[i]===255)i++;
    const marker=data[i++]; if(marker===0xda||marker===0xd9)break;
    if(i+2>data.length)break;
    const len=data.readUInt16BE(i); if(len<2||i+len>data.length)break;
    if ([0xc0,0xc1,0xc2].includes(marker) && len>=8) {const h=data.readUInt16BE(i+3),w=data.readUInt16BE(i+5);dimensions=w>0&&h>0&&w<=2000&&h<=2000;break;}
    i+=len;
  }
  if(!dimensions)throw new Bad('Invalid or oversized JPEG dimensions.');
  return v;
}
function product(d) {
  const name=str(d.name,60,'Product name',true), cat=str(d.cat,30,'Category',true), desc=str(d.desc??'',140,'Description');
  if(!categories.includes(cat))throw new Bad('Choose a valid category.');
  if(typeof d.price!=='number'||!Number.isFinite(d.price)||d.price<0||d.price>1000000||Math.abs(d.price*100-Math.round(d.price*100))>0.000001)throw new Bad('Enter a valid price (0 for price on request).');
  return [name,cat,d.price,desc];
}
const productView = p => ({id:p.id,name:p.name,cat:p.cat,price:Number(p.price),desc:p.desc,image:p.img?'/api/shop?img='+p.id+'&v='+p.image_version:p.asset||''});
const limitActions={login:[5,900],order:[20,3600],enquiry:[30,3600],lifafa:[10,3600],lifafaGet:[120,3600]};
function requestIP(req) {return (req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-real-ip') || 'local').split(',')[0].trim();}
export function createShop(db, {passwordHash, secure=true}={}) {
  const q=(sql,params=[])=>db.query(sql,params);
  async function rate(req,action) {
    const [max,seconds]=limitActions[action];
    const bucket=hashToken(action+':'+requestIP(req));
    const [r]=await q(`INSERT INTO rate_limits(bucket,hits,expires_at) VALUES ($1,1,now()+($2::int*interval '1 second'))
      ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN rate_limits.expires_at<=now() THEN 1 ELSE LEAST(rate_limits.hits+1,1000000) END,
      expires_at=CASE WHEN rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE rate_limits.expires_at END RETURNING hits`,[bucket,seconds]);
    if(r.hits>max)throw new Bad('Too many requests. Please try again later.',429);
    if(Math.random()<0.03) await q('DELETE FROM rate_limits WHERE expires_at < now()');
    return bucket;
  }
  async function auth(req) {
    const token=sessionToken(req);
    if(!token||!(await q('SELECT token_hash FROM admin_sessions WHERE token_hash=$1 AND expires_at>now()',[hashToken(token)])).length)throw new Bad('Please log in again.',401);
    return hashToken(token);
  }
  return async function handle(req) {
    try{
      const url=new URL(req.url);
      if(req.method==='GET'){
        const match=url.searchParams.get('img');
        if(!match||!/^\d{1,10}$/.test(match))return json({error:'Not found'},404);
        const n=id(Number(match));
        const [p]=await q('SELECT image_data FROM products WHERE id=$1 AND NOT archived',[n]);
        if(!p?.image_data)return json({error:'Image not found'},404);
        return new Response(Buffer.from(p.image_data.slice(23),'base64'),{headers:{'Content-Type':'image/jpeg','Cache-Control':'public,max-age=300','X-Content-Type-Options':'nosniff'}});
      }
      if(req.method!=='POST')return json({error:'Method not allowed'},405,{Allow:'GET, POST'});
      if(req.headers.get('origin')&&req.headers.get('origin')!==url.origin)throw new Bad('Cross-origin request blocked.',403);
      if(req.headers.get('sec-fetch-site')==='cross-site')throw new Bad('Cross-origin request blocked.',403);
      if(!req.headers.get('content-type')?.startsWith('application/json'))throw new Bad('JSON required.',415);
      if(Number(req.headers.get('content-length'))>750000)throw new Bad('Request too large.',413);
      const raw=await req.text();if(raw.length>750000)throw new Bad('Request too large.',413);
      let d;try{d=JSON.parse(raw)}catch{throw new Bad('Invalid JSON.')}
      if(!d||typeof d!=='object'||Array.isArray(d)||typeof d.a!=='string')throw new Bad('Invalid request.');
      const a=d.a;
      if(a==='products')return json((await q('SELECT '+publicFields+' FROM products WHERE NOT archived ORDER BY id')).map(productView));
      if(Object.hasOwn(limitActions,a))await rate(req,a);
      if(a==='login'){
        if(!await verifyPassword(d.p,passwordHash))throw new Bad('Incorrect password.',401);
        await q('DELETE FROM rate_limits WHERE bucket=$1',[hashToken('login:'+requestIP(req))]);
        await q('DELETE FROM admin_sessions WHERE expires_at<=now()');
        const token=newToken();
        const previous=sessionToken(req);
        if(previous)await q('DELETE FROM admin_sessions WHERE token_hash=$1',[hashToken(previous)]);
        await q("INSERT INTO admin_sessions(token_hash,expires_at) VALUES($1,now()+interval '30 minutes')",[hashToken(token)]);
        return json({ok:true,expiresIn:1800},200,{'Set-Cookie':sessionCookie(token,secure)});
      }
      if(a==='logout'){
        const token=sessionToken(req);if(token)await q('DELETE FROM admin_sessions WHERE token_hash=$1',[hashToken(token)]);
        return json({ok:true},200,{'Set-Cookie':sessionCookie('',secure,0)});
      }
      if(a==='order'){
        const key=ref(d.key);
        const [previous]=await q('SELECT id,items,total FROM orders WHERE request_key=$1',[key]);
        if(previous)return json({...previous,total:Number(previous.total)});
        if(!Array.isArray(d.items)||d.items.length<1||d.items.length>30)throw new Bad('Select 1–30 products.');
        const items=d.items.map(x=>{if(!x||!Number.isInteger(x.qty)||x.qty<1||x.qty>99)throw new Bad('Invalid quantity.');return {id:id(x.id),qty:x.qty};});
        if(new Set(items.map(x=>x.id)).size!==items.length)throw new Bad('Duplicate item.');
        // Price snapshots and insert are one SQL statement; client prices are never used.
        const [o]=await q(`WITH wanted AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id int,qty int)),
          matched AS (SELECT p.id,p.name,p.price,w.qty FROM wanted w JOIN products p USING(id) WHERE NOT p.archived AND p.price>0),
          totals AS (SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'price',price,'qty',qty) ORDER BY id) items, sum(price*qty) total FROM matched HAVING count(*)=$2)
          INSERT INTO orders(id,items,total,request_key) SELECT $3,items,total,$4 FROM totals
          ON CONFLICT(request_key) DO NOTHING RETURNING id,items,total`,[JSON.stringify(items),items.length,randomUUID(),key]);
        if(o)return json({...o,total:Number(o.total)},201);
        const [duplicate]=await q('SELECT id,items,total FROM orders WHERE request_key=$1',[key]);
        if(duplicate)return json({...duplicate,total:Number(duplicate.total)});
        throw new Bad('A product is no longer available or needs a price enquiry. Refresh your bag.',409);
      }
      if(a==='enquiry'){
        let p=null;if(d.id!=null){[p]=await q('SELECT id,name FROM products WHERE id=$1 AND NOT archived',[id(d.id)]);if(!p)throw new Bad('Product not found.',404);}
        const key=randomUUID();await q('INSERT INTO enquiries(id,product_id,product_name) VALUES($1,$2,$3)',[key,p?.id??null,p?.name??null]);return json({id:key,product:p?.name??null},201);
      }
      if(a==='lifafa'){
        const key=ref(d.key),to=str(d.to??'',50,'Recipient'),from=str(d.from??'',50,'Sender'),msg=str(d.msg,500,'Message',true);
        let [r]=await q('INSERT INTO envelopes(id,recipient,sender,message,request_key) VALUES($1,$2,$3,$4,$5) ON CONFLICT(request_key) DO NOTHING RETURNING id',[randomBytes(16).toString('hex'),to,from,msg,key]);
        if(!r)[r]=await q('SELECT id FROM envelopes WHERE request_key=$1',[key]);
        const link=url.origin+'/?l='+r.id;
        return json({id:r.id,link,qr:await QRCode.toDataURL(link,{width:500,margin:2})},201);
      }
      if(a==='lifafaGet'){
        if(typeof d.id!=='string'||!envelopeId.test(d.id))throw new Bad('Envelope not found.',404);
        const [r]=await q('SELECT recipient,sender,message,approved FROM envelopes WHERE id=$1',[d.id]);
        if(!r)throw new Bad('Envelope not found.',404);
        return json(r.approved?{ok:true,to:r.recipient,from:r.sender,msg:r.message}:{ok:false});
      }
      await auth(req);
      if(a==='session')return json({ok:true});
      if(a==='add'||a==='edit'){
        const values=product(d);
        const img=d.img?photo(d.img):null;
        if(a==='add'){
          const [r]=await q('INSERT INTO products(name,cat,price,description,image_data,image_version) VALUES($1,$2,$3,$4,$5,1) RETURNING id',[...values,img]);return json(r,201);
        }
        const [r]=await q(`UPDATE products SET name=$1,cat=$2,price=$3,description=$4,
          image_data=CASE WHEN $6::boolean THEN NULL WHEN $5::text IS NOT NULL THEN $5 ELSE image_data END,
          asset=CASE WHEN $6::boolean OR $5::text IS NOT NULL THEN NULL ELSE asset END,
          image_version=image_version+CASE WHEN $6::boolean OR $5::text IS NOT NULL THEN 1 ELSE 0 END,updated_at=now()
          WHERE id=$7 AND NOT archived RETURNING id`,[...values,img,d.removeImage===true,id(d.id)]);
        if(!r)throw new Bad('Product not found.',404);return json(r);
      }
      if(a==='del'){const r=await q('UPDATE products SET archived=true,image_data=NULL,updated_at=now() WHERE id=$1 AND NOT archived RETURNING id',[id(d.id)]);if(!r.length)throw new Bad('Product not found.',404);return json({ok:true});}
      const page=Number.isInteger(d.page)&&d.page>=0&&d.page<=10000?d.page:0;
      if(a==='orders')return json((await q('SELECT id,created_at AS t,items,total,status,paid FROM orders ORDER BY created_at DESC LIMIT 50 OFFSET $1',[page*50])).map(r=>({...r,total:Number(r.total)})));
      if(a==='enquiries')return json(await q('SELECT id,created_at AS t,product_name,status FROM enquiries ORDER BY created_at DESC LIMIT 50 OFFSET $1',[page*50]));
      if(a==='lifafas')return json(await q('SELECT id,created_at AS t,recipient AS "to",sender AS "from",message AS msg,approved AS ok FROM envelopes ORDER BY created_at DESC LIMIT 50 OFFSET $1',[page*50]));
      if(a==='orderStatus'||a==='okOrder'){
        const key=ref(d.id);let rows;
        if(a==='okOrder'){if(typeof d.paid!=='boolean')throw new Bad('Invalid payment status.');rows=await q('UPDATE orders SET paid=$2 WHERE id=$1 RETURNING id',[key,d.paid]);}
        else {if(!['pending','confirmed','completed','cancelled'].includes(d.status))throw new Bad('Invalid order status.');rows=await q('UPDATE orders SET status=$2 WHERE id=$1 RETURNING id',[key,d.status]);}
        if(!rows.length)throw new Bad('Order not found.',404);return json({ok:true});
      }
      if(a==='enquiryStatus'){
        if(!['new','handled'].includes(d.status))throw new Bad('Invalid enquiry status.');
        if(!(await q('UPDATE enquiries SET status=$2 WHERE id=$1 RETURNING id',[ref(d.id),d.status])).length)throw new Bad('Enquiry not found.',404);return json({ok:true});
      }
      if(a==='okLifafa'){
        if(typeof d.id!=='string'||!envelopeId.test(d.id)||typeof d.ok!=='boolean')throw new Bad('Invalid envelope.');
        if(!(await q('UPDATE envelopes SET approved=$2 WHERE id=$1 RETURNING id',[d.id,d.ok])).length)throw new Bad('Envelope not found.',404);return json({ok:true});
      }
      throw new Bad('Unknown action.',400);
    }catch(e){
      if(e instanceof Bad)return json({error:e.message},e.status,e.status===429?{'Retry-After':'900'}:{});
      console.error('Shop handler failed:',e?.code||e?.name||'unknown');
      return json({error:'Service temporarily unavailable. Please contact Sanika Creation on WhatsApp.'},503);
    }
  };
}
