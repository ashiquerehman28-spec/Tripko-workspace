// Creates the first admin on a Supabase project (live or local).
//   npm run create-admin -- --name "Your Name" --username admin --email you@company.com
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from the environment
// (.env.local is loaded by the npm script). Safe to run again: it refuses if
// the username or email is already used.
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const { values } = parseArgs({ options: { name: { type: "string" }, username: { type: "string" }, email: { type: "string" } } });
const name = values.name?.trim(), username = values.username?.trim().toLowerCase(), email = values.email?.trim().toLowerCase();
const fail = (m) => { console.error("✗ " + m); process.exit(1); };

if (!name || !username || !email) fail('Usage: npm run create-admin -- --name "Your Name" --username admin --email you@company.com');
if (!/^[a-z0-9._-]{3,32}$/.test(username)) fail("username: 3–32 characters, lowercase letters, numbers, dot, dash or underscore");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local or the environment).");

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: taken } = await db.from("profiles").select("username, email").or(`username.eq.${username},email.eq.${email}`);
if (taken?.length) fail(`Already used: ${taken.map((t) => t.username + " / " + t.email).join(", ")}`);

const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
if (error) fail("Could not create the sign-in account: " + error.message);
const { error: pErr } = await db.from("profiles").insert({ id: data.user.id, username, full_name: name, email, role: "admin" });
if (pErr) { await db.auth.admin.deleteUser(data.user.id); fail("Could not save the profile: " + pErr.message + " (have all migrations been run?)"); }
console.log(`✓ ${name} is admin. Sign in with username "${username}" and ${email}.`);
