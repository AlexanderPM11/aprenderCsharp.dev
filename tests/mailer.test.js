import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailer } from '../src/server/mailer.js';

const env = { SMTP_HOST: 'smtp.example.com', SMTP_USERNAME: 'u', SMTP_PASSWORD: 'p', SMTP_FROM_ADDRESS: 'from@example.com', SMTP_FROM_NAME: 'Aprende C#', CONTACT_RECIPIENT_EMAIL: 'owner@example.com' };
const fake = (sent) => () => ({ sendMail: async (message) => { sent.push(message); } });

test('mailer is disabled without configuration and refuses to send', async () => {
  const mailer = createMailer({}, fake([]));
  assert.equal(mailer.enabled, false);
  await assert.rejects(() => mailer.sendReport({ page: '/x', detail: 'algo roto aquí' }), { disabled: true });
});

test('a report goes to the contact address, with the sender name and reply-to', async () => {
  const sent = [];
  const mailer = createMailer(env, fake(sent));
  await mailer.sendReport({ page: '/fase-1/leccion-1', detail: 'El botón no responde', email: 'ana@example.com' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'owner@example.com');
  assert.deepEqual(sent[0].from, { name: 'Aprende C#', address: 'from@example.com' });
  assert.equal(sent[0].replyTo, 'ana@example.com');
  assert.match(sent[0].text, /El botón no responde/);
});

test('header injection through the page or the reply address is neutralised', async () => {
  const sent = [];
  const mailer = createMailer(env, fake(sent));
  await mailer.sendReport({ page: '/x\r\nBcc: victima@example.com', detail: 'detalle suficiente', email: 'a@example.com\r\nBcc: v@example.com' });
  assert.ok(!/[\r\n]/.test(sent[0].subject));
  assert.equal(sent[0].replyTo, undefined);
});
