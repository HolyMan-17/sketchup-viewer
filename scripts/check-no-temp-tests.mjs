import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const ROOT_DIR = process.cwd();
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.vite',
  'playwright-report',
  'test-results',
]);

const TEMP_TEST_PATTERN = /\.temp\.(test|spec)\.[^.]+$/i;

/**
 * Recursively collects any leftover temporary test files (`*.temp.test.*` or `*.temp.spec.*`).
 */
async function findTempTests(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const matches = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      matches.push(...(await findTempTests(join(dir, entry.name))));
      continue;
    }

    if (entry.isFile() && TEMP_TEST_PATTERN.test(entry.name)) {
      matches.push(relative(ROOT_DIR, join(dir, entry.name)));
    }
  }

  return matches;
}

const tempFiles = await findTempTests(ROOT_DIR);

if (tempFiles.length > 0) {
  console.error('Temporary test files must be deleted or promoted to Core before sign-off:');
  for (const file of tempFiles) {
    console.error(`  - ${file}`);
  }
  process.exit(1);
}

console.log('check:no-temp-tests passed (0 temp test files found).');
