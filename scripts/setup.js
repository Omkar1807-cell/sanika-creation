import { readFile } from 'node:fs/promises';
import { Pool } from '@neondatabase/serverless';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL in .env.local first.');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
try{await pool.query(await readFile(new URL('../server/schema.sql',import.meta.url),'utf8'));console.log('Database schema and original catalogue ready.');}finally{await pool.end();}
