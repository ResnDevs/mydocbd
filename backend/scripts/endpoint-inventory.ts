/**
 * Reproducible inventory of every HTTP route the API registers.
 *
 * Phase 1.1 of the completion plan asks for an inventory that can be re-derived
 * rather than quoted from a report. Earlier sweeps in this repository were
 * one-off shell pipelines, so their numbers could not be checked later; this
 * script is the checkable version.
 *
 * It is a static reader, not a type checker. What it reports is what the source
 * text says, which is enough to drive a worklist and to say honestly how many
 * routes remain unclassified -- and not enough to conclude a route is safe. That
 * conclusion needs tests/db/cross-tenant.test.ts.
 *
 *   npx tsx scripts/endpoint-inventory.ts            # markdown to stdout
 *   npx tsx scripts/endpoint-inventory.ts --json     # machine-readable
 *   npx tsx scripts/endpoint-inventory.ts --write    # docs/endpoint-inventory.md
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const API_SRC = fileURLToPath(new URL('../apps/api/src', import.meta.url));
const ROUTES_DIR = path.join(API_SRC, 'routes');
const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

export type Classification =
  | 'PLATFORM_GLOBAL'
  | 'ORG_SCOPED'
  | 'ORG_SCOPED_OWNER'
  | 'IDENTITY'
  | 'PUBLIC_OR_TOKEN'
  | 'CROSS_ORG_INTEGRATION'
  | 'MIXED_SELF_OR_STAFF'
  | 'GLOBAL_REFERENCE'
  | 'UNKNOWN';

/**
 * Tables that hold no clinic's data: the subscription plans every clinic is
 * offered and the permission vocabulary every role is built from. Neither has
 * a tenant key because neither belongs to a tenant. A handler that only READS
 * these has nothing of another clinic's to leak; one that writes them, or
 * touches anything else as well, is not covered by this and is classified by
 * the rules below.
 */
const GLOBAL_REFERENCE_MODELS = new Set(['subscriptionPlan', 'permission']);
const READS = new Set(['findMany', 'findFirst', 'findUnique', 'findFirstOrThrow', 'findUniqueOrThrow', 'count']);

export type Endpoint = {
  method: string;
  path: string;
  file: string;
  line: number;
  guard: string;
  extraPreHandlers: string[];
  idSources: string[];
  models: string[];
  tenantEvidence: string[];
  identityEvidence: boolean;
  classification: Classification;
  why: string;
};

/** Which prefix each route module is registered under, read from index.ts. */
function prefixes(): Map<string, string> {
  const idx = readFileSync(path.join(API_SRC, 'index.ts'), 'utf8');
  const imports = new Map<string, string>();
  for (const m of idx.matchAll(/import \{ (\w+) \} from '\.\/routes\/([\w-]+)\.js'/g)) {
    imports.set(m[1]!, m[2]!);
  }
  // Everything inside the `{ prefix: '/api/v1' }` register call is mounted
  // there; anything registered straight onto `app` sits at the root. setup.ts
  // is the one that matters -- its three endpoints are NOT under /api/v1, which
  // a probe of /api/v1/setup/seed would have reported as simply absent.
  const scoped = new Set<string>();
  for (const m of idx.matchAll(/await (\w+)\(api\)/g)) scoped.add(m[1]!);
  const out = new Map<string, string>();
  for (const [fn, file] of imports) out.set(file, scoped.has(fn) ? '/api/v1' : '');
  return out;
}

/** Walk from `open` to its matching close, respecting nesting and strings. */
function matchingClose(src: string, open: number): number {
  let depth = 0;
  let i = open;
  let quote: string | null = null;
  while (i < src.length) {
    const c = src[i]!;
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === "'" || c === '"' || c === '`') {
      quote = c;
    } else if (c === '(' || c === '[' || c === '{') {
      depth++;
    } else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return src.length - 1;
}

const VERBS = ['get', 'post', 'put', 'patch', 'delete'] as const;

/**
 * Module-level guard constants, so a route that reuses one is not read as
 * unguarded. integrations.ts shares a single `guard` object across 16
 * endpoints and roles.ts shares one across nine; without this the inventory
 * reported both as `none`, which is the opposite of the truth.
 */
function guardConstants(src: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of src.matchAll(/\bconst (\w+)\s*=\s*/g)) {
    const start = m.index! + m[0]!.length;
    const brace = src.indexOf('{', start);
    const bracket = src.indexOf('[', start);
    const semi = src.indexOf(';', start);
    let text: string;
    const opener = [brace, bracket].filter((i) => i >= 0 && (semi < 0 || i < semi)).sort((a, b) => a - b)[0];
    if (opener !== undefined) text = src.slice(opener, matchingClose(src, opener) + 1);
    else if (semi >= 0) text = src.slice(start, semi);
    else continue;
    if (/require(?:Any)?Permission|requireRole|requireAuth|preHandler/.test(text)) out.set(m[1]!, text);
  }
  return out;
}

