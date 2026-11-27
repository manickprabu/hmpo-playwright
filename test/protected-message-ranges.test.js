import assert from 'node:assert/strict';
import { describe, it } from 'mocha';
import { extractProtectedRanges } from '../src/ui/protectedMessageRanges.ts';

function protectedText(message) {
  return extractProtectedRanges(message).map(({ start, end }) => message.slice(start, end));
}

describe('extractProtectedRanges', () => {
  it('extracts the example values without protecting Dear or PEX', () => {
    const message = 'timestamp: 2025-09-30T12:42:39.170+01:00\ncontact: sdfadf@sdf.com\nmessage: Dear Diplomat John Syminor,\nApplication reference: PEX 827 374 3449';
    assert.deepEqual(protectedText(message), [
      '2025-09-30T12:42:39.170+01:00', 'sdfadf@sdf.com', 'Diplomat John Syminor,', '827 374 3449',
    ]);
  });

  it('protects repeated values at their own UTF-16 positions', () => {
    const message = '🙂 a@example.com a@example.com PEX 123 456 PEX 123 456';
    const ranges = extractProtectedRanges(message);
    assert.deepEqual(ranges.map(({ start, end }) => message.slice(start, end)), [
      'a@example.com', 'a@example.com', '123 456', '123 456',
    ]);
    assert.notEqual(ranges[0].start, ranges[1].start);
  });

  it('handles numeric dates, UTC timestamps, international names and hyphenated references', () => {
    const message = 'Date: 30/09/2025 and 2025-09-30T12:42:39Z\nDear Dr Élodie O’Connor,\nRef: PEX 123-456';
    assert.deepEqual(protectedText(message), [
      '30/09/2025', '2025-09-30T12:42:39Z', 'Dr Élodie O’Connor,', '123-456',
    ]);
  });

  it('merges overlapping matches and returns no ranges when there are no matches', () => {
    assert.deepEqual(protectedText('Dear person@example.com,'), ['person@example.com,']);
    assert.deepEqual(extractProtectedRanges('No protected content'), []);
  });

  it('protects labelled personal, identity, staff and family details', () => {
    const message = [
      'previousName: Jane Smith', 'Address line 1: 10 High Street', 'postcode: SW1A 1AA',
      'telephone: +44 20 1234 5678', 'passportNumber: 123456789',
      'naturalisation certificate details: certificate ABC123', 'staff name: Alex Brown',
      'userId: user-42', 'countersignatory name: Chris Jones',
      'parent personal details: Mary Smith', 'grandparent name: Lee Smith',
      'contactDetailsType: Email address',
    ].join('\n');
    assert.deepEqual(protectedText(message), [
      'Jane Smith', '10 High Street', 'SW1A 1AA', '+44 20 1234 5678', '123456789',
      'certificate ABC123', 'Alex Brown', 'user-42', 'Chris Jones', 'Mary Smith', 'Lee Smith',
    ]);
  });

  it('protects references, amounts, dates and links while keeping PEX editable', () => {
    const message = [
      'application reference: PEX 827 374 3449', 'application ID: APP-123',
      'referee reference: REF-456', 'payment reference: PAY-123', 'amount: £50.00',
      'allocation: allocation-42', 'passport office address: 123 Example Road',
      'Expires on 30 September 2025', 'https://example.gov.uk/check?reference=ABC123',
    ].join('\n');
    assert.deepEqual(protectedText(message), [
      '827 374 3449', 'APP-123', 'REF-456', 'PAY-123', '£50.00',
      'allocation-42', '123 Example Road', '30 September 2025',
      'https://example.gov.uk/check?reference=ABC123',
    ]);
  });
});
