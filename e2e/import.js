/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 8 (import). Run after overview.js.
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

const csv = (name, s) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(s) });
async function check(page, file) {
  await page.setInputFiles('input[name=file]', file);
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST'), page.click('button:has-text("Check file")')]);
  await page.waitForSelector('button:has-text("Check file"):not([disabled])');
}

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
  await signIn(page, 'admin', 'admin@batchdesk.test');
  await page.click('nav[aria-label=Main] a:has-text("Import")');
  await page.waitForSelector('section[aria-label="Import Staff"]');
  ok(true, 'admin menu has Import');

  // Template
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('a:has-text("Download template")')]);
  const tpl = require('fs').readFileSync(await dl.path(), 'utf8');
  ok(tpl.includes('full_name,username,email,role,team') && tpl.includes('arjun.r'), 'staff template downloads with header and examples');

  // Wrong file types
  await check(page, { name: 'staff.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK') });
  ok((await text(page, 'p[role=alert]')).includes('Save As → CSV'), 'an Excel file is refused with how to save as CSV');
  await check(page, csv('staff.csv', 'name,email\nX,x@y.in\n'));
  ok((await text(page, 'p[role=alert]')).includes('Missing columns: full_name, username, role'), 'missing columns are named');

  // Staff: mistakes, then fixed
  const staffBad = '﻿Full Name,Username,Email,Role,Team\r\n"Irfan M.",irfan.m,irfan@batchdesk.test,Client Relations,\r\nSneha K.,Sneha K,sneha@batchdesk.test,marketing,Team B\r\nRahul,arjun.r,rahul@batchdesk.test,sales,\r\n';
  await check(page, csv('staff.csv', staffBad));
  const t1 = await text(page, 'section[aria-label="Import Staff"]'); if (process.env.DEBUG) console.log(t1);
  ok(t1.includes('2 rows need fixing') && t1.includes('username "sneha k"') && t1.includes('role "marketing"') && t1.includes('username arjun.r already exists'), 'staff: bad username, unknown role and taken username are shown per row');
  ok(!(await page.locator('button:has-text("Import 3 rows")').count()), 'no Import button while rows are wrong');
  await page.screenshot({ path: SHOTS + '/p8-import-errors.png', fullPage: true });
  await check(page, csv('staff.csv', 'full_name,username,email,role,team\nIrfan M.,irfan.m,irfan@batchdesk.test,Client Relations,\nSneha K.,sneha.k,sneha@batchdesk.test,Sales,Team B\n'));
  ok((await text(page, 'section[aria-label="Import Staff"]')).includes('all rows are right'), 'fixed file: all rows are right');
  await page.click('button:has-text("Import 2 rows")');
  await page.waitForSelector('text=2 staff added');
  await page.goto(BASE + '/admin/staff');
  await page.waitForSelector('text=Irfan M.');
  ok((await text(page, 'main')).includes('Irfan M.') && (await text(page, 'main')).includes('sneha.k'), 'imported staff appear on the Staff page');

  // Batches
  await page.goto(BASE + '/admin/import?kind=batches');
  await page.waitForSelector('section[aria-label="Import Batches"]');
  const batchesCsv = 'package,code_prefix,start_date,end_date,departure_time,depart_from,transport,route,itinerary,ac_seats,non_ac_seats,price_ac,price_non_ac,status\n'
    + 'Goa New Year,goa,29/12/2026,02-01-2027,9 PM,Kozhikode,Bus,Kozhikode > Goa,Depart | Beaches | New Year party | Return,0,40,,"₹14,500",\n'
    + 'Goa New Year,,05/01/2027,09/01/2027,,Kozhikode,Bus,Kozhikode > Goa,,10,10,"Rs. 18,000",15000,open\n';
  await check(page, csv('batches.csv', batchesCsv.replace('02-01-2027', '31/02/2027')));
  ok((await text(page, 'section[aria-label="Import Batches"]')).includes('end_date "31/02/2027"'), 'impossible date is caught');
  await check(page, csv('batches.csv', batchesCsv));
  const tb = await text(page, 'section[aria-label="Import Batches"]');
  ok(tb.includes('all rows are right') && tb.includes('2027-01-02') && tb.includes('Row 2: no itinerary'), 'Indian dates and ₹ amounts read; missing itinerary is a warning');
  await page.click('button:has-text("Import 2 rows")');
  await page.waitForSelector('text=2 batches imported');
  ok((await text(page, 'div[role=status]')).includes('GOA-01') && (await text(page, 'div[role=status]')).includes('GOA-02'), 'new package gets GOA-01 and GOA-02');
  await page.goto(BASE + '/admin/batches/GOA-01/edit');
  const price = page.getByLabel('Price Non-AC (₹)');
  await price.waitFor();
  ok((await price.inputValue()) === '14500' && (await page.getByLabel('Day 3 title').inputValue()) === 'New Year party', 'GOA-01: price 14500 and itinerary days saved');

  // Existing admissions
  await page.goto(BASE + '/admin/import?kind=bookings');
  await page.waitForSelector('section[aria-label="Import Existing admissions"]');
  const head = 'batch_code,sales_username,contact_name,contact_phone,boarding_point,coach,pax,price_per_head,amount_paid,payment_mode,booked_on,notes\n';
  await check(page, csv('admissions.csv', head + 'GOA-01,sneha.k,Rahim K,98470 11111,,Non AC,2,,"10,000",GPay,15/11/2026,\nGOA-01,sneha.k,Big Group,98470 22222,,Non-AC,39,,0,,15/11/2026,\n'));
  ok((await text(page, 'section[aria-label="Import Existing admissions"]')).includes('all rows are right'), 'admissions pass the sheet checks');
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST'), page.click('button:has-text("Import 2 rows")')]);
  await page.waitForSelector('p[role=alert]');
  ok((await text(page, 'p[role=alert]')).includes('Nothing was saved. Row 2: Only 38 seats left'), 'too many seats: nothing saved, row 2 named');
  await check(page, csv('admissions.csv', head + 'GOA-01,sneha.k,Rahim K,98470 11111,,Non AC,2,,"10,000",GPay,15/11/2026,Wants window seats\nKSH-99,sneha.k,X,1,,AC,1,,,,,\n'));
  ok((await text(page, 'section[aria-label="Import Existing admissions"]')).includes('batch KSH-99 not found'), 'unknown batch is caught');
  await check(page, csv('admissions.csv', head + 'GOA-01,sneha.k,Rahim K,98470 11111,,Non AC,2,,"10,000",GPay,15/11/2026,Wants window seats\n'));
  await page.click('button:has-text("Import 1 row")');
  await page.waitForSelector('text=1 booking imported');
  await page.screenshot({ path: SHOTS + '/p8-import-done.png', fullPage: true });
  await signOut(page);

  // The sales person sees it like any booking
  await signIn(page, 'sneha.k', 'sneha@batchdesk.test');
  await page.goto(BASE + '/bookings');
  await page.waitForSelector('text=Rahim K');
  const row = await text(page, 'tr:has-text("Rahim K")');
  ok(row.includes('GOA-01') && row.includes('19,000'), 'imported booking shows in My bookings with ₹19,000 balance');
  await page.goto(BASE + '/admin/import');
  await page.waitForURL('**/my-day');
  ok(true, 'sales cannot open Import');

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
