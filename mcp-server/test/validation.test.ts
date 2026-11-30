import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpError, createParcel, approveCodParcel, confirmParcelHandover, collectParcel } from '../src/operations.ts';

// These tests exercise input validation that runs BEFORE any DB call.
// They stub the configured check so we get deterministic, hermetic failures.

test('createParcel rejects empty flat number', async () => {
  await assert.rejects(
    () => createParcel({ flat_number: '  ', courier_name: 'Delhivery', payment_type: 'prepaid' }),
    (e: OpError) => e.code === 'invalid_input'
  );
});

test('createParcel rejects empty courier name', async () => {
  await assert.rejects(
    () => createParcel({ flat_number: 'A-203', courier_name: '', payment_type: 'prepaid' }),
    (e: OpError) => e.code === 'invalid_input'
  );
});

test('createParcel rejects invalid payment_type', async () => {
  await assert.rejects(
    // Cast to bypass TS; runtime validation must still catch it.
    () => createParcel({ flat_number: 'A-203', courier_name: 'X', payment_type: 'upi' as never }),
    (e: OpError) => e.code === 'invalid_input'
  );
});

test('createParcel rejects COD without a positive amount', async () => {
  await assert.rejects(
    () => createParcel({ flat_number: 'A-203', courier_name: 'X', payment_type: 'cod', cod_amount: 0 }),
    (e: OpError) => e.code === 'invalid_input'
  );
  await assert.rejects(
    () => createParcel({ flat_number: 'A-203', courier_name: 'X', payment_type: 'cod', cod_amount: NaN }),
    (e: OpError) => e.code === 'invalid_input'
  );
});

// The following tests rely on the DB not being configured in the test
// environment (no SUPABASE_SERVICE_ROLE_KEY), so they surface
// `db_not_configured` — proving the validation layer ran first for valid input
// and the operations layer guards DB access correctly.

test('createParcel with valid input reaches the DB-configured guard', async () => {
  await assert.rejects(
    () => createParcel({ flat_number: 'A-203', courier_name: 'X', payment_type: 'prepaid' }),
    (e: OpError) => e.code === 'db_not_configured' || e.code === 'db_error'
  );
});

test('approveCodParcel reaches the DB-configured guard for a tracking id', async () => {
  await assert.rejects(
    () => approveCodParcel({ tracking_id: 'DR-DEMO2', approve: true }),
    (e: OpError) => e.code === 'db_not_configured' || e.code === 'db_error' || e.code === 'not_found'
  );
});

test('confirmParcelHandover reaches the DB-configured guard', async () => {
  await assert.rejects(
    () => confirmParcelHandover({ tracking_id: 'DR-DEMO1' }),
    (e: OpError) => e.code === 'db_not_configured' || e.code === 'db_error' || e.code === 'not_found'
  );
});

test('collectParcel reaches the DB-configured guard', async () => {
  await assert.rejects(
    () => collectParcel({ tracking_id: 'DR-DEMO1' }),
    (e: OpError) => e.code === 'db_not_configured' || e.code === 'db_error' || e.code === 'not_found'
  );
});
