/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for sign-in and role menus. Needs local Supabase (npx supabase start),
// a fresh database with one admin (admin@batchdesk.test, password test-pass-2026; see setup-local.sh)
// and the app running on :3123 (npx next start -p 3123). Run: node e2e/sign-in-and-roles.js
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3123';
const SHOTS = process.env.SHOTS || '/tmp';
const ok = (c, what) => { if (!c) throw new Error('FAIL: ' + what); console.log('ok ', what); };

async function signIn(page, _username, email, password = 'test-pass-2026') {
  await page.goto(BASE + '/sign-in');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', password);
  await page.click('button:has-text("Sign in")');
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 15000 });
}

const text = (page, sel) => page.locator(sel).innerText();
const menu = async (page) => { await page.waitForSelector('nav[aria-label=Main] a', { timeout: 10000 }); return (await page.locator('nav[aria-label=Main] a').allInnerTexts()).map((s) => s.trim()); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(BASE + '/overview');
  ok(new URL(page.url()).pathname === '/sign-in', 'signed-out visit to /overview goes to /sign-in');
  await page.screenshot({ path: SHOTS + '/p1-sign-in.png' });

  // Wrong password and unknown email get the same answer; the email stays typed
  for (const [email, what] of [['admin@batchdesk.test', 'wrong password'], ['nobody@batchdesk.test', 'unknown email']]) {
    await page.fill('input[name=email]', email);
    await page.fill('input[name=password]', 'not-the-password1');
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('form p[role=alert]');
    ok((await page.locator('form p[role=alert]').innerText()).includes('Email or password is wrong') && (await page.inputValue('input[name=email]')) === email, what + ' is refused with the same message');
  }
  await page.click('button:has-text("Show")');
  ok((await page.getAttribute('input[name=password]', 'type')) === 'text', '"Show" reveals the password');

  // Admin signs in
  await signIn(page, 'admin', 'admin@batchdesk.test');
  ok(new URL(page.url()).pathname === '/overview', 'admin lands on Overview');
  const am = await menu(page);
  ok(am.join('|') === 'Overview|Batch calendar|Batches|Ticketing|Client relations|Staff|Import', 'admin sees the full menu: ' + am.join(', '));

  // Admin adds a sales person
  await page.goto(BASE + '/admin/staff');
  await page.waitForSelector('text=Add a staff member');
  await page.fill('input[name=full_name]', 'Arjun R.');
  await page.fill('input[name=username]', 'Arjun R');
  await page.fill('input[name=email]', 'arjun@batchdesk.test');
  await page.selectOption('select[name=role] >> nth=0', 'ticketing');
  await page.fill('input[name=password] >> nth=0', 'test-pass-2026');
  await page.click('text=Add staff member');
  await page.waitForSelector('#username-error');
  ok((await page.locator('[aria-invalid=true]').count()) === 1 && (await page.getAttribute('input[name=username]', 'aria-invalid')) === 'true', 'add staff: a bad username turns only that field red');
  ok((await page.inputValue('input[name=full_name]')) === 'Arjun R.' && (await page.inputValue('input[name=email]')) === 'arjun@batchdesk.test' && (await page.inputValue('select[name=role] >> nth=0')) === 'ticketing', 'add staff: the other fields keep what was typed');
  await page.fill('input[name=username]', 'arjun.r');
  await page.fill('input[name=email]', 'arjun@batchdesk.test');
  await page.selectOption('select[name=role] >> nth=0', 'sales');
  await page.fill('input[name=team] >> nth=0', 'Team A');
  await page.fill('input[name=password] >> nth=0', 'test-pass-2026');
  await page.click('text=Add staff member');
  await page.waitForSelector('form p[role=status]');
  ok((await page.locator('form p[role=status]').innerText()).includes('Arjun R. added as Sales. Share their email'), 'admin adds a sales person with a starting password');
  await page.waitForSelector('td:has-text("arjun@batchdesk.test")');
  await page.screenshot({ path: SHOTS + '/p1-staff.png', fullPage: true });

  // Arjun forgot his password: admin sets a new one
  await page.click('tr:has-text("arjun@batchdesk.test") button:has-text("Set new password")');
  await page.fill('input[aria-label="New password for Arjun R."]', 'short');
  await page.click('tr:has-text("arjun@batchdesk.test") button:has-text("Save") >> nth=1');
  await page.waitForSelector('tr:has-text("arjun@batchdesk.test") p[role=alert]');
  ok((await text(page, 'tr:has-text("arjun@batchdesk.test") p[role=alert]')).includes('at least 8'), 'a short password is refused');
  await page.fill('input[aria-label="New password for Arjun R."]', 'reset-pass-2027');
  await page.click('tr:has-text("arjun@batchdesk.test") button:has-text("Save") >> nth=1');
  await page.waitForSelector('text=New password set: reset-pass-2027');
  ok(true, 'admin sets a new password for Arjun');

  // Sign out
  await page.click('button[aria-label="Sign out"]');
  await page.waitForURL('**/sign-in');
  ok(true, 'admin signs out');

  // Old password no longer works; the new one does; Arjun changes it himself
  await page.fill('input[name=email]', 'arjun@batchdesk.test');
  await page.fill('input[name=password]', 'test-pass-2026');
  await page.click('button:has-text("Sign in")');
  await page.waitForSelector('form p[role=alert]');
  ok(true, 'the old password stops working');
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test', 'reset-pass-2027');
  ok(new URL(page.url()).pathname === '/my-day', 'Arjun signs in with the password admin set');
  await page.click('a:has-text("Change password")');
  await page.waitForURL('**/account');
  await page.fill('input[name=current]', 'wrong-pass-1');
  await page.fill('input[name=next]', 'test-pass-2026');
  await page.fill('input[name=confirm]', 'test-pass-2026');
  await page.click('button:has-text("Change password")');
  await page.waitForSelector('#current-error');
  ok((await text(page, '#current-error')).includes('Current password is wrong') && (await page.getAttribute('input[name=current]', 'aria-invalid')) === 'true', 'change password: wrong current password is marked on that field');
  ok((await page.inputValue('input[name=next]')) === 'test-pass-2026', 'change password: the other fields keep what was typed');
  await page.fill('input[name=current]', 'reset-pass-2027');
  await page.fill('input[name=next]', 'test-pass-2026');
  await page.fill('input[name=confirm]', 'test-pass-2026');
  await page.click('button:has-text("Change password")');
  await page.waitForSelector('text=Password changed');
  ok(true, 'Arjun changes his own password');
  await page.screenshot({ path: SHOTS + '/p8-change-password.png' });
  await page.click('button[aria-label="Sign out"]');
  await page.waitForURL('**/sign-in');

  // Sales signs in: own menu only, admin pages bounce
  await signIn(page, 'arjun.r', 'arjun@batchdesk.test');
  ok(new URL(page.url()).pathname === '/my-day', 'sales lands on My day');
  const sm = await menu(page);
  ok(sm.join('|') === 'My day|Batches|Batch calendar|New booking|My bookings', 'sales sees only the sales menu: ' + sm.join(', '));
  await page.screenshot({ path: SHOTS + '/p1-sales-my-day.png' });
  for (const p of ['/overview', '/admin/staff', '/ticketing', '/client-relations']) {
    await page.goto(BASE + p);
    await page.waitForURL('**/my-day');
    ok(true, `sales opening ${p} is sent back to My day`);
  }

  await b.close();
  console.log('ALL_E2E_PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
