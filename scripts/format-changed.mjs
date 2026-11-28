#!/usr/bin/env node
/**
 * Prettier, tetapi hanya untuk berkas yang berubah di PR ini.
 *
 * Alasannya ada di issue #89: repo ini belum pernah diformat, jadi `prettier
 * --check .` langsung menandai 179 berkas. Menjalankan `--write` untuk semuanya
 * berarti satu PR berisi 179 berkas reformat yang menenggelamkan perubahan
 * logika apa pun dan bentrok dengan setiap PR lain yang sedang terbuka.
 *
 * Jadi: setiap PR memformat berkasnya sendiri, dan sisanya dibersihkan bertahap.
 * Kalau nanti seluruh repo sudah bersih, skrip ini bisa diganti `prettier --check .`.
 *
 * Pemakaian:
 *   node scripts/format-changed.mjs            # periksa (exit 1 bila ada yang belum rapi)
 *   node scripts/format-changed.mjs --write    # rapikan
 *   FORMAT_BASE=origin/main node ...           # ubah basis pembanding
 */
import { execSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const base = process.env.FORMAT_BASE || 'origin/main';
const write = process.argv.includes('--write');

let changed = [];
try {
    // `git diff <base>` (tanpa tiga titik) ikut menghitung perubahan yang belum
    // di-commit, jadi skrip ini berguna sebelum commit dan tetap benar di CI.
    changed = execSync(`git diff --name-only --diff-filter=ACMR ${base}`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
    })
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
} catch {
    console.warn(`[format] tidak bisa membandingkan dengan ${base}; lewati pemeriksaan format.`);
    process.exit(0);
}

const FORMATTABLE = /\.(css|js|jsx|json|md|mjs|ts|tsx|ya?ml)$/;
const files = changed.filter((file) => FORMATTABLE.test(file) && existsSync(file) && !file.startsWith('public/'));

if (files.length === 0) {
    console.log('[format] tidak ada berkas yang perlu diformat pada perubahan ini.');
    process.exit(0);
}

console.log(`[format] ${files.length} berkas berubah, mode=${write ? 'write' : 'check'}`);
const result = spawnSync('npx', ['prettier', write ? '--write' : '--check', ...files], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
