// Run: node tests/mercadopago-signature.mjs (Node 24 strips the TypeScript types)
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { authorizationUrl, pkce, subscriptionStatus, verifyWebhookSignature } from '../src/lib/mercadopago.server.ts';

const secret = 'test-secret', ts = '1742505638683', requestId = 'bb56a2f1-6aae-46ac-982e-9dcd3581d08e';
const sign = (manifest) => createHmac('sha256', secret).update(manifest).digest('hex');
const v1 = sign(`id:abc123def;request-id:${requestId};ts:${ts};`);

assert.equal(await verifyWebhookSignature({ secret, signature: `ts=${ts},v1=${v1}`, requestId, dataId: 'ABC123DEF' }), true, 'data.id is lowercased');
assert.equal(await verifyWebhookSignature({ secret, signature: ` ts=${ts} , v1=${v1} `, requestId, dataId: 'abc123def' }), true, 'Whitespace tolerated');
assert.equal(await verifyWebhookSignature({ secret, signature: `ts=${ts},v1=${v1}`, requestId, dataId: 'other' }), false, 'Different resource');
assert.equal(await verifyWebhookSignature({ secret: 'wrong', signature: `ts=${ts},v1=${v1}`, requestId, dataId: 'abc123def' }), false, 'Wrong secret');
assert.equal(await verifyWebhookSignature({ secret, signature: `ts=${ts}`, requestId, dataId: 'abc123def' }), false, 'Missing v1');
assert.equal(await verifyWebhookSignature({ secret, signature: null, requestId, dataId: 'abc123def' }), false, 'Missing header');
const withoutId = sign(`request-id:${requestId};ts:${ts};`);
assert.equal(await verifyWebhookSignature({ secret, signature: `ts=${ts},v1=${withoutId}`, requestId, dataId: null }), true, 'Absent parts are omitted');

assert.equal(subscriptionStatus('authorized'), 'authorized');
assert.equal(subscriptionStatus('something_new'), 'pending', 'Unknown statuses never grant access');
const pair = await pkce('client-secret', 'user:state-1');
assert.match(pair.verifier, /^[A-Za-z0-9_-]{43}$/, 'RFC 7636 verifier: 43 unreserved characters');
assert.equal(pair.challenge, createHash('sha256').update(pair.verifier).digest('base64url'), 'S256 challenge');
assert.deepEqual(await pkce('client-secret', 'user:state-1'), pair, 'Rebuilt identically on the way back');
assert.notEqual((await pkce('client-secret', 'user:state-2')).verifier, pair.verifier, 'One verifier per attempt');
assert.notEqual((await pkce('other-secret', 'user:state-1')).verifier, pair.verifier, 'Depends on the server secret');
const auth = new URL(authorizationUrl({ clientId: '123', redirectUri: 'https://nexa.example/cobros', state: 'abc-123', codeChallenge: pair.challenge }));
assert.equal(auth.origin + auth.pathname, 'https://auth.mercadopago.com/authorization');
assert.deepEqual(Object.fromEntries(auth.searchParams), { client_id: '123', response_type: 'code', platform_id: 'mp', state: 'abc-123', redirect_uri: 'https://nexa.example/cobros', code_challenge: pair.challenge, code_challenge_method: 'S256' });
console.log('PASS: webhook signature manifest, lowercase id, omitted parts, tampering, status mapping, PKCE and OAuth authorization URL.');
