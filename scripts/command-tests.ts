import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { curriculum, focus, planning, practice, profile, progress } from '../src/commands/index.ts';
import { ensureDayRecord, sanitizeWorklogDB } from '../src/lib/migrate.ts';
import { buildEffectivePlan, createEmptyWorklogDb } from '../src/lib/planImport.ts';
import { appendAuditChainEntry } from '../src/lib/trustAndGraph.ts';
import { setNowProvider } from '../src/lib/time.ts';
import { computeStats, computeWeeklySprintStats, getBlockXpDelta } from '../src/lib/xp.ts';
import type { PlanConfig, ScheduleBlock, WorklogDB } from '../src/types.ts';

const FIXED_MS = 1796185800000; // 2026-12-02 10:00:00+05:30 approx (matches characterization golden)
const TODAY_KEY = '2026-12-02';

const seedRaw = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'seed-db.json'), 'utf8')
);
const planRaw = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'plan.json'), 'utf8')
);
const sylRaw = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'syllabus.json'), 'utf8')
);
const BASE_PLAN: PlanConfig = buildEffectivePlan(planRaw, sylRaw);

function cloneSeed(): { db: WorklogDB; plan: PlanConfig } {
  const plan = structuredClone(BASE_PLAN);
  const db = sanitizeWorklogDB(structuredClone(seedRaw), plan, { preserveRunningTimers: false });
  return { db, plan };
}

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    setNowProvider(() => FIXED_MS);
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  } finally {
    setNowProvider(null);
  }
}

