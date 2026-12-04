import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';

const ROOT = process.cwd();
const ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'boundaries.allow.json');

const R1_FORBIDDEN_PACKAGES = new Set([
  'react',
  'react-dom',
  'motion',
  'sonner',
  'lucide-react',
  'radix-ui',
  'cmdk',
]);

const R1_FORBIDDEN_PREFIXES = [
  'src/components/',
  'src/tools/',
  'src/hooks/',
  'src/app/',
];

const BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => (m.startsWith('node:') ? m : `node:${m}`)),
]);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('dist-')) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function collectProjectFiles() {
  const files = [];
  walkFiles(path.join(ROOT, 'src'), files);
  walkFiles(path.join(ROOT, 'server'), files);
  walkFiles(path.join(ROOT, 'scripts'), files);
  for (const rootFile of ['server.ts', 'vite.config.ts']) {
    const p = path.join(ROOT, rootFile);
    if (fs.existsSync(p)) files.push(p);
  }
  return files;
}

function stripComments(code) {
  // Remove /* ... */ and full-line // ... comments so example imports in comments aren't flagged.
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function extractSpecifiers(code) {
  const clean = stripComments(code);
  const specs = [];
  const staticRe = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const dynamicRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = staticRe.exec(clean)) !== null) {
    specs.push(m[1]);
  }
  while ((m = dynamicRe.exec(clean)) !== null) {
    specs.push(m[1]);
  }
  return specs;
}

function resolveImportTarget(fromRel, spec) {
  if (spec.startsWith('./') || spec.startsWith('../')) {
    const dir = path.posix.dirname(fromRel);
    const joined = path.posix.normalize(path.posix.join(dir, spec));
    return { kind: 'local', path: joined };
  }
  if (spec.startsWith('@/')) {
    return { kind: 'local', path: path.posix.normalize(spec.slice(2)) };
  }
  if (spec.startsWith('node:') || BUILTINS.has(spec)) {
    return { kind: 'builtin', pkg: spec };
  }
  const pkgRoot = spec.startsWith('@')
    ? spec.split('/').slice(0, 2).join('/')
    : spec.split('/')[0];
  return { kind: 'package', pkg: pkgRoot, spec };
}

function isR1Source(rel) {
  return (
    rel.startsWith('src/lib/') ||
    rel.startsWith('src/commands/') ||
    rel === 'src/types.ts'
  );
}

function isR2Source(rel) {
  return rel === 'server.ts' || rel.startsWith('server/');
}

function isAppTsxTarget(targetPath) {
  return targetPath === 'src/App.tsx' || targetPath === 'src/App';
}

const files = collectProjectFiles();
const foundViolations = [];

for (const abs of files) {
  const fromRel = toPosix(path.relative(ROOT, abs));
  const code = fs.readFileSync(abs, 'utf8');
  const specs = extractSpecifiers(code);

  for (const spec of specs) {
    const target = resolveImportTarget(fromRel, spec);

    // R3: nothing except entrypoint src/main.tsx imports src/App.tsx
    if (fromRel !== 'src/main.tsx' && target.kind === 'local' && isAppTsxTarget(target.path)) {
      foundViolations.push(`R3|${fromRel}|${target.path}`);
    }

    // R1: src/lib/**, src/commands/**, src/types.ts restrictions
    if (isR1Source(fromRel)) {
      if (target.kind === 'package' && R1_FORBIDDEN_PACKAGES.has(target.pkg)) {
        foundViolations.push(`R1|${fromRel}|${target.pkg}`);
      } else if (target.kind === 'local') {
        if (
          isAppTsxTarget(target.path) ||
          R1_FORBIDDEN_PREFIXES.some((prefix) => target.path.startsWith(prefix))
        ) {
          foundViolations.push(`R1|${fromRel}|${target.path}`);
        }
      }
    }

    // R2: server.ts and server/** may import Node built-ins, npm packages, server/**, src/lib/**, and src/types.ts only
    if (isR2Source(fromRel) && target.kind === 'local') {
      const allowed =
        target.path.startsWith('src/lib/') ||
        target.path === 'src/types.ts' ||
        target.path.startsWith('server/');
      if (!allowed) {
        foundViolations.push(`R2|${fromRel}|${target.path}`);
      }
    }
  }
}

const uniqueViolations = Array.from(new Set(foundViolations)).sort();

let allowlist = [];
if (fs.existsSync(ALLOWLIST_PATH)) {
  const parsed = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
  if (Array.isArray(parsed)) {
    allowlist = parsed.map(String);
  }
}

const allowSet = new Set(allowlist);
const foundSet = new Set(uniqueViolations);

const unexpected = uniqueViolations.filter((v) => !allowSet.has(v));
const stale = allowlist.filter((v) => !foundSet.has(v));

if (unexpected.length > 0 || stale.length > 0) {
  if (unexpected.length > 0) {
    console.error('[check-boundaries] New architecture boundary violations detected:');
    for (const v of unexpected) {
      console.error(`  - ${v}`);
    }
  }
  if (stale.length > 0) {
    console.error('[check-boundaries] Stale entries in scripts/boundaries.allow.json (remove them):');
    for (const s of stale) {
      console.error(`  - ${s}`);
    }
  }
  process.exit(1);
}

console.log(
  `[check-boundaries] PASS (${files.length} files scanned, ${uniqueViolations.length} allowlisted violations).`
);
