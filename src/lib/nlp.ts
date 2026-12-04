import type {
  CategoryId,
  FocusMode,
  IntensityMode,
  PlanConfig,
  PlannerAction,
  ScheduleBlock,
  TrackType,
  WorklogDB,
} from '../types.ts';
import { buildExamPrepCampaign } from './examPrep.ts';
import { clamp } from './math.ts';
import { ensureDayRecord } from './migrate.ts';
import {
  adjustScheduleForHardcoreHours,
  getDayCapacityInfo,
  getEffectiveBreakMin,
  getEffectiveIntensity,
  isImmutableClass,
  packDaySchedule,
  reorderBlockStep,
  rolloverBlocksToTomorrow,
} from './scheduler.ts';
import { resolveUnitByText } from './planImport.ts';
import type { Language } from './i18n.ts';
import { addDays, formatMin12, getNowMinutes, getTodayKey, nowMs as clockNowMs, parseClockStr } from './time.ts';
import { TRADE_COST, getBlockLiveSec } from './xp.ts';

function findTargetBlock(
  list: ScheduleBlock[],
  idHint?: string,
  titleHint?: string,
  options: { preferMovable?: boolean } = {}
): ScheduleBlock | undefined {
  if (idHint) {
    const exact = list.find((b) => b.id === idHint);
    if (exact) return exact;
  }
  const q = (titleHint || idHint || '').trim().toLowerCase();
  if (!q) return undefined;

  const pool = options.preferMovable
    ? [...list.filter((b) => !isImmutableClass(b)), ...list.filter((b) => isImmutableClass(b))]
    : list;

  const substr = pool.find((b) => b.title.toLowerCase().includes(q));
  if (substr) return substr;

  const tokens = q
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['the', 'block', 'session', 'for', 'and', 'with'].includes(t));
  if (tokens.length === 0) return undefined;

  let best: ScheduleBlock | undefined;
  let bestScore = 0;
  for (const b of pool) {
    const hay = `${b.title} ${b.cat} ${b.unit || ''}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 2;
    }
    if (tokens.includes('theory') && b.cat.endsWith('_theory')) score += 2;
    if ((tokens.includes('paper') || tokens.includes('papers') || tokens.includes('practice')) && b.cat.endsWith('_practice')) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return bestScore >= 2 ? best : undefined;
}

function inferCategory(title: string): CategoryId {
  const tl = title.toLowerCase();
  if (/free\s*time|dinner|lunch|family|relax|nap|unwind/.test(tl)) return 'free_time';
  if (/hobby|reading|guitar|gaming|drawing|painting|music|sketch|photo|journal|coding/.test(tl)) return 'hobby';
  if (/walk|cardio|mobility|yoga|run\b/.test(tl)) return 'walk';
  if (/vtaper|v-taper|workout|calisthenics|strength|gym|push|pull|sport/.test(tl)) return 'vtaper';
  if (/recall|audit|mistake|formula/.test(tl)) return 'recall';
  if (/english/.test(tl)) return 'english';
  if (/math/.test(tl)) return /paper|past|drill|question|pesuru/.test(tl) ? 'maths_practice' : 'maths_theory';
  if (/phys/.test(tl)) return /paper|past|drill|question|pesuru/.test(tl) ? 'physics_practice' : 'physics_theory';
  if (/chem/.test(tl)) return /paper|past|drill|question|pesuru/.test(tl) ? 'chem_practice' : 'chem_theory';
  if (/\bclass(es)?\b|\btuition\b|\blecture\b/.test(tl)) return 'class_session';
  return 'special_study';
}

function parseSubjectAndPart(txt: string): {
  subject: 'maths' | 'physics' | 'chemistry' | 'all' | null;
  part?: 'pure' | 'applied' | 'all';
} {
  const tl = txt.toLowerCase();
  if (/all\s+subjects?|everything|full\s+a\/l/.test(tl)) return { subject: 'all' };
  if (/applied\s*math/.test(tl)) return { subject: 'maths', part: 'applied' };
  if (/pure\s*math/.test(tl)) return { subject: 'maths', part: 'pure' };
  if (/math|combined/.test(tl)) return { subject: 'maths', part: 'all' };
  if (/phys/.test(tl)) return { subject: 'physics' };
  if (/chem/.test(tl)) return { subject: 'chemistry' };
  return { subject: null };
}

export function parseLocalCommand(
  input: string,
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig
): PlannerAction[] | null {
  const text = input.trim();
  if (!text) return null;
  const tl = text.toLowerCase();

  // 1. Exam Prep Command:
  // "prepare me for Applied Maths exam tomorrow at 65% complexity covering theory and 5 A/L past papers"
  // "prepare me for physics exam 14 days from now, 60% complexity, theory and 8 papers"
  if (
    (/(prepare|prep|plan|schedule|build)\b/i.test(tl) && /(exam|test|sprint|paper|complexity|days?|tomorrow|%)/i.test(tl)) ||
    (/(applied|pure)\s*math/i.test(tl) && /(exam|paper|tomorrow|theory|%)/i.test(tl))
  ) {
    const parsedSubj = parseSubjectAndPart(tl);
    const subj = parsedSubj.subject || 'all';
    const today = getTodayKey();
    const isoMatch = text.match(/(\d{4}-\d{2}-\d{2})/);
    const daysMatch = tl.match(/(\d+)\s*days?(\s+from\s+now)?/);
    const weeksMatch = tl.match(/(\d+)\s*weeks?/);
    const mentionsTomorrow = /\btomorrow\b/.test(tl);

    let targetDate = addDays(today, 14);
    let startDate: string | undefined;
    if (isoMatch) targetDate = isoMatch[1];
    else if (mentionsTomorrow) {
      targetDate = addDays(today, 1);
      if (!/from\s+today|starting\s+today/i.test(tl)) {
        startDate = targetDate;
      }
    } else if (daysMatch) targetDate = addDays(today, Math.max(1, Number(daysMatch[1])));
    else if (weeksMatch) targetDate = addDays(today, Math.max(1, Number(weeksMatch[1]) * 7));

    const pctMatch = tl.match(/(\d{1,3})\s*%/);
    const complexityPct = pctMatch ? clamp(Number(pctMatch[1]), 10, 100) : 35;

    const papersMatch = tl.match(/(\d+)\s*(?:a\/l\s*)?(?:past\s*)?(?:full\s*)?papers?/);
    const targetPapers = papersMatch ? Number(papersMatch[1]) : 5;
    const includeTheory = !/no\s+theory|papers?\s+only/i.test(tl);

    return [
      {
        do: 'exam_prep',
        subject: subj,
        part: parsedSubj.part,
        startDate,
        targetDate,
        complexityPct,
        includeTheory,
        targetPapers,
      },
    ];
  }

  // 2. Hardcore Hours Adjustment:
  // "set hardcore hours to 12", "10 hours today", "increase hours to 14"
  const hcMatch = tl.match(/(?:hardcore|study|increase|set)?\s*(?:hours?|hrs?)\s*(?:to|=)?\s*(\d{1,2})\b|(\d{1,2})\s*(?:hours?|hrs?)\s*(?:for\s+today|today|hardcore)/i);
  if (hcMatch && !/break/.test(tl)) {
    const hrs = Number(hcMatch[1] || hcMatch[2]);
    if (hrs >= 1 && hrs <= 20) {
      return [{ do: 'hardcore_hours', hours: hrs }];
    }
  }

  // 3. Cover all / specific subject units
  if (/cover\s+all/i.test(tl)) {
    const isApplied = /applied/.test(tl);
    const isPure = /pure/.test(tl);
    const parsed = parseSubjectAndPart(tl);
    const subj = parsed.subject || 'maths';
    const matching = plan.units.filter((u) => {
      if (subj !== 'all' && u.subject !== subj) return false;
      if ((isApplied || parsed.part === 'applied') && u.part !== 'applied') return false;
      if ((isPure || parsed.part === 'pure') && u.part !== 'pure') return false;
      return !db.theoryUnits?.[u.id];
    });
    const list = matching.length ? matching.slice(0, 6) : plan.units.filter((u) => u.subject === subj).slice(0, 4);
    return list.map((u) => ({
      do: 'add',
      cat: `${u.subject === 'chemistry' ? 'chem' : u.subject}_theory` as CategoryId,
      unit: u.id,
      title: `Rapid Theory Sweep: ${u.title}`,
      minutes: clamp(u.allocMin || 45, 30, 90),
    }));
  }

  // 4. Break length or live active break
  const brkMatch = tl.match(/(?:breaks?|break\s+len(?:gth)?)\s*(?:to|=)?\s*(\d{1,2})\s*m?/i);
  if (brkMatch && !/take|start|now/.test(tl)) {
    return [{ do: 'breaklen', minutes: Number(brkMatch[1]) }];
  }
  const takeBrk = tl.match(/(?:take|start)\s*(?:a\s*)?(\d{1,2})\s*m?\s*break/i);
  if (takeBrk) {
    return [{ do: 'break', minutes: Number(takeBrk[1]) }];
  }

  // 5. Sleep cutoff
  const cutMatch = tl.match(/(?:sleep|cutoff|end\s+day)\s*(?:at|by|to)?\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
  if (cutMatch) {
    return [{ do: 'cutoff', cutoff: cutMatch[1] }];
  }

  // 6. Mode / Focus / Day track / Rollover / Pack
  if (/hardcore\s*mode|switch\s+to\s+hard/i.test(tl)) return [{ do: 'mode', mode: 'hard' }];
  if (/light\s*mode/i.test(tl)) return [{ do: 'mode', mode: 'light' }];
  if (/standard\s*mode|normal\s*mode/i.test(tl)) return [{ do: 'mode', mode: 'normal' }];
  if (/home\s*day/i.test(tl)) return [{ do: 'day_type', track: 'home' }];
  if (/school\s*day/i.test(tl)) return [{ do: 'day_type', track: 'class' }];
  if (/roll\s*(?:over|excess)|move.*tomorrow/i.test(tl)) return [{ do: 'rollover' }];
  if (/^(?:pack|replan|pack from now)$/i.test(tl)) return [{ do: 'replan' }];

  // 7. Single unit add: "add chem 06 90m" or "cover mechanics"
  const addUnitMatch = tl.match(/^(?:add|cover|study)\s+(.+)/i);
  if (addUnitMatch && tl.split(/\s+/).length <= 7) {
    const durM = tl.match(/(\d{2,3})\s*m(?:in)?/);
    const minutes = durM ? Number(durM[1]) : 60;
    const rawBody = addUnitMatch[1].replace(/\d{2,3}\s*m(?:in)?/g, '').trim();
    const u = resolveUnitByText(plan.units, rawBody, rawBody);
    if (u) {
      return [
        {
          do: 'add',
          cat: `${u.subject === 'chemistry' ? 'chem' : u.subject}_theory` as CategoryId,
          unit: u.id,
          title: `Rapid Theory Sweep: ${u.title}`,
          minutes,
        },
      ];
    }
    const cat = inferCategory(rawBody);
    return [{ do: 'add', cat, title: rawBody.replace(/^./, (c) => c.toUpperCase()), minutes }];
  }

  // 8. Pure deterministic local Move / Reorder / Remove rules (no AI required)
  const moveDirMatch = tl.match(/^(?:move|shift|push|swap)\s+(.+?)\s+(up|down|earlier|later)(?:\s+(?:one\s+)?(?:slot|block|step))?$/i);
  if (moveDirMatch) {
    const dir = /up|earlier/i.test(moveDirMatch[2]) ? 'up' : 'down';
    return [{ do: 'reorder', title: moveDirMatch[1].trim(), direction: dir }];
  }
  const moveToTimeMatch = tl.match(/^(?:move|shift|pin|set)\s+(.+?)\s+(?:to|at)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)$/i);
  if (moveToTimeMatch) {
    return [{ do: 'move', title: moveToTimeMatch[1].trim(), start: moveToTimeMatch[2].trim(), pin: true }];
  }
  const moveRelMatch = tl.match(/^(?:move|shift|put)\s+(.+?)\s+(after|before)\s+(.+)$/i);
  if (moveRelMatch) {
    const rel = moveRelMatch[2].toLowerCase();
    return [
      rel === 'after'
        ? { do: 'move', title: moveRelMatch[1].trim(), after: moveRelMatch[3].trim(), pin: true }
        : { do: 'move', title: moveRelMatch[1].trim(), before: moveRelMatch[3].trim(), pin: true },
    ];
  }
  const removeMatch = tl.match(/^(?:remove|delete)\s+(.+)$/i);
  if (removeMatch) {
    return [{ do: 'remove', title: removeMatch[1].trim() }];
  }

  void dayKey;
  return null;
}

export function applyPlannerActions(
  actions: PlannerAction[],
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig,
  lang: Language = 'en'
): { summary: string[]; notes: string[]; focusDate?: string; appliedCount: number } {
  const isSi = lang === 'si';
  const day = ensureDayRecord(db, dayKey, plan);
  const summary: string[] = [];
  const notes: string[] = [];
  let focusDate: string | undefined;
  let appliedCount = 0;
  const isToday = dayKey === getTodayKey();

  for (const a of actions) {
    switch (a.do) {
      case 'exam_prep': {
        const targetDate = a.targetDate || (a.daysFromNow ? addDays(getTodayKey(), a.daysFromNow) : addDays(getTodayKey(), 14));
        const res = buildExamPrepCampaign(
          {
            subject: a.subject || 'all',
            part: a.part,
            startDate: a.startDate,
            targetDate,
            complexityPct: a.complexityPct ?? 35,
            includeTheory: a.includeTheory ?? true,
            targetPapers: a.targetPapers ?? 5,
            selectedUnitIds: a.selectedUnitIds,
          },
          db,
          plan
        );
        focusDate = res.campaign.startDate;
        summary.push(
          isSi
            ? `${res.label} විභාග සූදානම් සැලැස්ම (${res.campaign.startDate} → ${res.campaign.targetDate}, ගැඹුර ${res.campaign.complexityPct}%): දින ${res.daysUpdated} තුළ සිද්ධාන්ත කොටස් ${res.theoryScheduled} + ප්‍රශ්න පත්‍ර ${res.papersScheduled} ක් සැකසිණි.`
            : `Built ${res.label} exam prep plan (${res.campaign.startDate} → ${res.campaign.targetDate}, ${res.campaign.complexityPct}% depth): ${res.theoryScheduled} theory blocks + ${res.papersScheduled} papers across ${res.daysUpdated} day${res.daysUpdated === 1 ? '' : 's'}.`
        );
        break;
      }

      case 'hardcore_hours': {
        const hrs = a.hours ?? 8;
        const res = adjustScheduleForHardcoreHours(dayKey, hrs, db, plan);
        summary.push(
          isSi
            ? `දැඩි පැය ගණන දිනකට පැය ${hrs} ලෙස සකසන ලදී${res.addedUnits ? ` (+පෝලිම් කොටස් ${res.addedUnits} ක් එක් විය)` : ''}.`
            : `Hardcore budget set to ${hrs}h/day${res.addedUnits ? ` (+${res.addedUnits} queued blocks pulled in)` : ''}.`
        );
        break;
      }

      case 'day_type': {
        const tr: TrackType = a.track === 'class' ? 'class' : 'home';
        day.track = tr;
        ensureDayRecord(db, dayKey, plan);
        packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
        const classLbl = isSi
          ? db.routineBlueprint?.hasSchool === false
            ? 'පන්ති දිනය'
            : 'පාසල් දිනය'
          : db.routineBlueprint?.hasSchool === false
            ? 'Class Day'
            : 'School Day';
        summary.push(
          isSi
            ? `${dayKey} ${tr === 'class' ? classLbl : 'නිවසේ දිනය'} ලෙස මාරු කරන ලදී.`
            : `Switched ${dayKey} to ${tr === 'class' ? classLbl : 'Home Day'}.`
        );
        break;
      }

      case 'mode': {
        const m: IntensityMode = a.mode === 'hard' || a.mode === 'light' ? a.mode : 'normal';
        day.intensity = db.intensity = m;
        delete day.breakMin;
        delete db.breakMin;
        packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
        summary.push(
          isSi
            ? `තීව්‍රතාව ${m === 'hard' ? 'දැඩි' : m === 'light' ? 'සැහැල්ලු' : 'සාමාන්‍ය'} ලෙස මාරු කරන ලදී.`
            : `Switched intensity to ${m === 'hard' ? 'Hardcore' : m === 'light' ? 'Light' : 'Standard'}.`
        );
        break;
      }

      case 'focus': {
        const f: FocusMode = a.focus || 'deep_focus';
        day.focus = db.focus = f;
        packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
        summary.push(isSi ? 'අවධානය යාවත්කාලීන කරන ලදී.' : `Updated focus to ${f}.`);
        break;
      }

      case 'breaklen': {
        const len = clamp(Math.round(a.minutes || 15), 3, 60);
        day.breakMin = db.breakMin = len;
        packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
        summary.push(
          isSi ? `විවේක කාලය මිනිත්තු ${len} ලෙස සකසන ලදී.` : `Break length set to ${len}m.`
        );
        break;
      }

      case 'break': {
        const breakDayKey = getTodayKey();
        const breakDay = ensureDayRecord(db, breakDayKey, plan);
        const list = breakDay[breakDay.track] || [];
        const dur = clamp(Math.round(a.minutes || getEffectiveBreakMin(breakDay, db, plan)), 1, 180);
        const nowMs = clockNowMs();
        const liveNowMin = getNowMinutes(breakDayKey);
        const endMs = nowMs + dur * 60_000;
        for (const dRec of Object.values(db.days || {})) {
          for (const item of [...(dRec.class || []), ...(dRec.home || [])]) {
            delete item.brk;
            delete item.brkStartAt;
            delete item.brkEndAt;
            if (item.status === 'running') {
              if (item.cat === 'adaptive_buffer') {
                item.status = 'completed';
                item.completedAt = new Date(nowMs).toISOString();
                delete item.lastStartedAt;
              } else {
                item.elapsedSec = getBlockLiveSec(item, nowMs);
                delete item.lastStartedAt;
                item.status = 'paused';
              }
            }
          }
        }
        const completed = list
          .filter((b) => b.status === 'completed' && b.cat !== 'adaptive_buffer')
          .sort((x, y) => y.end - x.end);
        const anchor = completed[0];
        const brkEnd = liveNowMin + dur;
        if (anchor) {
          anchor.brk = [liveNowMin, brkEnd];
          anchor.brkStartAt = nowMs;
          anchor.brkEndAt = endMs;
        } else {
          list.unshift({
            id: `${breakDayKey}${breakDay.track[0]}brk_${nowMs.toString(36)}`,
            start: liveNowMin,
            end: brkEnd,
            orig: [liveNowMin, brkEnd],
            ideal: dur,
            cat: 'adaptive_buffer',
            unit: null,
            stage: null,
            status: 'running',
            elapsedSec: 0,
            lastStartedAt: nowMs,
            brk: [liveNowMin, brkEnd],
            brkStartAt: nowMs,
            brkEndAt: endMs,
            title: `Active Break (${dur}m)`,
          });
        }
        packDaySchedule(breakDayKey, db, plan, { pullFromNow: true });
        summary.push(
          isSi
            ? `සක්‍රීය විවේකය ආරම්භ විය (${formatMin12(brkEnd, lang)} දක්වා මිනිත්තු ${dur}).`
            : `Active break started (${dur}m countdown until ${formatMin12(brkEnd, lang)}).`
        );
        break;
      }

      case 'cutoff': {
        const parsed = a.cutoff ? parseClockStr(a.cutoff, dayKey) : null;
        if (parsed !== null) {
          day.cutoff = db.sleepCutoffMin = clamp(parsed, 1080, 1680);
          packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
          summary.push(
            isSi
              ? `නින්දේ ඉලක්කය ${formatMin12(day.cutoff, lang)} ලෙස යාවත්කාලීන විය.`
              : `Sleep target updated to ${formatMin12(day.cutoff, lang)}.`
          );
        } else {
          notes.push(
            isSi
              ? `"${a.cutoff}" සඳහා කාල සීමාව හඳුනාගත නොහැකි විය.`
              : `Could not understand cutoff "${a.cutoff}".`
          );
        }
        break;
      }

      case 'add': {
        const list = day[day.track] || [];
        const hasValidCat =
          a.cat && (a.cat === 'hobby' || a.cat === 'free_time' || Boolean(plan.categories[a.cat]));
        const cat: CategoryId = hasValidCat ? a.cat! : inferCategory(a.title || '');
        const dur =
          cat === 'class_session'
            ? clamp(Math.round((a.minutes || 120) / 30) * 30, 60, 600)
            : clamp(Math.round(a.minutes || 60), 15, 360);
        const resolved = resolveUnitByText(plan.units, a.unit, a.title);
        const liveNowMin = isToday ? getNowMinutes(dayKey) : 360;
        const parsedStart = a.start ? parseClockStr(a.start, dayKey) : null;
        const startMin = parsedStart ?? liveNowMin;
        const shouldPin = parsedStart !== null && a.pin !== false;
        const minOrder = list.reduce(
          (mn, item) => (typeof item.order === 'number' ? Math.min(mn, item.order) : mn),
          0
        );
        const blk: ScheduleBlock = {
          id: `${dayKey}${day.track[0]}a_${clockNowMs().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          start: startMin,
          end: startMin + dur,
          orig: [startMin, startMin + dur],
          ideal: dur,
          cat,
          unit: resolved ? resolved.id : null,
          customSubject: a.customSubject,
          stage: null,
          pin: shouldPin ? true : undefined,
          order: shouldPin ? undefined : isToday ? minOrder - 1 : undefined,
          floorMin: !shouldPin && isToday ? liveNowMin : undefined,
          status: 'pending',
          elapsedSec: 0,
          custom: true,
          title:
            a.title ||
            (resolved
              ? `Rapid Theory Sweep: ${resolved.title}`
              : cat === 'class_session'
                ? 'Class Session'
                : cat === 'free_time'
                  ? 'Free Time'
                  : cat === 'hobby'
                    ? 'Hobby Session'
                    : 'Custom Study Block'),
          ...(a.ifCue?.trim() ? { ifCue: a.ifCue.trim().slice(0, 160) } : {}),
        };
        list.push(blk);
        if (getEffectiveIntensity(day, db) === 'hard') {
          const cap = getDayCapacityInfo(dayKey, day, db, plan);
          const nextScheduledMin = list
            .filter((x) => !isImmutableClass(x) && x.status !== 'missed' && x.status !== 'unscheduled')
            .reduce((acc, x) => acc + Math.max(15, x.end - x.start), 0);
          const neededHrs = Math.ceil(nextScheduledMin / 60);
          if (neededHrs > (cap.hardcoreHours ?? 0)) {
            day.hardcoreHours = Math.min(cap.maxFreeHours, neededHrs);
          }
        }
        packDaySchedule(dayKey, db, plan, { pullFromNow: false });
        summary.push(
          isSi
            ? `"${blk.title}" එක් කරන ලදී (${formatMin12(blk.start, lang)} සිට මිනිත්තු ${dur}).`
            : `Added "${blk.title}" (${dur}m at ${formatMin12(blk.start, lang)}).`
        );
        break;
      }

      case 'remove': {
        const list = day[day.track] || [];
        const target = findTargetBlock(list, a.id, a.title, { preferMovable: true });
        if (target && !isImmutableClass(target)) {
          const idx = list.indexOf(target);
          if (idx >= 0) {
            const removed = list.splice(idx, 1)[0];
            packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
            summary.push(isSi ? `"${removed.title}" ඉවත් කරන ලදී.` : `Removed "${removed.title}".`);
            appliedCount++;
          }
        } else {
          notes.push(
            isSi
              ? `"${a.title || a.id || 'නොදන්නා'}" ඉවත් කළ හැකි කොටසක් හමු නොවීය.`
              : `Could not find a removable block matching "${a.title || a.id || 'unknown'}".`
          );
        }
        break;
      }

      case 'reorder': {
        const list = day[day.track] || [];
        const blk = findTargetBlock(list, a.id, a.title, { preferMovable: true });
        if (blk && !isImmutableClass(blk)) {
          const dir = a.direction === 'down' ? 'down' : 'up';
          const res = reorderBlockStep(dayKey, blk.id, dir, db, plan);
          if (res.moved) {
            summary.push(
              isSi
                ? `"${blk.title}" එක් ස්ථානයක් ${dir === 'up' ? 'ඉහළට' : 'පහළට'} ගෙන යන ලදී (${formatMin12(res.newStart ?? blk.start, lang)}).`
                : `Moved "${blk.title}" 1 slot ${dir} (${formatMin12(res.newStart ?? blk.start, lang)}).`
            );
            appliedCount++;
          } else {
            notes.push(
              res.reason ||
                (isSi
                  ? `"${blk.title}" ${dir === 'up' ? 'ඉහළට' : 'පහළට'} ගෙන යා නොහැකි විය.`
                  : `Could not move "${blk.title}" ${dir}.`)
            );
          }
        } else {
          notes.push(
            isSi
              ? `"${a.title || a.id || 'නොදන්නා'}" ගෙන යා හැකි කොටසක් හමු නොවීය.`
              : `Could not find a movable block matching "${a.title || a.id || 'unknown'}".`
          );
        }
        break;
      }

      case 'move': {
        const list = day[day.track] || [];
        const blk = findTargetBlock(list, a.id, a.title, { preferMovable: true });
        if (blk && !isImmutableClass(blk)) {
          if (a.direction === 'up' || a.direction === 'down') {
            const res = reorderBlockStep(dayKey, blk.id, a.direction, db, plan);
            if (res.moved) {
              summary.push(
                isSi
                  ? `"${blk.title}" එක් ස්ථානයක් ${a.direction === 'up' ? 'ඉහළට' : 'පහළට'} ගෙන යන ලදී (${formatMin12(res.newStart ?? blk.start, lang)}).`
                  : `Moved "${blk.title}" 1 slot ${a.direction} (${formatMin12(res.newStart ?? blk.start, lang)}).`
              );
              appliedCount++;
            } else {
              notes.push(
                res.reason ||
                  (isSi
                    ? `"${blk.title}" ${a.direction === 'up' ? 'ඉහළට' : 'පහළට'} ගෙන යා නොහැකි විය.`
                    : `Could not move "${blk.title}" ${a.direction}.`)
              );
            }
            break;
          }
          const dur = blk.ideal || Math.max(15, blk.end - blk.start);
          const buf = getEffectiveBreakMin(day, db, plan);
          let targetStart: number | null = null;
          if (a.start) {
            targetStart = parseClockStr(a.start, dayKey);
          } else if (a.after) {
            const ref = findTargetBlock(list, a.after, a.after);
            if (ref) {
              const postRecovery = isImmutableClass(ref) && ref.end - ref.start >= 180 ? 15 : buf;
              targetStart = ref.end + postRecovery;
            }
          } else if (a.before) {
            const ref = findTargetBlock(list, a.before, a.before);
            if (ref) {
              targetStart = Math.max(255, ref.start - buf - dur);
            }
          }
          if (targetStart !== null) {
            const immutables = list
              .filter((c) => c.id !== blk.id && isImmutableClass(c) && c.status !== 'missed')
              .sort((x, y) => x.start - y.start);
            for (const cls of immutables) {
              const postRecovery = cls.end - cls.start >= 180 ? 15 : buf;
              if (targetStart < cls.end + postRecovery && targetStart + dur > cls.start - buf) {
                targetStart = cls.end + postRecovery;
              }
            }
            blk.was = blk.was || [blk.start, blk.end];
            blk.start = targetStart;
            blk.end = targetStart + dur;
            if (a.pin === false) {
              delete blk.pin;
              const movable = list
                .filter((x) => !isImmutableClass(x) && ['pending', 'paused', 'unscheduled'].includes(x.status))
                .sort((x, y) => x.start - y.start);
              movable.forEach((x, idx) => {
                x.order = idx;
              });
            } else {
              blk.pin = true;
            }
            if (blk.status === 'unscheduled') blk.status = 'pending';
            delete blk.reason;
            packDaySchedule(dayKey, db, plan, { pullFromNow: false });
            summary.push(
              isSi
                ? `"${blk.title}" ${formatMin12(blk.start, lang)} වෙත ${blk.pin ? 'ගෙන ගොස් අගුළු දමන ලදී' : 'ගෙන යන ලදී'}.`
                : `${blk.pin ? 'Moved & pinned' : 'Moved'} "${blk.title}" to ${formatMin12(blk.start, lang)}.`
            );
            appliedCount++;
          } else {
            notes.push(
              isSi
                ? `"${blk.title}" ගෙන යාමට ඉලක්ක වේලාව හඳුනාගත නොහැකි විය.`
                : `Could not resolve target time for moving "${blk.title}".`
            );
          }
        } else {
          notes.push(
            isSi
              ? `"${a.title || a.id || 'නොදන්නා'}" ගෙන යා හැකි කොටසක් හමු නොවීය.`
              : `Could not find a movable block matching "${a.title || a.id || 'unknown'}".`
          );
        }
        break;
      }

      case 'resize': {
        const list = day[day.track] || [];
        const blk = findTargetBlock(list, a.id, a.title, { preferMovable: true });
        if (blk && !isImmutableClass(blk) && a.minutes) {
          const dur =
            blk.cat === 'class_session'
              ? clamp(Math.round(a.minutes / 30) * 30, 60, 600)
              : clamp(Math.round(a.minutes), 15, 360);
          blk.ideal = dur;
          blk.end = blk.start + dur;
          packDaySchedule(dayKey, db, plan, { pullFromNow: false });
          summary.push(
            isSi
              ? `"${blk.title}" කාලසීමාව මිනිත්තු ${dur} ලෙස වෙනස් කරන ලදී.`
              : `Resized "${blk.title}" to ${dur}m.`
          );
          appliedCount++;
        } else {
          notes.push(
            isSi
              ? `"${a.title || a.id || 'නොදන්නා'}" ප්‍රමාණය වෙනස් කළ හැකි කොටසක් හමු නොවීය.`
              : `Could not find a resizable block matching "${a.title || a.id || 'unknown'}".`
          );
        }
        break;
      }

      case 'skip': {
        const list = day[day.track] || [];
        const blk = findTargetBlock(list, a.id, a.title, { preferMovable: true });
        if (blk && !isImmutableClass(blk)) {
          blk.status = 'missed';
          blk.skippedAt = clockNowMs();
          blk.needsTrade = true;
          packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
          summary.push(
            isSi
              ? `"${blk.title}" මඟහැරුණු ලෙස සලකුණු කෙරිණි (ලකුණු ${TRADE_COST} කින් මුදාගත හැක).`
              : `Marked "${blk.title}" missed (${TRADE_COST} XP unlock required).`
          );
          appliedCount++;
        } else {
          notes.push(
            isSi
              ? `"${a.title || a.id || 'නොදන්නා'}" මඟහැරුණු ලෙස සලකුණු කිරීමට කොටසක් හමු නොවීය.`
              : `Could not find a block to mark missed matching "${a.title || a.id || 'unknown'}".`
          );
        }
        break;
      }

      case 'rollover': {
        const moved = rolloverBlocksToTomorrow(db, dayKey, plan);
        summary.push(
          isSi
            ? moved > 0
              ? `අතිරික්ත කොටස් ${moved} ක් හෙට දිනට ගෙන යන ලදී.`
              : 'හෙට දිනට ගෙන යාමට අතිරික්ත කොටස් නොතිබුණි.'
            : moved > 0
              ? `Rolled ${moved} overflow block${moved === 1 ? '' : 's'} cleanly to tomorrow.`
              : 'No overflow blocks needed rolling over.'
        );
        appliedCount++;
        break;
      }

      case 'replan': {
        if (getEffectiveIntensity(day, db) === 'hard' && day.hardcoreHours) {
          adjustScheduleForHardcoreHours(dayKey, day.hardcoreHours, db, plan);
        } else {
          packDaySchedule(dayKey, db, plan, { pullFromNow: isToday });
        }
        summary.push(
          isSi ? 'ඉතිරි කොටස් පවතින නිදහස් කාලයන් තුළ සකසන ලදී.' : 'Re-packed remaining blocks into available free slots.'
        );
        appliedCount++;
        break;
      }

      default:
        break;
    }
  }

  // Count non-block-lookup actions (exam_prep, hardcore_hours, mode, etc.) as applied when summary was recorded
  if (appliedCount === 0 && summary.length > 0) {
    appliedCount = summary.length;
  }

  return { summary, notes, focusDate, appliedCount };
}
