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

// Server key (NEXA_SERVER_KEY) instead of service_role. The test swaps in a known key.
await db.exec('RESET ROLE');await db.query(`UPDATE public.nexa_server_key SET key_hash=sha256(convert_to('test-server-key','UTF8'))`);
const K='test-server-key';
await service('DELETE FROM public.mercadopago_connection');
for (const who of [[null,'anon'],[one],[admin]]) {
  await actor(...who);
  await fails('SELECT * FROM public.nexa_server_key',[],/permission denied/);
  await fails('SELECT public.nexa_server_check($1)',[K],/permission denied/);
  await fails('SELECT public.server_mp_connection($1)',['wrong-key'],/Acceso no autorizado/);
  await fails('SELECT public.server_mp_connection(NULL)',[],/Acceso no autorizado/);
}
await actor(null,'anon');
const link=(mpUser,token,refresh)=>db.query(`SELECT public.server_link_mp($1,$2,'CONSORCIO','c@test.demo',$3,$4,now()+interval '180 days',true,$5)`,[K,mpUser,token,refresh,admin]);
await link('555','APP_USR-1','TG-1');
assert.equal((await rpc('SELECT public.server_mp_connection($1) result',[K])).access_token,'APP_USR-1');
await link('555','APP_USR-2',null);
const relinked=await rpc('SELECT public.server_mp_connection($1) result',[K]);
assert.deepEqual([relinked.access_token,relinked.refresh_token],['APP_USR-2','TG-1'],'Relinking keeps the refresh token when none is returned');
await fails(`SELECT public.server_link_mp($1,'999','X',NULL,'APP_USR-3',NULL,now(),true,$2)`,[K,admin],/otra cuenta de Mercado Pago/);
await db.query(`SELECT public.server_save_mp_tokens($1,'APP_USR-4','TG-4',now()+interval '180 days',NULL)`,[K]);
assert.equal((await rpc('SELECT public.server_mp_connection($1) result',[K])).refresh_token,'TG-4');

const save=(id,status,amount,email,user)=>rpc(`SELECT public.server_save_subscription($1,$2,$3,$4,$5,now()+interval '30 days',$6) result`,[K,id,status,amount,email,user]);
assert.equal(await save('pre-ghost','authorized',100,'x@y.z','dddddddd-dddd-4ddd-dddd-dddddddddddd'),false,'Unknown accounts are ignored');
assert.equal(await save('pre-two','pending',15000,'two@test.demo',two),true);
assert.equal(await save('pre-two','authorized',null,'',null),true,'Existing row keeps its user, amount and email');
const row=(await service(`SELECT user_id,status,amount_ars::text amount,payer_email FROM public.resident_subscriptions WHERE mp_preapproval_id='pre-two'`)).rows[0];
assert.deepEqual(row,{user_id:two,status:'authorized',amount:'15000.00',payer_email:'two@test.demo'});
await actor(null,'anon');
assert.deepEqual((await rpc('SELECT public.server_open_subscriptions($1,$2) result',[K,two])).map(r=>r.mp_preapproval_id),['pre-two']);
await actor(admin);await db.query(`SELECT public.set_billing_settings(true,15000,'Abono mensual')`);
await actor(two);assert.equal((await claim(two,building_id)).rows.length,1,'Subscription saved by the server grants access');
await actor(null,'anon');await db.query('SELECT public.server_unlink_mp($1,$2)',[K,admin]);
assert.equal(await rpc('SELECT public.server_mp_connection($1) result',[K]),null,'Unlink forgets the account');
assert.equal((await service('SELECT enabled FROM public.billing_settings')).rows[0].enabled,false,'Unlink turns billing off');

// Residents pay to use the app: without an authorized subscription they read nothing.
await actor(null,'anon');await link('555','APP_USR-5','TG-5');
await actor(admin);await db.query(`SELECT public.set_billing_settings(true,15000,'Abono mensual')`);
async function visible(uid){await actor(uid);const out={};for(const t of ['claims','claim_events','notifications'])out[t]=(await db.query(`SELECT count(*)::int n FROM public.${t}`)).rows[0].n;return out;}
assert.deepEqual(await visible(one),{claims:0,claim_events:0,notifications:0},'Unpaid residents read nothing');
const paid=await visible(two);
assert.ok(paid.claims>0&&paid.claim_events>0&&paid.notifications>0,'Paying residents keep reading');
const total=(await service('SELECT count(*)::int n FROM public.claims')).rows[0].n;
assert.equal((await visible(admin)).claims,total,'Admins read every claim');
await actor(one);assert.equal((await db.query('SELECT * FROM public.buildings')).rows.length,1,'Unpaid residents still see their building for the subscription page');
await actor(admin);await db.query(`SELECT public.set_billing_settings(false,15000,'Abono mensual')`);
assert.ok((await visible(one)).claims>0,'Billing off restores reading');
await db.close();console.log('PASS: billing disabled by default, linked account required and tokens server-only, server key guard, paid access to read, admin-only settings, server-only subscription writes, claim gating by authorized subscription, per-user access, privacy and admin overview.');
