import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';
import { verifyCloudflareAccessJwt } from '../../_lib/accessAuth';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  const accessCheck = await verifyCloudflareAccessJwt(request, env);
  const accessEmail = accessCheck.ok ? accessCheck.email : null;
  const protectedByAccess = accessCheck.ok;
  const hasAdminSecret = Boolean((env.ADMIN_API_SECRET || '').trim());

  if (!db) {
    return jsonResponse({
      ok: true,
      dbBound: false,
      initialized: false,
      accessEmail,
      protectedByAccess,
      hasAdminSecret,
      counts: {
        totalProducts: 0,
        publishedCount: 0,
        unpublishedCount: 0,
        catalog1Count: 0,
        catalog2Count: 0,
        pricedCount: 0,
        nonPrintableCount: 0,
        couponExcludedCount: 0,
        totalCoupons: 0,
        activeCoupons: 0,
        totalPromotions: 0,
        activePromotions: 0,
        totalReps: 0,
        activeReps: 0,
      },
    });
  }

  try {
    await ensureD1Schema(db);

    const [productStats, couponStats, promoStats, repStats] = await Promise.all([
      db.prepare(
        `SELECT
          COUNT(*) AS totalProducts,
          SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS publishedCount,
          SUM(CASE WHEN active = 0 THEN 1 ELSE 0 END) AS unpublishedCount,
          SUM(CASE WHEN catalog_group = 1 AND active = 1 THEN 1 ELSE 0 END) AS catalog1Count,
          SUM(CASE WHEN catalog_group = 2 AND active = 1 THEN 1 ELSE 0 END) AS catalog2Count,
          SUM(CASE WHEN base_price IS NOT NULL AND base_price > 0 THEN 1 ELSE 0 END) AS pricedCount,
          SUM(CASE WHEN printable = 0 THEN 1 ELSE 0 END) AS nonPrintableCount,
          SUM(CASE WHEN coupon_excluded = 1 THEN 1 ELSE 0 END) AS couponExcludedCount
        FROM products`
      ).first<Record<string, number>>(),
      db.prepare(
        `SELECT
          COUNT(*) AS totalCoupons,
          SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS activeCoupons
        FROM coupons`
      ).first<Record<string, number>>(),
      db.prepare(
        `SELECT
          COUNT(*) AS totalPromotions,
          SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS activePromotions
        FROM promotions`
      ).first<Record<string, number>>(),
      db.prepare(
        `SELECT
          COUNT(*) AS totalReps,
          SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS activeReps
        FROM reps`
      ).first<Record<string, number>>(),
    ]);

    const totalProducts = Number(productStats?.totalProducts || 0);

    return jsonResponse({
      ok: true,
      dbBound: true,
      initialized: totalProducts > 0,
      accessEmail,
      protectedByAccess,
      hasAdminSecret,
      counts: {
        totalProducts,
        publishedCount: Number(productStats?.publishedCount || 0),
        unpublishedCount: Number(productStats?.unpublishedCount || 0),
        catalog1Count: Number(productStats?.catalog1Count || 0),
        catalog2Count: Number(productStats?.catalog2Count || 0),
        pricedCount: Number(productStats?.pricedCount || 0),
        nonPrintableCount: Number(productStats?.nonPrintableCount || 0),
        couponExcludedCount: Number(productStats?.couponExcludedCount || 0),
        totalCoupons: Number(couponStats?.totalCoupons || 0),
        activeCoupons: Number(couponStats?.activeCoupons || 0),
        totalPromotions: Number(promoStats?.totalPromotions || 0),
        activePromotions: Number(promoStats?.activePromotions || 0),
        totalReps: Number(repStats?.totalReps || 0),
        activeReps: Number(repStats?.activeReps || 0),
      },
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        dbBound: true,
        error: 'DB_ERROR',
        message: err instanceof Error ? err.message : 'Database error',
      },
      500
    );
  }
}
