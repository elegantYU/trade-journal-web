import { dailyReviewRepo, seasonRepo, tradeRepo } from '@/services/repository';
import {
  commitSeasonReset,
  ensureCurrentSeason,
  isSyncActive,
  syncNow,
} from '@/services/sync/engine';
import { newSeasonId } from '@/services/sync/local-store';
import { computeBlowupStats } from '@/utils/stats';
import type { SeasonSnapshot } from '@/types';

export interface BlowupOptions {
  clearTrades: boolean;
  clearDailyReviews: boolean;
  saveToLeaderboard: boolean;
  note?: string;
}

export interface BlowupResult {
  snapshot: SeasonSnapshot | null;
  clearedTrades: number;
  clearedReviews: number;
  clearedCloud: boolean;
}

const DATA_IMPORTED_EVENT = 'trade-journal-data-imported';

function notifyDataChanged(): void {
  try {
    window.dispatchEvent(new CustomEvent(DATA_IMPORTED_EVENT));
  } catch {
    // ignore
  }
}

/**
 * 爆仓 / 赛季重置。
 * - 先按当前全部交易汇总本赛季成绩（可选存入历史榜单）
 * - 清除所选数据（本地；已登录则通过 tombstone 传播到云端与其他设备）
 * - 切换到新赛季，累计收益自新赛季从 0 起算
 */
export async function performBlowup(options: BlowupOptions): Promise<BlowupResult> {
  const [trades, reviews, syncActive, current] = await Promise.all([
    tradeRepo.getAll(),
    dailyReviewRepo.getAll(),
    isSyncActive(),
    ensureCurrentSeason(),
  ]);

  let snapshot: SeasonSnapshot | null = null;
  if (options.saveToLeaderboard) {
    const stats = computeBlowupStats(trades);
    const now = Date.now();
    snapshot = {
      id: current.id,
      seasonNo: current.no,
      startedAt: stats.startedAt,
      endedAt: now,
      stats: {
        tradeCount: stats.tradeCount,
        closedTradeCount: stats.closedTradeCount,
        reviewCount: reviews.length,
        totalPnlUsdt: stats.totalPnlUsdt,
        peakPnlUsdt: stats.peakPnlUsdt,
        finalPnlUsdt: stats.finalPnlUsdt,
      },
      resetReason: 'blowup',
      note: options.note?.trim() || undefined,
      resetOptions: {
        clearTrades: options.clearTrades,
        clearDailyReviews: options.clearDailyReviews,
        clearCloud: syncActive,
      },
      createdAt: now,
      updatedAt: now,
    };
    await seasonRepo.add(snapshot);
  }

  let clearedTrades = 0;
  if (options.clearTrades) {
    for (const t of trades) {
      await tradeRepo.remove(t.id);
      clearedTrades++;
    }
  }

  let clearedReviews = 0;
  if (options.clearDailyReviews) {
    for (const r of reviews) {
      await dailyReviewRepo.remove(r.id);
      clearedReviews++;
    }
  }

  // 切换新赛季（序号 +1）
  const nextSeasonId = newSeasonId();
  await commitSeasonReset(nextSeasonId, current.no + 1);

  notifyDataChanged();

  if (syncActive) {
    void syncNow();
  }

  return {
    snapshot,
    clearedTrades,
    clearedReviews,
    clearedCloud: syncActive,
  };
}
