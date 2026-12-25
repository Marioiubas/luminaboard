import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schoolForUser, setAIUserLookup } from '../server/aiContext';
import { schoolDomainOf } from '../shared/schoolDomain';
import { verificationEmail } from '../server/mailer';

test('school memory is shared only for a confirmed school address', () => {
  const users: Record<string, { id: string; email: string; emailVerified?: boolean }> = {
    a: { id: 'a', email: 'k.papa@lykeio.sch.gr', emailVerified: true },
    b: { id: 'b', email: 'n.ioannou@lykeio.sch.gr', emailVerified: false },
    c: { id: 'c', email: 'someone@gmail.com', emailVerified: true },
  };
  setAIUserLookup((id) => users[id]);
  assert.deepEqual(schoolForUser('a'), { schoolKey: 'school:lykeio.sch.gr', schoolLabel: 'lykeio.sch.gr' });
  // Typing a school's domain is not enough to read its memory.
  assert.deepEqual(schoolForUser('b'), { schoolKey: 'user:b', schoolLabel: 'your account', pendingSchool: 'lykeio.sch.gr' });
  assert.deepEqual(schoolForUser('c'), { schoolKey: 'user:c', schoolLabel: 'your account' });
  // Addresses that people of many schools have. Every teacher in Greece can have one at sch.gr.
  for (const d of ['Outlook.com', 'sch.gr', 'gmail.com', 'yahoo.gr', 'yahoo.co.uk', 'hotmail.com', 'live.com.cy', 'otenet.gr', 'windowslive.com']) assert.equal(schoolDomainOf(`x@${d}`), null, d);
  for (const d of ['lykeio.sch.gr', '1lyk-athin.att.sch.gr', 'frontistirio-live.gr', 'yahoo-school.gr']) assert.equal(schoolDomainOf(`x@${d.toUpperCase()}`), d);
  assert.equal(schoolDomainOf('nobody'), null);
});

test('confirmation email: Greek, names the school, escapes the link', () => {
  const mail = verificationEmail({ name: 'Κατερίνα', link: 'https://app.example/verify-email?token=a&b<', lang: 'el', domain: 'lykeio.sch.gr' });
  assert.match(mail.subject, /Επιβεβαιώστε/);
  assert.match(mail.text, /lykeio\.sch\.gr/);
  assert.ok(mail.html.includes('token=a&amp;b&lt;') && !mail.html.includes('b<"'));
  assert.match(verificationEmail({ name: 'Kate', link: 'https://x/y', lang: 'en', domain: null }).subject, /Confirm your email/);
});
