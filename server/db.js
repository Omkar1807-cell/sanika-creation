import { neon } from '@neondatabase/serverless';
export function productionDb() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  const sql = neon(process.env.DATABASE_URL);
  return { query: (text, params = []) => sql.query(text, params) };
}
