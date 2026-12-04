import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { UnifiedUnit, UnitMarkYear, WorklogDB } from '../types.ts';
import { calcUnitStats } from '../lib/xp.ts';
import { getConfiguredPaperYears } from '../lib/studyEngine.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { translateUnitCode, translateUnitTitle } from '../lib/scheduleI18n.ts';
import { AppDialog, AppSelect } from './ui.tsx';

interface UnitMarksModalProps {
  unit: UnifiedUnit;
  db: WorklogDB;
  onSaveYear: (unitId: string, year: string, entry: UnitMarkYear) => void;
  onDeleteYear: (unitId: string, year: string) => void;
  onClose: () => void;
}

export const UnitMarksModal: React.FC<UnitMarksModalProps> = ({
  unit,
  db,
  onSaveYear,
  onDeleteYear,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const configuredYears = getConfiguredPaperYears(db);
  const [includeArchiveYears, setIncludeArchiveYears] = useState(
    () => (db.routineBlueprint?.paperYearStart ?? 2015) <= 1970
  );
  const displayYears = React.useMemo(() => {
    if (!includeArchiveYears) return configuredYears;
    const hi = Math.max(configuredYears[0] || 2025, new Date().getFullYear());
    const all: number[] = [];
    for (let y = hi; y >= 1970; y--) all.push(y);
    return all;
  }, [configuredYears, includeArchiveYears]);
  const [year, setYear] = useState(() => String(configuredYears[0] || 2025));
  const [customMode, setCustomMode] = useState(false);
  const [mg, setMg] = useState(0);
  const [mt, setMt] = useState(10);
  const [sg, setSg] = useState(0);
  const [st, setSt] = useState(100);
  const [eg, setEg] = useState(0);
  const [et, setEt] = useState(150);

  const stats = calcUnitStats(db, unit.id);
  const yearsMap = db.unitMarks?.[unit.id] || {};
  const yearKeys = Object.keys(yearsMap).sort().reverse();
  const configuredCovered = configuredYears.filter((y) => Boolean(yearsMap[String(y)])).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const yr = year.trim();
    if (!yr) return;
    onSaveYear(unit.id, yr, {
      mg: Math.max(0, mg),
      mt: Math.max(0, mt),
      sg: Math.max(0, sg),
      st: Math.max(0, st),
      eg: Math.max(0, eg),
      et: Math.max(0, et),
    });
  };

  const fmtPct = (pct: number | null) =>
    pct === null ? '—' : `${pct.toFixed(1)}%`;

  const statsSummary = `${translateUnitCode(unit.code, lang)} · ${unit.periods} ${t('syllabus.periods')} · ${configuredCovered}/${configuredYears.length} (${configuredYears[configuredYears.length - 1]}–${configuredYears[0]}) · ${
    stats.mastered
      ? t('syllabus.mastered')
      : lang === 'si'
        ? 'අධ්‍යයනය වෙමින්'
        : 'In Progress'
  }`;

  return (
    <AppDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={translateUnitTitle(unit.id, lang, unit.title)}
      description={statsSummary}
      maxWidthClass="max-w-2xl"
    >

        <div className="mt-4 grid grid-cols-3 gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <div className="muted-xs">{t('marks.mcqLabel')}</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {fmtPct(stats.mcqPct)}
            </div>
            <div className="font-mono text-xs tabular-nums text-slate-500">
              {stats.mg} / {stats.mt}
            </div>
          </div>
          <div>
            <div className="muted-xs">{t('marks.structuredLabel')}</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {fmtPct(stats.strPct)}
            </div>
            <div className="font-mono text-xs tabular-nums text-slate-500">
              {stats.sg} / {stats.st}
            </div>
          </div>
          <div>
            <div className="muted-xs">{t('marks.essayLabel')}</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {fmtPct(stats.essPct)}
            </div>
            <div className="font-mono text-xs tabular-nums text-slate-500">
              {stats.eg} / {stats.etot}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {lang === 'si'
              ? 'වාර්ෂික පසුගිය ප්‍රශ්න පත්‍ර ලකුණු එක් කරන්න හෝ යාවත්කාලීන කරන්න (සියලු කොටස් 90% ඉක්මවූ විට නිපුණ ලෙස සටහන් වේ)'
              : 'Add or update yearly past-paper marks (cumulative total >90% across MCQ, Structured, Essay marks unit Mastered)'}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span>{t('marks.yearLabel')}</span>
                {!customMode && (
                  <button
                    type="button"
                    onClick={() => setIncludeArchiveYears((v) => !v)}
                    className="text-[10px] font-medium accent-text hover:underline"
                  >
                    {includeArchiveYears
                      ? lang === 'si'
                        ? 'සම්භාව්‍ය (2015–2026)'
                        : 'Classic (2015–2026)'
                      : '+ 1970–2014'}
                  </button>
                )}
              </div>
              {customMode ? (
                <div className="mt-1 flex gap-1">
                  <input
                    type="text"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder={lang === 'si' ? 'උදා: ආදර්ශ 1' : 'e.g. Model 1'}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCustomMode(false);
                      setYear(String(displayYears[0] || 2026));
                    }}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {lang === 'si' ? 'ලැයිස්තුව' : 'List'}
                  </button>
                </div>
              ) : (
                <AppSelect
                  value={displayYears.some((y) => String(y) === year) ? year : '__custom__'}
                  onValueChange={(val) => {
                    if (val === '__custom__') {
                      setCustomMode(true);
                      setYear('');
                    } else {
                      setYear(val);
                    }
                  }}
                  ariaLabel={t('marks.yearLabel')}
                  className="mt-1 w-full font-mono"
                  options={[
                    ...displayYears.map((y) => ({
                      value: String(y),
                      label: `${y}${yearsMap[String(y)] ? ' ✓' : ''}`,
                    })),
                    {
                      value: '__custom__',
                      label: lang === 'si' ? 'වෙනත් ප්‍රශ්න පත්‍රයක්...' : 'Custom paper...',
                    },
                  ]}
                />
              )}
            </div>
            <label className="text-xs text-slate-600 dark:text-slate-400">
              {t('marks.mcqLabel')} ({t('marks.got')} / {t('marks.total')})
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={mg}
                  onChange={(e) => setMg(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="number"
                  min={0}
                  value={mt}
                  onChange={(e) => setMt(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-400">
              {t('marks.structuredLabel')} ({t('marks.got')} / {t('marks.total')})
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={sg}
                  onChange={(e) => setSg(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="number"
                  min={0}
                  value={st}
                  onChange={(e) => setSt(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-400">
              {t('marks.essayLabel')} ({t('marks.got')} / {t('marks.total')})
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={eg}
                  onChange={(e) => setEg(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="number"
                  min={0}
                  value={et}
                  onChange={(e) => setEt(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              {t('marks.addYear')}
            </button>
          </div>
        </form>

        <div className="mt-5 max-h-48 overflow-y-auto border-t border-slate-200 pt-3 dark:border-slate-800">
          {yearKeys.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'si'
                ? 'මෙම ඒකකය සඳහා තවම පසුගිය ප්‍රශ්න පත්‍ර ලකුණු සටහන් කර නැත.'
                : 'No past-paper entries logged for this unit yet.'}
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 font-medium">{t('common.year')}</th>
                  <th className="py-2 text-right font-medium">{t('marks.mcqLabel')}</th>
                  <th className="py-2 text-right font-medium">{t('marks.structuredLabel')}</th>
                  <th className="py-2 text-right font-medium">{t('marks.essayLabel')}</th>
                  <th className="py-2 text-right font-medium">{t('common.delete')}</th>
                </tr>
              </thead>
              <tbody>
                {yearKeys.map((yr) => {
                  const row = yearsMap[yr];
                  return (
                    <tr key={yr} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2 font-mono font-medium text-slate-900 dark:text-slate-100">
                        {yr}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.mg}/{row.mt}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.sg}/{row.st}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.eg}/{row.et}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteYear(unit.id, yr)}
                          aria-label={`${t('common.delete')} ${yr}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
      </div>
    </AppDialog>
  );
};
