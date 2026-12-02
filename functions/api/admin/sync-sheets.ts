import { getDb, jsonResponse, type PagesContext } from '../../_lib/d1';
import { syncAllSheetsToD1 } from '../../_lib/sheetsSync';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse(
      { ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة بالمشروع.' },
      503
    );
  }

  try {
    const result = await syncAllSheetsToD1(db, env);
    return jsonResponse({
      ok: true,
      ...result,
      message: `تم استيراد وتحديث جميع المنتجات (${result.totalSynced} منتج: ${result.catalog1Count} أساسي + ${result.catalog2Count} جملة) من Google Sheets إلى D1.`,
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: 'SYNC_FAILED',
        message: err instanceof Error ? err.message : 'فشلت المزامنة مع Google Sheets.',
      },
      502
    );
  }
}
