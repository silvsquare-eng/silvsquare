import fs from 'fs/promises';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = 'catalog.silvsquare.com';
const SITE_URL = `https://${HOST}`;
const KEY = 'e8f4a9c2b7d14e6f9a3c5b8d2e1f4a7c';
const KEY_LOCATION = `${SITE_URL}/${KEY}.txt`;

function postJson(url, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = https.request(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') });
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  const distDir = path.join(__dirname, '../dist');
  const sitemaps = ['sitemap-core.xml', 'sitemap-categories.xml', 'sitemap-solutions.xml', 'sitemap-products.xml'];
  const urls = new Set();

  for (const sm of sitemaps) {
    try {
      const xml = await fs.readFile(path.join(distDir, sm), 'utf8');
      for (const m of xml.matchAll(/<loc>(.*?)<\/loc>/g)) {
        if (m[1]) urls.add(m[1].trim());
      }
    } catch {
      console.warn(`⚠️ ${sm} not found in dist/ — run npm run build first.`);
    }
  }

  const urlList = Array.from(urls);
  if (urlList.length === 0) {
    console.error('❌ No URLs found in dist/ sitemaps. Run astro build first.');
    process.exitCode = 1;
    return;
  }

  console.log(`🚀 Submitting ${urlList.length} URLs to IndexNow (Bing, Yandex, DuckDuckGo, ChatGPT Search)...`);
  const res = await postJson('https://api.indexnow.org/indexnow', {
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  });

  console.log(`✅ IndexNow HTTP ${res.status}`, res.text || '(Accepted)');
  if (res.status && res.status >= 400) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('❌ IndexNow error:', err.message);
  process.exitCode = 1;
});
