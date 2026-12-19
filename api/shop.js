import { productionDb } from '../server/db.js';
import { createShop } from '../server/shop.js';
let handler;
async function dispatch(req){
  try {
    handler ||= createShop(productionDb(), {passwordHash:process.env.ADMIN_PASSWORD_HASH,secure:true});
    return await handler(req);
  } catch {
    console.error('Shop database configuration required');
    return Response.json({error:'Shop backend is not configured.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
export const GET = dispatch;
export const POST = dispatch;
