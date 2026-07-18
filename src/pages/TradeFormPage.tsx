import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { v4 as uuid } from 'uuid';
import { ImageUploader } from '@/components/ImageUploader';
import { JudgmentTagSelect } from '@/components/JudgmentTagSelect';
import { PnlReferenceHint } from '@/components/PnlReferenceHint';
import { SymbolCombobox } from '@/components/SymbolCombobox';
import { TradeOperationsEditor } from '@/components/TradeOperationsEditor';
import { Button } from '@/components/ui/Button';
import { Field, Input, ScorePicker, Select, TagSelect, Textarea, Toggle } from '@/components/ui/Form';
import { LeverageInput } from '@/components/ui/LeverageInput';
import { TileRadioGroup } from '@/components/ui/TileRadio';
import { useAssetLogos } from '@/hooks/useAssetLogos';
import { tradeRepo } from '@/services/repository';
import {
  EMOTIONAL_TAG_LABELS,
  EXCHANGE_OPTIONS,
  type EmotionalTag,
  type MarginUnit,
  type TradeOperation,
  type TradeStatus,
} from '@/types';
import { emptyTradeDraft } from '@/utils/format';
import {
  applyManualPnlSignCorrection,
  computeAutoPnl,
  formatMarginLabel,
} from '@/utils/trade-calc';
import {
  getFirstOpenOperation,
  getLastCloseOperation,
} from '@/utils/trade-operations';
import { loadLastFormPreferences, saveLastFormPreferences } from '@/utils/userPreferences';

function toLocalDatetime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetime(s: string): number {
  return new Date(s).getTime();
}

