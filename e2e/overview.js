/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 7 (admin overview and polish). Run after client-relations.js.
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
const text = (page, sel) => page.locator(sel).innerText();

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();

  await signIn(page, 'admin', 'admin@batchdesk.test');
  ok(new URL(page.url()).pathname === '/overview', 'admin lands on Overview');
  ok((await text(page, 'aside')).includes('Team workspace'), 'sidebar shows the company name and "Team workspace"');
  const journey = await text(page, 'section[aria-label="Booking journey"]');
  console.log(journey.replace(/\n+/g, ' | '));
  ok(/Registered\s*2\b/.test(journey) && /Tickets booked\s*2\b/.test(journey) && /Tickets sent to client\s*1\b/.test(journey) && /Pre-trip call done\s*1\b/.test(journey), 'journey: 2 registered, 2 ticketed, 1 sent, 1 called');
  ok(/Arjun R\.\s*2\s*1/.test(await text(page, 'section[aria-label="Sales team"]')), 'sales: Arjun R. 2 bookings, 1 confirmed this month');
  ok(/Meera J\.\s*2\s*8/.test(await text(page, 'section[aria-label="Ticketing team"]')), 'ticketing: Meera J. 2 tickets, 8 travellers');
  const cr = await text(page, 'section[aria-label="Client relations team"]');
  ok(/Ashna V\.\s*1\s*1/.test(cr) && cr.includes('No open client issues'), 'client relations: Ashna V. 1 sent, 1 call; no open issues');
  const row = await text(page, 'section[aria-label="Batch progress"] tr:has-text("KSH-01")');
  ok(/5 \/ \d+/.test(row) && row.includes('5 / 5') && row.includes('3 / 5'), 'KSH-01: 5 booked, 5 with tickets, 3 sent and called');
  ok((await text(page, 'section[aria-label="Latest activity"]')).includes('Ashna V.'), 'latest activity shows client relations work');
  await page.screenshot({ path: SHOTS + '/p7-overview.png', fullPage: true });

  await page.click('nav[aria-label=Period] a:has-text("Today")');
  await page.waitForURL('**period=today');
  ok((await page.locator('nav[aria-label=Period] a[aria-current=page]').innerText()).trim() === 'Today', 'period switches to Today');

  // Admin can open every desk
  for (const p of ['/ticketing', '/client-relations', '/client-relations/clients', '/batches', '/calendar']) {
    await page.goto(BASE + p);
    await page.waitForSelector('main h1');
    ok(new URL(page.url()).pathname === p, 'admin opens ' + p);
  }
  await page.goto(BASE + '/batches/NOPE-99');
  await page.waitForSelector('text=Page not found');
  ok(true, 'unknown batch shows "Page not found"');

  // Connection drops
  const ctx = page.context();
  await page.goto(BASE + '/overview');
  await page.waitForSelector('section[aria-label="Booking journey"]');
  await ctx.setOffline(true);
  await page.waitForSelector('text=No internet connection. Nothing will be saved');
  ok(true, 'offline: red "No internet connection" bar appears');
  await page.click('nav[aria-label=Main] a:has-text("Ticketing")');
  await page.waitForSelector('text=What you typed is kept here');
  ok(new URL(page.url()).pathname === '/overview' && (await page.locator('section[aria-label="Booking journey"]').count()) === 1, 'offline: a menu click stays on the screen instead of the browser error page');
  await ctx.setOffline(false);
  await page.waitForSelector('text=No internet connection', { state: 'detached' });
  ok(true, 'back online: the bar goes away');

  // Typed data survives a submit while offline
  await page.goto(BASE + '/client-relations/clients?batch=KSH-01');
  await page.click('section[aria-label="Clients"] a:has-text("Divya Nair")');
  await page.waitForSelector('section[aria-label="Client Divya Nair"]');
  await ctx.setOffline(true);
  await page.fill('textarea[name=notes]', 'Asked about the weather in Gulmarg');
  await page.click('button:has-text("Call done")');
  await page.waitForSelector('text=What you typed is kept here');
  ok((await page.inputValue('textarea[name=notes]')) === 'Asked about the weather in Gulmarg', 'offline: "Call done" is held and the notes stay');
  await page.screenshot({ path: SHOTS + '/p7-offline.png' });
  await ctx.setOffline(false);
  await page.waitForSelector('text=No internet connection', { state: 'detached' });
  await page.click('button:has-text("Call done")');
  await page.waitForSelector('section[aria-label="Client Divya Nair"] li:has-text("Asked about the weather")');
  ok(true, 'back online: the same press saves the call');

  // Phone
  const phone = await (await b.newContext({ ...require('playwright').devices['iPhone 13'] })).newPage();
  await signIn(phone, 'ashna.v', 'ashna@batchdesk.test');
  await phone.waitForSelector('section[aria-label="Call today"]');
  const top = await phone.locator('section[aria-label="Today in numbers"]').boundingBox();
  ok(top.y < 600, 'phone: menu is a single row, work shows on the first screen');
  const w = await phone.evaluate(() => document.documentElement.scrollWidth);
  ok(w <= 390, 'phone: no sideways scroll (' + w + 'px)');
  await phone.screenshot({ path: SHOTS + '/p7-phone.png' });

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
