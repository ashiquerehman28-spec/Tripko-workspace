/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 5 (ticketing). Run after sales-follow-up.js.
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
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
const text = (page, sel) => page.locator(sel).innerText();

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();

  // Admin adds a ticketing person
  await signIn(page, 'admin', 'admin@batchdesk.test');
  await page.goto(BASE + '/admin/staff');
  await page.fill('input[name=full_name]', 'Meera J.');
  await page.fill('input[name=username]', 'meera.j');
  await page.fill('input[name=email]', 'meera@batchdesk.test');
  await page.selectOption('select[name=role] >> nth=0', 'ticketing');
  await page.click('text=Add staff member');
  await page.waitForSelector('form p[role=status]');
  await signOut(page);

  // Ticketing dashboard
  await signIn(page, 'meera.j', 'meera@batchdesk.test');
  ok(new URL(page.url()).pathname === '/ticketing', 'ticketing lands on the dashboard');
  await page.waitForSelector('nav[aria-label=Main] a');
  ok((await page.locator('nav[aria-label=Main] a').allInnerTexts()).map((s) => s.trim()).join('|') === 'Dashboard|Batch tickets|Batch calendar', 'ticketing sees only its menu');
  const work = await text(page, 'section[aria-label="Today\'s work"]');
  ok(work.includes('Check 2 new bookings from sales'), 'today\'s work: check 2 new bookings (KSH-01 leaves in 4 weeks, so no urgent task)');
  const list = await text(page, 'section[aria-label="Tickets to book by batch"]');
  ok(list.includes('KSH-01') && list.includes('10') && /Onward\s*5/.test(list) && /Return\s*5/.test(list), 'KSH-01: 10 tickets to book (5 onward, 5 return)');
  ok((await text(page, 'div[aria-label="New bookings waiting for tickets"]')).includes('Keep the 3 seats together'), 'new bookings show the sales note');
  await page.screenshot({ path: SHOTS + '/p5-dashboard.png', fullPage: true });

  // Batch: one onward ticket for both bookings
  await page.click('section[aria-label="Tickets to book by batch"] a:has-text("KSH-01")');
  await page.waitForSelector('section[aria-label="Not booked yet"]');
  ok((await text(page, 'section[aria-label="Not booked yet"] h2')).includes('2 bookings · 5 travellers'), 'not booked yet: 2 bookings · 5 travellers, on top');
  await page.check('input[aria-label="Select Meenakshi P."]');
  await page.check('input[aria-label="Select Divya Nair"]');
  ok((await text(page, 'aside[aria-label="Add a ticket"]')).includes('Covers 2 bookings · 5 travellers'), 'ticking both: covers 5 travellers');
  await page.fill('input[name=pnr]', '4521887109');
  await page.fill('input[name=carrier_number]', '12617');
  await page.setInputFiles('input[name=file]', { name: 'ticket.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.screenshot({ path: SHOTS + '/p5-batch-before.png', fullPage: true });
  await page.click('button:has-text("Save ticket & notify")');
  await page.waitForSelector('form p[role=status]');
  await page.waitForSelector('text=Onward booked 5 / 5');
  ok(true, 'one onward ticket saved for both bookings: onward 5/5');

  // Return for Meenakshi only; a missing PNR keeps the typed train number
  await page.click('button[role=radio]:has-text("Return")');
  ok(await page.locator('input[aria-label="Select Meenakshi P."]').isEnabled(), 'return leg: bookings without return can be ticked');
  await page.check('input[aria-label="Select Meenakshi P."]');
  await page.fill('input[name=carrier_number]', '12618');
  await page.click('button:has-text("Save ticket & notify")');
  await page.waitForSelector('form p[role=alert]');
  ok((await page.inputValue('input[name=carrier_number]')) === '12618' && (await page.locator('input[aria-label="Select Meenakshi P."]').isChecked()), 'missing PNR is refused; typed values and ticks stay');
  await page.fill('input[name=pnr]', '4609112410');
  await page.click('button:has-text("Save ticket & notify")');
  await page.waitForSelector('text=Return booked 3 / 5');
  const booked = await text(page, 'section[aria-label="Booked"]');
  ok(booked.includes('Meenakshi P.') && !(await text(page, 'section[aria-label="Not booked yet"]')).includes('Meenakshi'), 'Meenakshi moves down to Booked ✓; Divya stays on top');
  await page.screenshot({ path: SHOTS + '/p5-batch-after.png', fullPage: true });
  const fileHref = await page.locator('aside[aria-label="Add a ticket"] a:has-text("File")').first().getAttribute('href');
  const file = await page.request.get(BASE + fileHref);
  ok(file.status() === 200 && (await file.body()).slice(0, 4).toString() === '%PDF', 'ticket file opens (signed link)');
  await signOut(page);

  // Sales sees it
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test');
  await page.waitForSelector('aside[aria-label="Updates on my bookings"]');
  ok((await text(page, 'aside[aria-label="Updates on my bookings"]')).includes('Onward ticket issued for Meenakshi P.'), 'sales My day: "Onward ticket issued" update');
  await page.goto(BASE + '/batches/KSH-01');
  ok(/Confirmed\s*1/.test(await text(page, 'section[aria-label="Your admissions in this batch"]')), 'Meenakshi (paid in full + onward) is now Confirmed');
  const code = (await text(page, 'table tbody tr:has-text("Meenakshi")')).match(/BK-\d+/)[0];
  await page.goto(`${BASE}/bookings/${code}`);
  await page.waitForSelector('text=PNR 4521887109');
  ok((await page.locator('text=PNR 4609112410').count()) === 1 && (await page.locator('a:has-text("Download")[href^="/files/tickets/"]').count()) >= 1, 'booking page lists both tickets with download');
  await page.screenshot({ path: SHOTS + '/p5-sales-booking.png', fullPage: true });
  await page.goto(BASE + '/ticketing');
  await page.waitForURL('**/my-day');
  ok(true, 'sales opening the ticketing desk is sent back to My day');

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
