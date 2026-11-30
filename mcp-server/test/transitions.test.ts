import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canReceive,
  canCollect,
  canDecideCod,
  normalizeFlat,
  genTrackingId,
} from '../src/types.ts';

// ---- normalizeFlat --------------------------------------------------------
test('normalizeFlat formats common flat-number variants', () => {
  assert.equal(normalizeFlat('b1204'), 'B-1204');
  assert.equal(normalizeFlat('b 1204'), 'B-1204');
  assert.equal(normalizeFlat('B-1204'), 'B-1204');
  assert.equal(normalizeFlat('  a203  '), 'A-203');
});

// ---- genTrackingId --------------------------------------------------------
test('genTrackingId produces DR-XXXXXX with 6 chars after prefix', () => {
  const id = genTrackingId();
  assert.match(id, /^DR-[A-Z0-9]{6}$/);
});

// ---- canDecideCod ---------------------------------------------------------
test('canDecideCod only allows pending COD parcels', () => {
  assert.equal(canDecideCod({ payment_type: 'cod', approval_status: 'pending' }), true);
  assert.equal(canDecideCod({ payment_type: 'cod', approval_status: 'approved' }), false);
  assert.equal(canDecideCod({ payment_type: 'cod', approval_status: 'rejected' }), false);
  assert.equal(canDecideCod({ payment_type: 'prepaid', approval_status: 'not_required' }), false);
});

// ---- canReceive -----------------------------------------------------------
test('canReceive allows prepaid registered parcels', () => {
  assert.equal(
    canReceive({ payment_type: 'prepaid', parcel_status: 'registered', approval_status: 'not_required' }),
    true
  );
});

test('canReceive blocks prepaid parcels already received', () => {
  assert.equal(
    canReceive({ payment_type: 'prepaid', parcel_status: 'received', approval_status: 'not_required' }),
    false
  );
  assert.equal(
    canReceive({ payment_type: 'prepaid', parcel_status: 'collected', approval_status: 'not_required' }),
    false
  );
});

test('canReceive allows approved COD parcels only', () => {
  assert.equal(
    canReceive({ payment_type: 'cod', parcel_status: 'approved', approval_status: 'approved' }),
    true
  );
  assert.equal(
    canReceive({ payment_type: 'cod', parcel_status: 'awaiting_approval', approval_status: 'pending' }),
    false
  );
});

test('canReceive blocks rejected COD parcels', () => {
  assert.equal(
    canReceive({ payment_type: 'cod', parcel_status: 'rejected', approval_status: 'rejected' }),
    false
  );
});

// ---- canCollect -----------------------------------------------------------
test('canCollect only allows received parcels', () => {
  assert.equal(canCollect({ parcel_status: 'received' }), true);
  assert.equal(canCollect({ parcel_status: 'collected' }), false);
  assert.equal(canCollect({ parcel_status: 'registered' }), false);
  assert.equal(canCollect({ parcel_status: 'approved' }), false);
  assert.equal(canCollect({ parcel_status: 'rejected' }), false);
});

// ---- Invalid transitions summary -----------------------------------------
test('full happy path transition guards behave correctly', () => {
  // Prepaid: registered -> received -> collected
  let p = { payment_type: 'prepaid', parcel_status: 'registered', approval_status: 'not_required' };
  assert.equal(canReceive(p), true);
  p = { ...p, parcel_status: 'received' };
  assert.equal(canCollect(p), true);
  p = { ...p, parcel_status: 'collected' };
  assert.equal(canCollect(p), false);

  // COD: awaiting_approval -> approved -> received -> collected
  let c = { payment_type: 'cod', parcel_status: 'awaiting_approval', approval_status: 'pending' };
  assert.equal(canDecideCod(c), true);
  assert.equal(canReceive(c), false);
  c = { payment_type: 'cod', parcel_status: 'approved', approval_status: 'approved' };
  assert.equal(canReceive(c), true);
  c = { ...c, parcel_status: 'received' };
  assert.equal(canCollect(c), true);

  // COD rejection path
  let r = { payment_type: 'cod', parcel_status: 'awaiting_approval', approval_status: 'pending' };
  assert.equal(canDecideCod(r), true);
  r = { payment_type: 'cod', parcel_status: 'rejected', approval_status: 'rejected' };
  assert.equal(canReceive(r), false);
  assert.equal(canCollect(r), false);
});
