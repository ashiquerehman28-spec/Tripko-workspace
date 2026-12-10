/* eslint-disable @typescript-eslint/no-require-imports -- plain Node script, run with `node` */
// End-to-end check for sign-in and role menus. Needs local Supabase (npx supabase start),
// a fresh database with one admin (username "admin", email admin@batchdesk.test)
// and the app running on :3123 (npx next start -p 3123). Run: node e2e/sign-in-and-roles.js
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3123';
const MAIL = 'http://127.0.0.1:54324';
const SHOTS = process.env.SHOTS || '/tmp';

async function clearMail() { await fetch(MAIL + '/api/v1/messages', { method: 'DELETE' }); }
async function latestCode(to) {
  for (let i = 0; i < 30; i++) {
    const r = await (await fetch(MAIL + '/api/v1/messages')).json();
    const m = (r.messages || []).find((x) => x.To.some((t) => t.Address === to));
    if (m) {
      const full = await (await fetch(MAIL + '/api/v1/message/' + m.ID)).json();
      const code = (full.Text || full.HTML).match(/\b(\d{6})\b/);
      if (code) return code[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('no code email for ' + to);
}
async function mailCount() { const r = await (await fetch(MAIL + '/api/v1/messages')).json(); return r.total || 0; }
const ok = (c, what) => { if (!c) throw new Error('FAIL: ' + what); console.log('ok ', what); };

async function signIn(page, username, email) {
  await clearMail();
  await page.goto(BASE + '/sign-in');
  await page.fill('input[name=username]', username);
  await page.fill('input[name=email]', email);
  await page.click('text=Send me a code');
  await page.waitForSelector('input[name=code]');
  const code = await latestCode(email);
  await page.fill('input[name=code]', code);
  await page.click('button:has-text("Sign in")');
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 15000 });
}
const menu = async (page) => { await page.waitForSelector('nav[aria-label=Main] a', { timeout: 10000 }); return (await page.locator('nav[aria-label=Main] a').allInnerTexts()).map((s) => s.trim()); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(BASE + '/overview');
  ok(new URL(page.url()).pathname === '/sign-in', 'signed-out visit to /overview goes to /sign-in');
  await page.screenshot({ path: SHOTS + '/p1-sign-in.png' });

  // Wrong username: same message, but no email is sent
  await clearMail();
  await page.fill('input[name=username]', 'nobody');
  await page.fill('input[name=email]', 'admin@batchdesk.test');
  await page.click('text=Send me a code');
  await page.waitForSelector('input[name=code]');
  await new Promise((r) => setTimeout(r, 1500));
  ok((await mailCount()) === 0, 'wrong username sends no code (and the reply does not say so)');

  // Wrong code
  await page.fill('input[name=code]', '000000');
  await page.click('button:has-text("Sign in")');
  await page.waitForSelector('form p[role=alert]');
  ok((await page.locator('form p[role=alert]').innerText()).includes('wrong or has expired'), 'wrong code is refused');

  // Admin signs in
  await signIn(page, 'admin', 'admin@batchdesk.test');
  ok(new URL(page.url()).pathname === '/overview', 'admin lands on Overview');
  const am = await menu(page);
  ok(am.join('|') === 'Overview|Batch calendar|Batches|Ticketing|Client relations|Staff|Import', 'admin sees the full menu: ' + am.join(', '));

  // Admin adds a sales person
  await page.goto(BASE + '/admin/staff');
  await page.waitForSelector('text=Add a staff member');
  await page.fill('input[name=full_name]', 'Arjun R.');
  await page.fill('input[name=username]', 'arjun.r');
  await page.fill('input[name=email]', 'arjun@batchdesk.test');
  await page.selectOption('select[name=role] >> nth=0', 'sales');
  await page.fill('input[name=team] >> nth=0', 'Team A');
  await page.click('text=Add staff member');
  await page.waitForSelector('form p[role=status]');
  ok((await page.locator('form p[role=status]').innerText()).includes('Arjun R. added as Sales'), 'admin adds a sales person');
  await page.waitForSelector('td:has-text("arjun@batchdesk.test")');
  await page.screenshot({ path: SHOTS + '/p1-staff.png', fullPage: true });

  // Sign out
  await page.click('button[aria-label="Sign out"]');
  await page.waitForURL('**/sign-in');
  ok(true, 'admin signs out');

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
