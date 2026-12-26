import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAuditHash } from './audit.ts';

test('computeAuditHash is deterministic and sensitive to any field change', () => {
  const key = 'test-audit-key';
  const base = {
    seq: 1,
    atIso: '2026-12-26T12:00:00.000Z',
    actorId: '00000000-0000-0000-0000-000000000001',
    deviceId: '00000000-0000-0000-0000-000000000002',
    ip: '127.0.0.1',
    action: 'leads.list',
    outcome: 'allowed' as const,
    reason: null,
    leadIds: [],
    detail: {},
    prevHash: '0'.repeat(64),
  };

  const h1 = computeAuditHash(key, base);
  const h2 = computeAuditHash(key, base);
  const h3 = computeAuditHash(key, { ...base, action: 'leads.read' });

  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);
});
