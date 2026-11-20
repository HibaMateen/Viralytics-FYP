//filesystem
import fs from 'node:fs';
//properly manage file and folder
import path from 'node:path';
import pool from './db.js';

const client = await pool.connect();

await client.query(`
  CREATE TABLE IF NOT EXISTS public.schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);

const dir = path.join(import.meta.dirname, 'migrations');
//folder ki respective files return karta hai 
const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();

for (const f of files) {
  const done = await client.query('SELECT 1 FROM public.schema_migrations WHERE name = $1', [f]);
  if (done.rowCount) continue;
  await client.query('BEGIN');
  try {
    await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    await client.query('INSERT INTO public.schema_migrations (name) VALUES ($1)', [f]);
    await client.query('COMMIT');
    console.log('applied', f);
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('failed', f, e.message);
    process.exit(1);
  }
}

client.release();
await pool.end();