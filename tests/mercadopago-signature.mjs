// Run: node tests/mercadopago-signature.mjs (Node 24 strips the TypeScript types)
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { authorizationUrl, subscriptionStatus, verifyWebhookSignature } from '../src/lib/mercadopago.server.ts';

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
const auth = new URL(authorizationUrl({ clientId: '123', redirectUri: 'https://nexa.example/cobros', state: 'abc-123' }));
assert.equal(auth.origin + auth.pathname, 'https://auth.mercadopago.com/authorization');
assert.deepEqual(Object.fromEntries(auth.searchParams), { client_id: '123', response_type: 'code', platform_id: 'mp', state: 'abc-123', redirect_uri: 'https://nexa.example/cobros' });
console.log('PASS: webhook signature manifest, lowercase id, omitted parts, tampering, status mapping and OAuth authorization URL.');