export function TradeFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { symbols, logoMap, loading: symbolsLoading } = useAssetLogos();

  const draftId = useMemo(() => uuid(), []);
  const tradeId = id ?? draftId;

  const [form, setForm] = useState(emptyTradeDraft());
  const [wasClosed, setWasClosed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(isEdit);
  const [pnlSignCorrected, setPnlSignCorrected] = useState(false);

  useEffect(() => {
    if (id) {
      tradeRepo.getById(id).then((t) => {
        if (t) {
          const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = t;
          const draft = { ...rest, operations: rest.operations ?? [] };
          const legacy = draft as typeof draft & { marginUsdt?: number };
          if (draft.marginAmount == null && legacy.marginUsdt != null) {
            draft.marginAmount = legacy.marginUsdt;
          }
          if (!draft.marginUnit) draft.marginUnit = 'usdt';
          setForm(draft);
          setWasClosed(t.status === 'closed');
          setPrefsLoaded(true);
        }
      });
      return;
    }

    const prefs = loadLastFormPreferences();
    setForm((prev) => ({
      ...prev,
      exchange: prefs.exchange ?? prev.exchange,
      symbol: prefs.symbol ?? prev.symbol,
      marginAmount: prefs.marginAmount ?? prev.marginAmount,
      marginUnit: prefs.marginUnit ?? prev.marginUnit ?? 'usdt',
      leverage: prefs.leverage ?? prev.leverage,
      status: 'open',
      closedAt: undefined,
    }));
    setPrefsLoaded(true);
  }, [id]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const hasOperations = (form.operations?.length ?? 0) > 0;

  const pnlEstimate = useMemo(
    () =>
      computeAutoPnl({
        side: form.side,
        entryPrice: form.entryPrice,
        exitPrice: form.exitPrice,
        quantity: form.quantity,
        marginAmount: form.marginAmount,
        marginUnit: form.marginUnit,
        leverage: form.leverage,
        symbol: form.symbol,
      }),
    [
      form.side,
      form.entryPrice,
      form.exitPrice,
      form.quantity,
      form.marginAmount,
      form.marginUnit,
      form.leverage,
      form.symbol,
    ],
  );

  const handleStatusChange = (status: TradeStatus) => {
    if (wasClosed) return;
    set('status', status);
    if (status === 'closed' && !form.closedAt) {
      set('closedAt', Date.now());
    }
  };

  const handleOperationsChange = (operations: TradeOperation[]) => {
    setForm((prev) => {
      const next = { ...prev, operations };
      const firstOpen = getFirstOpenOperation(next);
      const lastClose = getLastCloseOperation(next);
      if (firstOpen) {
        next.openedAt = firstOpen.executedAt;
        next.entryPrice = firstOpen.price;
        if (firstOpen.amount != null) next.marginAmount = firstOpen.amount;
      }
      if (lastClose) {
        next.closedAt = lastClose.executedAt;
        next.exitPrice = lastClose.price;
      }
      return next;
    });
  };

  const handleCloseOperationSaved = () => {
    if (wasClosed || form.status === 'closed') return;
    if (confirm('已添加平仓操作，是否将订单状态设为「已平仓」？')) {
      setForm((prev) => ({
        ...prev,
        status: 'closed',
        closedAt: getLastCloseOperation(prev)?.executedAt ?? Date.now(),
      }));
    }
  };

  const pnlCalcInput = useMemo(
    () => ({
      side: form.side,
      entryPrice: form.entryPrice,
      exitPrice: form.exitPrice,
      quantity: form.quantity,
      marginAmount: form.marginAmount,
      marginUnit: form.marginUnit,
      leverage: form.leverage,
      symbol: form.symbol,
    }),
    [
      form.side,
      form.entryPrice,
      form.exitPrice,
      form.quantity,
      form.marginAmount,
      form.marginUnit,
      form.leverage,
      form.symbol,
    ],
  );

  const correctPnlSign = (partial?: { pnlUsdt?: number; pnlPercent?: number }) => {
    const estimate = computeAutoPnl(pnlCalcInput);
    const result = applyManualPnlSignCorrection(
      {
        pnlUsdt: partial?.pnlUsdt !== undefined ? partial.pnlUsdt : form.pnlUsdt,
        pnlPercent: partial?.pnlPercent !== undefined ? partial.pnlPercent : form.pnlPercent,
      },
      estimate,
      pnlCalcInput,
    );
    if (!result.corrected) return result;
    setForm((prev) => ({
      ...prev,
      pnlUsdt: result.pnlUsdt,
      pnlPercent: result.pnlPercent,
    }));
    setPnlSignCorrected(true);
    return result;
  };

  const emotionalOptions = (Object.entries(EMOTIONAL_TAG_LABELS) as [EmotionalTag, string][])
    .filter(([v]) => v !== 'none')
    .map(([value, label]) => ({ value, label }));

  const persistPrefs = () => {
    saveLastFormPreferences({
      exchange: form.exchange,
      symbol: form.symbol,
      marginAmount: form.marginAmount,
      marginUnit: form.marginUnit,
      leverage: form.leverage,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.symbol.trim()) {
      alert('请选择或填写交易对');
      return;
    }

    const corrected = applyManualPnlSignCorrection(
      { pnlUsdt: form.pnlUsdt, pnlPercent: form.pnlPercent },
      computeAutoPnl(pnlCalcInput),
      pnlCalcInput,
    );
    if (corrected.corrected) setPnlSignCorrected(true);

    setSaving(true);
    try {
      persistPrefs();
      const payload = {
        ...form,
        pnlUsdt: corrected.pnlUsdt,
        pnlPercent: corrected.pnlPercent,
        operations: form.operations ?? [],
        closedAt: form.status === 'closed' ? (form.closedAt ?? Date.now()) : undefined,
      };

      if (isEdit && id) {
        await tradeRepo.update(id, payload);
        navigate(`/trades/${id}`);
      } else {
        await tradeRepo.create(payload, tradeId);
        navigate(`/trades/${tradeId}`);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!prefsLoaded) {
    return <div className="py-20 text-center text-[var(--color-muted)]">加载中…</div>;
  }

  const opsReadOnly = wasClosed || form.status === 'closed';

  return (
    <div className="page-container max-w-2xl space-y-6">
      <div>
        <Link
          to={isEdit ? `/trades/${id}` : '/trades'}
          className="interactive text-sm text-[var(--color-muted)] hover:text-[var(--color-accent)]"
        >
          ← 返回
        </Link>
        <h1 className="page-title mt-2">
          {isEdit ? (wasClosed ? '编辑复盘' : '继续复盘') : '记录新交易'}
        </h1>
        <p className="page-subtitle mt-1">
          {form.status === 'open'
            ? '进行中可记录多次加减仓（做T），平仓后操作记录只读'
            : '已平仓订单：操作明细只读，可继续完善整体复盘'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <FormSection title="仓位总览" step="01">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="交易所">
              <Select value={form.exchange} onChange={(e) => set('exchange', e.target.value)}>
                {EXCHANGE_OPTIONS.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="sm:col-span-2">
              <Field label="交易对" hint="支持模糊搜索，也可手动输入">
                <SymbolCombobox
                  value={form.symbol}
                  onChange={(v) => set('symbol', v)}
                  symbols={symbols}
                  logoMap={logoMap}
                  loading={symbolsLoading}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <TileRadioGroup
                label="方向"
                value={form.side}
                onChange={(v) => set('side', v)}
                options={[
                  { value: 'long', label: '做多', description: '看涨', tone: 'long' },
                  { value: 'short', label: '做空', description: '看跌', tone: 'short' },
                ]}
              />
            </div>

            <div className="sm:col-span-2">
              {wasClosed ? (
                <Field label="状态" hint="已平仓订单不可改回进行中">
                  <div className="form-control px-4 py-3 text-sm font-medium text-[var(--color-text-secondary)]">
                    已平仓
                  </div>
                </Field>
              ) : (
                <TileRadioGroup
                  label="状态"
                  value={form.status}
                  onChange={(v) => handleStatusChange(v as TradeStatus)}
                  options={[
                    { value: 'open', label: '进行中', description: '持仓尚未结束' },
                    { value: 'closed', label: '已平仓', description: '完成复盘' },
                  ]}
                />
              )}
            </div>

            <div className="sm:col-span-2">
              <TileRadioGroup
                label="保证金单位"
                value={form.marginUnit ?? 'usdt'}
                onChange={(v) => set('marginUnit', v as MarginUnit)}
                options={[
                  { value: 'usdt', label: 'USDT', description: '按保证金金额' },
                  {
                    value: 'coin',
                    label: '币种',
                    description: form.symbol ? `如 ${form.symbol.replace(/USDT$/i, '')} 数量` : '按币数量',
                  },
                ]}
              />
            </div>

            <Field label="杠杆" hint="可输入或拖动滑块，最高 200 倍">
              <LeverageInput value={form.leverage} onChange={(v) => set('leverage', v)} />
            </Field>

            {!hasOperations && (
              <Field label={formatMarginLabel(form.symbol, form.marginUnit ?? 'usdt')}>
                <Input
                  type="number"
                  step="any"
                  value={form.marginAmount ?? ''}
                  onChange={(e) =>
                    set('marginAmount', e.target.value ? parseFloat(e.target.value) : undefined)
                  }
                  placeholder={form.marginUnit === 'coin' ? '例：40' : '例：100'}
                />
              </Field>
            )}
          </div>
        </FormSection>

        {!hasOperations && (
          <FormSection title="单笔价格" step="02">
            <p className="text-xs text-[var(--color-muted)] -mt-1 mb-2">
              未使用操作记录时，可继续用下方字段快速记一笔
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="开仓时间">
                <Input
                  type="datetime-local"
                  value={toLocalDatetime(form.openedAt)}
                  onChange={(e) => set('openedAt', fromLocalDatetime(e.target.value))}
                />
              </Field>

              {form.status === 'closed' && (
                <Field label="平仓时间">
                  <Input
                    type="datetime-local"
                    value={form.closedAt ? toLocalDatetime(form.closedAt) : toLocalDatetime(Date.now())}
                    onChange={(e) => set('closedAt', fromLocalDatetime(e.target.value))}
                  />
                </Field>
              )}

              <Field label="入场价">
                <Input
                  type="number"
                  step="any"
                  value={form.entryPrice || ''}
                  onChange={(e) => set('entryPrice', parseFloat(e.target.value) || 0)}
                />
              </Field>

              {form.status === 'closed' && (
                <Field label="出场价">
                  <Input
                    type="number"
                    step="any"
                    value={form.exitPrice ?? ''}
                    onChange={(e) =>
                      set('exitPrice', e.target.value ? parseFloat(e.target.value) : undefined)
                    }
                  />
                </Field>
              )}
            </div>
          </FormSection>
        )}

        <FormSection title="操作记录" step={hasOperations ? '02' : '03'}>
          <p className="text-xs text-[var(--color-muted)] -mt-1 mb-2">
            记录每次开仓、加仓、减仓、平仓；每笔可单独写复盘与贴图
          </p>
          <TradeOperationsEditor
            operations={form.operations ?? []}
            onChange={handleOperationsChange}
            marginUnit={form.marginUnit ?? 'usdt'}
            symbol={form.symbol}
            side={form.side}
            leverage={form.leverage}
            readOnly={opsReadOnly}
            onCloseOperationSaved={handleCloseOperationSaved}
          />
        </FormSection>

        <FormSection title="判断条件" step={hasOperations ? '03' : '04'}>
          <Field label="入场理由标签">
            <JudgmentTagSelect
              selected={form.judgmentTags}
              onChange={(v) => set('judgmentTags', v)}
            />
          </Field>
          <Field label="为什么做这单？" hint="写下判断逻辑，事后对照是否站得住脚">
            <Textarea
              value={form.judgmentNote}
              onChange={(e) => set('judgmentNote', e.target.value)}
              placeholder="例：4H 支撑反弹，计划止损放在关键位下方…"
            />
          </Field>
        </FormSection>

        <FormSection title="止盈止损" step={hasOperations ? '04' : '05'}>
          <div className="space-y-3">
            <Toggle checked={form.hasStopLoss} onChange={(v) => set('hasStopLoss', v)} label="设置了止损" />
            {form.hasStopLoss && (
              <Field label="止损价格">
                <Input
                  type="number"
                  step="any"
                  value={form.stopLossPrice ?? ''}
                  onChange={(e) =>
                    set('stopLossPrice', e.target.value ? parseFloat(e.target.value) : undefined)
                  }
                />
              </Field>
            )}
            <Toggle
              checked={form.hasTakeProfit}
              onChange={(v) => set('hasTakeProfit', v)}
              label="设置了止盈"
            />
            {form.hasTakeProfit && (
              <Field label="止盈价格">
                <Input
                  type="number"
                  step="any"
                  value={form.takeProfitPrice ?? ''}
                  onChange={(e) =>
                    set('takeProfitPrice', e.target.value ? parseFloat(e.target.value) : undefined)
                  }
                />
              </Field>
            )}
            {form.hasStopLoss && form.status === 'closed' && (
              <Toggle
                checked={form.followedStopLoss ?? false}
                onChange={(v) => set('followedStopLoss', v)}
                label="实际遵守了止损（没有移动或取消）"
              />
            )}
          </div>
        </FormSection>

        <FormSection title="整体复盘" step={hasOperations ? '05' : '06'}>
          <div className="space-y-4">
            <Toggle
              checked={form.isPlanned}
              onChange={(v) => set('isPlanned', v)}
              label="计划内交易（事先想好了再做）"
            />
            <Toggle
              checked={form.isEmotional}
              onChange={(v) => {
                set('isEmotional', v);
                if (!v) set('emotionalTags', []);
              }}
              label="情绪做单"
            />
            {form.isEmotional && (
              <Field label="情绪类型">
                <TagSelect
                  options={emotionalOptions}
                  selected={form.emotionalTags}
                  onChange={(v) => set('emotionalTags', v)}
                />
              </Field>
            )}
            <ScorePicker
              value={form.selfScore}
              onChange={(v) => set('selfScore', v)}
              label="过程自评（1=很差，5=很好）"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="整体盈亏 (USDT)" hint="整笔持仓合计，以交易所为准">
                <Input
                  type="number"
                  step="any"
                  value={form.pnlUsdt ?? ''}
                  onChange={(e) => {
                    setPnlSignCorrected(false);
                    set('pnlUsdt', e.target.value ? parseFloat(e.target.value) : undefined);
                  }}
                  onBlur={(e) => {
                    const raw = e.target.value ? parseFloat(e.target.value) : undefined;
                    if (raw == null || Number.isNaN(raw)) return;
                    correctPnlSign({ pnlUsdt: raw });
                  }}
                />
              </Field>
              <Field label="整体盈亏 (%)">
                <Input
                  type="number"
                  step="any"
                  value={form.pnlPercent ?? ''}
                  onChange={(e) => {
                    setPnlSignCorrected(false);
                    set('pnlPercent', e.target.value ? parseFloat(e.target.value) : undefined);
                  }}
                  onBlur={(e) => {
                    const raw = e.target.value ? parseFloat(e.target.value) : undefined;
                    if (raw == null || Number.isNaN(raw)) return;
                    correctPnlSign({ pnlPercent: raw });
                  }}
                />
              </Field>
            </div>
            {form.status === 'closed' && <PnlReferenceHint estimate={pnlEstimate} />}
            {pnlSignCorrected && (
              <p className="text-xs text-[var(--color-accent)]">
                已根据价差估算自动补上亏损负号，并重算对应百分比
              </p>
            )}

            <Field label="复盘笔记">
              <Textarea
                value={form.reviewNote}
                onChange={(e) => set('reviewNote', e.target.value)}
                placeholder="这单做对了什么、做错了什么？下次怎么改进？"
              />
            </Field>
          </div>
        </FormSection>

        <FormSection title="总览截图" step={hasOperations ? '06' : '07'}>
          <p className="text-xs text-[var(--color-muted)] -mt-1 mb-2">
            整笔仓位相关截图；单次加减仓截图请加在对应操作里
          </p>
          <ImageUploader tradeId={tradeId} />
        </FormSection>

        <div className="flex flex-wrap gap-3 pt-2 pb-2">
          <Button type="submit" disabled={saving}>
            {saving ? '保存中…' : '保存并完成'}
          </Button>
          <Link to="/trades">
            <Button type="button" variant="ghost">
              取消
            </Button>
          </Link>
        </div>
      </form>
    </div>
  );
}

function FormSection({
  title,
  step,
  children,
}: {
  title: string;
  step: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-3">
        <span className="font-mono text-xs text-[var(--color-accent)]">{step}</span>
        <h2 className="font-display font-semibold text-[var(--color-text)]">{title}</h2>
      </div>
      <div className="accent-line w-12 opacity-60" />
      {children}
    </section>
  );
}
