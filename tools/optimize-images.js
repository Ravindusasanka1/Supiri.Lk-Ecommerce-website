/**
 * Repeatable, idempotent storefront image optimizer ([PERF]).
 * Generates sibling .webp files for product cutouts and catalogue photos,
 * and resizes/recompresses site logos to 2x their max rendered height (176px).
 * Never overwrites source product PNG/JPG files.
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');

const CUTOUT_DIRS = [
  'assets/products/cutout',
  'assets/products/cutout/user-images',
];

const CATALOGUE_DIRS = [
  'assets/products',
  'assets/products/user-images',
];

const LOGO_FILES = [
  { rel: 'assets/logo/logo-on-light.png', maxHeight: 176 },
  { rel: 'assets/logo/logo-on-dark.png', maxHeight: 176 },
  { rel: 'assets/logo/favicon.png', maxHeight: null },
];

function kb(bytes) {
  return (bytes / 1024).toFixed(1) + ' KB';
}

function pct(before, after) {
  if (!before) return '0.0%';
  const diff = ((after - before) / before) * 100;
  return (diff > 0 ? '+' : '') + diff.toFixed(1) + '%';
}

async function convertDirToWebp(relDir) {
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return { count: 0, skipped: 0, before: 0, after: 0, grew: [] };

  const entries = fs.readdirSync(absDir, { withFileTypes: true })
    .filter((d) => d.isFile() && /\.(png|jpe?g)$/i.test(d.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  let count = 0;
  let skipped = 0;
  let beforeTotal = 0;
  let afterTotal = 0;
  const grew = [];

  for (const entry of entries) {
    const srcPath = path.join(absDir, entry.name);
    const webpName = entry.name.replace(/\.(png|jpe?g)$/i, '.webp');
    const dstPath = path.join(absDir, webpName);
    const srcStat = fs.statSync(srcPath);
    const relSrc = relDir + '/' + entry.name;

    if (fs.existsSync(dstPath)) {
      const dstStat = fs.statSync(dstPath);
      if (dstStat.mtimeMs >= srcStat.mtimeMs) {
        skipped += 1;
        beforeTotal += srcStat.size;
        afterTotal += dstStat.size;
        continue;
      }
    }

    const meta = await sharp(srcPath).metadata();
    const origW = meta.width || 0;
    const origH = meta.height || 0;
    const longEdge = Math.max(origW, origH);

    let pipeline = sharp(srcPath);
    if (longEdge > 1000) {
      const resizeOpts = origW >= origH
        ? { width: 1000, fit: 'inside', withoutEnlargement: true }
        : { height: 1000, fit: 'inside', withoutEnlargement: true };
      pipeline = pipeline.resize(resizeOpts);
    }

    const { data, info } = await pipeline
      .webp({ quality: 80, alphaQuality: 90, effort: 5 })
      .toBuffer({ resolveWithObject: true });

    fs.writeFileSync(dstPath, data);
    count += 1;
    beforeTotal += srcStat.size;
    afterTotal += info.size;

    const note = info.size > srcStat.size ? ' [LARGER THAN SOURCE]' : '';
    if (info.size > srcStat.size) {
      grew.push({ file: relSrc, before: srcStat.size, after: info.size });
    }
    console.log(
      `${relSrc}: ${kb(srcStat.size)} ${origW}x${origH} -> ${kb(info.size)} ${info.width}x${info.height} (${pct(srcStat.size, info.size)})${note}`
    );
  }

  return { count, skipped, before: beforeTotal, after: afterTotal, grew };
}

async function optimizeLogos() {
  let count = 0;
  let skipped = 0;
  let beforeTotal = 0;
  let afterTotal = 0;

  for (const item of LOGO_FILES) {
    const absPath = path.join(ROOT, item.rel);
    if (!fs.existsSync(absPath)) continue;

    const srcBuf = fs.readFileSync(absPath);
    const meta = await sharp(srcBuf).metadata();
    const origW = meta.width || 0;
    const origH = meta.height || 0;

    // Skip when already at/below target height and already palette-encoded.
    const heightOk = item.maxHeight ? origH <= item.maxHeight : true;
    const isPalette = Boolean(meta.paletteBitDepth);
    if (heightOk && isPalette) {
      skipped += 1;
      beforeTotal += srcBuf.length;
      afterTotal += srcBuf.length;
      continue;
    }

    let pipeline = sharp(srcBuf);
    if (item.maxHeight && origH > item.maxHeight) {
      pipeline = pipeline.resize({ height: item.maxHeight, fit: 'inside', withoutEnlargement: true });
    }
    const { data, info } = await pipeline
      .png({ compressionLevel: 9, palette: true })
      .toBuffer({ resolveWithObject: true });

    if (data.length < srcBuf.length || (item.maxHeight && origH > item.maxHeight)) {
      fs.writeFileSync(absPath, data);
      count += 1;
      beforeTotal += srcBuf.length;
      afterTotal += data.length;
      console.log(
        `${item.rel}: ${kb(srcBuf.length)} ${origW}x${origH} -> ${kb(data.length)} ${info.width}x${info.height} (${pct(srcBuf.length, data.length)})`
      );
    } else {
      skipped += 1;
      beforeTotal += srcBuf.length;
      afterTotal += srcBuf.length;
      console.log(`${item.rel}: skipped (already optimal at ${kb(srcBuf.length)} ${origW}x${origH})`);
    }
  }

  return { count, skipped, before: beforeTotal, after: afterTotal, grew: [] };
}

async function main() {
  const scopeArg = process.argv.find((a) => a.startsWith('--scope='));
  const scope = scopeArg ? scopeArg.split('=')[1] : 'all';

  let totalBefore = 0;
  let totalAfter = 0;
  let totalConverted = 0;
  let totalSkipped = 0;
  const allGrew = [];

  const accumulate = (label, res) => {
    totalBefore += res.before;
    totalAfter += res.after;
    totalConverted += res.count;
    totalSkipped += res.skipped;
    allGrew.push(...res.grew);
    console.log(
      `[${label}] converted=${res.count} skipped=${res.skipped} ${kb(res.before)} -> ${kb(res.after)} (${pct(res.before, res.after)})`
    );
  };

  if (scope === 'all' || scope === 'cutouts') {
    for (const dir of CUTOUT_DIRS) {
      accumulate(dir, await convertDirToWebp(dir));
    }
  }
  if (scope === 'all' || scope === 'catalogue') {
    for (const dir of CATALOGUE_DIRS) {
      accumulate(dir, await convertDirToWebp(dir));
    }
  }
  if (scope === 'all' || scope === 'logos') {
    accumulate('logos', await optimizeLogos());
  }

  console.log(
    `TOTAL (${scope}): converted=${totalConverted} skipped=${totalSkipped} ${kb(totalBefore)} -> ${kb(totalAfter)} (${pct(totalBefore, totalAfter)})`
  );
  if (allGrew.length) {
    console.warn('WARNING: files larger than source:', allGrew);
  }
}

main().catch((err) => {
  console.error('Image optimization failed:', err);
  process.exit(1);
});
