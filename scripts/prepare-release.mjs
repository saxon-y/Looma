#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.includes('--dry-run');

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function git(args, allowFailure = false) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', allowFailure ? 'ignore' : 'pipe'],
    }).trim();
  } catch (error) {
    if (allowFailure) return '';
    throw error;
  }
}

function currentVersion() {
  return JSON.parse(read('package.json')).version;
}

function commitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : 'HEAD';
  const output = git(['log', range, '--no-merges', '--pretty=format:%s'], true);
  return output ? output.split('\n').filter(Boolean) : [];
}

function sectionFor(subject) {
  const text = subject.toLowerCase();
  if (/^(feat|add|新增|增加)/.test(text)) return '新增';
  if (/^(fix|修复)/.test(text)) return '修复';
  if (/^(docs|文档)/.test(text)) return '文档';
  return '变更';
}

function renderNotes(version, subjects) {
  const groups = { 新增: [], 修复: [], 文档: [], 变更: [] };
  for (const subject of subjects) {
    groups[sectionFor(subject)].push(subject.replace(/^release v\d+\.\d+\.\d+$/i, ''));
  }
  const lines = [`# Looma v${version}`, ''];
  for (const [title, items] of Object.entries(groups)) {
    const kept = items.filter(Boolean);
    if (kept.length === 0) continue;
    lines.push(`## ${title}`, '');
    for (const item of kept) lines.push(`- ${item}`);
    lines.push('');
  }
  if (subjects.length === 0) {
    lines.push('## 变更', '', '- 发布当前版本。', '');
  }
  return `${lines.join('\n').trim()}\n`;
}

function prependChangelog(version, notes) {
  const file = path.join(root, 'CHANGELOG.md');
  const header =
    '# 更新记录\n\n版本发布后，同一份说明会出现在 [GitHub Releases](https://github.com/saxon-y/Looma/releases)。\n\n';
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (previous.includes(`## ${version}\n`)) return;
  const body = notes.replace(/^# Looma v[^\n]+\n+/, `## ${version}\n\n`);
  const rest = previous
    .replace(/^# 更新记录\n+/, '')
    .replace(/^版本发布后，同一份说明会出现在 \[GitHub Releases\]\(https:\/\/github.com\/saxon-y\/Looma\/releases\)。\n+/, '');
  fs.writeFileSync(file, `${header}${body}\n${rest}`.replace(/\n{3,}/g, '\n\n'));
}

const version = currentVersion();
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`package.json 版本号必须是 x.y.z，当前是 ${version}`);
  process.exit(1);
}

const tag = `v${version}`;
const previous = git(['describe', '--tags', '--abbrev=0', `${tag}^`], true)
  || git(['describe', '--tags', '--abbrev=0'], true);
const notes = renderNotes(version, commitsSince(previous === tag ? '' : previous));

if (dryRun) {
  console.log(notes);
  console.log(`当前版本: ${tag}`);
  process.exit(0);
}

prependChangelog(version, notes);
fs.writeFileSync(path.join(root, '.release-notes.md'), notes);
console.log(version);
