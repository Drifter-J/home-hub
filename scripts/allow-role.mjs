// Allows one account to take one role: mel, jay or the wall.
// The account then confirms it once, in first-time setup. Nothing else can give an account a role.
// Run with: npm run allow-role -- <email> <mel|jay|wall>
//
// The secret key is fetched through your Supabase sign-in each run and kept in memory only.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

/* What the database calls each role: see `storedName` in src/shared/people.ts. */
const STORED = { mel: 'meldee', jay: 'jaye', wall: 'wall' }
const [email, role] = process.argv.slice(2)
if (!email || !Object.hasOwn(STORED, role)) {
  console.log('Use: npm run allow-role -- <email> <mel|jay|wall>')
  process.exit(1)
}

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
)
const ref = new URL(env.VITE_SUPABASE_URL).host.split('.')[0]
const keys = execFileSync('npx', ['supabase', 'projects', 'api-keys', '--project-ref', ref, '--reveal', '-o', 'json'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'ignore'],
})
const secretKey = JSON.parse(keys.slice(keys.indexOf('['))).find((k) => k.type === 'secret').api_key
const admin = createClient(env.VITE_SUPABASE_URL, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
if (error) throw error
const user = data.users.find((u) => u.email?.toLowerCase() === email.trim().toLowerCase())
if (!user) {
  console.log('No account has that email. Make it first in the Supabase dashboard, under Authentication.')
  process.exit(1)
}

const { data: member } = await admin.from('members').select('role').eq('user_id', user.id).maybeSingle()
if (member) {
  console.log(`That account is already ${member.role}. Change it in the dashboard, in the members table.`)
  process.exit(1)
}

const updated = await admin.auth.admin.updateUserById(user.id, {
  app_metadata: { ...user.app_metadata, home_role: STORED[role] },
})
if (updated.error) throw updated.error
console.log(`Done. That account can now set itself up as ${role}, once, when it signs in.`)
