/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 2 (batch calendar). Same setup as sign-in-and-roles.js,
// run after it (needs the admin and the sales user arjun.r). Run: node e2e/batches.js
const { chromium } = require('playwright');
const fs = require('fs');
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
async function fillBatch(page, { pkg, newName, newPrefix, start, end, time, from, transport, ac, nonac, priceAc, priceNon, stops, days, status }) {
  await page.selectOption('select >> nth=0', pkg);
  if (newName) { await page.fill('input[placeholder="e.g. Kashmir"]', newName); await page.fill('input[placeholder="KSH"]', newPrefix); }
  await page.fill('input[type=date] >> nth=0', start);
  await page.fill('input[type=date] >> nth=1', end);
  if (time) await page.fill('input[type=time]', time);
  await page.fill('input[placeholder="Kochi (Ernakulam Jn)"]', from);
  if (transport) await page.fill('input[placeholder="Train + tempo traveller"]', transport);
  await page.fill('input[type=number] >> nth=0', String(ac));
  await page.fill('input[type=number] >> nth=1', String(nonac));
  if (priceAc) { await page.fill('input[placeholder="per person"] >> nth=0', priceAc); await page.fill('input[placeholder="per person"] >> nth=1', priceNon); }
  for (let i = 0; i < stops.length; i++) {
    if (i >= 2) await page.click('text=+ Add stop');
    await page.fill(`input[aria-label="Stop ${i + 1}"]`, stops[i]);
  }
  for (let i = 0; i < days.length; i++) {
    if (i >= 1) await page.click('text=+ Add day');
    await page.fill(`input[aria-label="Day ${i + 1} title"]`, days[i][0]);
    if (days[i][1]) await page.fill(`input[aria-label="Day ${i + 1} details"]`, days[i][1]);
    if (days[i][2]) await page.fill(`input[aria-label="Day ${i + 1} stay"]`, days[i][2]);
  }
  await page.click(`label:has-text("${status}") input[type=radio]`);
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await signIn(page, 'admin', 'admin@batchdesk.test');
  await page.goto(BASE + '/calendar?year=2027&month=1');
  await page.waitForSelector('text=No batches in January yet');
  ok(true, 'empty January shows a hint');

  // New package + open batch
  await page.click('a:has-text("New batch")');
  await page.waitForSelector('text=1 · TRIP');
  ok((await page.inputValue('input[type=date] >> nth=0')) === '2027-01-01', 'New batch starts in the chosen month');
  await fillBatch(page, {
    pkg: 'new', newName: 'Kashmir', newPrefix: 'ksh', start: '2027-01-08', end: '2027-01-15', time: '19:15',
    from: 'Kochi (Ernakulam Jn)', transport: 'Train + flight + tempo', ac: 25, nonac: 20, priceAc: '28500', priceNon: '24500',
    stops: ['Kochi', 'Delhi', 'Srinagar', 'Gulmarg', 'Kochi'],
    days: [['Board train at Ernakulam Jn', 'Meet the group by 6:30 PM', 'Train'], ['On the train to Delhi', '', 'Train'], ['Delhi → Srinagar', 'Evening shikara ride on Dal Lake', 'Houseboat']],
    status: 'Open for booking',
  });
  await page.click('button:has-text("Publish batch")');
  await page.waitForURL('**/calendar?year=2027&month=1&batch=KSH-01');
  await page.waitForSelector('aside[aria-label="Batch details"] >> text=Kashmir');
  ok(true, 'admin creates package Kashmir (KSH) and batch KSH-01');
  const detail = await page.locator('aside[aria-label="Batch details"]').innerText();
  ok(detail.includes('7:15 PM') && detail.includes('45 (45 seats left)') && detail.includes('AC 25 · Non-AC 20'), 'details: departure, seats, coach split');
  ok(detail.includes('Gulmarg') && detail.includes('DAY 3') && detail.includes('Evening shikara ride'), 'route and itinerary shown');

  // Draft batch with the existing package
  await page.goto(BASE + '/admin/batches/new?month=2027-01');
  const kshId = await page.locator('select >> nth=0 >> option:has-text("Kashmir")').getAttribute('value');
  await fillBatch(page, { pkg: kshId, start: '2027-01-20', end: '2027-01-22', from: 'Kochi', ac: 10, nonac: 10, stops: ['Kochi', 'Munnar'], days: [['Day one']], status: 'Draft' });
  await page.click('button:has-text("Save as draft")');
  await page.waitForURL('**batch=KSH-02');
  ok(true, 'admin saves draft KSH-02');

  // Validation
  await page.goto(BASE + '/admin/batches/new?month=2027-02');
  await fillBatch(page, { pkg: kshId, start: '2027-02-10', end: '2027-02-09', from: 'Kochi', ac: 1, nonac: 0, stops: ['A', 'B'], days: [['x']], status: 'Draft' });
  await page.click('button:has-text("Save as draft")');
  await page.waitForTimeout(800);
  const endValid = await page.locator('input[type=date] >> nth=1').evaluate((el) => el.validity.valid);
  ok(!endValid && page.url().includes('/admin/batches/new'), 'end date before start is blocked (form not sent)');

  // Edit KSH-01: more AC seats, extra stop
  await page.goto(BASE + '/admin/batches/KSH-01/edit');
  await page.fill('input[type=number] >> nth=0', '30');
  await page.click('text=+ Add stop');
  await page.fill('input[aria-label="Stop 6"]', 'Pahalgam');
  await page.click('button:has-text("Save changes")');
  await page.waitForURL('**batch=KSH-01');
  const d2 = await page.locator('aside[aria-label="Batch details"]').innerText();
  ok(d2.includes('50 (50 seats left)') && d2.includes('Pahalgam'), 'edit saved: 50 seats, new stop');
  await page.screenshot({ path: SHOTS + '/p2-calendar-admin.png', fullPage: true });

  // Itinerary PDF
  const pdf = await page.request.get(BASE + '/calendar/KSH-01/itinerary');
  const body = await pdf.body();
  ok(pdf.status() === 200 && pdf.headers()['content-type'] === 'application/pdf' && body.slice(0, 4).toString() === '%PDF', 'itinerary PDF downloads');
  fs.writeFileSync(SHOTS + '/KSH-01-itinerary.pdf', body);

  // Sales: sees the open batch, not the draft; no edit
  await page.click('button[aria-label="Sign out"]');
  await page.waitForURL('**/sign-in');
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test');
  await page.goto(BASE + '/calendar?year=2027&month=1');
  await page.waitForSelector('aside[aria-label="Batch details"]');
  const list = await page.locator('section[aria-label="Batches this month"]').innerText();
  ok(list.includes('KSH-01') && !list.includes('KSH-02'), 'sales sees KSH-01 but not the draft KSH-02');
  ok((await page.locator('a:has-text("New batch")').count()) === 0 && (await page.locator('a:has-text("Edit")').count()) === 0, 'sales has no New batch / Edit');
  ok((await page.locator('text=view only').count()) > 0, 'sales sees "view only"');
  await page.screenshot({ path: SHOTS + '/p2-calendar-sales.png' });
  ok((await page.request.get(BASE + '/calendar/KSH-01/itinerary')).status() === 200, 'sales downloads the itinerary PDF');
  ok((await page.request.get(BASE + '/calendar/KSH-02/itinerary')).status() === 404, 'sales cannot get the draft batch PDF');
  await page.goto(BASE + '/admin/batches/new');
  await page.waitForURL('**/my-day');
  ok(true, 'sales opening New batch is sent back to My day');

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
