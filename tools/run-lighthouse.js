#!/usr/bin/env node
/**
 * Repeatable before/after Lighthouse performance runner for Supiri.Lk storefront pages.
 * Serves the repository root locally on 127.0.0.1 and runs Lighthouse (mobile, simulated throttling)
 * across index.html, shop.html, and product.html?id=1, reporting raw runs and medians.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const TARGETS = [
  { key: 'index', urlPath: '/index.html' },
  { key: 'shop', urlPath: '/shop.html' },
  { key: 'product', urlPath: '/product.html?id=1' },
];

function parseArgs(argv) {
  const opts = {
    prefix: 'after',
    compare: null,
    port: 5503,
    runs: 3,
    outDir: path.join(os.tmpdir(), 'supiri-lighthouse'),
    summaryOnly: false,
  };
  for (const arg of argv) {
    if (arg.startsWith('--prefix=')) opts.prefix = arg.slice('--prefix='.length);
    else if (arg.startsWith('--compare=')) opts.compare = arg.slice('--compare='.length);
    else if (arg.startsWith('--port=')) opts.port = Number(arg.slice('--port='.length)) || 5503;
    else if (arg.startsWith('--runs=')) opts.runs = Number(arg.slice('--runs='.length)) || 3;
    else if (arg.startsWith('--outDir=')) opts.outDir = path.resolve(arg.slice('--outDir='.length));
    else if (arg === '--summary-only') opts.summaryOnly = true;
  }
  return opts;
}

function startStaticServer(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      let file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (!file.startsWith(ROOT)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.stat(file, (err, st) => {
        if (!err && st.isDirectory()) file = path.join(file, 'index.html');
        fs.readFile(file, (err2, buf) => {
          if (err2) {
            res.writeHead(404, { 'content-type': 'text/plain' });
            res.end('Not found: ' + urlPath);
            return;
          }
          res.writeHead(200, {
            'content-type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
            'cache-control': 'no-store',
          });
          res.end(buf);
        });
      });
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function extractMetrics(jsonPath) {
  const r = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const a = r.audits || {};
  return {
    score: Math.round((r.categories?.performance?.score || 0) * 100),
    fcp: Number(((a['first-contentful-paint']?.numericValue || 0) / 1000).toFixed(2)),
    lcp: Number(((a['largest-contentful-paint']?.numericValue || 0) / 1000).toFixed(2)),
    si: Number(((a['speed-index']?.numericValue || 0) / 1000).toFixed(2)),
    cls: Number((a['cumulative-layout-shift']?.numericValue || 0).toFixed(3)),
    kib: Math.round((a['total-byte-weight']?.numericValue || 0) / 1024),
  };
}

function summarizeSet(outDir, prefix, runs) {
  const summary = {};
  for (const t of TARGETS) {
    const list = [];
    for (let i = 1; i <= runs; i++) {
      const p = path.join(outDir, `${prefix}-${t.key}-${i}.json`);
      if (fs.existsSync(p)) list.push(extractMetrics(p));
    }
    if (!list.length) continue;
    summary[t.key] = {
      runs: list,
      median: {
        score: Math.round(median(list.map((x) => x.score))),
        fcp: Number(median(list.map((x) => x.fcp)).toFixed(2)),
        lcp: Number(median(list.map((x) => x.lcp)).toFixed(2)),
        si: Number(median(list.map((x) => x.si)).toFixed(2)),
        cls: Number(median(list.map((x) => x.cls)).toFixed(3)),
        kib: Math.round(median(list.map((x) => x.kib))),
      },
    };
  }
  return summary;
}

function runSingleLighthouse(url, outputPath) {
  const defaultWinChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const env = { ...process.env };
  if (!env.CHROME_PATH && process.platform === 'win32' && fs.existsSync(defaultWinChrome)) {
    env.CHROME_PATH = defaultWinChrome;
  }

  const args = [
    '--yes',
    'lighthouse@13.7.0',
    url,
    '--only-categories=performance',
    '--output=json',
    `--output-path=${outputPath}`,
    '--chrome-flags=--headless=new',
  ];

  return new Promise((resolve, reject) => {
    const child = spawn('npx', args, {
      env,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Lighthouse failed for ${url} (exit ${code})`));
      } else {
        resolve();
      }
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, { recursive: true });

  if (!opts.summaryOnly) {
    const server = await startStaticServer(opts.port);
    try {
      for (const t of TARGETS) {
        for (let i = 1; i <= opts.runs; i++) {
          const outFile = path.join(opts.outDir, `${opts.prefix}-${t.key}-${i}.json`);
          const url = `http://127.0.0.1:${opts.port}${t.urlPath}`;
          console.log(`[LH] ${opts.prefix} ${t.key} run ${i}/${opts.runs}: ${url}`);
          await runSingleLighthouse(url, outFile);
        }
      }
    } finally {
      server.close();
    }
  }

  const current = summarizeSet(opts.outDir, opts.prefix, opts.runs);
  console.log(`\n=== Lighthouse summary (${opts.prefix}) ===`);
  console.log(JSON.stringify(current, null, 2));

  if (opts.compare) {
    const baseline = summarizeSet(opts.outDir, opts.compare, opts.runs);
    console.log(`\n=== Comparison (${opts.compare} -> ${opts.prefix}) ===`);
    for (const t of TARGETS) {
      const b = baseline[t.key]?.median;
      const a = current[t.key]?.median;
      if (!b || !a) continue;
      const fcpPct = b.fcp ? (((a.fcp - b.fcp) / b.fcp) * 100).toFixed(1) : '0.0';
      const lcpPct = b.lcp ? (((a.lcp - b.lcp) / b.lcp) * 100).toFixed(1) : '0.0';
      const kibPct = b.kib ? (((a.kib - b.kib) / b.kib) * 100).toFixed(1) : '0.0';
      console.log(
        `${t.key}: Score ${b.score}->${a.score} | FCP ${b.fcp}s->${a.fcp}s (${fcpPct}%) | LCP ${b.lcp}s->${a.lcp}s (${lcpPct}%) | CLS ${b.cls}->${a.cls} | Transfer ${b.kib}KiB->${a.kib}KiB (${kibPct}%)`
      );
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