async function main() {
  await test('C1. curriculum commands cover branching across marks, checks & years', () => {
    const { db } = cloneSeed();
    const unitId = BASE_PLAN.units[0]?.id || 'm_alg';

    curriculum.toggleTheoryUnit(db, { unitId });
    const afterFirst = Boolean(db.theoryUnits[unitId]);
    curriculum.toggleTheoryUnit(db, { unitId });
    assert.equal(Boolean(db.theoryUnits[unitId]), !afterFirst);

    curriculum.toggleLessonCheck(db, { unitId, level: 'L1' });
    assert.equal(db.lessonChecks[`${unitId}:L1`], true);

    curriculum.syncPaperSectionToUnit(db, { section: 'mcq', unitId, year: '2024', got: 40, total: 50 });
    curriculum.syncPaperSectionToUnit(db, { section: 'structured', unitId, year: 2024, got: 30, total: 40 });
    curriculum.syncPaperSectionToUnit(db, { section: 'essay', unitId, year: '2024', got: 45, total: 60 });
    assert.deepEqual(db.unitMarks[unitId]['2024'], { mg: 40, mt: 50, sg: 30, st: 40, eg: 45, et: 60 });

    curriculum.saveUnitMarksYear(db, {
      unitId,
      year: 2025,
      entry: { mg: 10, mt: 20, sg: 15, st: 20, eg: 20, et: 25 },
    });
    assert.ok(db.unitMarks[unitId]['2025']);
    curriculum.deleteUnitMarksYear(db, { unitId, year: 2025 });
    assert.equal(db.unitMarks[unitId]['2025'], undefined);
    curriculum.deleteUnitMarksYear(db, { unitId: 'nonexistent_unit', year: 2025 });

    const blank = createEmptyWorklogDb();
    curriculum.updatePaperYears(blank, { startYear: 2015, endYear: 2026 });
    assert.equal(blank.routineBlueprint?.paperYearStart, 2015);
    assert.equal(blank.routineBlueprint?.paperYearEnd, 2026);
    curriculum.updatePaperYears(db, { startYear: 2005, endYear: 2025 });
    assert.equal(db.routineBlueprint?.paperYearStart, 2005);
  });

  await test('C2. focus commands cover auto-pilot, penalties, distractions, N-of-1 & bookmarks', () => {
    const { db, plan } = cloneSeed();

    focus.logAutoPilotDecision(db, {
      ts: FIXED_MS,
      actionTitle: 'Enable rain',
      reason: 'Dipping',
      prevSnapshot: {
        layers: { rain: 0, cafe: 0, fan: 0, fireplace: 0 },
        binauralPreset: 'off',
      },
    });
    assert.equal(db.autoPilotLog?.length, 1);
    const decisionId = db.autoPilotLog![0].id;
    focus.undoAutoPilotDecision(db, { decisionId });
    assert.equal(db.autoPilotLog![0].undone, true);

    focus.toggleCognitiveAutoPilot(db);
    assert.equal(db.cognitiveAutoPilot, true);

    const pen = focus.recordTabSwitchPenalty(db, plan, {
      rawPenalty: 20,
      awaySec: 18,
      activeGuardLabel: 'Paper Session',
    });
    assert.ok(pen > 0 && (db.xpPenalty || 0) >= pen);

    focus.addDistraction(db, { item: { id: 'd1', text: 'Check notes', createdAt: FIXED_MS, resolved: false } });
    focus.addDistraction(db, { item: { id: 'd2', text: 'Hydrate', createdAt: FIXED_MS, resolved: false } });
    focus.toggleDistractionResolved(db, { id: 'd1' });
    assert.equal(db.distractions?.find((d) => d.id === 'd1')?.resolved, true);
    assert.equal(db.distractions?.find((d) => d.id === 'd2')?.resolved, false);
    focus.deleteDistraction(db, { id: 'd2' });
    assert.equal(db.distractions?.length, 1);

    focus.addNOf1Trial(db, {
      entry: { id: 't1', arm: 'binaural_40hz', scorePct: 82, durationMin: 45, ts: FIXED_MS },
    });
    assert.equal(db.nOf1Trials?.length, 1);
    focus.clearNOf1Trials(db);
    assert.equal(db.nOf1Trials?.length, 0);

    focus.addPortalBookmark(db, { item: { id: 'b1', label: 'Desmos', url: 'https://www.desmos.com', mode: 'embed' } });
    assert.equal(db.portalBookmarks?.length, 1);
    focus.removePortalBookmark(db, { id: 'b1' });
    assert.equal(db.portalBookmarks?.length, 0);
  });

  await test('C3. planning commands cover day controls, custom blocks, paper sessions & breaks', () => {
    const { db, plan } = cloneSeed();
    const futureKey = '2026-12-03';

    planning.quickAddStudyBlock(db, plan, {
      targetDate: TODAY_KEY,
      isTodayTarget: true,
      nowMin: 600,
      title: 'Quick Physics Drill',
    });
    planning.quickAddStudyBlock(db, plan, {
      targetDate: futureKey,
      isTodayTarget: false,
      nowMin: 600,
      title: 'Future Revision',
      durMin: 30,
    });
    assert.ok(db.days[TODAY_KEY]?.[db.days[TODAY_KEY].track]?.some((b) => b.title === 'Quick Physics Drill'));
    assert.ok(db.days[futureKey]?.[db.days[futureKey].track]?.some((b) => b.title === 'Future Revision'));

    planning.setTrack(db, plan, { date: TODAY_KEY, track: 'class' });
    assert.equal(db.days[TODAY_KEY].track, 'class');
    planning.setTrack(db, plan, { date: TODAY_KEY, track: 'home' });
    assert.equal(db.days[TODAY_KEY].track, 'home');

    planning.setIntensity(db, plan, { date: TODAY_KEY, mode: 'hard' });
    assert.equal(db.intensity, 'hard');
    planning.setIntensity(db, plan, { date: TODAY_KEY, mode: 'normal' });
    assert.equal(db.intensity, 'normal');

    planning.setFocus(db, plan, { date: TODAY_KEY, focus: 'paper' });
    assert.equal(db.focus, 'paper');
    planning.setBreakLen(db, plan, { date: TODAY_KEY, min: 15 });
    assert.equal(db.breakMin, 15);
    planning.setHardcoreHours(db, plan, { date: TODAY_KEY, hours: 8 });
    planning.setSleepCutoff(db, plan, { date: TODAY_KEY, min: 1380 });
    planning.setIntensity(db, plan, { date: TODAY_KEY, mode: 'hard' });
    planning.setSleepCutoff(db, plan, { date: TODAY_KEY, min: 1350 });

    const addedPinned = planning.addCustomBlock(db, plan, {
      date: TODAY_KEY,
      title: 'Pinned Mock',
      cat: 'maths_practice',
      unit: null,
      durMin: 45,
      startStr: '11:00',
      pin: true,
    });
    assert.ok(addedPinned.start >= 0);

    planning.startPaperHubSession(db, plan, {
      targetDate: TODAY_KEY,
      isTodayTarget: true,
      paperId: 'p_2022_phys',
      title: '2022 Physics Paper I',
      mappedCat: 'physics_practice',
      durationMin: 60,
    });
    const getTodayBlocks = () => db.days[TODAY_KEY][db.days[TODAY_KEY].track] || [];
    const activePaperBlock = getTodayBlocks().find((b) => b.paperHubId === 'p_2022_phys');
    assert.equal(activePaperBlock?.status, 'running');

    // Restart same paper session (existing branch)
    planning.startPaperHubSession(db, plan, {
      targetDate: TODAY_KEY,
      isTodayTarget: true,
      paperId: 'p_2022_phys',
      title: '2022 Physics Paper I',
      mappedCat: 'physics_practice',
      durationMin: 50,
    });
    assert.equal(activePaperBlock?.ideal, 50);

    planning.takeBreak(db, plan, { date: TODAY_KEY, minutes: 10 });
    const brkBlock = getTodayBlocks().find((b) => b.cat === 'adaptive_buffer' && b.status === 'running');
    if (brkBlock) {
      assert.equal(planning.extendBreak(db, plan, { blockId: brkBlock.id, extraMin: 5, fallbackNowMin: 600 }), true);
      planning.expireBreak(db, plan, { dayKey: TODAY_KEY, blockId: brkBlock.id });
    }
    assert.equal(planning.extendBreak(db, plan, { blockId: 'missing_blk', extraMin: 5, fallbackNowMin: 600 }), false);

    // scheduleDistractionSlot resolves distraction item after placement
    focus.addDistraction(db, { item: { id: 'dist_1', text: 'Call tutor', createdAt: FIXED_MS, resolved: false } });
    planning.scheduleDistractionSlot(db, plan, {
      date: TODAY_KEY,
      distractionId: 'dist_1',
      text: 'Call tutor',
      durMin: 10,
    });
    assert.equal(db.distractions?.find((x) => x.id === 'dist_1')?.resolved, true);

    planning.packDay(db, plan, { date: TODAY_KEY });
    planning.rolloverOverflow(db, plan, { date: TODAY_KEY });
    planning.endDay(db, plan, { date: futureKey });
  });

  await test('C4. planning performBlockAction & unlockBlock cover start/early-done/done/undo/miss/delete/unlock', () => {
    const { db, plan } = cloneSeed();
    const day = ensureDayRecord(db, TODAY_KEY, plan);
    const list = day[day.track] || [];
    const target = list.find((b) => b.cat !== 'class_session' && b.cat !== 'adaptive_buffer' && b.status === 'pending');
    assert.ok(target, 'expected a pending flexible block on today in seed');

    const missRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: 'missing_id', action: 'start' });
    assert.equal(missRes.ok, false);

    const startRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'start' });
    assert.equal(startRes.ok, true);
    assert.equal(startRes.sound, 'start');

    const earlyDone = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'done' });
    assert.equal(earlyDone.ok, false);
    assert.equal(earlyDone.toast?.kind, 'blocked_early');

    const trimRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'trim_runaway' });
    assert.equal(trimRes.ok, true);
    assert.equal(trimRes.toast?.kind, 'trimmed');

    const doneRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'done' });
    assert.equal(doneRes.ok, true);
    assert.equal(doneRes.toast?.kind, 'completed_work');
    assert.ok(doneRes.pendingAuditEntry);

    const undoRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'undo' });
    assert.equal(undoRes.ok, true);
    assert.equal(undoRes.toast?.kind, 'undone_penalized');

    const missedRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'miss' });
    assert.equal(missedRes.ok, true);
    assert.equal(target.status, 'missed');

    const unlockRes = planning.unlockBlock(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: target.id,
      isToday: true,
      nowMin: 615,
    });
    assert.equal(unlockRes.unlocked, true);
    assert.equal(unlockRes.isFreeRestore, false);

    const missingUnlock = planning.unlockBlock(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'missing',
      isToday: true,
      nowMin: 615,
    });
    assert.equal(missingUnlock.unlocked, false);

    const delRes = planning.performBlockAction(db, plan, { selectedDate: TODAY_KEY, blockId: target.id, action: 'delete' });
    assert.equal(delRes.ok, true);
    assert.equal(delRes.toast?.kind, 'deleted_penalized');
  });

  await test('C5. practice commands cover attempts, FSRS, formulas, mocks, OMR & dictionary', () => {
    const { db } = cloneSeed();
    const prevChain = appendAuditChainEntry(db.auditChain, 'practice', 'Seed', FIXED_MS);

    practice.recordPracticeAttempt(db, { confidencePct: 80, correct: true });
    practice.recordPracticeAttempt(db, {
      confidencePct: 90,
      correct: false,
      mistakeEntry: {
        id: 'mk1',
        subject: 'Physics',
        topic: 'Mechanics',
        prompt: 'v=?',
        userAns: '2',
        expectedAns: '4',
        errorType: 'sign_error',
        reason: 'Wrong sign',
        createdAt: FIXED_MS,
      },
    });
    assert.equal(db.confidenceSamples?.length, 2);
    assert.equal(db.mistakeNotebook?.length, 1);

    practice.recordMentalMathDrill(db, { nextElo: { arithmetic: 1210, squares: 1200, logs: 1200, units: 1200 } });
    assert.equal(db.mentalMathElo?.arithmetic, 1210);

    const card = {
      id: 'fc1',
      subject: 'Physics',
      front: 'F=ma',
      back: 'Newton 2nd law',
      stability: 1,
      difficulty: 4,
      elapsedDays: 0,
      scheduledDays: 1,
      reps: 1,
      lapses: 0,
      state: 'learning' as const,
      dueAt: FIXED_MS + 86400000,
    };
    practice.rateFsrsCard(db, { updatedCard: card, rating: 3, nextChain: prevChain });
    practice.rateFsrsCard(db, { updatedCard: { ...card, reps: 2 }, rating: 1, nextChain: prevChain });
    assert.equal(db.fsrsCards?.find((c) => c.id === 'fc1')?.reps, 2);

    practice.prependFsrsCards(db, { cards: [] });
    practice.prependFsrsCards(db, { cards: [{ ...card, id: 'fc2' }] });
    assert.ok(db.fsrsCards?.some((c) => c.id === 'fc2'));

    practice.clearMistakeNotebook(db);
    assert.equal(db.mistakeNotebook?.length, 0);

    const fCard = { id: 'fm1', subject: 'Physics', title: 'KE', formula: '0.5mv^2', pinned: false };
    practice.addFormulaCard(db, { card: fCard });
    practice.toggleFormulaPin(db, { card: fCard });
    assert.equal(db.formulaCards?.find((c) => c.id === 'fm1')?.pinned, true);
    practice.toggleFormulaPin(db, { card: { ...fCard, id: 'fm_new' } });
    practice.deleteFormulaCard(db, { cardId: 'fm1' });
    assert.equal(db.formulaCards?.some((c) => c.id === 'fm1'), false);

    practice.addMockExamSet(db, {
      set: { id: 'ms1', title: 'Mock 1', subject: 'Physics', durationMin: 60, questions: [], custom: true },
      maxCount: 2,
    });
    assert.equal(db.mockExamSets?.length, 1);
    practice.deleteMockExamSet(db, { setId: 'ms1' });
    assert.equal(db.mockExamSets?.length, 0);

    practice.toggleSavedDictionaryWord(db, { word: '   ' });
    practice.toggleSavedDictionaryWord(db, { word: 'Entropy' });
    assert.deepEqual(db.dictionarySavedWords, ['entropy']);
    practice.toggleSavedDictionaryWord(db, { word: 'entropy' });
    assert.deepEqual(db.dictionarySavedWords, []);
  });

  await test('C6. profile & progress commands cover settings, tools, classes, term tests & audit signing', () => {
    const { db, plan } = cloneSeed();

    profile.toggleLanguage(db);
    assert.equal(db.language, 'si');
    profile.setLanguage(db, { language: 'en' });
    assert.equal(db.language, 'en');

    profile.enableTools(db, {
      toolIds: ['formula_sheet', 'omr_sheet'],
      defaultToolIds: ['sleep_detector'],
      enableExperimental: true,
    });
    assert.equal(db.experimentalFeaturesEnabled, true);
    assert.ok(db.enabledTools?.includes('omr_sheet'));

    profile.setTheme(db, { themeId: 'daylight' });
    assert.equal(db.appearance?.themeId, 'daylight');
    profile.updateWorkspaceDefaults(db, plan, {
      date: TODAY_KEY,
      patch: { soundMuted: true, intensity: 'hard', focus: 'theory', breakMin: 12, sleepCutoffMin: 1360 },
    });
    assert.equal(db.soundMuted, true);
    assert.equal(db.focus, 'theory');

    profile.updateUserProfile(db, { profile: { displayName: 'Scholar One' } });
    assert.equal(db.userProfile?.displayName, 'Scholar One');
    profile.updateUserProfile(db, { profile: null });
    assert.equal(db.userProfile, undefined);

    progress.updateDayLog(db, plan, {
      date: TODAY_KEY,
      patch: { questionsDone: 42, extraFullPapers: 1, notes: 'Good session' },
    });
    assert.equal(db.days[TODAY_KEY].questionsDone, 42);

    progress.addPaperClass(db, { group: { name: 'Mastery', subject: 'physics' } });
    const clsId = db.paperClasses![db.paperClasses!.length - 1].id;
    progress.addPaperClassEntry(db, {
      classId: clsId,
      entry: { paperName: 'Paper 1', date: TODAY_KEY, got: 75, total: 100 },
    });
    const entryId = db.paperClasses!.find((c) => c.id === clsId)!.entries[0].id;
    progress.deletePaperClassEntry(db, { classId: clsId, entryId });
    assert.equal(db.paperClasses!.find((c) => c.id === clsId)!.entries.length, 0);
    progress.deletePaperClass(db, { classId: clsId });

    progress.updateTermTest(db, { term: 4, patch: { maths: { got: 88, total: 100 } } });
    assert.equal(db.termTests?.find((t) => t.term === 4)?.label, 'Grade 13 · Term 1');
    progress.updateTermTest(db, { term: 4, patch: { notes: 'Reviewed' } });
    assert.equal(db.termTests?.find((t) => t.term === 4)?.notes, 'Reviewed');

    const chain = appendAuditChainEntry(undefined, 'practice', 'Test', FIXED_MS);
    progress.setAuditChain(db, { chain });
    progress.applySignedAuditEntry(db, { signed: { ...chain[0], sig: 'abc', alg: 'Ed25519' } });
    assert.equal(db.auditChain?.[0].sig, 'abc');
  });

  await test('C7. coach commands handle goal/date replans, strength targets, sleep logs, weekly review & undo', () => {
    const { db, plan } = cloneSeed();

    const prevDate = db.routineBlueprint?.targetExamDate;
    const dateRec = planning.updateCoachGoals(db, plan, {
      targetExamDate: '2027-01-20',
      subjectTargetMarks: { maths: 88, physics: 82 },
      runwayWeights: { learn: 35, practice: 35, simulation: 20, taper: 10 },
      minSleepHours: 7.5,
    });
    assert.ok(dateRec);
    assert.equal(dateRec.trigger, 'deadline_changed');
    assert.equal(db.routineBlueprint?.targetExamDate, '2027-01-20');
    assert.equal(db.routineBlueprint?.subjectTargetMarks?.maths, 88);
    assert.equal(db.minSleepHours, 7.5);
    assert.equal(planning.undoCoachReplan(db).ok, true);
    assert.equal(db.routineBlueprint?.targetExamDate, prevDate);

    planning.updateCoachGoals(db, plan, {
      targetExamDate: '2027-01-20',
      subjectTargetMarks: { maths: 88, physics: 82 },
      runwayWeights: { learn: 35, practice: 35, simulation: 20, taper: 10 },
      minSleepHours: 7.5,
    });

    planning.addStrengthTarget(db, plan, {
      name: 'Pull-ups',
      unit: 'reps',
      currentValue: 6,
      targetValue: 12,
      targetDate: '2027-01-15',
    });
    const stId = db.strengthTargets![0].id;
    assert.equal(db.strengthTargets![0].title, 'Pull-ups');

    planning.logStrengthProgress(db, plan, { targetId: stId, value: 8 });
    assert.equal(db.strengthTargets![0].currentValue, 8);
    assert.equal(db.lastCoachReplan?.trigger, 'mark_logged');

    const sleepRes = planning.logSleepNight(db, plan, { bedtimeMin: 1500, dayKey: TODAY_KEY });
    assert.equal(sleepRes.sleepRecord.shortNight, true);
    assert.equal(sleepRes.replan?.trigger, 'sleep_overrun');

    const undoRes = planning.undoCoachReplan(db);
    assert.equal(undoRes.ok, true);
    assert.equal(db.lastCoachReplan?.undone, true);

    const revRec = planning.runWeeklyReview(db, plan);
    assert.equal(revRec?.trigger, 'weekly_review');

    planning.deleteStrengthTarget(db, plan, { targetId: stId });
    assert.equal(db.strengthTargets?.length, 0);
  });

  await test('C8. behavioral upgrades: ifCue, 2m ignition, theory retrieval gate, recovery quests & body check-in', () => {
    const { db, plan } = cloneSeed();
    const unitId = plan.units.find((u) => u.subject === 'maths')?.id || 'm_alg';
    db.theoryUnits[unitId] = false;

    planning.addCustomBlock(db, plan, {
      date: TODAY_KEY,
      cat: 'maths_theory',
      unit: unitId,
      title: 'Matrices Quick Theory',
      durMin: 45,
      pin: false,
      ifCue: 'After afternoon coffee, open desk notes immediately',
    });

    const todayDay = ensureDayRecord(db, TODAY_KEY, plan);
    const trackList = todayDay[todayDay.track] || [];
    const blk = trackList.find((b) => b.title === 'Matrices Quick Theory')!;
    assert.ok(blk, 'expected newly added custom theory block');
    assert.equal(blk.ifCue, 'After afternoon coffee, open desk notes immediately');

    // 2-Minute Ignition starts the block immediately and flags ignited2m
    const igniteRes = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: blk.id,
      action: 'ignite_2m',
    });
    assert.equal(igniteRes.ok, true);
    assert.equal(igniteRes.toast?.kind, 'started');
    assert.equal(igniteRes.toast?.ignited2m, true);
    assert.equal(blk.ignited2m, true);
    assert.equal(blk.status, 'running');

    // Simulate 30m elapsed before finishing without retrieval response
    blk.elapsedSec = 1800;
    blk.lastStartedAt = FIXED_MS;
    const doneRes = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: blk.id,
      action: 'done',
    });
    assert.equal(doneRes.ok, true);
    assert.equal(doneRes.toast?.kind, 'completed_work');
    assert.equal(doneRes.toast?.retrievalPending, true);
    assert.ok((doneRes.toast?.withheldXp || 0) > 0);
    assert.equal(blk.retrievalCheck?.required, true);
    assert.equal(blk.retrievalCheck?.verified, false);
    assert.equal(Boolean(db.theoryUnits[unitId]), false, 'theory unit mastery stays locked until retrieval verified');
    const pendingXp = getBlockXpDelta(blk);

    // Too-short recall fails
    const failVerify = planning.verifyTheoryRetrieval(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: blk.id,
      response: 'short',
    });
    assert.equal(failVerify.ok, false);
    assert.equal(failVerify.reason, 'too_short');

    // Valid recall unlocks full XP & theory unit credit
    const okVerify = planning.verifyTheoryRetrieval(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: blk.id,
      response: 'det(AB) = det(A) * det(B) and inverse exists iff det != 0',
    });
    assert.equal(okVerify.ok, true);
    assert.ok(okVerify.unlockedXp > 0);
    assert.equal(blk.retrievalCheck?.verified, true);
    assert.equal(db.theoryUnits[unitId], true);
    assert.ok(getBlockXpDelta(blk) > pendingXp);

    // Claiming an unlocked recovery quest reduces xpPenalty offset
    db.xpPenalty = 400;
    db.sleepLogs = {
      ...(db.sleepLogs || {}),
      '2026-12-01': { date: '2026-12-01', bedtimeMin: 1360, plannedCutoffMin: 1380, wakeMin: 360, sleepHours: 7.4, overrunMin: 0, shortNight: false },
      '2026-11-30': { date: '2026-11-30', bedtimeMin: 1360, plannedCutoffMin: 1380, wakeMin: 360, sleepHours: 7.5, overrunMin: 0, shortNight: false },
      '2026-11-29': { date: '2026-11-29', bedtimeMin: 1360, plannedCutoffMin: 1380, wakeMin: 360, sleepHours: 7.2, overrunMin: 0, shortNight: false },
    };
    const beforePenalty = computeStats(db, plan).xpPenalty;
    const claimRes = planning.claimRecoveryQuest(db, plan, {
      questId: 'rq_sleep_3',
      todayKey: TODAY_KEY,
    });
    assert.equal(claimRes.ok, true);
    assert.equal(claimRes.xpRecovered, 150);
    assert.equal(computeStats(db, plan).xpPenalty, beforePenalty - 150);
    const dupClaim = planning.claimRecoveryQuest(db, plan, {
      questId: 'rq_sleep_3',
      todayKey: TODAY_KEY,
    });
    assert.equal(dupClaim.ok, false);

    // Body check-in updates & clamps cleanly via updateDayLog
    progress.updateDayLog(db, plan, {
      date: TODAY_KEY,
      patch: {
        bodyCheckIn: {
          weightKg: 72.44,
          proteinGrams: 120,
          calorieDeficitHit: true,
          overloadBeatLast: true,
        },
      },
    });
    assert.equal(db.days[TODAY_KEY].bodyCheckIn?.weightKg, 72.4);
    assert.equal(db.days[TODAY_KEY].bodyCheckIn?.proteinGrams, 120);
    assert.equal(db.days[TODAY_KEY].bodyCheckIn?.calorieDeficitHit, true);
    assert.equal(db.days[TODAY_KEY].bodyCheckIn?.overloadBeatLast, true);
    assert.equal(db.days[TODAY_KEY].fitnessLog?.weightKg, 72.4);
    assert.equal(db.userProfile?.bodyWeightKg, 72.4);
  });

  await test('C9. Paper completion gate (50% skip vs 100% + speedRatio + Speed Drill), ignite_2m, FSRS theory verify & error-fix resolution', () => {
    const { db, plan } = cloneSeed();
    db.academicProfile = {
      setupCompleted: true,
      educationLevel: 'al',
      subjects: ['maths', 'physics', 'chemistry'],
    };
    const u0 = plan.units[0];
    assert.ok(u0);

    const mkBlock = (
      id: string,
      start: number,
      end: number,
      cat: 'maths_practice' | 'physics_theory' | 'recall',
      elapsedSec: number
    ): ScheduleBlock => ({
      id,
      start,
      end,
      orig: [start, end] as [number, number],
      ideal: end - start,
      cat,
      unit: u0.id,
      stage: null,
      status: 'pending',
      elapsedSec,
      title: id,
    });

    // Paper 1: skipped marks -> 50% XP
    const pSkip: ScheduleBlock = { ...mkBlock('p_skip', 480, 540, 'maths_practice', 3600), unit: null, isPaper: true };
    // Paper 2: logged marks (<75% + over time -> speedRatio > 1.05 + mistakeNotebook + Speed Drill)
    const pFull: ScheduleBlock = { ...mkBlock('p_full', 550, 610, 'maths_practice', 4200), isPaper: true };
    // Ignition + FSRS theory completion block
    const thBlk: ScheduleBlock = mkBlock('th_fsrs', 630, 690, 'physics_theory', 3600);
    // Mistake recall resolution block
    db.mistakeNotebook = [
      {
        id: 'mk_res_1',
        subject: 'physics',
        topic: u0.title,
        unitId: u0.id,
        prompt: 'Forgot unit conversion',
        userAns: '10',
        expectedAns: '100',
        errorType: 'unit_slip',
        reason: 'Forgot unit conversion',
        createdAt: FIXED_MS - 48 * 3600 * 1000,
        resolved: false,
      },
    ];
    const mkBlk = { ...mkBlock('mk_fix_blk', 700, 720, 'recall', 1200), mistakeIds: ['mk_res_1'] };

    db.days[TODAY_KEY] = ensureDayRecord(db, TODAY_KEY, plan);
    db.days[TODAY_KEY].track = 'home';
    db.days[TODAY_KEY].home = [pSkip, pFull, thBlk, mkBlk];

    // Skipped marks gives 50% XP
    const rSkip = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'p_skip',
      action: 'done',
      paperCompletion: { skipped: true },
    });
    assert.equal(rSkip.ok, true);
    assert.equal(pSkip.paperGate?.skipped, true);
    assert.equal(getBlockXpDelta(pSkip), Math.round((60 * 10 + 180) * 0.5));

    // Logged marks < 75% and speedRatio > 1.05 logs attempt + mistake + Speed Drill
    const rFull = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'p_full',
      action: 'done',
      paperCompletion: {
        got: 68,
        total: 100,
        unitId: u0.id,
        mistakeReason: 'Integration limits inverted',
        fixRule: 'Always substitute upper bound first',
      },
    });
    assert.equal(rFull.ok, true);
    assert.equal(pFull.paperGate?.skipped, false);
    assert.ok((pFull.paperGate?.speedRatio || 0) > 1.05);
    assert.ok((db.paperAttempts || []).some((a) => a.totalGot === 68 && a.totalMax === 100 && (a.speedRatio || 0) > 1.05));
    assert.ok((db.mistakeNotebook || []).some((m) => m.fixRule === 'Always substitute upper bound first'));
    const allScheduled = [
      ...(db.days[TODAY_KEY]?.home || []),
      ...(db.days['2026-12-03']?.home || []),
    ];
    const drill = allScheduled.find((b) => b.speedDrillSourceId === 'blk:p_full');
    assert.ok(drill, 'Timed Speed Drill should be auto-enqueued for slow/low-score paper');
    assert.ok((drill?.ideal || 60) < 60, 'Speed Drill cap should be tighter than original 60m');

    // ignite_2m sets ignitionMode = true, FSRS card verifies theory completion
    const rIgnite = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'th_fsrs',
      action: 'ignite_2m',
    });
    assert.equal(rIgnite.ok, true);
    assert.equal(thBlk.ignitionMode, true);
    assert.equal(thBlk.ignited2m, true);

    const rTh = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'th_fsrs',
      action: 'done',
      fsrsCard: {
        front: 'State Newton second law in momentum form',
        back: 'F = dp/dt',
      },
    });
    assert.equal(rTh.ok, true);
    assert.equal(thBlk.retrievalCheck?.verified, true);
    assert.equal(db.theoryUnits[u0.id], true);
    assert.ok((db.fsrsCards || []).some((c) => c.back === 'F = dp/dt'));

    // Completing mistakeIds block resolves mistakeNotebook entry and counts toward rq_recall_2
    const rMk = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'mk_fix_blk',
      action: 'done',
    });
    assert.equal(rMk.ok, true);
    assert.equal(db.mistakeNotebook?.find((m) => m.id === 'mk_res_1')?.resolved, true);
    const sprint = computeWeeklySprintStats(db, plan, TODAY_KEY);
    const qRecall = sprint.quests.find((q) => q.id === 'rq_recall_2');
    assert.ok(qRecall && qRecall.progress >= 1);
  });

  await test('C11. Deep Focus duration override, 4h sleep floor, essay choice toggle, weight log & rootCause', () => {
    const { db, plan } = cloneSeed();
    const u0 = plan.units[0]!;

    // 1) updateCoachGoals accepts 4h minimum sleep floor
    planning.updateCoachGoals(db, plan, { minSleepHours: 4 });
    assert.equal(db.minSleepHours, 4);
    assert.equal(db.routineBlueprint?.minSleepHours, 4);

    // 2) setBlockDuration scales block between 30m and 480m
    const day = ensureDayRecord(db, TODAY_KEY, plan);
    const targetBlk = (day[day.track] || []).find((b) => !b.fixed && b.status === 'pending');
    assert.ok(targetBlk, 'Expected a mutable pending block in seed day');
    const resDur = planning.setBlockDuration(db, plan, {
      date: TODAY_KEY,
      blockId: targetBlk.id,
      durMin: 360,
    });
    assert.equal(resDur.ok, true);
    assert.equal(resDur.durMin, 360);
    assert.equal(targetBlk.end - targetBlk.start, 360);

    // Clamps to 30m..480m
    const resClamp = planning.setBlockDuration(db, plan, {
      date: TODAY_KEY,
      blockId: targetBlk.id,
      durMin: 900,
    });
    assert.equal(resClamp.durMin, 480);

    // 3) curriculum.toggleEssayUnit adds/removes unitId in selectedEssayUnitIds
    curriculum.toggleEssayUnit(db, { unitId: u0.id });
    assert.ok(db.selectedEssayUnitIds?.includes(u0.id));
    curriculum.toggleEssayUnit(db, { unitId: u0.id });
    assert.ok(!db.selectedEssayUnitIds?.includes(u0.id));

    // 4) progress.addWeightLog inserts sorted weigh-ins
    const wLog = progress.addWeightLog(db, { date: '2026-11-30', kg: 67.4 });
    assert.deepEqual(wLog, { date: '2026-11-30', kg: 67.4 });
    assert.ok(db.weightLogs?.some((w) => w.date === '2026-11-30' && w.kg === 67.4));

    // 5) paperCompletion rootCause stored in mistakeNotebook
    day[day.track] = [
      {
        id: 'rc_paper',
        start: 480,
        end: 540,
        orig: [480, 540],
        ideal: 60,
        cat: 'physics_practice',
        isPaper: true,
        unit: u0.id,
        stage: null,
        status: 'running',
        elapsedSec: 2400,
        lastStartedAt: FIXED_MS - 2400_000,
        title: 'Root Cause Timed Paper',
      },
    ];
    const rPaper = planning.performBlockAction(db, plan, {
      selectedDate: TODAY_KEY,
      blockId: 'rc_paper',
      action: 'done',
      paperCompletion: {
        got: 62,
        total: 100,
        unitId: u0.id,
        mistakeReason: 'Missed marking keyword on impulse',
        fixRule: 'Include rate of change of momentum explicitly',
        rootCause: 'marking_keyword',
      },
    });
    assert.equal(rPaper.ok, true);
    assert.ok(
      (db.mistakeNotebook || []).some(
        (m) => m.rootCause === 'marking_keyword' && m.reason === 'Missed marking keyword on impulse'
      )
    );
  });

  console.log(`\nALL ${passed} COMMAND TESTS PASSED`);
}

main().catch((err) => {
  console.error('COMMAND TEST FAILURE:', err);
  process.exit(1);
});
