// Truth Market database backup and restore check.  tm-backup
//   node server/scripts/backup-db.mjs            -> saves every collection to backups/<date>/ (read-only on the database)
//   node server/scripts/backup-db.mjs --verify   -> restores the newest backup into a TEMPORARY database, compares counts, deletes the temporary database
// The database address is read from server/.env or typed hidden. It is never printed or saved.
// Backups contain private data (users, orders, encrypted ID data): keep them private, never commit them.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outRoot = path.join(root, 'backups');
const TEMP_DB = 'tm_restore_check_tmp';

let mongoose;
try {
  mongoose = (await import('mongoose')).default;
} catch {
  console.log('ERROR: mongoose not found. Run:  cd server && npm install   then try again.');
  process.exit(1);
}
try {
  const dotenv = await import('dotenv');
  dotenv.config({ path: path.join(here, '../.env') });
} catch { /* optional */ }

function askHidden(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (s) => { if (!muted) rl.output.write(s); };
    process.stdout.write(q);
    muted = true;
    rl.question('', (a) => { muted = false; rl.close(); process.stdout.write('\n'); resolve(a.trim()); });
  });
}

const EJSON = mongoose.mongo?.BSON?.EJSON;
if (!EJSON) { console.log('ERROR: EJSON not available in this mongoose version.'); process.exit(1); }

let uri = process.env.MONGODB_URI;
if (!uri) uri = await askHidden('Paste the database address (hidden, not saved): ');
if (!uri) { console.log('No address given. Nothing done.'); process.exit(1); }

const verify = process.argv.includes('--verify');

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
} catch (e) {
  console.log('ERROR: could not connect (' + (e?.name || 'error') + '). Check the address and Atlas Network Access.');
  process.exit(1);
}
const db = mongoose.connection.db;
const mainName = mongoose.connection.name;

if (!verify) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})/, '$1_');
  const dir = path.join(outRoot, stamp);
  fs.mkdirSync(dir, { recursive: true });
  const manifest = { database: mainName, createdAt: new Date().toISOString(), collections: {} };
  const cols = (await db.listCollections({ type: 'collection' }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.'));
  for (const name of cols) {
    const file = path.join(dir, name + '.ndjson');
    const ws = fs.createWriteStream(file);
    let n = 0;
    for await (const doc of db.collection(name).find({})) {
      ws.write(EJSON.stringify(doc, { relaxed: false }) + '\n');
      n++;
    }
    await new Promise((r) => ws.end(r));
    manifest.collections[name] = n;
    console.log('  ' + name + ': ' + n);
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const total = Object.values(manifest.collections).reduce((a, b) => a + b, 0);
  console.log('OK: backup saved in backups/' + stamp + ' (' + cols.length + ' collections, ' + total + ' documents).');
} else {
  if (!fs.existsSync(outRoot)) { console.log('No backups folder yet. Make a backup first.'); process.exit(1); }
  const latest = fs.readdirSync(outRoot).filter((d) => fs.existsSync(path.join(outRoot, d, 'manifest.json'))).sort().pop();
  if (!latest) { console.log('No backup found. Make a backup first.'); process.exit(1); }
  if (TEMP_DB === mainName) { console.log('Refusing: temporary name equals the real database.'); process.exit(1); }
  const dir = path.join(outRoot, latest);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const tmp = mongoose.connection.getClient().db(TEMP_DB);
  let ok = true;
  try {
    await tmp.dropDatabase(); // only the temporary database
    for (const [name, expected] of Object.entries(manifest.collections)) {
      const lines = fs.readFileSync(path.join(dir, name + '.ndjson'), 'utf8').split('\n').filter(Boolean);
      const docs = lines.map((l) => EJSON.parse(l, { relaxed: false }));
      if (docs.length) await tmp.collection(name).insertMany(docs);
      const got = await tmp.collection(name).countDocuments();
      const same = got === expected && docs.length === expected;
      if (!same) ok = false;
      console.log('  ' + name + ': backup ' + expected + ' -> restored ' + got + (same ? ' OK' : ' MISMATCH'));
    }
  } catch (e) {
    ok = false;
    console.log('ERROR while restoring (' + (e?.message || e) + ').');
  } finally {
    try { await tmp.dropDatabase(); } catch { /* ignore */ }
  }
  console.log(ok ? 'OK: backups/' + latest + ' restores correctly (temporary database deleted).' : 'FAILED: this backup did not restore cleanly.');
  if (!ok) process.exitCode = 2;
}
await mongoose.disconnect();
