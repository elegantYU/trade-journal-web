import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImageUploader } from '@/components/ImageUploader';
import { Button } from '@/components/ui/Button';
import { Field, Input, ScorePicker, Select, TagSelect, Textarea, Toggle } from '@/components/ui/Form';
import { tradeRepo } from '@/services/repository';
import {
  EMOTIONAL_TAG_LABELS,
  EXCHANGE_OPTIONS,
  JUDGMENT_TAG_LABELS,
  type EmotionalTag,
  type JudgmentTag,
  type TradeSide,
  type TradeStatus,
} from '@/types';
import { emptyTradeDraft } from '@/utils/format';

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

  const [form, setForm] = useState(emptyTradeDraft());
  const [savedId, setSavedId] = useState<string | null>(id ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (id) {
      tradeRepo.getById(id).then((t) => {
        if (t) {
          const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = t;
          setForm(rest);
          setSavedId(t.id);
        }
      });
    }
  }, [id]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const judgmentOptions = (Object.entries(JUDGMENT_TAG_LABELS) as [JudgmentTag, string][]).map(
    ([value, label]) => ({ value, label }),
  );

  const emotionalOptions = (Object.entries(EMOTIONAL_TAG_LABELS) as [EmotionalTag, string][])
    .filter(([v]) => v !== 'none')
    .map(([value, label]) => ({ value, label }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.symbol.trim()) {
      alert('请填写交易对');
      return;
    }

    setSaving(true);
    try {
      if (isEdit && id) {
        await tradeRepo.update(id, form);
        navigate(`/trades/${id}`);
      } else if (savedId) {
        await tradeRepo.update(savedId, form);
        navigate(`/trades/${savedId}`);
      } else {
        const created = await tradeRepo.create(form);
        setSavedId(created.id);
        navigate(`/trades/${created.id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!form.symbol.trim()) {
      alert('请至少填写交易对');
      return;
    }
    setSaving(true);
    try {
      if (savedId) {
        await tradeRepo.update(savedId, form);
      } else {
        const created = await tradeRepo.create(form);
        setSavedId(created.id);
      }
      alert('已保存，可以继续上传截图');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link to={isEdit ? `/trades/${id}` : '/trades'} className="text-sm text-[var(--color-muted)] hover:text-[var(--color-accent)]">
          ← 返回
        </Link>
        <h1 className="font-display text-2xl font-bold mt-2">{isEdit ? '编辑交易' : '记录新交易'}</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          平仓后 5 分钟内填写，记忆最清晰
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <FormSection title="订单信息" step="01">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="交易所">
              <Select value={form.exchange} onChange={(e) => set('exchange', e.target.value)}>
                {EXCHANGE_OPTIONS.map((ex) => (
                  <option key={ex} value={ex}>{ex}</option>
                ))}
              </Select>
            </Field>
            <Field label="交易对" hint="如 BTCUSDT">
              <Input
                value={form.symbol}
                onChange={(e) => set('symbol', e.target.value.toUpperCase())}
                placeholder="BTCUSDT"
                required
              />
            </Field>
            <Field label="方向">
              <Select
                value={form.side}
                onChange={(e) => set('side', e.target.value as TradeSide)}
              >
                <option value="long">做多</option>
                <option value="short">做空</option>
              </Select>
            </Field>
            <Field label="状态">
              <Select
                value={form.status}
                onChange={(e) => set('status', e.target.value as TradeStatus)}
              >
                <option value="closed">已平仓</option>
                <option value="open">进行中</option>
              </Select>
            </Field>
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
                  value={form.closedAt ? toLocalDatetime(form.closedAt) : ''}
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
                  onChange={(e) => set('exitPrice', e.target.value ? parseFloat(e.target.value) : undefined)}
                />
              </Field>
            )}
            <Field label="保证金 (USDT)">
              <Input
                type="number"
                step="any"
                value={form.marginUsdt ?? ''}
                onChange={(e) => set('marginUsdt', e.target.value ? parseFloat(e.target.value) : undefined)}
              />
            </Field>
            <Field label="杠杆">
              <Input
                type="number"
                value={form.leverage ?? ''}
                onChange={(e) => set('leverage', e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </Field>
            <Field label="盈亏 (USDT)">
              <Input
                type="number"
                step="any"
                value={form.pnlUsdt ?? ''}
                onChange={(e) => set('pnlUsdt', e.target.value ? parseFloat(e.target.value) : undefined)}
              />
            </Field>
            <Field label="盈亏 (%)">
              <Input
                type="number"
                step="any"
                value={form.pnlPercent ?? ''}
                onChange={(e) => set('pnlPercent', e.target.value ? parseFloat(e.target.value) : undefined)}
              />
            </Field>
          </div>
        </FormSection>

        <FormSection title="判断条件" step="02">
          <Field label="入场理由标签">
            <TagSelect
              options={judgmentOptions}
              selected={form.judgmentTags}
              onChange={(v) => set('judgmentTags', v)}
            />
          </Field>
          <Field label="为什么做这单？" hint="写下你的判断逻辑，事后对照是否站得住脚">
            <Textarea
              value={form.judgmentNote}
              onChange={(e) => set('judgmentNote', e.target.value)}
              placeholder="例：4H 支撑反弹，RSI 超卖，计划止损放在 94200 下方…"
            />
          </Field>
        </FormSection>

        <FormSection title="止盈止损" step="03">
          <div className="space-y-3">
            <Toggle
              checked={form.hasStopLoss}
              onChange={(v) => set('hasStopLoss', v)}
              label="设置了止损"
            />
            {form.hasStopLoss && (
              <Field label="止损价格">
                <Input
                  type="number"
                  step="any"
                  value={form.stopLossPrice ?? ''}
                  onChange={(e) => set('stopLossPrice', e.target.value ? parseFloat(e.target.value) : undefined)}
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
                  onChange={(e) => set('takeProfitPrice', e.target.value ? parseFloat(e.target.value) : undefined)}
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

        <FormSection title="行为复盘" step="04">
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
            <Field label="复盘笔记">
              <Textarea
                value={form.reviewNote}
                onChange={(e) => set('reviewNote', e.target.value)}
                placeholder="这单做对了什么、做错了什么？下次怎么改进？"
              />
            </Field>
          </div>
        </FormSection>

        {(savedId || isEdit) && (
          <FormSection title="截图" step="05">
            <ImageUploader tradeId={savedId ?? id!} />
          </FormSection>
        )}

        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" disabled={saving}>
            {saving ? '保存中…' : '保存并完成'}
          </Button>
          {!isEdit && !savedId && (
            <Button type="button" variant="secondary" onClick={handleSaveDraft} disabled={saving}>
              先保存再贴图
            </Button>
          )}
          <Link to="/trades">
            <Button type="button" variant="ghost">取消</Button>
          </Link>
        </div>

        {!savedId && !isEdit && (
          <p className="text-xs text-[var(--color-muted)]">
            提示：点击「先保存再贴图」后可上传 K 线、订单截图
          </p>
        )}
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
        <h2 className="font-display font-semibold">{title}</h2>
      </div>
      <div className="accent-line w-16" />
      {children}
    </section>
  );
}
