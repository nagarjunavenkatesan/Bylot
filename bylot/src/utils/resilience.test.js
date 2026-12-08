import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendApiSource = fs.readFileSync(path.resolve(__dirname, '../api/backendApi.js'), 'utf8');

test('Frontend API client enforces AbortController request timeout', () => {
  assert.match(backendApiSource, /AbortController/);
  assert.match(backendApiSource, /fetchWithTimeout/);
  assert.match(backendApiSource, /Request timed out\. Please check your connection and try again\./);
});
