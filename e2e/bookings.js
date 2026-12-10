/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for phase 3 (bookings, invoice, group form link, traveller sheet).
// Run after sign-in-and-roles.js and batches.js (needs arjun.r and open batch KSH-01).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const zlib = require('zlib');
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
// A tiny valid PNG to stand in for an ID photo
function png() {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
  const raw = Buffer.from([0, 14, 107, 99, 14, 107, 99, 0, 14, 107, 99, 14, 107, 99]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

(async () => {
  const b = await chromium.launch();
  const staff = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await staff.newPage();
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test');

  // 1. Register a group of 3 with a form link
  await page.goto(BASE + '/bookings/new');
  await page.waitForSelector('text=1 · BATCH');
  ok((await page.locator('[role=radiogroup][aria-label=Batch] button').count()) === 1, 'only the open batch KSH-01 is offered (draft KSH-02 is not)');
  await page.fill('input[placeholder="As on ID"]', 'Meenakshi P.');
  await page.fill('input[placeholder="+91"]', '98950 12345');
  await page.click('button[aria-label="More travellers"]');
  await page.click('button[aria-label="More travellers"]');
  await page.waitForSelector('text=3 · TRAVELLER DETAILS · 3 PEOPLE');
  await page.fill('input[placeholder="0"]', '20000');
  await page.fill('input[type=date]', '2027-01-01');
  await page.fill('input[placeholder="e.g. lower berth for parent"]', 'Keep the 3 seats together');
  const summary = await page.locator('aside[aria-label=Summary]').innerText();
  ok(summary.includes('₹ 85,500') && summary.includes('₹ 65,500'), 'summary: total 3 × 28,500 = 85,500, balance 65,500');
  await page.screenshot({ path: SHOTS + '/p3-new-booking.png', fullPage: true });
  await page.click('button:has-text("Register & generate invoice")');
  await page.waitForURL(/\/bookings\/BK-\d+\?new=1/);
  const code = page.url().match(/BK-\d+/)[0];
  await page.waitForSelector(`text=Booking ${code} registered`);
  ok(true, `booking ${code} registered`);
  ok((await page.locator('text=0 of 3 filled').count()) === 1, 'travellers: 0 of 3 filled (the contact fills in too)');
  const link = await page.inputValue('input[readonly]');
  ok(/\/t\/[A-Za-z0-9_-]{20,}$/.test(link), 'a long random form link is shown: ' + link.replace(/t\/(.{6}).*/, 't/$1…'));
  ok((await page.locator('a:has-text("Send link")').getAttribute('href')).startsWith('https://wa.me/919895012345?text='), 'WhatsApp link goes to the contact with the message');
  await page.screenshot({ path: SHOTS + '/p3-booking-registered.png', fullPage: true });

  // 2. Invoice PDF (with the ₹ sign: the PDF embeds Noto Sans)
  const inv = await page.request.get(`${BASE}/bookings/${code}/invoice`);
  const pdf = await inv.body();
  ok(inv.status() === 200 && pdf.slice(0, 4).toString() === '%PDF' && pdf.includes('NotoSans'), 'invoice PDF downloads, with the Noto Sans font embedded');
  fs.writeFileSync(SHOTS + '/invoice.pdf', pdf);

  // 3. Customers fill in on a phone, not signed in
  const phone = await b.newContext({ ...devices['iPhone 13'] });
  const cp = await phone.newPage();
  await cp.goto(link);
  await cp.waitForSelector('text=0 of 3 travellers done');
  ok((await cp.locator('h1').innerText()).includes('Kashmir trip'), 'customer sees the trip, no sign-in');
  ok((await cp.locator('text=Who are you?').count()) === 1, 'form asks "Who are you?"');
  await cp.click('button[role=radio]:has-text("Someone else in the group")');
  await cp.fill('input[name=full_name]', 'Ravi P.');
  await cp.fill('input[name=date_of_birth]', '1988-11-02');
  await cp.click('button[role=radio]:has-text("Male")');
  await cp.fill('input[name=mobile]', '9895112345');
  await cp.fill('input[name=id_number]', '1234 5678 1907');
  await cp.setInputFiles('input[name=id_photo]', { name: 'aadhaar.png', mimeType: 'image/png', buffer: png() });
  await cp.click('button[role=radio]:has-text("Non-veg")');
  await cp.check('input[name=consent]');
  await cp.screenshot({ path: SHOTS + '/p3-customer-form.png', fullPage: true });
  await cp.click('button:has-text("Submit my details")');
  await cp.waitForSelector("text=Thank you, you're in!");
  ok((await cp.locator('text=1 of 3 travellers done').count()) === 1, 'first group member submits (with ID photo): 1 of 3');
  await cp.click('text=Fill in for another traveller');
  await cp.click('button[role=radio]:has-text("Someone else in the group")');
  await cp.fill('input[name=full_name]', 'Anu Ravi');
  await cp.click('button:has-text("Submit my details")');
  await cp.waitForSelector('form p[role=alert]');
  ok((await cp.locator('form p[role=alert]').innerText()).includes('Tick the box'), 'consent is required');
  ok((await cp.inputValue('input[name=full_name]')) === 'Anu Ravi', 'after the error, what they typed is still there');
  await cp.check('input[name=consent]');
  await cp.click('button:has-text("Submit my details")');
  await cp.waitForSelector('text=2 of 3 travellers done');
  ok(true, 'second group member submits: 2 of 3');
  await cp.click('text=Fill in for another traveller');
  ok((await cp.locator('text=Who are you?').count()) === 0 && (await cp.inputValue('input[name=full_name]')) === 'Meenakshi P.', 'only the contact is left: no question, their name is filled in');
  await cp.fill('input[name=full_name]', 'Meenakshi Prakash');
  await cp.fill('input[name=id_number]', '1234 5678 4821');
  await cp.check('input[name=consent]');
  await cp.click('button:has-text("Submit my details")');
  await cp.waitForSelector('text=Your whole group is done');
  ok(true, 'the contact fills in their own ID details: whole group done');
  await cp.goto(link);
  await cp.waitForSelector('text=Everyone in this group has already filled in');
  ok(true, 'the link takes no more people once the group is full');
  await cp.goto(BASE + '/t/not-a-real-link-0000000000');
  await cp.waitForSelector('text=expired or is not valid');
  ok(true, 'a wrong link shows "expired or not valid"');
  ok((await cp.request.get(`${BASE}/bookings/${code}/sheet.csv`, { maxRedirects: 0 })).status() !== 200, 'the customer cannot download the sheet');

  // 4. Sales sees the answers in the sheet
  await page.goto(`${BASE}/bookings/${code}/sheet`);
  const sheet = await page.locator('section[aria-label="Traveller sheet"]').innerText();
  ok(sheet.includes('3 rows') && sheet.includes('everyone has filled in'), 'sheet: 3 rows, everyone filled');
  ok(sheet.includes('Ravi P.') && sheet.includes('Anu Ravi') && sheet.includes('Meenakshi Prakash') && sheet.includes('1234 5678 4821') && sheet.includes('· new'), 'form answers (contact included) show up, marked new');
  await page.screenshot({ path: SHOTS + '/p3-sheet.png', fullPage: true });
  const photo = await page.request.get(BASE + (await page.locator('a:has-text("View")').first().getAttribute('href')));
  ok(photo.status() === 200 && photo.headers()['content-type'].startsWith('image/png'), 'staff opens the ID photo (signed link)');
  const csv = await (await page.request.get(`${BASE}/bookings/${code}/sheet.csv`)).text();
  ok(csv.includes('Full name (as on ID)') && csv.includes('Ravi P.') && csv.includes('Anu Ravi'), 'CSV export has the travellers');

  // 5. Typed booking: no link needed
  await page.goto(BASE + '/bookings/new');
  await page.fill('input[placeholder="As on ID"]', 'Divya Nair');
  await page.fill('input[placeholder="+91"]', '9446012345');
  await page.click('button[role=radio]:has-text("Non-AC")');
  await page.click('button[aria-label="More travellers"]');
  await page.click("button:has-text(\"I'll type them in now\")");
  await page.fill('input[aria-label="Traveller 2 name"]', 'Latha Nair');
  await page.click('button:has-text("Register & generate invoice")');
  await page.waitForURL(/\?new=1/);
  await page.waitForSelector('text=Travellers');
  ok((await page.locator('text=1 of 2 filled').count()) === 1 && (await page.locator('input[readonly]').count()) === 1, 'typed booking: person 2 filled by sales, link for the contact');

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
