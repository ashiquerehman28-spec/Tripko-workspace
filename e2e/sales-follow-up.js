/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 4 (My day, Batches, batch screen, My bookings).
// Run right after bookings.js (needs its two bookings in KSH-01).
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
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test');
  ok(new URL(page.url()).pathname === '/my-day', 'sales lands on My day');

  // My day
  await page.waitForSelector('section[aria-label="Collect balance"]');
  const head = await text(page, 'header');
  ok(head.includes('2 customers owe a balance'), 'My day: 2 customers owe a balance');
  const dues = await text(page, 'section[aria-label="Collect balance"]');
  ok(dues.indexOf('Meenakshi P.') < dues.indexOf('Divya Nair') && dues.includes('Due 1 Jan') && dues.includes('No due date'), 'balances sorted by due date (dated first)');
  const remind = await page.locator('section[aria-label="Collect balance"] a:has-text("Remind")').first().getAttribute('href');
  ok(remind.startsWith('https://wa.me/919895012345?text=') && decodeURIComponent(remind).includes('65,500'), 'Remind opens WhatsApp with the balance');
  const updates = await text(page, 'aside[aria-label="Updates on my bookings"]');
  ok(updates.includes('filled in the traveller form') && updates.includes('Customer form'), 'updates show customers filling in the form');
  ok((await text(page, 'section[aria-label="Seats to sell"]')).includes('45 left'), 'seats to sell: KSH-01 has 45 left');
  await page.screenshot({ path: SHOTS + '/p4-my-day.png', fullPage: true });

  // Mark paid: too much, then the balance
  const row = page.locator('section[aria-label="Collect balance"] > div', { hasText: 'Meenakshi P.' });
  await row.locator('button:has-text("Mark paid")').click();
  ok((await row.locator('input[name=amount]').inputValue()) === '65500', 'Mark paid offers the balance');
  await row.locator('input[name=amount]').fill('70000');
  await row.locator('button:has-text("Save")').click();
  await row.locator('p[role=alert]').waitFor();
  ok((await row.locator('p[role=alert]').innerText()).includes('more than the balance'), 'more than the balance is refused');
  await row.locator('input[name=amount]').fill('65500');
  await row.locator('button:has-text("Save")').click();
  await page.waitForSelector('text=1 customer owes a balance');
  ok(!(await text(page, 'section[aria-label="Collect balance"]')).includes('Meenakshi'), 'paid in full: Meenakshi leaves the list');

  // Batches
  await page.goto(BASE + '/batches');
  const card = await text(page, 'a[href="/batches/KSH-01"]');
  ok(card.includes('5 / 50 seats') && card.includes('AC 3') && card.includes('Non-AC 2') && card.includes('Tickets 0/5') && card.includes('Mine 5'), 'Batches card: 5/50, AC 3, Non-AC 2, tickets 0/5, mine 5');
  ok((await text(page, 'aside[aria-label="Travellers by sales person"]')).includes('Arjun R. (you)'), 'travellers by sales person');
  await page.screenshot({ path: SHOTS + '/p4-batches.png', fullPage: true });

  // Batch screen
  await page.click('a[href="/batches/KSH-01"]');
  await page.waitForSelector('section[aria-label="Your admissions in this batch"]');
  const ins = await text(page, 'section[aria-label="Your admissions in this batch"]');
  ok(ins.includes('2 bookings') && ins.includes('5 travellers'), 'My admissions: 2 bookings · 5 travellers');
  ok(/Fully paid\s*1/.test(ins) && /Advance paid\s*1/.test(ins) && /Confirmed\s*0/.test(ins), 'status split: 0 confirmed, 1 fully paid, 1 advance');
  ok(ins.includes('Waiting for ticket') && ins.includes('₹ 49,000 due'), 'to follow up: ticket wait and balance due');
  await page.screenshot({ path: SHOTS + '/p4-batch.png', fullPage: true });
  await page.click('nav[aria-label="Filter bookings"] a:has-text("Not confirmed")');
  await page.waitForURL(/f=not/);
  ok((await page.locator('table tbody tr').count()) === 2, '"Not confirmed" filter: 2 rows');
  await page.click('a:has-text("All bookings")');
  await page.waitForURL(/view=all/);
  ok((await page.locator('section[aria-label="Your admissions in this batch"]').count()) === 0, 'All bookings view hides the personal panel');

  // My bookings
  await page.goto(BASE + '/bookings');
  const nav = await text(page, 'nav[aria-label="Filter bookings"]');
  ok(nav.includes('All (2)') && nav.includes('Balance due (1)') && nav.includes('Waiting for tickets (2)') && nav.includes('Forms not filled (1)'), 'My bookings filters: all 2, due 1, tickets 2, forms 1');
  await page.click('nav[aria-label="Filter bookings"] a:has-text("Forms not filled")');
  await page.waitForURL(/f=forms/);
  ok((await text(page, 'table tbody')).includes('Divya Nair'), 'forms not filled: Divya (her own form is still open)');

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
