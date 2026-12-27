#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const locales = ['zh-CN', 'en', 'ja', 'fr'];
const errors = [];

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function exists(file) {
  return fs.existsSync(path.join(root, file));
}

function flattenKeys(value, prefix = '') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return prefix ? [prefix] : [];
  }
  return Object.keys(value).flatMap((key) => {
    const next = prefix ? `${prefix}.${key}` : key;
    return flattenKeys(value[key], next);
  });
}

function fail(message) {
  errors.push(message);
}

const tracked = new Set(
  execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean),
);
for (const forbidden of ['.env', '.env.local', '.env.production']) {
  if (tracked.has(forbidden)) fail(`不要提交 ${forbidden}`);
}

const catalog = read('apps/web/src/docs/catalog.ts');
const slugBlock = catalog.match(/export const DOC_SLUGS = \[([\s\S]*?)\] as const/);
if (!slugBlock) {
  fail('无法从 apps/web/src/docs/catalog.ts 读取 DOC_SLUGS');
}
const slugs = [...(slugBlock?.[1].matchAll(/'([^']+)'/g) ?? [])].map((match) => match[1]);
if (slugs.length === 0) fail('DOC_SLUGS 为空');

for (const locale of locales) {
  const localeFile = `apps/web/src/i18n/locales/${locale}.json`;
  if (!exists(localeFile)) {
    fail(`缺少界面文案 ${localeFile}`);
    continue;
  }
  let json;
  try {
    json = JSON.parse(read(localeFile));
  } catch (error) {
    fail(`${localeFile} 不是合法 JSON: ${error.message}`);
    continue;
  }
  for (const slug of slugs) {
    const docFile = `docs/${locale}/${slug}.md`;
    if (!exists(docFile)) fail(`缺少产品文档 ${docFile}`);
  }
  if (!json.docs?.nav) fail(`${localeFile} 缺少 docs.nav`);
}

const localeMaps = {};
for (const locale of locales) {
  const localeFile = `apps/web/src/i18n/locales/${locale}.json`;
  if (!exists(localeFile)) continue;
  try {
    localeMaps[locale] = new Set(flattenKeys(JSON.parse(read(localeFile))));
  } catch {
    // JSON errors already recorded
  }
}

const baseline = localeMaps['zh-CN'];
if (baseline) {
  for (const locale of locales.filter((item) => item !== 'zh-CN')) {
    const keys = localeMaps[locale];
    if (!keys) continue;
    for (const key of baseline) {
      if (!keys.has(key)) fail(`${locale} 缺少文案 key: ${key}`);
    }
    for (const key of keys) {
      if (!baseline.has(key)) fail(`zh-CN 缺少文案 key: ${key}（来自 ${locale}）`);
    }
  }
}

for (const slug of slugs) {
  const navKey = catalog.match(new RegExp(`(?:'${slug}'|${slug}): 'docs\\.nav\\.([^']+)'`));
  if (!navKey) {
    fail(`catalog 缺少 ${slug} 的 docs.nav key`);
    continue;
  }
  for (const locale of locales) {
    const keys = localeMaps[locale];
    if (keys && !keys.has(`docs.nav.${navKey[1]}`)) {
      fail(`${locale} 缺少 docs.nav.${navKey[1]}`);
    }
  }
}

const journalFile = 'drizzle/meta/_journal.json';
if (!exists(journalFile)) {
  fail('缺少 drizzle/meta/_journal.json');
} else {
  const journal = JSON.parse(read(journalFile));
  for (const entry of journal.entries ?? []) {
    const sqlFile = `drizzle/${entry.tag}.sql`;
    if (!exists(sqlFile)) fail(`journal 指向的迁移不存在: ${sqlFile}`);
  }
}

for (const file of [
  'CONTRIBUTING.md',
  'CONTRIBUTING.en.md',
  'CONTRIBUTING.ja.md',
  'CONTRIBUTING.fr.md',
  '.github/pull_request_template.md',
  '.github/workflows/ci.yml',
  '.github/workflows/release.yml',
  '.github/release.yml',
  'CHANGELOG.md',
  'deploy/compose.yml',
  'deploy/Caddyfile',
  'scripts/deploy-production.sh',
  'scripts/prepare-release.mjs',
]) {
  if (!exists(file)) fail(`缺少 ${file}`);
}

if (errors.length > 0) {
  console.error('合规检查失败:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`合规检查通过：${locales.length} 种语言，${slugs.length} 篇文档。`);