/** The options argument only: everything before the handler function begins. */
function optsRegion(body: string): string {
  const handler = body.search(/async\s*\(|\(\s*request\b|\(\s*_request\b|\(\s*socket\b/);
  return handler > 0 ? body.slice(0, handler) : body;
}

function guardOf(optsAndBody: string, consts: Map<string, string>): { guard: string; extras: string[] } {
  let pre = optsRegion(optsAndBody);
  // Expand a referenced guard constant once; none of them nest.
  for (const [name, text] of consts) {
    if (new RegExp(`\\b${name}\\b`).test(pre)) pre += ' ' + text;
  }
  const named: string[] = [];
  for (const m of pre.matchAll(/require(?:Any)?Permission\(([^)]*)\)/g)) {
    named.push(`requirePermission(${m[1]!.replace(/\s+/g, ' ').trim()})`);
  }
  for (const m of pre.matchAll(/requireRole\(([^)]*)\)/g)) {
    named.push(`requireRole(${m[1]!.replace(/\s+/g, ' ').trim()})`);
  }
  const extras: string[] = [];
  for (const name of ['requireActiveSubscription', 'assertBackendIpAllowlist', 'platformOrgGuard', 'requireAuth']) {
    if (new RegExp(`\\b${name}\\b`).test(pre)) extras.push(name);
  }
  let guard = named.join(' + ');
  if (!guard) guard = extras.includes('requireAuth') ? 'requireAuth' : 'none';
  return { guard, extras: extras.filter((e) => e !== 'requireAuth' || guard !== 'requireAuth') };
}

function analyse(file: string, src: string, prefix: string): Endpoint[] {
  const found: Endpoint[] = [];
  const consts = guardConstants(src);
  const verbRe = new RegExp(`app\\.(${VERBS.join('|')})\\(\\s*'([^']+)'`, 'g');
  for (const m of src.matchAll(verbRe)) {
    const openParen = src.indexOf('(', m.index!);
    const close = matchingClose(src, openParen);
    const body = src.slice(openParen, close);
    const { guard, extras } = guardOf(body, consts);

    const idSources = new Set<string>();
    if (/request\.params/.test(body) || /:/.test(m[2]!)) idSources.add('params');
    if (/request\.query/.test(body)) idSources.add('query');
    if (/request\.body/.test(body)) idSources.add('body');

    const models = [...new Set([...body.matchAll(/prisma\.(\w+)\./g)].map((x) => x[1]!))];

    const tenant: string[] = [];
    if (/organizationId/.test(body)) tenant.push('organizationId');
    if (/request\.user\.orgId/.test(body)) tenant.push('user.orgId');
    if (/patientWhereById/.test(body)) tenant.push('patientWhereById');
    if (/isPlatformAdminUser/.test(body)) tenant.push('isPlatformAdminUser');
    if (/assert[A-Z]\w*Access/.test(body)) tenant.push('ownership helper');
    const identity = /request\.user\.sub/.test(body);

    const fullPath = prefix + m[2]!;
    let classification: Classification = 'UNKNOWN';
    let why = '';
    const mixed = /requireRole\([^)]*'patient'[^)]*,|requireRole\([^)]*,[^)]*'patient'/.test(guard);

    if (/^\/public\//.test(m[2]!) || guard === 'none') {
      classification = 'PUBLIC_OR_TOKEN';
      why = 'no session guard; authorized by token or deliberately public';
    } else if (file === 'platform' || m[2]!.startsWith('/platform/')) {
      classification = 'PLATFORM_GLOBAL';
      why = 'platform console: cross-organisation by design';
    } else if (extras.includes('platformOrgGuard')) {
      // integrations.ts reads and writes the platform organisation's own
      // settings. Its handlers name request.user.orgId only as a fallback,
      // which classified them ORG_SCOPED -- one clinic's business -- while a
      // clinic administrator could rewrite every clinic's payment and SMS
      // gateways through them.
      classification = 'PLATFORM_GLOBAL';
      why = "the platform organisation's own settings, behind platformOrgGuard";
    } else if (mixed) {
      classification = 'MIXED_SELF_OR_STAFF';
      why = "one guard admits staff OR the patient themselves; a single permission cannot express 'or the subject of this record'";
    } else if (guard === "requireRole('patient')" || m[2]!.startsWith('/me/')) {
      classification = 'IDENTITY';
      why = 'subject resolved from the session';
    } else if (tenant.includes('ownership helper') || tenant.includes('patientWhereById')) {
      classification = 'ORG_SCOPED_OWNER';
      why = 'ownership resolved by a shared helper';
    } else if (tenant.length) {
      classification = 'ORG_SCOPED';
      why = `tenant key present in the handler (${tenant.join(', ')})`;
    } else if (identity) {
      classification = 'IDENTITY';
      why = "handler resolves the caller's own profile from request.user.sub";
    } else if (!models.length) {
      classification = 'IDENTITY';
      why = 'no database access in the handler';
    } else if (
      models.every((mod) => GLOBAL_REFERENCE_MODELS.has(mod)) &&
      [...body.matchAll(/prisma\.\w+\.(\w+)\(/g)].every((x) => READS.has(x[1]!))
    ) {
      classification = 'GLOBAL_REFERENCE';
      why = `reads only tables that hold no clinic's data (${models.join(', ')})`;
    }

    found.push({
      method: m[1]!.toUpperCase(),
      path: fullPath,
      file: `backend/apps/api/src/routes/${file}.ts`,
      line: src.slice(0, m.index!).split('\n').length,
      guard,
      extraPreHandlers: extras,
      idSources: [...idSources],
      models,
      tenantEvidence: tenant,
      identityEvidence: identity,
      classification,
      why,
    });
  }
  return found;
}

export function inventory(): Endpoint[] {
  const pfx = prefixes();
  const out: Endpoint[] = [];
  for (const entry of readdirSync(ROUTES_DIR).sort()) {
    if (!entry.endsWith('.ts')) continue;
    const file = entry.replace(/\.ts$/, '');
    const src = readFileSync(path.join(ROUTES_DIR, entry), 'utf8');
    out.push(...analyse(file, src, pfx.get(file) ?? '/api/v1'));
  }
  return out.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

const ORDER: Classification[] = [
  'ORG_SCOPED',
  'ORG_SCOPED_OWNER',
  'IDENTITY',
  'PLATFORM_GLOBAL',
  'PUBLIC_OR_TOKEN',
  'MIXED_SELF_OR_STAFF',
  'CROSS_ORG_INTEGRATION',
  'GLOBAL_REFERENCE',
  'UNKNOWN',
];

function markdown(rows: Endpoint[]): string {
  const counts = new Map<Classification, number>();
  for (const r of rows) counts.set(r.classification, (counts.get(r.classification) ?? 0) + 1);

  const lines: string[] = [];
  lines.push('# Endpoint inventory');
  lines.push('');
  lines.push('Generated by `npx tsx backend/scripts/endpoint-inventory.ts --write`.');
  lines.push('Do not edit by hand; re-run it instead.');
  lines.push('');
  lines.push('A static reader of the route sources. It reports what the code *says*:');
  lines.push('which guard a route carries, where it takes identifiers from, which models');
  lines.push('it touches, and whether a tenant key appears in the handler. That is enough');
  lines.push('to drive a worklist and to count what is still unclassified. It is **not**');
  lines.push('evidence that a route is safe — only `backend/tests/db/cross-tenant.test.ts`');
  lines.push('is, because only it runs two organisations against the real handlers.');
  lines.push('');
  lines.push(`**${rows.length} endpoints** across ${new Set(rows.map((r) => r.file)).size} route files.`);
  lines.push('');
  lines.push('| classification | count | meaning |');
  lines.push('|---|---:|---|');
  const meaning: Record<Classification, string> = {
    ORG_SCOPED: 'organisation-scoped resource; a tenant key appears in the handler',
    ORG_SCOPED_OWNER: 'organisation-scoped with an owner restriction resolved by a shared helper',
    IDENTITY: "subject resolved from the session (own profile, own records, or no database access)",
    PLATFORM_GLOBAL: 'platform administration, cross-organisation by design',
    PUBLIC_OR_TOKEN: 'no session guard: public, or authorized by a token in the URL',
    MIXED_SELF_OR_STAFF: 'one guard admits staff **or** the subject of the record',
    CROSS_ORG_INTEGRATION: 'deliberate cross-organisation integration',
    GLOBAL_REFERENCE: "reads only shared reference tables (subscription plans, the permission vocabulary) that hold no clinic's data",
    UNKNOWN: '**unresolved** — the reader could not decide; must not be assumed safe',
  };
  for (const c of ORDER) {
    const n = counts.get(c) ?? 0;
    if (!n) continue;
    lines.push(`| ${c} | ${n} | ${meaning[c]} |`);
  }
  lines.push('');

  for (const c of ORDER) {
    const group = rows.filter((r) => r.classification === c);
    if (!group.length) continue;
    lines.push(`## ${c} (${group.length})`);
    lines.push('');
    lines.push('| method | path | guard | ids from | models | tenant evidence | source |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const r of group) {
      const models = r.models.slice(0, 4).join(', ') + (r.models.length > 4 ? ` +${r.models.length - 4}` : '');
      lines.push(
        `| ${r.method} | \`${r.path}\` | \`${r.guard}\`${r.extraPreHandlers.length ? ` + ${r.extraPreHandlers.join(', ')}` : ''} | ${r.idSources.join(', ') || '—'} | ${models || '—'} | ${r.tenantEvidence.join(', ') || '—'} | [${r.file.split('/').pop()}:${r.line}](../${r.file}#L${r.line}) |`,
      );
    }
    lines.push('');
  }
  return lines.join('\n') + '\n';
}

// Run only as a script: isolation-coverage.ts imports inventory().
const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const rows = isMain ? inventory() : [];
if (!isMain) {
  // imported
} else if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
} else if (process.argv.includes('--write')) {
  const out = path.join(REPO_ROOT, 'docs', 'endpoint-inventory.md');
  writeFileSync(out, markdown(rows));
  const unknown = rows.filter((r) => r.classification === 'UNKNOWN').length;
  console.log(`wrote docs/endpoint-inventory.md — ${rows.length} endpoints, ${unknown} unresolved`);
} else {
  process.stdout.write(markdown(rows));
}
