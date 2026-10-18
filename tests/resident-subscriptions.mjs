// Run: node tests/resident-subscriptions.mjs /absolute/path/to/@electric-sql/pglite/dist/index.js
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
const { PGlite } = await import(process.argv[2] || '@electric-sql/pglite');
const db = new PGlite();
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE TABLE auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth,public,storage TO authenticated,anon,service_role;
CREATE TABLE storage.objects(id uuid primary key, bucket_id text, owner uuid);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
-- Like Supabase: new public tables and functions are granted to the API roles.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;`);
for (const file of (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f=>f.endsWith('.sql')).sort()) await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
const admin='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', one='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', two='cccccccc-cccc-4ccc-cccc-cccccccccccc';
await db.query(`INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ($1,'admin@test.demo','{"full_name":"Admin"}'),($2,'one@test.demo','{"full_name":"Resident One"}'),($3,'two@test.demo','{"full_name":"Resident Two"}');`,[admin,one,two]);
await db.query(`INSERT INTO public.user_roles(user_id,role) VALUES($1,'admin')`,[admin]);
async function actor(id,role='authenticated'){await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id??'']);await db.exec('SET ROLE '+role);}
async function rpc(sql,args=[]){return (await db.query(sql,args)).rows[0]?.result;}
async function fails(sql,args,match){await assert.rejects(()=>db.query(sql,args),match);}
async function service(sql,args=[]){await actor(null,'service_role');return db.query(sql,args);}
const claim=(uid,building)=>db.query(`INSERT INTO public.claims(building_id,created_by,title) VALUES($1,$2,'Pérdida') RETURNING id`,[building,uid]);

await actor(admin);
const {building_id}=await rpc(`SELECT public.create_building_with_units('Edificio Pago','Calle 1',ARRAY['1A','2B']) result`);
for (const [uid,label] of [[one,'1A'],[two,'2B']]) {
  await actor(admin);const {code}=await rpc(`SELECT public.create_unit_invitation((SELECT id FROM public.units WHERE building_id=$1 AND label=$2),'inquilino') result`,[building_id,label]);
  await actor(uid);await rpc('SELECT public.accept_unit_invitation($1) result',[code]);
}

await actor(one);
assert.equal((await db.query('SELECT enabled FROM public.billing_settings')).rows[0].enabled,false,'Billing starts disabled');
assert.equal((await claim(one,building_id)).rows.length,1,'Claims work while billing is disabled');
await fails(`SELECT public.set_billing_settings(true,1000,'X')`,[],/Solo la administración/);
await fails('UPDATE public.billing_settings SET enabled=false',[],/permission denied/);
await fails(`INSERT INTO public.resident_subscriptions(user_id,mp_preapproval_id,status,amount_ars,payer_email) VALUES($1,'forged','authorized',1,'x@y.z')`,[one],/permission denied/);
await fails('SELECT public.admin_resident_subscriptions()',[],/Acceso no autorizado/);
await fails('SELECT * FROM public.mercadopago_connection',[],/permission denied/);
await fails('SELECT public.admin_mercadopago_status()',[],/Acceso no autorizado/);

await actor(admin);
assert.equal(await rpc('SELECT public.admin_mercadopago_status() result'),null,'No linked account yet');
await fails(`SELECT public.set_billing_settings(true,1000,'Abono')`,[],/Vinculá una cuenta de Mercado Pago/);
await service(`INSERT INTO public.mercadopago_connection(mp_user_id,nickname,email,access_token,refresh_token,expires_at,connected_by) VALUES('123','CONSORCIO','cobros@test.demo','APP_USR-secret','TG-secret',now()+interval '180 days',$1)`,[admin]);
await actor(admin);
await fails('SELECT access_token FROM public.mercadopago_connection',[],/permission denied/,'Tokens are server-only, even for admins');
const status=await rpc('SELECT public.admin_mercadopago_status() result');
assert.equal(status.nickname,'CONSORCIO');assert.equal(status.mp_user_id,'123');
assert.ok(!JSON.stringify(status).includes('secret'),'Status never exposes tokens');
await fails(`SELECT public.set_billing_settings(true,0,'Abono')`,[],/mayor a cero/);
await fails(`SELECT public.set_billing_settings(true,1000,'   ')`,[],/descripción/);
await db.query(`SELECT public.set_billing_settings(true,15000.456,' Abono mensual ')`);
const settings=(await db.query('SELECT enabled,amount_ars::text amount,reason FROM public.billing_settings')).rows[0];
assert.deepEqual(settings,{enabled:true,amount:'15000.46',reason:'Abono mensual'});
assert.equal((await claim(admin,building_id)).rows.length,1,'Admins never pay');

await actor(one);
await fails('INSERT INTO public.claims(building_id,created_by,title) VALUES($1,$2,\'X\')',[building_id,one],/row-level security/);
await service(`INSERT INTO public.resident_subscriptions(user_id,mp_preapproval_id,status,amount_ars,payer_email) VALUES($1,'pre-pending','pending',15000.46,'one@test.demo')`,[one]);
await actor(one);
await fails('INSERT INTO public.claims(building_id,created_by,title) VALUES($1,$2,\'X\')',[building_id,one],/row-level security/,'Pending does not grant access');
await service(`UPDATE public.resident_subscriptions SET status='authorized' WHERE mp_preapproval_id='pre-pending'`);
await actor(one);
assert.equal((await claim(one,building_id)).rows.length,1,'Authorized subscription grants access');
assert.equal((await db.query('SELECT * FROM public.resident_subscriptions')).rows.length,1,'Resident sees own subscription');
await fails(`UPDATE public.resident_subscriptions SET status='authorized'`,[],/permission denied/);

await actor(two);
assert.equal((await db.query('SELECT * FROM public.resident_subscriptions')).rows.length,0,'Residents cannot see others');
await fails('INSERT INTO public.claims(building_id,created_by,title) VALUES($1,$2,\'X\')',[building_id,two],/row-level security/,'Payment is per user');

await actor(admin);
const list=await rpc('SELECT public.admin_resident_subscriptions() result');
assert.deepEqual(list.map(r=>[r.full_name,r.status,r.units]),[['Resident One','authorized',['Edificio Pago · 1A']],['Resident Two',null,['Edificio Pago · 2B']]]);

await service(`UPDATE public.resident_subscriptions SET status='cancelled' WHERE mp_preapproval_id='pre-pending'`);
await actor(one);
await fails('INSERT INTO public.claims(building_id,created_by,title) VALUES($1,$2,\'X\')',[building_id,one],/row-level security/,'Cancelled removes access');

await actor(admin);await db.query(`SELECT public.set_billing_settings(false,15000,'Abono mensual')`);
await actor(two);
assert.equal((await claim(two,building_id)).rows.length,1,'Disabling billing restores access');
await actor(null,'anon');await fails('SELECT public.has_paid_access($1)',[one],/permission denied/);
await db.close();console.log('PASS: billing disabled by default, linked account required and tokens server-only, admin-only settings, server-only subscription writes, claim gating by authorized subscription, per-user access, privacy and admin overview.');
