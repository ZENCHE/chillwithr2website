import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sendGuestRequest, sendSponsorInquiry } from '../src/scripts/booking-request.ts';
import { bookingEndpoint, sponsorEndpoint, contactEndpoint } from '../src/site-config.ts';

const endpoint = 'https://api.chillwithr2.com/contact';
const request = { name:'Test Guest', xHandle:'@testguest', email:'guest@example.com', project:'Test Project', message:'A test pitch.', honey:'' };
const noFetch = () => { throw new Error('Must not call the network'); };
const ok = (body) => new Response(JSON.stringify(body), { status:200, headers:{'Content-Type':'application/json'} });

function inputTag(source, name) {
  const match = source.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`));
  assert.ok(match, name);
  return match[0];
}

test('booking and partner forms use the contact worker', () => {
  assert.equal(contactEndpoint, endpoint);
  assert.equal(bookingEndpoint, endpoint);
  assert.equal(sponsorEndpoint, endpoint);
  const book = readFileSync(new URL('../src/pages/book.astro', import.meta.url), 'utf8');
  const form = readFileSync(new URL('../src/components/ContactForm.astro', import.meta.url), 'utf8');
  const config = readFileSync(new URL('../src/site-config.ts', import.meta.url), 'utf8');
  const sender = readFileSync(new URL('../src/scripts/booking-request.ts', import.meta.url), 'utf8');
  for (const source of [book, form, config, sender]) assert.equal(source.includes('formsubmit.co'), false);
  const bookHandle = inputTag(book, 'xHandle');
  assert.match(bookHandle, /maxlength="100"/);
  assert.doesNotMatch(bookHandle, /pattern=/);
  assert.doesNotMatch(inputTag(book, 'email'), /type="email"|pattern=/);
  for (const tag of form.match(/<input[^>]*name="xHandle"[^>]*>/g) ?? []) {
    assert.match(tag, /maxlength="100"/);
    assert.doesNotMatch(tag, /pattern=/);
  }
  const website = inputTag(form, 'website');
  assert.match(website, /type="text"/);
  assert.match(website, /inputmode="url"/);
  assert.doesNotMatch(website, /type="url"/);
  assert.match(form, /type=\{sponsor \? 'email' : 'text'\}/);
});

test('a closed or invalid destination never sends guest data', async () => {
  for (const target of ['', 'https://example.org/inbox', 'https://formsubmit.co/ajax/test%40example.com', `${endpoint}/`]) {
    assert.equal((await sendGuestRequest(target, request, noFetch)).ok, false);
  }
});

test('invalid fields and a filled honeypot never send', async () => {
  for (const change of [{ name:' ' }, { xHandle:'not a handle' }, { xHandle:'https://example.com/handle' }, { email:'invalid' }, { message:' ' }, { honey:'spam' }, { project:'a'.repeat(161) }]) {
    assert.equal((await sendGuestRequest(endpoint, { ...request, ...change }, noFetch)).ok, false);
  }
});

test('sends the worker contract as JSON and accepts string success', async () => {
  let sent;
  const result = await sendGuestRequest(endpoint, request, async (url, options) => {
    assert.equal(url, endpoint);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    sent = JSON.parse(options.body);
    return ok({ success:'true' });
  });
  assert.equal(result.ok, true);
  assert.deepEqual(sent, {
    kind:'guest', name:request.name, project:request.project, xHandle:request.xHandle,
    email:request.email, message:request.message, _honey:'',
  });
});

test('ok true and success true are delivery, and a string ok is not', async () => {
  assert.equal((await sendGuestRequest(endpoint, request, async () => ok({ ok:true }))).ok, true);
  assert.equal((await sendGuestRequest(endpoint, request, async () => ok({ success:true }))).ok, true);
  assert.equal((await sendGuestRequest(endpoint, request, async () => ok({ ok:'true' }))).ok, false);
  assert.equal((await sendGuestRequest(endpoint, request, async () => ok({ ok:true, success:false }))).ok, true);
});

test('an HTTP 200 activation error or string false never becomes success', async () => {
  for (const result of [{ success:'false', message:'This form needs Activation' }, { success:false }, { message:'sent' }, null]) {
    assert.equal((await sendGuestRequest(endpoint, request, async () => ok(result))).ok, false);
  }
});

test('non-ok responses surface error and otherwise stay retryable', async () => {
  const surfaced = await sendGuestRequest(endpoint, request, async () => new Response(JSON.stringify({ error:'Inbox full' }), { status:400 }));
  assert.deepEqual(surfaced, { ok:false, message:'Inbox full' });
  const rateLimited = await sendGuestRequest(endpoint, request, async () => new Response(JSON.stringify({ error:'Slow down' }), { status:429 }));
  assert.equal(rateLimited.message, 'Slow down');
  const fallback = await sendGuestRequest(endpoint, request, async () => new Response('nope', { status:500 }));
  assert.equal(fallback.ok, false);
  assert.match(fallback.message, /wasn’t sent/);
  const throttled = await sendGuestRequest(endpoint, request, async () => new Response('', { status:429 }));
  assert.match(throttled.message, /Too many attempts/);
  assert.equal((await sendGuestRequest(endpoint, request, async () => { throw new Error('offline'); })).ok, false);
});

test('normalizes an X profile URL and a Telegram contact before sending', async () => {
  const cases = [
    ['@testguest', '@testguest', 'guest@example.com', 'guest@example.com'],
    ['testguest', '@testguest', 'guest@example.com', 'guest@example.com'],
    ['https://x.com/testguest', '@testguest', '@telegram', '@telegram'],
    ['https://x.com/testguest/', '@testguest', 'telegram', '@telegram'],
    ['https://x.com/testguest?s=20', '@testguest', 't.me/telegram', '@telegram'],
    ['x.com/testguest', '@testguest', 'https://t.me/telegram', '@telegram'],
    ['https://twitter.com/testguest/', '@testguest', 'https://t.me/telegram/', '@telegram'],
    ['https://x.com/@testguest', '@testguest', 'https://t.me/telegram?start=1', '@telegram'],
  ];
  for (const [xHandle, expectedHandle, email, expectedEmail] of cases) {
    let sent;
    const result = await sendGuestRequest(endpoint, { ...request, xHandle, email, showDay:'Either' }, async (_url, options) => {
      sent = JSON.parse(options.body);
      return ok({ ok:true });
    });
    assert.equal(result.ok, true, `${xHandle} / ${email}`);
    assert.equal(sent.xHandle, expectedHandle);
    assert.equal(sent.email, expectedEmail);
    assert.equal(sent.showDay, 'Either');
    assert.equal(sent.kind, 'guest');
    assert.equal(Object.hasOwn(sent, 'Preferred show day'), false);
    assert.equal(Object.hasOwn(sent, '_subject'), false);
  }
});

test('an unknown show day is rejected', async () => {
  assert.equal((await sendGuestRequest(endpoint, { ...request, showDay:'Monday' }, noFetch)).ok, false);
});

test('sponsorship accepts an optional X handle and marks the enquiry', async () => {
  let sent;
  const result = await sendSponsorInquiry(endpoint, { ...request, xHandle:'', website:'' }, async (url, options) => {
    assert.equal(url, endpoint);
    sent = JSON.parse(options.body);
    return ok({ success:true });
  });
  assert.equal(result.ok, true);
  assert.equal(sent.kind, 'sponsor');
  assert.equal(sent.xHandle, '');
  assert.equal(sent.project, request.project);
  assert.equal(Object.hasOwn(sent, 'website'), false);
  assert.equal(Object.hasOwn(sent, '_subject'), false);
});

test('sponsorship sends normalized enquiry fields and omits budget extras', async () => {
  let sent;
  const enquiry = { ...request, xHandle:'https://x.com/brand', email:'brand@example.com', website:'https://brand.example', honey:'' };
  const result = await sendSponsorInquiry(endpoint, enquiry, async (_url, options) => {
    sent = JSON.parse(options.body);
    return ok({ success:true });
  });
  assert.equal(result.ok, true);
  assert.deepEqual([sent.name, sent.xHandle, sent.email, sent.project, sent.website, sent.message, sent.kind], [enquiry.name, '@brand', enquiry.email, enquiry.project, enquiry.website, enquiry.message, 'sponsor']);
  assert.equal(Object.hasOwn(sent, 'interest'), false);
  assert.equal(Object.hasOwn(sent, 'start'), false);
  assert.equal(sent.budget, undefined);
  assert.equal(Object.hasOwn(sent, 'budget'), false);
  assert.equal(Object.hasOwn(sent, 'X handle'), false);
});

test('sponsorship adds https to a bare website and still rejects a bad one', async () => {
  let sent;
  const base = { ...request, xHandle:'', website:'', honey:'' };
  assert.equal((await sendSponsorInquiry(endpoint, { ...base, website:'not a url' }, noFetch)).ok, false);
  const result = await sendSponsorInquiry(endpoint, { ...base, website:'example.com' }, async (_url, options) => {
    sent = JSON.parse(options.body);
    return ok({ ok:true });
  });
  assert.equal(result.ok, true);
  assert.equal(sent.website, 'https://example.com');
  assert.equal((await sendSponsorInquiry(endpoint, { ...base, website:'http://brand.example/docs' }, async (_url, options) => {
    sent = JSON.parse(options.body);
    return ok({ success:true });
  })).ok, true);
  assert.equal(sent.website, 'http://brand.example/docs');
});

test('sponsorship stays closed without an endpoint and keeps email strict', async () => {
  assert.equal((await sendSponsorInquiry('', { ...request, website:'' }, noFetch)).ok, false);
  assert.equal((await sendSponsorInquiry(endpoint, { ...request, xHandle:'not valid', website:'' }, noFetch)).ok, false);
  assert.equal((await sendSponsorInquiry(endpoint, { ...request, email:'telegram', website:'' }, noFetch)).ok, false);
  assert.equal((await sendSponsorInquiry(endpoint, { ...request, email:'@telegram', website:'' }, noFetch)).ok, false);
  let sent;
  const result = await sendSponsorInquiry(endpoint, { ...request, xHandle:'x.com/brand', email:'ada@brand.example', website:'brand.example' }, async (_url, options) => {
    sent = JSON.parse(options.body);
    return ok({ ok:true });
  });
  assert.equal(result.ok, true);
  assert.equal(sent.xHandle, '@brand');
  assert.equal(sent.email, 'ada@brand.example');
  assert.equal(sent.website, 'https://brand.example');
});

test('a Turnstile token is sent as cf-turnstile-response, and omitted when empty', async () => {
  let sent;
  const capture = async (url, options) => { sent = JSON.parse(options.body); return ok({ ok:true }); };
  assert.equal((await sendGuestRequest(endpoint, { ...request, turnstileToken:' tok-1 ' }, capture)).ok, true);
  assert.equal(sent['cf-turnstile-response'], 'tok-1');
  assert.equal((await sendGuestRequest(endpoint, { ...request, turnstileToken:'' }, capture)).ok, true);
  assert.equal('cf-turnstile-response' in sent, false);
});

test('the Turnstile widget renders only from PUBLIC_TURNSTILE_SITE_KEY on open forms', () => {
  const widget = readFileSync(new URL('../src/components/Turnstile.astro', import.meta.url), 'utf8');
  const config = readFileSync(new URL('../src/site-config.ts', import.meta.url), 'utf8');
  const book = readFileSync(new URL('../src/pages/book.astro', import.meta.url), 'utf8');
  const form = readFileSync(new URL('../src/components/ContactForm.astro', import.meta.url), 'utf8');
  const client = readFileSync(new URL('../src/scripts/booking.ts', import.meta.url), 'utf8');
  assert.match(config, /PUBLIC_TURNSTILE_SITE_KEY/);
  assert.match(widget, /\{ready && turnstileSiteKey && <div class="cf-turnstile/);
  assert.match(book, /<Turnstile ready=\{ready\} \/>/);
  assert.match(form, /<Turnstile ready=\{ready\} \/>/);
  assert.match(client, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/);
  assert.match(client, /cf-turnstile-response/);
});
