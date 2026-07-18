import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImageUploader } from '@/components/ImageUploader';
import { OpsLedgerSummary } from '@/components/OpsLedgerSummary';
import { PnlReferenceHint } from '@/components/PnlReferenceHint';
import { Button } from '@/components/ui/Button';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { tradeRepo } from '@/services/repository';
import type { TradeOperation, TradeRecord } from '@/types';
import { EMOTIONAL_TAG_LABELS, TRADE_OPERATION_TYPE_LABELS } from '@/types';
import { getJudgmentTagLabel } from '@/utils/customJudgmentTags';
import {
  formatDateTime,
  formatPnl,
  formatPercent,
  pnlClass,
  sideLabel,
} from '@/utils/format';
import { computeOpsLedger } from '@/utils/ops-ledger';
import { extractBaseAsset } from '@/utils/symbol';
import { formatMarginDisplay, computeAutoPnlFromTrade } from '@/utils/trade-calc';
import { getFirstOpenOperation, sortOperations } from '@/utils/trade-operations';

export function TradeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hideAmounts } = usePnlPrivacy();
  const [trade, setTrade] = useState<TradeRecord | null>(null);

  useEffect(() => {
    if (id) tradeRepo.getById(id).then((t) => setTrade(t ?? null));
  }, [id]);

  const ledger = useMemo(() => {
    if (!trade) return null;
    return computeOpsLedger({
      operations: trade.operations ?? [],
      side: trade.side,
      marginUnit: trade.marginUnit,
      leverage: trade.leverage,
    });
  }, [trade]);

  if (!trade) {
    return (
      <div className="text-center py-20 text-[var(--color-text-secondary)]">
        {id ? '加载中…' : '无效链接'}
      </div>
    );
  }

  const handleDelete = async () => {
    if (!confirm('确定删除这笔交易？截图也会一并删除。')) return;
    await tradeRepo.remove(trade.id);
    navigate('/trades');
  };

  const pnlEstimate = computeAutoPnlFromTrade(trade);
  const operations = sortOperations(trade.operations ?? []);
  const hasOps = operations.length > 0;
  const firstOpenId = getFirstOpenOperation(trade)?.id;
  const qtyUnit =
    (trade.marginUnit ?? 'usdt') === 'coin' ? extractBaseAsset(trade.symbol) || '币' : '仓位';

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link to="/trades" className="text-sm text-[var(--color-muted)] hover:text-[var(--color-accent)]">
            ← 返回列表
          </Link>
          <h1 className="font-display text-2xl font-bold mt-2 font-mono">{trade.symbol}</h1>
          <div className="flex items-center gap-2 mt-1 text-sm text-[var(--color-text-secondary)]">
            <span>{trade.exchange}</span>
            <span>·</span>
            <span className={trade.side === 'long' ? 'text-profit' : 'text-loss'}>{sideLabel(trade.side)}</span>
            <span>·</span>
            <span>{trade.status === 'open' ? '进行中' : '已平仓'}</span>
            {hasOps && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-tag)] text-[var(--color-text-secondary)]">
                {operations.length} 次操作
              </span>
            )}
            {trade.status === 'open' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-accent-glow)] text-[var(--color-accent)]">
                可继续复盘
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          {hideAmounts ? (
            trade.pnlPercent != null ? (
              <div className={`font-mono text-xl font-semibold ${pnlClass(trade.pnlPercent)}`}>
                {formatPercent(trade.pnlPercent)}
              </div>
            ) : (
              <div className="font-mono text-xl text-[var(--color-muted)]">—</div>
            )
          ) : (
            <>
              <div className={`font-mono text-xl font-semibold ${pnlClass(trade.pnlUsdt)}`}>
                {formatPnl(trade.pnlUsdt)}
              </div>
              {trade.pnlPercent != null && (
                <div className={`font-mono text-sm ${pnlClass(trade.pnlPercent)}`}>
                  {formatPercent(trade.pnlPercent)}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Section title="仓位总览">
        <InfoGrid>
          <Info label="开仓时间" value={formatDateTime(trade.openedAt)} />
          {trade.closedAt && <Info label="平仓时间" value={formatDateTime(trade.closedAt)} />}
          <Info label="入场价" value={trade.entryPrice.toString()} mono />
          {trade.exitPrice != null && <Info label="出场价" value={trade.exitPrice.toString()} mono />}
          {trade.marginAmount != null && (
            <Info
              label={trade.marginUnit === 'coin' ? '数量' : '保证金'}
              value={formatMarginDisplay(trade.marginAmount, trade.marginUnit, trade.symbol)}
              mono
            />
          )}
          {trade.leverage != null && <Info label="杠杆" value={`${trade.leverage}x`} mono />}
        </InfoGrid>
        {!hasOps && trade.status === 'closed' && (
          <div className="mt-3 pt-3 border-t border-[var(--color-border-subtle)]">
            <PnlReferenceHint estimate={pnlEstimate} />
          </div>
        )}
      </Section>

      {hasOps && ledger && (
        <Section title="操作时间线">
          <OpsLedgerSummary ledger={ledger} qtyUnit={qtyUnit} />
          <div className="space-y-3">
            {operations.map((op) => (
              <OperationTimelineItem
                key={op.id}
                op={op}
                hideAmounts={hideAmounts}
                isBase={op.id === firstOpenId}
                estimate={ledger.opEstimates[op.id]}
              />
            ))}
          </div>
        </Section>
      )}

      <Section title="判断条件">
        {trade.judgmentTags.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {trade.judgmentTags.map((t) => (
              <span key={t} className="text-xs px-2 py-1 rounded-full bg-[var(--color-tag)] text-[var(--color-text-secondary)]">
                {getJudgmentTagLabel(t)}
              </span>
            ))}
          </div>
        )}
        <p className="text-sm text-[var(--color-text-secondary)] whitespace-pre-wrap">
          {trade.judgmentNote || '未填写'}
        </p>
      </Section>

      <Section title="止盈止损">
        <InfoGrid>
          <Info label="设置止损" value={trade.hasStopLoss ? '是' : '否'} highlight={!trade.hasStopLoss ? 'warn' : undefined} />
          {trade.stopLossPrice != null && <Info label="止损价" value={String(trade.stopLossPrice)} mono />}
          <Info label="设置止盈" value={trade.hasTakeProfit ? '是' : '否'} />
          {trade.takeProfitPrice != null && <Info label="止盈价" value={String(trade.takeProfitPrice)} mono />}
          {trade.followedStopLoss != null && (
            <Info
              label="遵守止损"
              value={trade.followedStopLoss ? '是' : '否'}
              highlight={trade.followedStopLoss ? 'good' : 'bad'}
            />
          )}
        </InfoGrid>
      </Section>

      <Section title="行为标记">
        <InfoGrid>
          <Info label="计划内交易" value={trade.isPlanned ? '是' : '否'} highlight={trade.isPlanned ? 'good' : 'warn'} />
          <Info label="情绪做单" value={trade.isEmotional ? '是' : '否'} highlight={trade.isEmotional ? 'bad' : 'good'} />
          {trade.emotionalTags.length > 0 && (
            <div className="col-span-full">
              <span className="text-xs text-[var(--color-muted)]">情绪类型：</span>
              <span className="text-sm ml-2">
                {trade.emotionalTags.map((t) => EMOTIONAL_TAG_LABELS[t]).join('、')}
              </span>
            </div>
          )}
          {trade.selfScore != null && (
            <Info label="自评" value={`${trade.selfScore} / 5`} mono />
          )}
        </InfoGrid>
      </Section>

      {trade.reviewNote && (
        <Section title="整体复盘笔记">
          <p className="text-sm text-[var(--color-text-secondary)] whitespace-pre-wrap">{trade.reviewNote}</p>
        </Section>
      )}

      <Section title="总览截图">
        <ImageUploader tradeId={trade.id} readOnly={trade.status === 'closed'} />
      </Section>

      <div className="flex gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
        <Link to={`/trades/${trade.id}/edit`} className="flex-1">
          <Button variant="secondary" className="w-full">
            {trade.status === 'open' ? '继续复盘' : '编辑复盘'}
          </Button>
        </Link>
        <Button variant="danger" onClick={handleDelete}>删除</Button>
      </div>
    </div>
  );
}

function OperationTimelineItem({
  op,
  hideAmounts,
  isBase,
  estimate,
}: {
  op: TradeOperation;
  hideAmounts: boolean;
  isBase?: boolean;
  estimate?: number;
}) {
  return (
    <div
      className={`rounded-xl border p-3 space-y-2 ${
        isBase
          ? 'border-[var(--color-accent)]/25 bg-[var(--color-accent-glow)]/40'
          : 'border-[var(--color-border)] bg-[var(--color-bg-elevated)]'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--color-accent-glow)] text-[var(--color-accent)] font-medium">
          {TRADE_OPERATION_TYPE_LABELS[op.type]}
        </span>
        {isBase && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-accent)] text-[var(--color-accent-on)] font-medium">
            底仓
          </span>
        )}
        <span className="text-xs text-[var(--color-muted)] font-mono">{formatDateTime(op.executedAt)}</span>
      </div>
      <p className="text-sm font-mono text-[var(--color-text)]">
        价格 {op.price}
        {op.amount != null && ` · 数量 ${op.amount}`}
        {!hideAmounts && op.pnlUsdt != null && (
          <span className={`ml-2 ${pnlClass(op.pnlUsdt)}`}>{formatPnl(op.pnlUsdt)}</span>
        )}
      </p>
      {!hideAmounts && estimate != null && op.pnlUsdt == null && (
        <p className={`text-[11px] font-mono ${pnlClass(estimate)}`}>
          相对均价估算 {formatPnl(estimate)}
        </p>
      )}
      {op.note && (
        <p className="text-sm text-[var(--color-text-secondary)] whitespace-pre-wrap">{op.note}</p>
      )}
      {(op.imageIds?.length ?? 0) > 0 && (
        <ImageUploader tradeId={op.id} readOnly />
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="glass-card p-5 space-y-3">
      <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">{title}</h2>
      {children}
    </div>
  );
}

function InfoGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

function Info({
  label,
  value,
  mono,
  highlight,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: 'good' | 'bad' | 'warn';
}) {
  const color =
    highlight === 'good'
      ? 'text-profit'
      : highlight === 'bad'
        ? 'text-loss'
        : highlight === 'warn'
          ? 'text-[var(--color-warn)]'
          : 'text-[var(--color-text)]';

  return (
    <div>
      <div className="text-xs text-[var(--color-muted)]">{label}</div>
      <div className={`text-sm mt-0.5 ${mono ? 'font-mono' : ''} ${color}`}>{value}</div>
    </div>
  );
}
