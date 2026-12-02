import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlNum(val) {
  if (val === null || val === undefined || val === '') return 'NULL';
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? String(Math.round(n * 100) / 100) : 'NULL';
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const dataDir = path.join(__dirname, '../src/data');
  const outDir = path.join(__dirname, '../exports');
  await fs.mkdir(outDir, { recursive: true });

  const catalog1 = await readJson(path.join(dataDir, 'catalog.json'), []);
  const catalog2 = await readJson(path.join(dataDir, 'catalog2.json'), []);
  const settings = await readJson(path.join(dataDir, 'settings.json'), {});

  const lines = ['-- Auto-generated D1 seed for Silver Square'];
  const seen = new Set();

  const appendProducts = (list, group) => {
    list.forEach((p, idx) => {
      if (!p?.id || seen.has(p.id)) return;
      seen.add(p.id);
      const printable = p.printable === false ? 0 : 1;
      const excluded = p.coupon_excluded ? 1 : 0;
      lines.push(
        `INSERT OR REPLACE INTO products (id, catalog_group, name, name_en, category, category_en, description, description_en, base_price, printable, coupon_excluded, main_image, additional_images, options_json, options_en_json, option_images_json, linked_options_json, model_3d, active, sort_order) VALUES (${[
          sqlStr(p.id),
          String(group),
          sqlStr(p.name || p.id),
          sqlStr(p.name_en || ''),
          sqlStr(p.category || ''),
          sqlStr(p.category_en || ''),
          sqlStr(p.description || ''),
          sqlStr(p.description_en || ''),
          sqlNum(p.base_price),
          String(printable),
          String(excluded),
          sqlStr(p.main_image || ''),
          sqlStr(JSON.stringify(Array.isArray(p.additional_images) ? p.additional_images : [])),
          sqlStr(JSON.stringify(p.options && typeof p.options === 'object' ? p.options : {})),
          sqlStr(JSON.stringify(p.options_en && typeof p.options_en === 'object' ? p.options_en : {})),
          sqlStr(JSON.stringify(p.option_images && typeof p.option_images === 'object' ? p.option_images : {})),
          sqlStr(JSON.stringify(p.linked_options && typeof p.linked_options === 'object' ? p.linked_options : {})),
          sqlStr(p.model_3d || ''),
          '1',
          String(idx),
        ].join(', ')});`
      );
    });
  };

  appendProducts(catalog1, 1);
  appendProducts(catalog2, 2);

  // Flatten top-level settings entries into settings table
  const flatten = (obj, prefix = '') => {
    for (const [k, v] of Object.entries(obj || {})) {
      const fullKey = prefix ? `${prefix}.${k}` : k;
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        flatten(v, fullKey);
      } else {
        const serialized = typeof v === 'string' ? v : JSON.stringify(v);
        lines.push(
          `INSERT OR REPLACE INTO settings (key, value) VALUES (${sqlStr(fullKey)}, ${sqlStr(serialized)});`
        );
      }
    }
  };
  flatten(settings);

  const outFile = path.join(outDir, 'd1_seed.sql');
  await fs.writeFile(outFile, lines.join('\n') + '\n', 'utf8');
  console.log(`✅ Generated ${outFile} (${seen.size} products + settings)`);
}

main();
