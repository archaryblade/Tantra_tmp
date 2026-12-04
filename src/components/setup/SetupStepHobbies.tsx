import React, { useState } from 'react';
import { Coffee, Plus, Sparkles, Trash2 } from 'lucide-react';
import type {
  FreeTimeSlot,
  HobbySlot,
  HobbyWindow,
  RoutineBlueprint,
} from '../../types.ts';
import { HOBBY_PRESETS } from '../../lib/studyEngine.ts';
import { formatMin12 } from '../../lib/time.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { AppSelect } from '../ui.tsx';
import {
  DAY_LETTERS_EN,
  DAY_LETTERS_SI,
  HOBBY_SI_TITLES,
  formatDaysShort,
  getWindowLabel,
  minToTimeInput,
  timeInputToMin,
  toggleDayInList,
} from './setupConstants.ts';

interface SetupStepHobbiesProps {
  blueprint: RoutineBlueprint;
  onUpdateBlueprint: React.Dispatch<React.SetStateAction<RoutineBlueprint>>;
}

export const SetupStepHobbies: React.FC<SetupStepHobbiesProps> = ({
  blueprint,
  onUpdateBlueprint,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const minUnit = isSi ? 'මි' : 'm';
  const dayLetters = isSi ? DAY_LETTERS_SI : DAY_LETTERS_EN;

  const [ftLabel, setFtLabel] = useState('');
  const [ftDays, setFtDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [ftStartMin, setFtStartMin] = useState<number>(960);
  const [ftDurMin, setFtDurMin] = useState<number>(45);

  const [hbTitle, setHbTitle] = useState('');
  const [hbDays, setHbDays] = useState<number[]>([0, 3, 6]);
  const [hbDurMin, setHbDurMin] = useState<number>(45);
  const [hbWindow, setHbWindow] = useState<HobbyWindow>('evening');

  const handleAddFreeTime = (preset?: { label: string; days: number[]; startMin: number; durationMin: number }) => {
    const item: FreeTimeSlot = {
      id: `ft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label: preset?.label || ftLabel.trim() || (isSi ? 'නිදහස් කාලය හා විවේකය' : 'Free Time & Unwind'),
      days: preset?.days || (ftDays.length > 0 ? ftDays : [0, 1, 2, 3, 4, 5, 6]),
      startMin: preset?.startMin ?? ftStartMin,
      durationMin: preset?.durationMin ?? ftDurMin,
    };
    onUpdateBlueprint((prev) => ({
      ...prev,
      freeTimes: [...prev.freeTimes, item],
    }));
    if (!preset) setFtLabel('');
  };

  const toggleHobbyPreset = (preset: { title: string; durationMin: number; preferredWindow: HobbyWindow }) => {
    const exists = blueprint.hobbies.some(
      (h) => h.title.toLowerCase() === preset.title.toLowerCase()
    );
    if (exists) {
      onUpdateBlueprint((prev) => ({
        ...prev,
        hobbies: prev.hobbies.filter((h) => h.title.toLowerCase() !== preset.title.toLowerCase()),
      }));
    } else {
      const item: HobbySlot = {
        id: `hb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: preset.title,
        days: [0, 3, 6],
        durationMin: preset.durationMin,
        preferredWindow: preset.preferredWindow,
      };
      onUpdateBlueprint((prev) => ({
        ...prev,
        hobbies: [...prev.hobbies, item],
      }));
    }
  };

  const handleAddHobby = () => {
    const clean = hbTitle.trim();
    if (!clean) return;
    const item: HobbySlot = {
      id: `hb_${Date.now().toString(36)}`,
      title: clean,
      days: hbDays.length > 0 ? hbDays : [0, 6],
      durationMin: hbDurMin,
      preferredWindow: hbWindow,
    };
    onUpdateBlueprint((prev) => ({
      ...prev,
      hobbies: [...prev.hobbies, item],
    }));
    setHbTitle('');
  };

  return (
    <div className="space-y-5">
      {/* Protected Free Times */}
      <div className="glass-subtle subcard-pad">
        <div className="row-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Coffee className="accent-text h-4 w-4" />
              <span>{isSi ? 'සුරැකි නිදහස් කාල පරාස' : 'Protected Free-Time Windows'}</span>
            </div>
            <p className="muted-2xs mt-0.5">
              {isSi
                ? 'ආහාර, විවේක හෝ පවුලේ ස්ථාවර කාලයන්ය. අධ්‍යයන සැසි මේ මත නොවැටේ; මඟහැරුණත් දඩයක් නැත.'
                : 'Fixed recharge, meal, or family time. Study blocks never schedule over these and skipping carries zero penalty.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                handleAddFreeTime({
                  label: isSi ? 'රාත්‍රී ආහාරය හා විවේකය' : 'Dinner & Unwind',
                  days: [0, 1, 2, 3, 4, 5, 6],
                  startMin: 1200,
                  durationMin: 45,
                })
              }
              className="glass-panel rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              {isSi ? '+ රාත්‍රී ආහාරය 8:00' : '+ Dinner 8 PM'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleAddFreeTime({
                  label: isSi ? 'සවස් විවේකය' : 'Afternoon Recharge',
                  days: [1, 2, 3, 4, 5],
                  startMin: 960,
                  durationMin: 45,
                })
              }
              className="glass-panel rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              {isSi ? '+ සවස් විවේකය 4:00' : '+ Recharge 4 PM'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleAddFreeTime({
                  label: isSi ? 'ඉරිදා විවේක කාලය' : 'Sunday Off-Block',
                  days: [0],
                  startMin: 840,
                  durationMin: 120,
                })
              }
              className="glass-panel rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              {isSi ? '+ ඉරිදා පැය 2 විවේකය' : '+ Sunday 2h Off'}
            </button>
          </div>
        </div>

        {blueprint.freeTimes.length > 0 && (
          <div className="space-y-1.5">
            {blueprint.freeTimes.map((ft) => (
              <div
                key={ft.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/60 bg-white/40 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {ft.label}
                  </span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {formatDaysShort(ft.days, lang)} · {formatMin12(ft.startMin, lang)} ({ft.durationMin}{minUnit})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      freeTimes: prev.freeTimes.filter((x) => x.id !== ft.id),
                    }))
                  }
                  aria-label={isSi ? `${ft.label} ඉවත් කරන්න` : `Remove ${ft.label}`}
                  className="rounded p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 border-t border-slate-200/50 pt-3 dark:border-white/10 sm:grid-cols-4">
          <input
            type="text"
            value={ftLabel}
            onChange={(e) => setFtLabel(e.target.value)}
            placeholder={isSi ? 'නිදහස් වේලාවේ නම (උදා: සවස් ඇවිදීම / පවුල)' : 'Free-time label (e.g. Evening Walk / Family)'}
            className="sm:col-span-2 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <input
            type="time"
            value={minToTimeInput(ftStartMin)}
            onChange={(e) => setFtStartMin(timeInputToMin(e.target.value, 960))}
            className="rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <AppSelect
            value={String(ftDurMin)}
            onValueChange={(val) => setFtDurMin(Number(val))}
            ariaLabel={isSi ? 'කාලසීමාව' : 'Duration'}
            className="w-full font-mono"
            options={[15, 30, 45, 60, 90, 120, 180, 240].map((m) => ({
              value: String(m),
              label: isSi ? `මිනිත්තු ${m}` : `${m} min`,
            }))}
          />
        </div>
        <div className="row-between">
          <div className="flex flex-wrap gap-1.5">
            {dayLetters.map((ltr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setFtDays((prev) => toggleDayInList(prev, idx))}
                className={`h-7 w-7 rounded-lg font-mono text-xs font-semibold ${
                  ftDays.includes(idx)
                    ? 'accent-btn'
                    : 'glass-panel text-slate-600 dark:text-slate-400'
                }`}
              >
                {ltr}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => handleAddFreeTime()}
            className="glass-panel inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {isSi ? 'නිදහස් කාලය එක් කරන්න' : 'Add Free Time'}
          </button>
        </div>
      </div>

      {/* Personal Hobbies */}
      <div className="glass-subtle subcard-pad">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <Sparkles className="accent-text h-4 w-4" />
            <span>{isSi ? 'පෞද්ගලික විනෝදාංශ හා රුචිකත්වයන්' : 'Personal Hobbies & Interests'}</span>
          </div>
          <p className="muted-2xs mt-0.5">
            {isSi
              ? 'සම්පූර්ණ කළ විට ලකුණු ලැබෙන, මඟහැරුණත් දඩයක් නැති නම්‍යශීලී විනෝදාංශ සැසි සකසන්න.'
              : 'Schedule flexible hobby blocks that earn XP when completed without penalties if skipped.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {HOBBY_PRESETS.map((hp) => {
            const active = blueprint.hobbies.some(
              (h) => h.title.toLowerCase() === hp.title.toLowerCase()
            );
            const displayTitle = isSi ? HOBBY_SI_TITLES[hp.title] || hp.title : hp.title;
            return (
              <button
                key={hp.title}
                type="button"
                onClick={() => toggleHobbyPreset(hp)}
                className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : 'glass-panel text-slate-600 hover:brightness-110 dark:text-slate-300'
                }`}
              >
                <div className="truncate font-semibold">{displayTitle}</div>
                <div className="font-mono text-[10px] text-slate-500 truncate">
                  {hp.durationMin}{minUnit} · {getWindowLabel(hp.preferredWindow, lang)}
                </div>
              </button>
            );
          })}
        </div>

        {blueprint.hobbies.length > 0 && (
          <div className="space-y-1.5">
            {blueprint.hobbies.map((hb) => (
              <div
                key={hb.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/60 bg-white/40 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {isSi ? HOBBY_SI_TITLES[hb.title] || hb.title : hb.title}
                  </span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {formatDaysShort(hb.days, lang)} · {hb.durationMin}{minUnit} ({getWindowLabel(hb.preferredWindow, lang)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      hobbies: prev.hobbies.filter((x) => x.id !== hb.id),
                    }))
                  }
                  aria-label={isSi ? `${hb.title} ඉවත් කරන්න` : `Remove ${hb.title}`}
                  className="rounded p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 border-t border-slate-200/50 pt-3 dark:border-white/10 sm:grid-cols-4">
          <input
            type="text"
            value={hbTitle}
            onChange={(e) => setHbTitle(e.target.value)}
            placeholder={isSi ? 'අභිරුචි විනෝදාංශය (උදා: චෙස්, ගිටාර්, ඉවුම්)' : 'Custom hobby (e.g. Chess, Guitar, Cooking)'}
            className="sm:col-span-2 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <AppSelect
            value={String(hbDurMin)}
            onValueChange={(val) => setHbDurMin(Number(val))}
            ariaLabel={isSi ? 'කාලසීමාව' : 'Duration'}
            className="w-full font-mono"
            options={[15, 20, 30, 45, 60, 90, 120, 180].map((m) => ({
              value: String(m),
              label: isSi ? `මිනිත්තු ${m}` : `${m} min`,
            }))}
          />
          <AppSelect
            value={hbWindow}
            onValueChange={(val) => setHbWindow(val as HobbyWindow)}
            ariaLabel={isSi ? 'කැමති වේලාව' : 'Preferred Window'}
            className="w-full"
            options={[
              { value: 'morning', label: getWindowLabel('morning', lang) },
              { value: 'afternoon', label: getWindowLabel('afternoon', lang) },
              { value: 'evening', label: getWindowLabel('evening', lang) },
              { value: 'any', label: getWindowLabel('any', lang) },
            ]}
          />
        </div>
        <div className="row-between">
          <div className="flex flex-wrap gap-1.5">
            {dayLetters.map((ltr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setHbDays((prev) => toggleDayInList(prev, idx))}
                className={`h-7 w-7 rounded-lg font-mono text-xs font-semibold ${
                  hbDays.includes(idx)
                    ? 'accent-btn'
                    : 'glass-panel text-slate-600 dark:text-slate-400'
                }`}
              >
                {ltr}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleAddHobby}
            className="glass-panel inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {isSi ? 'විනෝදාංශය එක් කරන්න' : 'Add Custom Hobby'}
          </button>
        </div>
      </div>
    </div>
  );
};
