/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 6 (client relations). Run after tickets.js.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3123';
const MAIL = 'http://127.0.0.1:54324';
const SHOTS = process.env.SHOTS || '/tmp';
const ok = (c, what) => { if (!c) throw new Error('FAIL: ' + what); console.log('ok ', what); };
async function latestCode(to) {
  for (let i = 0; i < 30; i++) {
    const r = await (await fetch(MAIL + '/api/v1/messages')).json();
    const m = (r.messages || []).find((x) => x.To.some((t) => t.Address === to));
    if (m) { const f = await (await fetch(MAIL + '/api/v1/message/' + m.ID)).json(); const c = (f.Text || f.HTML).match(/\b(\d{6})\b/); if (c) return c[1]; }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('no code for ' + to);
}
async function signIn(page, username, email) {
  await fetch(MAIL + '/api/v1/messages', { method: 'DELETE' });
  await page.goto(BASE + '/sign-in');
  await page.fill('input[name=username]', username);
  await page.fill('input[name=email]', email);
  await page.click('text=Send me a code');
  await page.waitForSelector('input[name=code]');
  await page.fill('input[name=code]', await latestCode(email));
  await page.click('button:has-text("Sign in")');
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'));
}
const signOut = async (page) => { await page.click('button[aria-label="Sign out"]'); await page.waitForURL('**/sign-in'); };
const text = (page, sel) => page.locator(sel).innerText();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const opened = [];
  await ctx.route('https://wa.me/**', (r) => { opened.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: 'whatsapp' }); });
  const page = await ctx.newPage();

  // Admin adds a client relations officer
  await signIn(page, 'admin', 'admin@batchdesk.test');
  await page.goto(BASE + '/admin/staff');
  await page.fill('input[name=full_name]', 'Ashna V.');
  await page.fill('input[name=username]', 'ashna.v');
  await page.fill('input[name=email]', 'ashna@batchdesk.test');
  await page.selectOption('select[name=role] >> nth=0', 'client_relations');
  await page.click('text=Add staff member');
  await page.waitForSelector('form p[role=status]');
  await signOut(page);

  // Today
  await signIn(page, 'ashna.v', 'ashna@batchdesk.test');
  ok(new URL(page.url()).pathname === '/client-relations', 'client relations lands on Today');
  await page.waitForSelector('nav[aria-label=Main] a');
  ok((await page.locator('nav[aria-label=Main] a').allInnerTexts()).map((s) => s.trim()).join('|') === 'Today|Send tickets|Batch calendar', 'client relations sees only its menu');
  const kpi = await text(page, 'section[aria-label="Today in numbers"]');
  ok(/Calls due today\s*2/.test(kpi) && /Tickets to send\s*2/.test(kpi) && /Open client issues\s*0/.test(kpi), 'KPIs: 2 calls, 2 clients with tickets to send, 0 issues');
  const calls = await text(page, 'section[aria-label="Call today"]');
  ok(calls.includes('Meenakshi P.') && calls.includes('Divya Nair') && calls.includes('Welcome call'), 'call list: welcome calls for both new bookings');
  ok((await text(page, 'section[aria-label="Upcoming departures"]')).includes('KSH-01'), 'KSH-01 is in upcoming departures');
  await page.screenshot({ path: SHOTS + '/p6-today.png', fullPage: true });

  // Send tickets to Meenakshi
  await page.click('a:has-text("Send tickets →")');
  await page.waitForSelector('section[aria-label="Clients"]');
  ok(/Ready to send\s*2/.test(await text(page, 'nav[aria-label="Filter clients"]')), 'filter: 2 ready to send');
  await page.click('section[aria-label="Clients"] a:has-text("Meenakshi P.")');
  await page.waitForSelector('section[aria-label="Client Meenakshi P."]');
  const msg = await text(page, 'section[aria-label="Client Meenakshi P."] pre');
  ok(msg.includes('Hi Meenakshi') && msg.includes('PNR 4521887109') && msg.includes('PNR 4609112410'), 'message has both PNRs');
  const ticketUrl = msg.match(/http\S+\/t\/[\w-]+\/ticket\/[\w-]+/)[0];
  const itinUrl = msg.match(/http\S+\/t\/[\w-]+\/itinerary/)[0];
  await page.screenshot({ path: SHOTS + '/p6-send-before.png', fullPage: true });

  // Customer links work without signing in
  const anon = await b.newContext();
  const t = await anon.request.get(ticketUrl);
  ok(t.status() === 200 && (await t.body()).slice(0, 4).toString() === '%PDF', 'customer ticket link opens the PDF without sign-in');
  const it = await anon.request.get(itinUrl);
  ok(it.status() === 200 && (await it.body()).slice(0, 4).toString() === '%PDF', 'customer itinerary link opens the PDF');
  const bad = await anon.request.get(ticketUrl.replace(/ticket\/[\w-]+/, 'ticket/00000000-0000-0000-0000-000000000000'));
  ok(bad.status() === 404, 'a ticket not on this booking is refused');
  await anon.close();

  const [wa] = await Promise.all([ctx.waitForEvent('page'), page.click('a:has-text("Send on WhatsApp")')]);
  await wa.close();
  ok(opened.some((u) => u.includes('wa.me/91') && decodeURIComponent(u).includes('PNR 4521887109')), 'WhatsApp opens with the phone number and message');
  await page.waitForSelector('section[aria-label="Clients"] a:has-text("Meenakshi P.") >> text=Sent · call due');
  ok(true, 'Meenakshi moves to "Sent · call due"');
  ok((await text(page, 'section[aria-label="Client Meenakshi P."]')).includes('Send again on WhatsApp'), 'button turns into "Send again"');

  // Call done with notes
  await page.selectOption('select[name=kind]', 'pre_trip_call');
  await page.fill('textarea[name=notes]', 'Confirmed boarding at Ernakulam, all 3 have Aadhaar');
  await page.click('button:has-text("Call done")');
  await page.waitForSelector('text=Confirmed boarding at Ernakulam');
  await page.waitForSelector('section[aria-label="Clients"] a:has-text("Meenakshi P.") >> text=Sent · called');
  ok(true, 'call notes saved; Meenakshi is "Sent · called"');
  await page.click('li:has-text("Added to the batch WhatsApp group") button:has-text("Mark done")');
  await page.waitForSelector('li:has-text("Added to the batch WhatsApp group") >> text=— done');
  ok(true, 'checklist: added to group');

  // Issue
  await page.fill('input[name=description]', 'Wants a lower berth for her mother');
  await page.click('button:has-text("Add issue")');
  await page.waitForSelector('section[aria-label="Client Meenakshi P."] li:has-text("Wants a lower berth")');
  await page.selectOption('select[aria-label^="Status of issue"]', 'waiting_on_ticketing');
  await page.waitForTimeout(800);
  await page.screenshot({ path: SHOTS + '/p6-send-after.png', fullPage: true });

  await page.goto(BASE + '/client-relations');
  const issues = await text(page, 'aside[aria-label="Open client issues"]');
  ok(issues.includes('Wants a lower berth') && (await page.locator('aside[aria-label="Open client issues"] select').inputValue()) === 'waiting_on_ticketing', 'Today: issue listed as waiting on ticketing');
  ok(/Calls due today\s*2/.test(await text(page, 'section[aria-label="Today in numbers"]')) && (await text(page, 'section[aria-label="Call today"]')).includes('Issue follow-up'), 'Meenakshi now needs an issue follow-up call');
  await page.selectOption('aside[aria-label="Open client issues"] select', 'resolved');
  await page.click('aside[aria-label="Open client issues"] button:has-text("Update")');
  await page.waitForSelector('text=No open issues.');
  ok(true, 'issue resolved from Today');
  await page.screenshot({ path: SHOTS + '/p6-today-after.png', fullPage: true });
  await page.goto(BASE + '/my-day');
  await page.waitForURL('**/client-relations');
  ok(true, 'client relations opening My day is sent back to Today');
  await signOut(page);

  // Sales sees the work
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test');
  await page.waitForSelector('aside[aria-label="Updates on my bookings"]');
  const up = await text(page, 'aside[aria-label="Updates on my bookings"]');
  ok(up.includes('sent the tickets and itinerary to Meenakshi P.') && up.includes('made the pre-trip call to Meenakshi P.'), 'sales My day: tickets sent and pre-trip call');
  await page.goto(BASE + '/client-relations');
  await page.waitForURL('**/my-day');
  ok(true, 'sales cannot open client relations');

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
