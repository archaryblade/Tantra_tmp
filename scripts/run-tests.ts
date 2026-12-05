import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  SYMBOLIC_EQUATIONS,
  checkDimensionalConsistency,
  formatSigFigs,
  packCheatSheet2D,
} from '../src/lib/mathEngine.ts';
import { buildDayTemplate, ensureDayRecord, hasAnyScheduleSource, resetTimelineFromDate, sanitizeWorklogDB } from '../src/lib/migrate.ts';
import {
  CURRENT_SCHEMA_VERSION,
  FutureSchemaVersionError,
  migrateToCurrent,
} from '../src/lib/schemaMigrations.ts';
import {
  applyPortablePlanDataToDb,
  buildEffectivePlan,
  createBlankPlanConfig,
  createEmptyWorklogDb,
  mergeBundleIntoDb,
  parseDataImportJson,
  parsePlanImportJson,
  parseSyllabusImportJson,
  synthesizeUnitsFromRawSyllabus,
  unifySyllabusUnits,
} from '../src/lib/planImport.ts';
import { isSafeAvatarDataUrl } from '../src/lib/avatar.ts';
import {
  computeVideoContentRect,
  isAllowedPortalKey,
  isSafeHttpUrl,
  mapClientPointToVideoNorm,
  sanitizePortalInputEvent,
} from '../src/lib/portalProtocol.ts';
import { isAutosaveActive, mergeWorklogConflict } from '../src/lib/storageApi.ts';
import {
  cleanDictionaryQuery,
  isValidDictionaryQuery,
} from '../src/lib/dictionaryEngine.ts';
import {
  DEFAULT_LEADERBOARD_PRIVACY,
  DEFAULT_LEADERBOARD_TRUSTED_ONLY,
  buildSignedLeaderboardPacket,
  computeLocalLeaderboardBuckets,
  deriveLeaderboardRoomId,
  isLeaderboardPeerAuthorized,
  isLeaderboardTrustedOnly,
  isTrustedPeerKey,
  mergeLeaderboardPeers,
  shortKeyFingerprint,
  verifyLeaderboardPacket,
} from '../src/lib/leaderboard.ts';
import {
  LATEST_SYLLABUS_VERSION,
  MINIMAL_PLAN_TEMPLATE_JSON,
  MINIMAL_SYLLABUS_TEMPLATE_JSON,
  SYLLABUS_CATALOG,
  buildBuiltinPlan,
  reconcileWorkspaceForSyllabusUpdate,
  shouldAutoUpdateBuiltinSyllabus,
} from '../src/lib/builtinSyllabus.ts';
import {
  getDefaultEnabledToolIds,
  getExperimentalToolPlugins,
  getVisibleToolPlugins,
  isExperimentalEnabled,
} from '../src/tools/index.ts';
import {
  WEEKLY_SPRINT_CAP_XP,
  computeDaySubjectBreakdown,
  computeStats,
  computeWeeklySprintStats,
  getBlockXpDelta,
  getUnitExamRoiMultiplier,
  isPaperBlock,
} from '../src/lib/xp.ts';
import {
  BUILTIN_MOCK_EXAM_SETS,
  buildWeakTopicMockExam,
  parseMockExamImport,
  scoreMockExam,
} from '../src/lib/mockExamBank.ts';
import {
  computeAdaptiveInsights,
  computeBjorkInterleavingBonus,
  computeCircadianUltradianFactor,
  computeRunwayPlan,
  computeRunwayPlanForDb,
  computeSleepConsistency,
  computeSubjectMarkProjections,
  computeWeightPlateauDiagnostic,
  computeZpdPriorityBoost,
  estimateCognitiveState,
  evaluateBodyCheckIn,
  evaluateCoachFeasibility,
  getConfiguredPaperYears,
  getHardSleepCutoffMin,
  getMinSleepMinutes,
  getRunwayPhaseForDayOffset,
  isTemptationBundleTimerActive,
  SUBJECT_PRESETS_BY_TRACK,
  rankTopicsByMarksPerHour,
  recordSleepNightEntry,
} from '../src/lib/studyEngine.ts';
import { getActiveExamSubjects } from '../src/lib/examPrep.ts';
import {
  computeWeakTopicRanks,
  inferPaperMetaFromFilename,
  normalizePaperKind,
  validatePapersIndexSchema,
} from '../src/lib/paperHub.ts';
import {
  BUILTIN_FSRS_CARDS,
  balanceChemicalEquation,
  computeCalibrationStats,
  computeMolarMass,
  countSignificantFigures,
  detectMistakePattern,
  evaluateNumericAnswer,
  fsrsRetrievability,
  generateChainedProblem,
  generateChemistryRuleProblem,
  generateFormulaSolverProblem,
  generateGraphProblem,
  generateMathsBackwardsProblem,
  generateMistakeTwinProblem,
  generateScalingProblem,
  generateWrongStepProblem,
  parseChemicalFormula,
  scheduleFsrsCard,
  updateMentalElo,
} from '../src/lib/practiceEngine.ts';
import {
  adjustScheduleForHardcoreHours,
  allocateModelWeek,
  captureCoachReplanSnapshot,
  computeDayWarnings,
  getDayCapacityInfo,
  packDaySchedule,
  replanFromToday,
  rolloverBlocksToTomorrow,
  undoLastCoachReplan,
} from '../src/lib/scheduler.ts';
import { addDays, formatDurationSec, formatHms, getTodayKey, parseClockStr, setNowProvider } from '../src/lib/time.ts';
import { fmtDuration, fmtMinSec } from '../src/lib/format.ts';
import { clamp } from '../src/lib/math.ts';
import { readJSON, writeJSON } from '../src/lib/safeStorage.ts';
import {
  appendAuditChainEntry,
  appendSignedAuditEntry,
  buildIcsCalendar,
  buildSignedAuditProof,
  verifyAuditChain,
  verifyAuditChainFull,
  verifySignedAuditProof,
} from '../src/lib/trustAndGraph.ts';
import { DEFAULT_APPEARANCE, INTERFACE_STYLES, parseW3cTokensJson, resolveAppearance } from '../src/lib/themes.ts';
import { MOODIST_CATEGORIES, MOODIST_SOUNDS } from '../src/hooks/useStudyAudioTools.ts';
import { resolveEnabledToolIds } from '../src/tools/index.ts';
import { parseOmrAnswerKey, scoreOmrQuestions } from '../src/lib/omr.ts';
import type { OmrQuestionRecord, PaperAttemptRecord, PlanConfig, ScheduleBlock } from '../src/types.ts';

function loadReadOnlyPlan(): PlanConfig {
  const planPath = path.resolve(process.cwd(), 'scripts/fixtures/plan.json');
  const sylPath = path.resolve(process.cwd(), 'scripts/fixtures/syllabus.json');
  const planRaw = JSON.parse(fs.readFileSync(planPath, 'utf-8'));
  const sylRaw = JSON.parse(fs.readFileSync(sylPath, 'utf-8'));
  return {
    ...planRaw,
    units: unifySyllabusUnits(planRaw.units || [], sylRaw),
  };
}

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

async function main() {
  const plan = loadReadOnlyPlan();

  await test('1. FSRS intervals, lapses, and Brier calibration stats', () => {
    const base = { ...BUILTIN_FSRS_CARDS[0] };
    const t0 = 1_700_000_000_000;
    const good1 = scheduleFsrsCard(base, 3, t0);
    assert.equal(good1.reps, 1);
    assert.equal(good1.state, 'review');
    assert.ok(good1.scheduledDays >= 1);

    const easy1 = scheduleFsrsCard(base, 4, t0);
    assert.ok(easy1.scheduledDays > good1.scheduledDays);

    const againAfter = scheduleFsrsCard(good1, 1, t0 + good1.scheduledDays * 86_400_000);
    assert.equal(againAfter.lapses, 1);
    assert.equal(againAfter.state, 'relearning');
    assert.equal(againAfter.scheduledDays, 0);

    const rNow = fsrsRetrievability(0, 5);
    assert.equal(rNow, 1);
    assert.ok(fsrsRetrievability(10, 5) < 1);

    const cal = computeCalibrationStats([
      { id: 'c1', domain: 'practice', confidencePct: 90, correct: true, ts: t0 },
      { id: 'c2', domain: 'practice', confidencePct: 90, correct: false, ts: t0 + 1 },
      { id: 'c3', domain: 'mock_exam', confidencePct: 50, correct: true, ts: t0 + 2 },
    ]);
    assert.ok(cal.brierScore !== null && cal.brierScore >= 0 && cal.brierScore <= 1);
    assert.equal(cal.bins.length, 3);
  });

  await test('2. Practice numeric/sig-fig evaluation, mistake patterns & Mental Math Elo', () => {
    assert.equal(countSignificantFigures('0.0340'), 3);
    assert.equal(countSignificantFigures('12.50'), 4);

    const ok = evaluateNumericAnswer('12.0', 12.04, 3);
    assert.equal(ok.validNumber, true);
    assert.equal(ok.isCorrect, true);

    const signFlip = evaluateNumericAnswer('-9.8', 9.8, 3);
    assert.equal(signFlip.isCorrect, false);
    assert.equal(detectMistakePattern(-9.8, 9.8).errorType, 'sign_error');
    assert.equal(detectMistakePattern(100, 1).errorType, 'unit_slip');

    const eloUp = updateMentalElo(1200, true, 2000);
    const eloDown = updateMentalElo(1200, false, 6000);
    assert.ok(eloUp > 1200);
    assert.ok(eloDown < 1200);
  });

  await test('3. Paper Hub inference, schema validation (with tmpdir papers.json), & Weak-Topic Ranking', () => {
    const inferred = inferPaperMetaFromFilename('1975_AL_Physics_P1_MCQ_English.pdf');
    assert.equal(inferred.year, 1975);
    assert.equal(inferred.kind, 'full-paper');
    assert.equal(inferred.examType, 'al');
    assert.equal(inferred.medium, 'English');
    assert.equal(inferred.subject, 'Physics');

    const provincial = inferPaperMetaFromFilename('2023_Western_Provincial_Term_2_Physics_Paper_And_MS.pdf');
    assert.equal(provincial.examType, 'provincial');
    assert.equal(provincial.term, 2);
    assert.equal(provincial.kind, 'paper-and-ms');

    const ms = inferPaperMetaFromFilename('2022 Chemistry P2 Marking Scheme Sinhala.pdf');
    assert.equal(ms.kind, 'marking-scheme');
    assert.equal(ms.medium, 'Sinhala');
    assert.equal(ms.year, 2022);

    assert.equal(normalizePaperKind('mcq'), 'full-paper');
    assert.equal(normalizePaperKind('paper-and-ms'), 'paper-and-ms');

    const sha = 'a'.repeat(64);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-paperhub-'));
    try {
      const indexFile = path.join(tmpDir, 'papers.json');
      const payload = [
        {
          id: 'p_1975_phy_full',
          subject: 'physics',
          year: 1975,
          paper: 'Full Paper',
          medium: 'English',
          kind: 'full-paper',
          examType: 'provincial',
          term: 2,
          file: '1975_Physics_Provincial_T2.pdf',
          sha256: sha,
        },
        {
          id: 'p_2023_chem_legacy_mcq',
          subject: 'chemistry',
          year: 2023,
          paper: 'Paper I',
          medium: 'English',
          kind: 'mcq',
          file: '2023_Chemistry_P1.pdf',
          sha256: 'b'.repeat(64),
        },
      ];
      fs.writeFileSync(indexFile, JSON.stringify(payload, null, 2), 'utf-8');
      const loaded = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
      const resValid = validatePapersIndexSchema(loaded);
      assert.equal(resValid.valid, true);
      assert.equal(resValid.entries.length, 2);
      assert.equal(resValid.entries[0].examType, 'provincial');
      assert.equal(resValid.entries[0].term, 2);
      assert.equal(resValid.entries[1].kind, 'full-paper');

      const resInvalid = validatePapersIndexSchema([
        ...payload,
        { id: 'p_1975_phy_full', subject: 'physics', year: 1800, paper: '', medium: '', kind: 'bad', file: '', sha256: 'short' },
      ]);
      assert.equal(resInvalid.valid, false);
      assert.ok(resInvalid.errors.length >= 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    const attempts: PaperAttemptRecord[] = [
      {
        id: 'pa_1',
        paperId: 'p1',
        paperTitle: '2023 Physics P2',
        subject: 'physics',
        year: 2023,
        kind: 'full-paper',
        durationSec: 1800,
        totalGot: 15,
        totalMax: 25,
        takenAt: 1000,
        questions: [
          { qNum: 1, got: 6, max: 10, topic: 'Electrostatics' },
          { qNum: 2, got: 4, max: 10, topic: 'Electrostatics' },
          { qNum: 3, got: 5, max: 5, topic: 'Mechanics' },
        ],
      },
    ];
    const ranks = computeWeakTopicRanks(attempts, []);
    assert.equal(ranks.length, 1);
    assert.equal(ranks[0].topic, 'Electrostatics');
    assert.equal(ranks[0].topicFrequency, 2);
    assert.equal(ranks[0].marksLost, 10);
    assert.equal(ranks[0].rankScore, 20);
    assert.equal(ranks[0].working, '2 × 10 = 20');
  });

  await test('4. OMR sequential-digit key parser, scoring (+1, -0.25, blank=0), & 1970–2025 paper years', () => {
    const parsed = parseOmrAnswerKey('135246', 10, 5);
    assert.equal(parsed.get(1), 1);
    assert.equal(parsed.get(2), 3);
    assert.equal(parsed.get(3), 5);
    assert.equal(parsed.get(4), 2);
    assert.equal(parsed.get(5), 4);
    assert.equal(parsed.get(6), undefined);

    const dbRange = sanitizeWorklogDB(
      { routineBlueprint: { paperYearStart: 1970, paperYearEnd: 2025 } as never },
      plan
    );
    const years = getConfiguredPaperYears(dbRange);
    assert.equal(years[0], 2025);
    assert.equal(years[years.length - 1], 1970);
    assert.equal(years.length, 56);

    const qs: OmrQuestionRecord[] = [
      { qNum: 1, selected: 1, correctOption: 1, eliminated: [], flagged: false, confidencePct: null, timeSpentSec: 20, topic: 'Kinematics' },
      { qNum: 2, selected: 3, correctOption: 2, eliminated: [], flagged: false, confidencePct: 70, timeSpentSec: 35, topic: 'Waves' },
      { qNum: 3, selected: null, correctOption: 3, eliminated: [], flagged: false, confidencePct: null, timeSpentSec: 10, topic: 'Optics' },
    ];
    const scored = scoreOmrQuestions(qs, { correctMarks: 1, wrongMarks: -0.25, blankMarks: 0, choiceCount: 5 });
    assert.equal(scored.correctCount, 1);
    assert.equal(scored.wrongCount, 1);
    assert.equal(scored.blankCount, 1);
    assert.equal(scored.score, 0.75);
    assert.equal(scored.maxScore, 3);
  });

  await test('5. Formula symbolic consistency, dimensional checker & 2D cheat sheet packer', () => {
    for (const eq of SYMBOLIC_EQUATIONS) {
      const sample: Record<string, number> = {};
      for (const v of eq.variables) {
        sample[v.symbol] = v.domainMin ?? 2;
      }
      // Compute LHS variable from RHS variables first, then verify solving for each variable is finite
      const lhsVar = eq.variables[0];
      const lhsVal = eq.evaluateFor(lhsVar.symbol, sample);
      assert.ok(lhsVal !== null && Number.isFinite(lhsVal), `LHS eval failed for ${eq.key}`);
      sample[lhsVar.symbol] = lhsVal;
      for (const v of eq.variables) {
        const solved = eq.evaluateFor(v.symbol, sample);
        if (eq.key === 'gp_sum_n' && v.symbol === 'r') {
          assert.equal(solved, null);
          continue;
        }
        assert.ok(solved !== null && Number.isFinite(solved), `Solve failed for ${eq.key} -> ${v.symbol}`);
        assert.ok(Math.abs(solved - sample[v.symbol]) < 1e-4, `Roundtrip mismatch on ${eq.key} -> ${v.symbol}: got ${solved}, expected ${sample[v.symbol]}`);
      }
    }

    const dimOk = checkDimensionalConsistency('v^2 = u^2 + 2*a*s');
    assert.equal(dimOk.valid, true);
    const dimBad = checkDimensionalConsistency('v = u + a*s');
    assert.equal(dimBad.valid, false);

    assert.equal(formatSigFigs(0.004567, 3), '0.00457');
    assert.equal(formatSigFigs(0.0004567, 3), '4.57e-4');

    const packed = packCheatSheet2D(
      [
        { id: '1', title: 'SUVAT', subject: 'Physics', formula: 'v^2 = u^2 + 2as' },
        { id: '2', title: 'SHM', subject: 'Physics', formula: 'T = 2*pi*sqrt(L/g)' },
        { id: '3', title: 'Ideal Gas', subject: 'Chemistry', formula: 'PV = nRT' },
      ],
      100,
      140
    );
    assert.equal(packed.overflowCount, 0);
    assert.equal(packed.packed.length, 3);
  });

  await test('6. Gaussian elimination stoichiometry balancer & algorithmic problem generators', () => {
    const c1 = balanceChemicalEquation(['Fe', 'O2'], ['Fe2O3']);
    assert.deepEqual(c1, [4, 3, 2]);

    const c2 = balanceChemicalEquation(['Ca(OH)2', 'H3PO4'], ['Ca3(PO4)2', 'H2O']);
    assert.deepEqual(c2, [3, 2, 1, 6]);
    // Verify atom balance directly for Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O
    const species = ['Ca(OH)2', 'H3PO4', 'Ca3(PO4)2', 'H2O'].map(parseChemicalFormula);
    for (const el of ['Ca', 'O', 'H', 'P']) {
      const lhsAtoms: number = c2![0] * (species[0][el] || 0) + c2![1] * (species[1][el] || 0);
      const rhsAtoms: number = c2![2] * (species[2][el] || 0) + c2![3] * (species[3][el] || 0);
      assert.equal(lhsAtoms, rhsAtoms, `Atom imbalance for ${el}`);
    }

    const h2so4 = computeMolarMass('H2SO4');
    assert.ok(Math.abs(h2so4 - 98.08) < 0.2);

    const pSolver = generateFormulaSolverProblem(42, 'Physics');
    assert.equal(pSolver.mode, 'formula');
    assert.ok(Number.isFinite(pSolver.expected));

    const pScale = generateScalingProblem(77, 'Physics');
    assert.equal(pScale.mode, 'scaling');
    assert.ok(Array.isArray(pScale.options) && pScale.options.length === 4);

    const pChain = generateChainedProblem(13, 'All');
    assert.equal(pChain.mode, 'chained');
    assert.ok(Number.isFinite(pChain.expected));

    const pWrong = generateWrongStepProblem(9, 'All');
    assert.equal(pWrong.mode, 'wrong_step');
    assert.ok(Array.isArray(pWrong.options) && pWrong.options.length === 4);

    const graphTypes = new Set(Array.from({ length: 12 }, (_, i) => generateGraphProblem(i + 1).graphSpec?.type));
    assert.ok(graphTypes.has('vt_area'));
    assert.ok(graphTypes.has('regression_slope'));

    const pChem = generateChemistryRuleProblem(5);
    assert.equal(pChem.mode, 'chemistry');
    const pMath = generateMathsBackwardsProblem(5);
    assert.equal(pMath.mode, 'maths');
    const pTwin = generateMistakeTwinProblem(99, [
      {
        id: 'mk1',
        subject: 'Physics',
        topic: 'Electrostatics',
        prompt: 'test',
        userAns: '1',
        expectedAns: '2',
        errorType: 'sign_error',
        reason: 'Missed negative sign',
        seed: 42,
        createdAt: 1000,
      },
    ]);
    assert.equal(pTwin.mode, 'mistake_twin');
  });

  await test('7. A/L Mock Exam banks, Smart Weak-Topic assembler & CSV/JSON import scoring', () => {
    assert.ok(BUILTIN_MOCK_EXAM_SETS.length >= 6);
    const db = sanitizeWorklogDB({}, plan);
    db.paperAttempts = [
      {
        id: 'pa_mock',
        paperId: 'p_mock',
        paperTitle: '2024 Physics P1',
        subject: 'physics',
        year: 2024,
        kind: 'full-paper',
        durationSec: 600,
        totalGot: 0,
        totalMax: 5,
        takenAt: 100,
        questions: [{ qNum: 1, got: 0, max: 5, topic: 'Fields' }],
      },
    ];
    const weakSet = buildWeakTopicMockExam(db, 10, 1234);
    assert.equal(weakSet.questions.length, 10);
    assert.ok(weakSet.questions.some((q) => /Fields|Physics/i.test(q.topic)));

    const imported = parseMockExamImport('Topic,Prompt,A,B,C,D,Correct,Explanation\nWaves,Unit of frequency?,m,Hz,J,N,B,Hertz', 'Quiz');
    assert.ok(imported.set && imported.set.questions.length === 1);
    const qId = imported.set!.questions[0].id;
    const scored = scoreMockExam(imported.set!, { [qId]: 1 });
    assert.equal(scored.score, 1);
    assert.equal(scored.pct, 100);
  });

  await test('8. Scheduler capacity & Hardcore mode day packing', () => {
    const db = sanitizeWorklogDB(
      {
        intensity: 'hard',
        hardcoreHours: 6,
        sleepCutoffMin: 1380,
      },
      plan
    );
    const futureDayKey = '2099-05-15';
    ensureDayRecord(db, futureDayKey, plan);
    const cap = getDayCapacityInfo(futureDayKey, db.days[futureDayKey], db, plan);
    assert.equal(cap.cutoffPassed, false);
    assert.ok(cap.maxFreeHours >= 1);
    assert.ok(cap.hardcoreHours !== null && cap.hardcoreHours <= cap.maxFreeHours);

    const packed = packDaySchedule(futureDayKey, db, plan);
    assert.equal(typeof packed.placed, 'number');
    assert.equal(typeof packed.dropped, 'number');
    const dayRec = db.days[futureDayKey];
    const blocks = dayRec[dayRec.track] || [];
    assert.ok(blocks.length >= 1);

    const todayKey = getTodayKey();
    db.sleepCutoffMin = 1260;
    ensureDayRecord(db, todayKey, plan);
    const todayCap = getDayCapacityInfo(todayKey, db.days[todayKey], db, plan);
    assert.equal(typeof todayCap.cutoffPassed, 'boolean');
  });

  await test('9. WebCrypto signed audit chain verification & tamper rejection', async () => {
    let chain = await appendSignedAuditEntry(undefined, 'block_done', 'Completed Physics Paper I');
    chain = await appendSignedAuditEntry(chain, 'mock_exam', 'Scored 82% on Mock Exam');

    const full = await verifyAuditChainFull(chain);
    assert.equal(full.hashValid, true);
    assert.equal(full.length, 2);
    assert.equal(full.signedCount, 2);
    assert.equal(full.verifiedSigCount, 2);
    assert.equal(full.invalidSigAtIdx, null);

    const proofJson = buildSignedAuditProof(chain, 'Alex');
    const proofRes = await verifySignedAuditProof(proofJson);
    assert.equal(proofRes.ok, true);
    assert.equal(proofRes.verifiedSigCount, 2);

    // Tamper summary on second entry without recomputing hash/sig
    const tampered = JSON.parse(proofJson);
    tampered.entries[1].summary = 'Scored 100% on Mock Exam';
    const tamperedRes = await verifySignedAuditProof(JSON.stringify(tampered));
    assert.equal(tamperedRes.ok, false);
  });

  await test('10. Blank defaults & separate Data / Plan / Syllabus file parsers', () => {
    const blankPlan = createBlankPlanConfig();
    assert.equal(blankPlan.units.length, 0);
    assert.equal(blankPlan.vtaper.length, 0);
    assert.equal(blankPlan.week.home.length, 0);
    assert.equal(blankPlan.meta.paperGoal, 0);
    assert.deepEqual(blankPlan.meta.base, { term: 0, vtaper: 0, al: 0 });

    const blankDb = sanitizeWorklogDB(createEmptyWorklogDb(), blankPlan);
    assert.deepEqual(blankDb.days, {});
    assert.deepEqual(blankDb.paperClasses, []);
    assert.deepEqual(blankDb.termTests, []);
    assert.deepEqual(blankDb.examCampaigns, []);
    assert.equal(hasAnyScheduleSource(blankDb, blankPlan), false);

    const stats = computeStats(blankDb, blankPlan);
    assert.equal(stats.xp, 0);
    assert.equal(stats.theoryCount, 0);
    assert.equal(stats.totalUnits, 0);
    assert.equal(stats.eqPapers, 0);
    assert.equal(stats.paperPct, 0);
    assert.equal(stats.al, 0);
    assert.ok(Object.values(stats).every((v) => typeof v !== 'number' || Number.isFinite(v)));

    const planPath = path.resolve(process.cwd(), 'scripts/fixtures/plan.json');
    const sylPath = path.resolve(process.cwd(), 'scripts/fixtures/syllabus.json');
    const dbPath = path.resolve(process.cwd(), 'scripts/fixtures/seed-db.json');
    const planRaw = JSON.parse(fs.readFileSync(planPath, 'utf-8'));
    const sylRaw = JSON.parse(fs.readFileSync(sylPath, 'utf-8'));
    const seedDbRaw = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));

    // Cross-file validation & rejection
    const okData = parseDataImportJson(seedDbRaw);
    assert.equal(okData.ok, true);
    assert.equal(parseDataImportJson(planRaw).ok, false);
    assert.equal(parseDataImportJson(sylRaw).ok, false);

    const okPlan = parsePlanImportJson(planRaw);
    assert.equal(okPlan.ok, true);
    assert.equal(parsePlanImportJson(seedDbRaw).ok, false);
    assert.equal(parsePlanImportJson(sylRaw).ok, false);

    const okSyl = parseSyllabusImportJson(sylRaw);
    assert.equal(okSyl.ok, true);
    assert.equal(parseSyllabusImportJson(seedDbRaw).ok, false);

    if (okSyl.ok && okPlan.ok) {
      const sylOnlyPlan = buildEffectivePlan(null, okSyl.syllabusRaw);
      assert.ok(sylOnlyPlan.units.length > 0);
      const mergedPlan = buildEffectivePlan(okPlan.planRaw, okSyl.syllabusRaw);
      assert.ok(mergedPlan.units.length > 0);
      assert.ok(mergedPlan.vtaper.length > 0);
    }
  });

  await test('11. Regression fixes: FSRS-4.5 R(S,S)=0.9, running XP 2x cap, class breakdown, isPaper flag, UTC ICS & conflict/bundle merge', () => {
    // Issue 11: canonical FSRS-4.5 curve satisfies R(S, S) = 0.9
    const rAtStability = fsrsRetrievability(5, 5);
    assert.ok(Math.abs(rAtStability - 0.9) < 1e-9, `Expected 0.9, got ${rAtStability}`);
    const g1 = scheduleFsrsCard({ ...BUILTIN_FSRS_CARDS[0] }, 3, 1_700_000_000_000);
    assert.ok(g1.scheduledDays >= 2 && g1.scheduledDays <= 3, `Expected ~2-3 days, got ${g1.scheduledDays}`);

    // Issue 8: running/paused XP capped at 2x ideal duration
    const runawayBlock: ScheduleBlock = {
      id: 'run1',
      start: 480,
      end: 525,
      orig: [480, 525],
      ideal: 45,
      cat: 'physics_practice',
      unit: null,
      stage: null,
      status: 'running',
      elapsedSec: 8 * 3600,
      title: 'Runaway timer test',
    };
    assert.equal(getBlockXpDelta(runawayBlock), 900); // 90m * 10 XP/m, not 480m * 10
    const hobbyRunaway: ScheduleBlock = { ...runawayBlock, id: 'hob1', cat: 'hobby' };
    assert.equal(getBlockXpDelta(hobbyRunaway), 450); // 90m * 5 XP/m

    // Issue 14: computeDaySubjectBreakdown includes class_session minutes
    const bd = computeDaySubjectBreakdown(
      {
        track: 'class',
        class: [
          {
            id: 'c1',
            start: 480,
            end: 570,
            orig: [480, 570],
            ideal: 90,
            cat: 'class_session',
            unit: null,
            stage: null,
            status: 'completed',
            elapsedSec: 5400,
            title: 'Physics Class',
          },
          {
            id: 'm1',
            start: 600,
            end: 660,
            orig: [600, 660],
            ideal: 60,
            cat: 'maths_theory',
            unit: null,
            stage: null,
            status: 'completed',
            elapsedSec: 3600,
            title: 'Pure Maths',
          },
        ],
      },
      plan
    );
    assert.ok(bd.totalMin >= 150, `Expected totalMin >= 150, got ${bd.totalMin}`);
    assert.equal(bd.classM, 90);
    assert.equal(bd.otherM, 0);
    assert.equal(bd.mT, 60);

    // Issue 25: explicit isPaper flag works even for Sinhala titles
    const sinhalaPaper: ScheduleBlock = {
      id: 'si1',
      start: 600,
      end: 720,
      orig: [600, 720],
      ideal: 120,
      cat: 'special_study',
      unit: null,
      stage: null,
      status: 'pending',
      elapsedSec: 0,
      title: 'භෞතික විද්‍යාව පසුගිය ප්‍රශ්න පත්‍රය',
      isPaper: true,
    };
    assert.equal(isPaperBlock(sinhalaPaper, plan), true);

    // Issue 12: ICS export emits UTC Z timestamps
    const dbForIcs = sanitizeWorklogDB({}, plan);
    dbForIcs.days['2026-11-30'] = {
      track: 'home',
      home: [sinhalaPaper],
    };
    const ics = buildIcsCalendar(dbForIcs, plan, '2026-11-30', 1);
    assert.match(ics, /DTSTART:\d{8}T\d{6}Z/);
    assert.match(ics, /DTEND:\d{8}T\d{6}Z/);

    // Issue 4 & 22: shared bundle merge and 409 conflict merge preserve completed blocks from both sides
    const serverDb = createEmptyWorklogDb();
    serverDb.rev = 5;
    serverDb.days['2026-11-30'] = {
      track: 'home',
      home: [{ ...sinhalaPaper, id: 'server_done', status: 'completed', elapsedSec: 3600 }],
    };
    const localDb = createEmptyWorklogDb();
    localDb.rev = 4;
    localDb.days['2026-11-30'] = {
      track: 'home',
      home: [{ ...sinhalaPaper, id: 'local_done', status: 'completed', elapsedSec: 1800 }],
    };
    const conflictMerged = mergeWorklogConflict(serverDb, localDb);
    const mergedIds = (conflictMerged.days['2026-11-30'].home || []).map((b) => b.id);
    assert.ok(mergedIds.includes('server_done') && mergedIds.includes('local_done'));
    assert.equal(conflictMerged.rev, 5);

    const bundled = mergeBundleIntoDb(createEmptyWorklogDb(), { markSetupCompleted: true }, plan);
    assert.equal(bundled.academicProfile?.setupCompleted, true);
  });

  await test('12. Timeline scope isolation, future-plan reset, & research-based procedural algorithms', () => {
    const pastKey = '2020-01-10';
    const selectedKey = '2099-12-01';
    const futureEditedKey = '2099-12-05';
    const futureStartedKey = '2099-12-06';

    const db = sanitizeWorklogDB(
      {
        intensity: 'normal',
        hardcoreHours: undefined,
        days: {
          [pastKey]: {
            track: 'home',
            home: [
              {
                id: 'past_done',
                start: 540,
                end: 600,
                orig: [540, 600],
                ideal: 60,
                cat: 'physics_theory',
                unit: null,
                stage: null,
                status: 'completed',
                elapsedSec: 3600,
                title: 'Past completed session',
              },
            ],
          },
          [selectedKey]: {
            track: 'home',
            home: [
              {
                id: 'sel_edit',
                start: 600,
                end: 660,
                orig: [600, 660],
                ideal: 60,
                cat: 'chem_theory',
                unit: null,
                stage: null,
                status: 'pending',
                elapsedSec: 0,
                title: 'Custom selected edit',
              },
            ],
          },
          [futureEditedKey]: {
            track: 'home',
            home: [
              {
                id: 'fut_edit',
                start: 600,
                end: 660,
                orig: [600, 660],
                ideal: 60,
                cat: 'maths_theory',
                unit: null,
                stage: null,
                status: 'pending',
                elapsedSec: 0,
                title: 'Future unstarted edit',
              },
            ],
          },
          [futureStartedKey]: {
            track: 'home',
            home: [
              {
                id: 'fut_done',
                start: 600,
                end: 660,
                orig: [600, 660],
                ideal: 60,
                cat: 'physics_practice',
                unit: null,
                stage: null,
                status: 'completed',
                elapsedSec: 1800,
                title: 'Future already completed',
              },
            ],
          },
        },
      },
      plan
    );

    // Adjusting hardcore hours on a non-today date must NOT mutate global db.intensity/hardcoreHours
    adjustScheduleForHardcoreHours(futureEditedKey, 5, db, plan);
    assert.equal(db.intensity, 'normal');
    assert.equal(db.hardcoreHours, undefined);

    // Resetting timeline from selectedKey preserves past history + started future days, resets unstarted selected/future edits
    const resetRes = resetTimelineFromDate(db, plan, selectedKey, true);
    assert.ok(resetRes.futureCleared >= 1);
    assert.equal(db.days[pastKey].home?.[0].id, 'past_done');
    assert.equal(db.days[futureStartedKey].home?.[0].id, 'fut_done');
    assert.ok(!db.days[selectedKey].home?.some((b) => b.id === 'sel_edit'));
    assert.equal(db.days[futureEditedKey], undefined);

    // Circadian + ultradian rhythm, Bjork interleaving bonus, Vygotsky ZPD boost, & camera-off estimator
    const morningCircadian = computeCircadianUltradianFactor(540);
    const lateNightCircadian = computeCircadianUltradianFactor(120);
    assert.ok(morningCircadian >= 0.7 && morningCircadian <= 1.25);
    assert.ok(lateNightCircadian >= 0.7 && lateNightCircadian < morningCircadian);

    const sameSubjectBonus = computeBjorkInterleavingBonus('physics_theory', ['physics_practice']);
    const crossSubjectBonus = computeBjorkInterleavingBonus('chem_theory', ['physics_theory']);
    assert.ok(crossSubjectBonus > sameSubjectBonus);

    const zpdUnit = plan.units[0];
    if (zpdUnit) {
      db.unitMarks = {
        ...db.unitMarks,
        [zpdUnit.id]: { '2024': { mg: 6, mt: 10, sg: 6, st: 10, eg: 0, et: 0 } },
      };
      const zpdBoost = computeZpdPriorityBoost(zpdUnit.id, db, zpdUnit.subject, selectedKey);
      assert.ok(zpdBoost >= 12);
    }

    const fakeWakeful = {
      watching: false,
      alerting: false,
      loadingModel: false,
      metrics: { moving: false, perclos: 0, closedSecs: 0, lostSecs: 0 },
    } as never;

    const noCamCog = estimateCognitiveState({
      wakeful: fakeWakeful,
      lastInputAtMs: Date.now() - 5000,
      keystrokesLastMin: 18,
      minsSinceLastBreak: 15,
      recentAccuracyPct: 82,
      now: new Date(2026, 11, 1, 9, 30),
    });
    assert.ok(noCamCog.alertnessPct >= 70 && noCamCog.alertnessPct <= 100);
    assert.ok(noCamCog.focusPct >= 65 && noCamCog.focusPct <= 100);
    assert.notEqual(noCamCog.confidenceLevel, 'Low');
  });

  await test('13. Empty enabledTools support, soundscape catalog, visual styles & W3C tokens', () => {
    const emptyDb = { ...createEmptyWorklogDb(), enabledTools: [] };
    assert.deepEqual(resolveEnabledToolIds(emptyDb), []);

    const defApp = resolveAppearance({});
    assert.equal(defApp.interfaceStyle, 'notebook_sheet');
    assert.equal(defApp.themeId, 'matte_slate');
    assert.equal(defApp.overlayOpacity, 96);
    assert.equal(resolveAppearance({ overlayOpacity: 10 }).overlayOpacity, 50);
    assert.equal(resolveAppearance({ overlayOpacity: 150 }).overlayOpacity, 100);
    assert.equal(resolveAppearance({ overlayOpacity: 72 }).overlayOpacity, 72);
    assert.equal(defApp.dock?.scope, 'enabled');
    assert.equal(defApp.menuBar?.showClock, true);
    assert.equal(defApp.menuBar?.showNavTabs, true);

    assert.equal(INTERFACE_STYLES.length, 4);
    assert.ok(!INTERFACE_STYLES.some((s) => s.id === ('aurora_glow' as never)));
    assert.ok(!INTERFACE_STYLES.some((s) => s.id === ('liquid_crystal' as never)));
    assert.ok(!INTERFACE_STYLES.some((s) => s.id === ('blueprint' as never)));
    assert.ok(INTERFACE_STYLES.some((s) => s.id === 'matte_sidebar'));
    assert.ok(INTERFACE_STYLES.some((s) => s.id === 'notebook_sheet'));
    assert.ok(INTERFACE_STYLES.some((s) => s.id === 'bento_telemetry'));
    assert.ok(INTERFACE_STYLES.some((s) => s.id === 'swiss_editorial'));
    assert.equal(resolveAppearance({ interfaceStyle: 'swiss_grid' as never }).interfaceStyle, 'swiss_editorial');
    assert.equal(resolveAppearance({ interfaceStyle: 'bento_soft' as never }).interfaceStyle, 'bento_telemetry');
    assert.equal(resolveAppearance({ interfaceStyle: 'liquid_crystal' as never }).interfaceStyle, 'matte_sidebar');
    assert.equal(resolveAppearance({ interfaceStyle: 'aurora_glow' as never }).interfaceStyle, 'matte_sidebar');

    const withGlows = resolveAppearance({
      customGlows: [
        { id: 'g1', color: '#3b82f6', opacity: 150, size: 10, x: -5, y: 120 },
        { id: 'g2', color: 'not-hex', opacity: 40, size: 50, x: 50, y: 50 },
      ],
    });
    assert.equal(withGlows.customGlows?.length, 2);
    assert.equal(withGlows.customGlows?.[0].opacity, 80);
    assert.equal(withGlows.customGlows?.[0].size, 25);
    assert.equal(withGlows.customGlows?.[0].x, 0);
    assert.equal(withGlows.customGlows?.[0].y, 100);
    assert.equal(withGlows.customGlows?.[1].color, '#3b82f6');

    const tokenRes = parseW3cTokensJson({
      color: {
        canvas: { $type: 'color', $value: '#0a1020' },
        surface: { $type: 'color', $value: '#141c30' },
        accent: { $type: 'color', $value: '#10b981' },
        primary: { $type: 'color', $value: '{color.accent}' },
      },
      dimension: {
        radius: { $type: 'dimension', $value: '20px' },
        blur: { $type: 'dimension', $value: '18px' },
      },
    }, 'demo.tokens.json');
    assert.equal(tokenRes.ok, true);
    if (tokenRes.ok) {
      assert.equal(tokenRes.tokens.bgCanvas, '#0a1020');
      assert.equal(tokenRes.tokens.accentPrimary, '#10b981');
      assert.equal(tokenRes.tokens.glassRadius, '20px');
      assert.equal(tokenRes.tokens.isDark, true);
    }

    assert.ok(MOODIST_SOUNDS.length >= 24);
    assert.equal(MOODIST_CATEGORIES.length, 6);
  });

  await test('14. Blank startup, avatar sanitization & full portable plan.json personal round-trip', () => {
    const blankPlan = createBlankPlanConfig();
    const blankDb = sanitizeWorklogDB(createEmptyWorklogDb(), blankPlan, {
      preserveRunningTimers: false,
    });
    assert.deepEqual(Object.keys(blankDb.days), []);
    assert.equal(blankDb.userProfile, undefined);
    assert.equal(blankDb.academicProfile, undefined);

    const sampleAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    assert.equal(isSafeAvatarDataUrl(sampleAvatar), true);
    assert.equal(isSafeAvatarDataUrl('javascript:alert(1)'), false);
    assert.equal(isSafeAvatarDataUrl('https://example.com/avatar.png'), false);

    const sanitizedBadAvatar = sanitizeWorklogDB(
      {
        ...createEmptyWorklogDb(),
        userProfile: {
          displayName: '  Amaya  ',
          avatarDataUrl: 'javascript:alert(1)',
        },
      },
      blankPlan
    );
    assert.equal(sanitizedBadAvatar.userProfile?.displayName, 'Amaya');
    assert.equal(sanitizedBadAvatar.userProfile?.avatarDataUrl, undefined);

    const portableExportPayload = {
      schemaVersion: 2,
      exportedAt: '2026-12-01T00:00:00.000Z',
      plan: createBlankPlanConfig(),
      userProfile: {
        displayName: 'Kavindu',
        targetTrackNote: '2027 Physical Science',
        bio: 'Morning mechanics & calisthenics',
        avatarDataUrl: sampleAvatar,
      },
      academicProfile: {
        setupCompleted: true,
        educationLevel: 'al',
        streamId: 'physical_science',
        streamOrProgram: 'Physical Science · G.C.E. A/L',
        subjects: ['maths', 'physics', 'chemistry'],
        mathsPart: 'all',
      },
      routineBlueprint: {
        wakeUpClassMin: 345,
        wakeUpHomeMin: 405,
        goalTitle: '2027 Island Rank & Sketching',
        examYear: 2027,
        targetExamDate: '2027-08-03',
        paperYearStart: 2016,
        paperYearEnd: 2026,
        paperGoal: 150,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [1, 2, 3, 4, 5],
        schoolStartMin: 450,
        schoolEndMin: 810,
        recurringClasses: [],
        freeTimes: [{ id: 'ft1', label: 'Evening Walk', days: [0, 3, 6], startMin: 1050, durationMin: 45 }],
        hobbies: [{ id: 'hb1', title: 'Chess Tactics', days: [2, 5], durationMin: 40, preferredWindow: 'evening' }],
        bodyTraining: {
          enabled: true,
          style: 'vtaper_calisthenics',
          title: 'V-Taper Calisthenics',
          days: [1, 3, 5],
          durationMin: 45,
          preferredStartMin: 1020,
          exercises: [],
        },
        autoAdaptEnabled: true,
      },
      appearance: {
        themeId: 'nord',
        accentId: 'emerald',
        dock: { enabled: true, autoHide: false, showViews: true, scope: 'enabled', pinnedToolIds: [], iconSize: 36, magnification: 64 },
      },
      language: 'si',
      enabledTools: ['paper_hub', 'omr_sheet'],
      intensity: 'hard',
      focus: 'paper',
      track: 'home',
      breakMin: 10,
      sleepCutoffMin: 1410,
      soundMuted: true,
      autosaveEnabled: false,
    };

    assert.equal(isAutosaveActive(undefined), true);
    assert.equal(isAutosaveActive({ autosaveEnabled: true }), true);
    assert.equal(isAutosaveActive({ autosaveEnabled: false }), false);

    const parsedPlan = parsePlanImportJson(portableExportPayload);
    assert.equal(parsedPlan.ok, true);
    if (parsedPlan.ok) {
      const merged = applyPortablePlanDataToDb(createEmptyWorklogDb(), parsedPlan);
      const restored = sanitizeWorklogDB(merged, parsedPlan.planRaw, {
        preserveRunningTimers: false,
      });
      assert.equal(restored.userProfile?.displayName, 'Kavindu');
      assert.equal(restored.userProfile?.bio, 'Morning mechanics & calisthenics');
      assert.equal(restored.userProfile?.avatarDataUrl, sampleAvatar);
      assert.equal(restored.academicProfile?.setupCompleted, true);
      assert.equal(restored.routineBlueprint?.goalTitle, '2027 Island Rank & Sketching');
      assert.equal(restored.routineBlueprint?.hobbies[0]?.title, 'Chess Tactics');
      assert.equal(restored.routineBlueprint?.freeTimes[0]?.label, 'Evening Walk');
      assert.equal(restored.language, 'si');
      assert.deepEqual(restored.enabledTools, ['paper_hub', 'omr_sheet']);
      assert.equal(restored.intensity, 'hard');
      assert.equal(restored.focus, 'paper');
      assert.equal(restored.track, 'home');
      assert.equal(restored.breakMin, 10);
      assert.equal(restored.sleepCutoffMin, 1410);
      assert.equal(restored.soundMuted, true);
      assert.equal(restored.autosaveEnabled, false);
      assert.equal(restored.appearance?.themeId, 'nord');

      const bundleRestored = sanitizeWorklogDB(
        mergeBundleIntoDb(createEmptyWorklogDb(), {
          userProfile: parsedPlan.userProfile,
          academicProfile: parsedPlan.academicProfile,
          routineBlueprint: parsedPlan.routineBlueprint,
          appearance: parsedPlan.appearance,
          language: parsedPlan.language,
          enabledTools: parsedPlan.enabledTools,
          intensity: parsedPlan.intensity,
          focus: parsedPlan.focus,
          track: parsedPlan.track,
          breakMin: parsedPlan.breakMin,
          sleepCutoffMin: parsedPlan.sleepCutoffMin,
          soundMuted: parsedPlan.soundMuted,
          autosaveEnabled: parsedPlan.autosaveEnabled,
        }, parsedPlan.planRaw),
        parsedPlan.planRaw
      );
      assert.equal(bundleRestored.userProfile?.avatarDataUrl, sampleAvatar);
      assert.equal(bundleRestored.routineBlueprint?.hobbies[0]?.title, 'Chess Tactics');
      assert.equal(bundleRestored.autosaveEnabled, false);
    }
  });

  await test('15. Experimental features gating & ScreenCapture portal coordinate/input sanitizer', () => {
    const expIds = getExperimentalToolPlugins().map((p) => p.id);
    assert.ok(expIds.includes('whiteboard'));
    assert.ok(expIds.includes('extra_tools'));
    assert.ok(expIds.includes('screen_portal'));

    const offDb = {
      ...createEmptyWorklogDb(),
      experimentalFeaturesEnabled: false,
      enabledTools: ['sleep_detector', 'whiteboard', 'extra_tools', 'screen_portal'],
    };
    assert.equal(isExperimentalEnabled(offDb), false);
    const visibleOff = getVisibleToolPlugins(offDb).map((p) => p.id);
    assert.equal(visibleOff.includes('whiteboard'), false);
    assert.equal(visibleOff.includes('extra_tools'), false);
    assert.equal(visibleOff.includes('screen_portal'), false);
    assert.deepEqual(resolveEnabledToolIds(offDb), ['sleep_detector']);

    const onDb = { ...offDb, experimentalFeaturesEnabled: true };
    assert.equal(isExperimentalEnabled(onDb), true);
    const resolvedOn = resolveEnabledToolIds(onDb);
    assert.ok(resolvedOn.includes('whiteboard'));
    assert.ok(resolvedOn.includes('extra_tools'));
    assert.ok(resolvedOn.includes('screen_portal'));

    // Pillarboxed 16:9 box showing 4:3 video (800x600 inside 1600x600 -> width 800 centered at left=400)
    const rect = computeVideoContentRect(800, 600, 1600, 600);
    assert.equal(rect.width, 800);
    assert.equal(rect.height, 600);
    assert.equal(rect.left, 400);

    const centerPt = mapClientPointToVideoNorm(800, 300, 0, 0, 1600, 600, 800, 600);
    assert.equal(centerPt.inside, true);
    assert.equal(centerPt.nx, 0.5);
    assert.equal(centerPt.ny, 0.5);

    const blackBarPt = mapClientPointToVideoNorm(100, 300, 0, 0, 1600, 600, 800, 600);
    assert.equal(blackBarPt.inside, false);
    assert.equal(blackBarPt.nx, 0);

    assert.equal(isSafeHttpUrl('https://chatgpt.com'), true);
    assert.equal(isSafeHttpUrl('http://localhost:8080'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);

    assert.equal(isAllowedPortalKey('Enter'), true);
    assert.equal(isAllowedPortalKey('a'), true);
    assert.equal(isAllowedPortalKey('\u0007'), false);

    const clampedClick = sanitizePortalInputEvent({ type: 'click', nx: 1.4, ny: -0.2, button: 'left' });
    assert.equal(clampedClick?.nx, 1);
    assert.equal(clampedClick?.ny, 0);
    assert.equal(sanitizePortalInputEvent({ type: 'bad_event' }), null);

    const roundTripExp = sanitizeWorklogDB(
      applyPortablePlanDataToDb(
        createEmptyWorklogDb(),
        { experimentalFeaturesEnabled: true }
      ),
      createBlankPlanConfig()
    );
    assert.equal(roundTripExp.experimentalFeaturesEnabled, true);
  });

  await test('16. Leaderboard, Sleep Detector (Experimental), Dictionary helpers & Menu Bar applet config', () => {
    const defaults = getDefaultEnabledToolIds();
    assert.equal(defaults.includes('voice_input'), false, 'Voice Input tool must be removed');
    assert.ok(defaults.includes('leaderboard'), 'Leaderboard tool should be enabled by default');
    assert.ok(defaults.includes('dictionary'));

    const experimentalIds = getExperimentalToolPlugins().map((p) => p.id);
    assert.ok(defaults.includes('sleep_detector'), 'Sleep Detector must remain registered in default tools');
    assert.equal(experimentalIds.includes('voice_input'), false);

    // Dictionary query sanitizer
    assert.equal(cleanDictionaryQuery('  Entropy!!  '), 'Entropy');
    assert.equal(isValidDictionaryQuery('entropy'), true);
    assert.equal(isValidDictionaryQuery('well-known'), true);
    assert.equal(isValidDictionaryQuery(''), false);
    assert.equal(isValidDictionaryQuery('12345'), false);

    // Sanitizer preserves valid dictionarySavedWords & menuBar config while rejecting junk
    const sanitized = sanitizeWorklogDB(
      {
        ...createEmptyWorklogDb(),
        dictionarySavedWords: ['  Entropy ', 'Synthesis', '123-bad', 'entropy'],
        appearance: resolveAppearance({
          menuBar: {
            autoHide: false,
            compact: false,
            showBrandLogo: true,
            showBrandText: true,
            showNavTabs: true,
            showClock: true,
            showEndDay: true,
            showSearch: true,
            showDictionary: true,
            showSound: true,
            showThemeToggle: true,
            showLanguage: true,
            showAccount: true,
          },
        }),
      },
      createBlankPlanConfig()
    );
    assert.deepEqual(sanitized.dictionarySavedWords, ['entropy', 'synthesis']);
    assert.equal(sanitized.appearance?.menuBar?.showDictionary, true);
  });

  await test('17. Shared format, clamp, and safeStorage helpers', () => {
    // fmtMinSec & fmtDuration edge cases: negative, fractional, non-finite, >= 1h
    assert.equal(fmtMinSec(-5), '00:00');
    assert.equal(fmtMinSec(0), '00:00');
    assert.equal(fmtMinSec(125.9), '02:05');
    assert.equal(fmtMinSec(Number.NaN), '00:00');
    assert.equal(fmtMinSec(Number.POSITIVE_INFINITY), '00:00');
    assert.equal(fmtDuration(-10), '00:00');
    assert.equal(fmtDuration(59.8), '00:59');
    assert.equal(fmtDuration(3661.4), '1:01:01');
    assert.equal(formatHms(-5), '00:00:00');
    assert.equal(formatHms(Number.NaN), '00:00:00');
    assert.equal(formatHms(3661.9), '01:01:01');
    assert.equal(formatDurationSec(-120), '0h 00m');
    assert.equal(formatDurationSec(Number.NaN), '0h 00m');
    assert.equal(formatDurationSec(Number.POSITIVE_INFINITY, 'si'), '0පැ 00මි');

    // clamp bounds
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(clamp(42, 0, 10), 10);

    // safeStorage: SSR / no window fallback
    assert.deepEqual(readJSON('any_key', { ok: true }), { ok: true });
    assert.equal(writeJSON('any_key', { a: 1 }), false);

    // safeStorage: mocked window.localStorage round-trip, malformed JSON, and quota errors
    const store = new Map<string, string>();
    const prevWindow = (globalThis as Record<string, unknown>).window;
    try {
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
          setItem: (k: string, v: string) => {
            if (k === 'quota_fail') throw new Error('QuotaExceededError');
            store.set(k, v);
          },
        },
      };
      assert.equal(writeJSON('k1', { count: 7, tag: 'test' }), true);
      assert.deepEqual(readJSON('k1', { count: 0, tag: '' }), { count: 7, tag: 'test' });
      assert.deepEqual(readJSON('missing_key', [1, 2]), [1, 2]);
      store.set('bad_json', '{not valid json');
      assert.deepEqual(readJSON('bad_json', { fallback: true }), { fallback: true });
      assert.equal(writeJSON('quota_fail', { x: 1 }), false);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    }
  });

  await test('18. Characterization tests: sanitizeWorklogDB, packDaySchedule, adjustScheduleForHardcoreHours & computeStats', () => {
    const goldenPath = path.resolve(process.cwd(), 'scripts', 'golden', 'characterization.json');
    const golden = JSON.parse(fs.readFileSync(goldenPath, 'utf8')) as {
      fixedMs: number;
      dayKey: string;
      sanitized: unknown;
      stats: unknown;
      packResult: unknown;
      packedDay: unknown;
      hardcoreResult: unknown;
      hardcoreDay: unknown;
    };

    setNowProvider(() => golden.fixedMs);
    try {
      const seed = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'seed-db.json'), 'utf8'));
      const planRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'plan.json'), 'utf8'));
      const sylRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'syllabus.json'), 'utf8'));
      const plan = buildEffectivePlan(planRaw, sylRaw);

      const norm = <T>(v: T): T => JSON.parse(JSON.stringify(v));

      const sanitized = sanitizeWorklogDB(seed, plan, { preserveRunningTimers: false });
      assert.deepEqual(norm(sanitized), golden.sanitized);

      const stats = computeStats(sanitized, plan);
      assert.deepEqual(norm(stats), golden.stats);

      const dbPack = structuredClone(sanitized);
      const packResult = packDaySchedule(golden.dayKey, dbPack, plan, { pullFromNow: true });
      assert.deepEqual(norm(packResult), golden.packResult);
      assert.deepEqual(norm(dbPack.days[golden.dayKey]), golden.packedDay);

      const dbHardcore = structuredClone(sanitized);
      const hardcoreResult = adjustScheduleForHardcoreHours(golden.dayKey, 8, dbHardcore, plan);
      assert.deepEqual(norm(hardcoreResult), golden.hardcoreResult);
      assert.deepEqual(norm(dbHardcore.days[golden.dayKey]), golden.hardcoreDay);
    } finally {
      setNowProvider(null);
    }
  });

  await test('19. Schema versioning: v3 current no-op, v1->v3 migration, sanitize match, and v99 rejection', () => {
    const seed = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'seed-db.json'), 'utf8'));
    const planRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'plan.json'), 'utf8'));
    const sylRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'syllabus.json'), 'utf8'));
    const plan = buildEffectivePlan(planRaw, sylRaw);

    assert.equal(CURRENT_SCHEMA_VERSION, 3);

    // Unversioned seed migrates 1 -> 3 (adds sleepCutoffMin & minSleepHours: 7)
    const migSeed = migrateToCurrent(seed);
    assert.equal(migSeed.migratedFrom, 1);
    assert.equal(migSeed.raw.schemaVersion, 3);
    assert.equal(migSeed.raw.minSleepHours, 7);
    assert.equal(migSeed.raw.sleepCutoffMin, 1380);

    // Already-v3 data is a clean no-op
    const v3Seed = { ...structuredClone(seed), schemaVersion: 3, minSleepHours: 7.5 };
    const migV3 = migrateToCurrent(v3Seed);
    assert.equal(migV3.migratedFrom, null);
    assert.deepEqual(migV3.raw, v3Seed);

    const sanDirect = sanitizeWorklogDB(seed, plan, { preserveRunningTimers: false });
    const sanFromMigrated = sanitizeWorklogDB(migSeed.raw, plan, { preserveRunningTimers: false });
    assert.equal(sanFromMigrated.schemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(sanFromMigrated.minSleepHours, 7);
    assert.deepEqual(
      JSON.parse(JSON.stringify({ ...sanFromMigrated, updated: 0 })),
      JSON.parse(JSON.stringify({ ...sanDirect, updated: 0 }))
    );

    const customMig = migrateToCurrent(
      { ...seed, schemaVersion: 1 },
      [
        {
          from: 1,
          to: 2,
          run: (raw) => ({ ...raw, migratedTag: 'ok' }),
        },
        {
          from: 2,
          to: 3,
          run: (raw) => ({ ...raw, minSleepHours: 8 }),
        },
      ]
    );
    assert.equal(customMig.migratedFrom, 1);
    assert.equal(customMig.raw.schemaVersion, 3);
    assert.equal((customMig.raw as Record<string, unknown>).migratedTag, 'ok');
    assert.equal((customMig.raw as Record<string, unknown>).minSleepHours, 8);

    const v99 = { ...seed, schemaVersion: 99, futureField: { nested: 1 } };
    const snapshot = JSON.stringify(v99);
    assert.throws(
      () => migrateToCurrent(v99),
      (err: unknown) => err instanceof FutureSchemaVersionError && err.foundVersion === 99
    );
    assert.equal(JSON.stringify(v99), snapshot);
  });

  await test('20. Coach runway phases at 10, 60, and 200 days (proportional split & <=14d triage)', () => {
    const r10 = computeRunwayPlan(10);
    assert.equal(r10.triageHighYield, true);
    assert.equal(r10.phases.find((p) => p.id === 'learn')?.days, 0);
    assert.ok((r10.phases.find((p) => p.id === 'practice')?.days || 0) >= 3);
    assert.ok((r10.phases.find((p) => p.id === 'taper')?.days || 0) >= 1);
    assert.equal(
      r10.phases.reduce((acc, p) => acc + p.days, 0),
      10
    );
    assert.equal(getRunwayPhaseForDayOffset(r10, 0), 'practice');
    assert.equal(getRunwayPhaseForDayOffset(r10, 9), 'taper');

    const r60 = computeRunwayPlan(60);
    assert.equal(r60.triageHighYield, false);
    assert.equal(r60.phases.find((p) => p.id === 'learn')?.days, 24);
    assert.equal(r60.phases.find((p) => p.id === 'practice')?.days, 18);
    assert.equal(r60.phases.find((p) => p.id === 'simulation')?.days, 12);
    assert.equal(r60.phases.find((p) => p.id === 'taper')?.days, 6);
    assert.equal(getRunwayPhaseForDayOffset(r60, 0), 'learn');
    assert.equal(getRunwayPhaseForDayOffset(r60, 30), 'practice');
    assert.equal(getRunwayPhaseForDayOffset(r60, 50), 'simulation');
    assert.equal(getRunwayPhaseForDayOffset(r60, 58), 'taper');

    const r200 = computeRunwayPlan(200);
    assert.equal(r200.triageHighYield, false);
    assert.equal(r200.phases.find((p) => p.id === 'learn')?.days, 80);
    assert.equal(r200.phases.find((p) => p.id === 'practice')?.days, 60);
    assert.equal(r200.phases.find((p) => p.id === 'simulation')?.days, 40);
    assert.equal(r200.phases.find((p) => p.id === 'taper')?.days, 20);

    const rCustom = computeRunwayPlan(100, { learn: 20, practice: 50, simulation: 20, taper: 10 });
    assert.equal(rCustom.phases.find((p) => p.id === 'practice')?.days, 50);
  });

  await test('21. Topic ranking by marks gained per hour & whyThisTopic template attribution', () => {
    const fixedMs = 1796185800000; // 2026-12-02
    setNowProvider(() => fixedMs);
    try {
      const plan = loadReadOnlyPlan();
      const db = createEmptyWorklogDb();
      db.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        streamId: 'physical_science',
        subjects: ['maths', 'physics', 'chemistry'],
      };
      db.routineBlueprint = {
        wakeUpClassMin: 330,
        wakeUpHomeMin: 390,
        goalTitle: 'A/L Exam',
        targetExamDate: addDays(getTodayKey(), 60),
        examYear: 2027,
        paperYearStart: 2015,
        paperYearEnd: 2024,
        paperGoal: 120,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [],
        schoolStartMin: 450,
        schoolEndMin: 840,
        recurringClasses: [],
        freeTimes: [],
        hobbies: [],
        bodyTraining: { enabled: false, style: 'none', title: '', preferredStartMin: 1020, durationMin: 45, days: [], exercises: [] },
        autoAdaptEnabled: true,
      };

      // Mark cm01 as strong (92%) and theory done, ph02 as weak (35%) with mistakes & due FSRS card
      db.theoryUnits = { cm01: true, ph02: false };
      db.unitMarks = {
        cm01: { '2024': { mg: 92, mt: 100, sg: 0, st: 0, eg: 0, et: 0 } },
        ph02: { '2024': { mg: 35, mt: 100, sg: 0, st: 0, eg: 0, et: 0 } },
      };
      db.mockExamResults = [
        {
          id: 'mr1',
          setId: 's1',
          title: 'Mechanics Mock',
          subject: 'physics',
          score: 3,
          total: 10,
          pct: 30,
          durationSec: 600,
          takenAt: fixedMs,
          byTopic: [{ topic: 'ph02 Mechanics', correct: 1, total: 8 }],
        },
      ];
      db.mistakeNotebook = [
        {
          id: 'm1',
          createdAt: fixedMs,
          subject: 'physics',
          topic: 'ph02',
          prompt: 'F=ma',
          userAns: '0',
          expectedAns: '10',
          errorType: 'concept_gap',
          reason: 'Missed net force term',
        },
      ];
      db.fsrsCards = [
        {
          id: 'f1',
          front: 'Torque',
          back: 'r x F',
          subject: 'physics',
          tags: ['ph02'],
          dueAt: fixedMs - 3600_000,
          stability: 1,
          difficulty: 5,
          elapsedDays: 2,
          scheduledDays: 1,
          reps: 1,
          lapses: 1,
          state: 'relearning',
        },
      ];

      const ranks = rankTopicsByMarksPerHour(db, plan, { todayKey: getTodayKey() });
      const ph02Rank = ranks.find((r) => r.unitId === 'ph02');
      const cm01Rank = ranks.find((r) => r.unitId === 'cm01');
      assert.ok(ph02Rank && cm01Rank);
      assert.ok(
        ph02Rank.score > cm01Rank.score,
        `Weak topic ph02 (${ph02Rank.score}) must outrank near-mastered cm01 (${cm01Rank.score})`
      );
      assert.ok(ph02Rank.dueFsrsCount >= 1);
      assert.ok(ph02Rank.mistakeCount >= 1);
      assert.ok(ph02Rank.whyEn.length > 5 && ph02Rank.whySi.length > 5);

      const dayBlocks = buildDayTemplate(getTodayKey(), 'home', plan, db);
      const studyBlock = dayBlocks.find((b) => b.unit);
      assert.ok(studyBlock, 'Generated day template must include ranked study blocks');
      assert.ok(studyBlock.whyThisTopic && studyBlock.whyThisTopicSi);
    } finally {
      setNowProvider(null);
    }
  });

  await test('22. Feasibility labels (on_track / at_risk / unrealistic) & safe rollover within sleep cap', () => {
    const fixedMs = 1796185800000;
    setNowProvider(() => fixedMs);
    try {
      const plan = loadReadOnlyPlan();
      const db = sanitizeWorklogDB(createEmptyWorklogDb(), plan);
      db.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        streamId: 'physical_science',
        subjects: ['maths', 'physics', 'chemistry'],
      };
      db.routineBlueprint = {
        wakeUpClassMin: 330,
        wakeUpHomeMin: 360,
        goalTitle: 'A/L Exam',
        targetExamDate: addDays(getTodayKey(), 220),
        examYear: 2027,
        paperYearStart: 2015,
        paperYearEnd: 2024,
        paperGoal: 120,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [],
        schoolStartMin: 450,
        schoolEndMin: 840,
        recurringClasses: [],
        freeTimes: [],
        hobbies: [],
        bodyTraining: { enabled: false, style: 'none', title: '', preferredStartMin: 1020, durationMin: 45, days: [], exercises: [] },
        autoAdaptEnabled: true,
        minSleepHours: 7,
      };

      const onTrack = evaluateCoachFeasibility(db, plan);
      assert.equal(onTrack.status, 'on_track');

      // Move exam date to 5 days away -> unrealistic before sleep limits, must provide options
      db.routineBlueprint!.targetExamDate = addDays(getTodayKey(), 5);
      const unrealistic = evaluateCoachFeasibility(db, plan);
      assert.equal(unrealistic.status, 'unrealistic');
      assert.ok(unrealistic.options.some((o) => o.action === 'cut_scope_high_yield'));
      assert.ok(unrealistic.options.some((o) => o.action === 'move_deadline'));

      // Target between at_risk threshold (0.85 < loadRatio <= 1.05)
      const midDays = Math.max(10, Math.ceil(unrealistic.hoursNeeded / (0.95 * Math.max(1, onTrack.dailyAvailableAvgHours))));
      const atRisk = evaluateCoachFeasibility(db, plan, addDays(getTodayKey(), midDays));
      assert.ok(
        atRisk.status === 'at_risk' || atRisk.status === 'unrealistic',
        `Expected tight timeline (${midDays}d) to flag risk, got ${atRisk.status} (ratio ${atRisk.loadRatio})`
      );

      // Safe rolloverBlocksToTomorrow: overflow blocks do NOT silently pile past tomorrow's sleep floor
      const todayKey = getTodayKey();
      const tomorrowKey = addDays(todayKey, 1);
      const day = ensureDayRecord(db, todayKey, plan);
      const tmDay = ensureDayRecord(db, tomorrowKey, plan);
      const extraBlocks: ScheduleBlock[] = Array.from({ length: 8 }, (_, idx) => ({
        id: `ov_${idx}`,
        start: 1100,
        end: 1220,
        orig: [1100, 1220],
        ideal: 120,
        cat: 'maths_practice',
        unit: 'cm01',
        stage: null,
        status: 'unscheduled',
        elapsedSec: 0,
        title: `Overflow Drill ${idx + 1}`,
        reason: 'sleep_guard',
      }));
      day[day.track] = extraBlocks;
      rolloverBlocksToTomorrow(db, todayKey, plan);
      const tomorrowCeiling = getHardSleepCutoffMin(tomorrowKey, tmDay.cutoff, db, plan.scheduler.cutoff);
      const tomorrowList = db.days[tomorrowKey][db.days[tomorrowKey].track] || [];
      const scheduledTomorrow = tomorrowList.filter(
        (b) => b.status === 'pending' || b.status === 'running' || b.status === 'paused'
      );
      for (const b of scheduledTomorrow) {
        assert.ok(
          b.end <= tomorrowCeiling,
          `Rolled-over block ${b.title} (${b.end}) must never exceed tomorrow's hard sleep ceiling (${tomorrowCeiling})`
        );
      }
    } finally {
      setNowProvider(null);
    }
  });

  await test('23. Hard sleep guard across all modes, adjustable floor, lowest-priority drop & short-night recovery', () => {
    const fixedMs = 1796185800000;
    setNowProvider(() => fixedMs);
    try {
      const plan = loadReadOnlyPlan();
      const db = sanitizeWorklogDB(createEmptyWorklogDb(), plan);
      db.routineBlueprint = {
        wakeUpClassMin: 360,
        wakeUpHomeMin: 360, // 6:00 AM tomorrow
        goalTitle: 'A/L Exam',
        targetExamDate: addDays(getTodayKey(), 60),
        examYear: 2027,
        paperYearStart: 2015,
        paperYearEnd: 2024,
        paperGoal: 120,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [],
        schoolStartMin: 450,
        schoolEndMin: 840,
        recurringClasses: [],
        freeTimes: [],
        hobbies: [],
        bodyTraining: { enabled: false, style: 'none', title: '', preferredStartMin: 1020, durationMin: 45, days: [], exercises: [] },
        autoAdaptEnabled: true,
        minSleepHours: 8, // 8h sleep floor -> 360 + 1440 - 480 = 1320 (10:00 PM hard limit)
      };
      db.minSleepHours = 8;
      db.sleepCutoffMin = 1500; // Even if user sets 1:00 AM cutoff, 8h sleep before 6:00 AM caps at 10:00 PM (1320)

      const todayKey = getTodayKey();
      const hardLimit = getHardSleepCutoffMin(todayKey, 1500, db, plan.scheduler.cutoff);
      assert.equal(hardLimit, 1320);

      for (const mode of ['light', 'normal', 'hard'] as const) {
        const modeDb = structuredClone(db);
        const d = ensureDayRecord(modeDb, todayKey, plan);
        d.intensity = mode;
        d.cutoff = 1500;
        d[d.track] = [
          {
            id: 'day_anchor',
            start: 360,
            end: 1100,
            orig: [360, 1100],
            ideal: 740,
            cat: 'class_session',
            fixed: true,
            unit: null,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: '[FIXED CLASS] Full-Day Seminar',
          },
          {
            id: 'low_free',
            start: 1105,
            end: 1225,
            orig: [1105, 1225],
            ideal: 120,
            cat: 'hobby',
            unit: null,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: 'Optional Hobby Session',
          },
          {
            id: 'high_study',
            start: 1230,
            end: 1390,
            orig: [1230, 1390],
            ideal: 160,
            cat: 'maths_practice',
            unit: 'cm01',
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: 'High Priority Maths Paper',
          },
        ];
        packDaySchedule(todayKey, modeDb, plan, { pullFromNow: false });
        const packed = modeDb.days[todayKey][d.track] || [];
        for (const blk of packed.filter((b) => b.status === 'pending')) {
          assert.ok(blk.end <= hardLimit, `${mode} mode must never pack past sleep floor ${hardLimit} (got ${blk.end})`);
        }
        const droppedFree = packed.find((b) => b.id === 'low_free');
        const keptHigh = packed.find((b) => b.id === 'high_study');
        assert.equal(keptHigh?.status, 'pending', `${mode} mode keeps high-priority study`);
        assert.equal(droppedFree?.status, 'unscheduled', `${mode} mode drops lower-priority block first`);
      }

      // Log short/overrun night yesterday -> triggers recovery load reduction today
      const yesterday = addDays(todayKey, -1);
      const nightRec = recordSleepNightEntry(db, {
        dayKey: yesterday,
        bedtimeMin: 1500, // 1:00 AM -> only 5h before 6:00 AM (< 8h floor!)
        plannedCutoffMin: 1320,
      });
      assert.equal(nightRec.shortNight, true);
      assert.ok(nightRec.overrunMin > 0);
      const consistency = computeSleepConsistency(db, todayKey);
      assert.equal(consistency.needsRecoveryLoadCut, true);
      assert.ok(consistency.recoveryCutPct >= 15);
    } finally {
      setNowProvider(null);
    }
  });

  await test('24. Insights Lab mark projection, gap/confidence note, replan triggers & undo', () => {
    const fixedMs = 1796185800000;
    setNowProvider(() => fixedMs);
    try {
      const plan = loadReadOnlyPlan();
      const db = sanitizeWorklogDB(createEmptyWorklogDb(), plan);
      db.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        streamId: 'physical_science',
        subjects: ['maths', 'physics'],
      };
      db.routineBlueprint = {
        wakeUpClassMin: 330,
        wakeUpHomeMin: 390,
        goalTitle: 'A/L Exam',
        targetExamDate: addDays(getTodayKey(), 60),
        examYear: 2027,
        paperYearStart: 2015,
        paperYearEnd: 2024,
        paperGoal: 120,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [],
        schoolStartMin: 450,
        schoolEndMin: 840,
        recurringClasses: [],
        freeTimes: [],
        hobbies: [],
        bodyTraining: { enabled: false, style: 'none', title: '', preferredStartMin: 1020, durationMin: 45, days: [], exercises: [] },
        autoAdaptEnabled: true,
        subjectTargetMarks: { maths: 85, physics: 80 },
      };

      // Sparse data (1 paper) -> sparse confidence note & wide band
      db.paperAttempts = [
        {
          id: 'pa1',
          paperId: 'p_maths_2024',
          paperTitle: '2024 Maths',
          subject: 'maths',
          year: 2024,
          kind: 'mcq',
          takenAt: fixedMs,
          durationSec: 1800,
          totalGot: 30,
          totalMax: 50,
          questions: [{ qNum: 1, topic: 'cm01', got: 30, max: 50 }],
        },
      ];
      const sparseForecasts = computeSubjectMarkProjections(db, plan);
      const mathsSparse = sparseForecasts.find((f) => f.subject === 'maths');
      const physicsSparse = sparseForecasts.find((f) => f.subject === 'physics');
      assert.ok(mathsSparse && physicsSparse);
      assert.equal(mathsSparse.currentPct, 60);
      assert.equal(mathsSparse.confidence, 'sparse');
      assert.equal(mathsSparse.targetPct, 85);
      assert.ok(mathsSparse.projectedHigh >= mathsSparse.projectedLow);
      assert.ok(physicsSparse.currentPct === null && physicsSparse.confidence === 'sparse');
      assert.ok(physicsSparse.noteEn.toLowerCase().includes('no ') || physicsSparse.noteEn.toLowerCase().includes('log'));

      // Log deadline change replan & verify 1-line summary + undo restores exact prior state
      const beforeTarget = db.routineBlueprint!.targetExamDate;
      const prevSnapshot = captureCoachReplanSnapshot(db);
      db.routineBlueprint!.targetExamDate = addDays(getTodayKey(), 35);
      const rec = replanFromToday(db, plan, 'deadline_changed', { prevSnapshot });
      assert.ok(rec);
      assert.ok(rec.reasonEn.length > 10 && rec.reasonSi.length > 5);
      assert.equal(rec.trigger, 'deadline_changed');

      const undone = undoLastCoachReplan(db);
      assert.equal(undone.ok, true);
      assert.equal(db.lastCoachReplan?.undone, true);
      assert.equal(db.routineBlueprint?.targetExamDate, beforeTarget);
    } finally {
      setNowProvider(null);
    }
  });

  await test('25. Audit chain >500 rollover continuity & deep conflict merge preservation', async () => {
    // Rollover >500 entries keeps monotonic idx and passes verifyAuditChain
    let chain = appendAuditChainEntry(undefined, 'block_done', 'Entry 0', 1_700_000_000_000);
    for (let i = 1; i < 525; i++) {
      chain = appendAuditChainEntry(chain, 'practice', `Entry ${i}`, 1_700_000_000_000 + i * 1000);
    }
    assert.equal(chain.length, 500);
    assert.equal(chain[0].idx, 25);
    assert.equal(chain[chain.length - 1].idx, 524);
    assert.deepEqual(verifyAuditChain(chain), {
      valid: true,
      empty: false,
      length: 500,
      brokenAtIdx: null,
    });

    // Tampering / dropping an interior entry must still fail verification
    const droppedMid = [...chain.slice(0, 10), ...chain.slice(11)];
    assert.equal(verifyAuditChain(droppedMid).valid, false);

    // Proof export (>100 entries) remains verifiable
    let signedChain = chain.slice(0, 104);
    signedChain.push(
      await appendSignedAuditEntry(signedChain, 'mock_exam', 'Signed milestone', 1_700_000_999_000).then(
        (arr) => arr[arr.length - 1]
      )
    );
    const proofJson = buildSignedAuditProof(signedChain, 'Alex');
    const proofCheck = await verifySignedAuditProof(proofJson);
    assert.equal(proofCheck.ok, true);
    assert.equal(proofCheck.length, 100);

    // Conflict merge preserves concurrent edits across nested WorklogDB fields
    const serverDb = sanitizeWorklogDB(
      {
        rev: 10,
        updated: 2000,
        academicProfile: {
          setupCompleted: true,
          educationLevel: 'al',
          subjects: ['maths', 'physics'],
          customSubjects: [{ id: 'cs_s', name: 'ServerSubject' }],
          updatedAt: 1900,
        },
        unitMarks: {
          u_maths_1: { '2022': { mg: 40, mt: 50, sg: 30, st: 40, eg: 20, et: 30 } },
        },
        pastPapers: {
          u_maths_1: { '2022': { p1: true } },
        },
        paperClasses: [
          {
            id: 'pc_1',
            name: 'Maths Class',
            subject: 'maths',
            entries: [{ id: 'e_srv', paperName: 'Paper S', date: '2026-11-01', got: 72, total: 100 }],
          },
        ],
        termTests: [{ term: 1, label: 'Term 1', maths: { got: 75, total: 100 } }],
        examCampaigns: [
          {
            id: 'camp_srv',
            subject: 'maths',
            targetDate: '2027-08-01',
            startDate: '2026-11-01',
            complexityPct: 80,
            includeTheory: true,
            targetPapers: 20,
            createdAt: '2026-11-01T00:00:00Z',
            unitIds: ['u_maths_1'],
          },
        ],
      },
      plan
    );

    const localDb = sanitizeWorklogDB(
      {
        rev: 9,
        updated: 2500,
        academicProfile: {
          setupCompleted: false,
          educationLevel: 'al',
          subjects: ['chemistry'],
          customSubjects: [{ id: 'cs_l', name: 'LocalSubject' }],
          updatedAt: 1800,
        },
        unitMarks: {
          u_physics_1: { '2023': { mg: 35, mt: 50, sg: 25, st: 40, eg: 15, et: 30 } },
        },
        pastPapers: {
          u_maths_1: { '2023': { p2: true } },
        },
        paperClasses: [
          {
            id: 'pc_1',
            name: 'Maths Class',
            subject: 'maths',
            entries: [{ id: 'e_loc', paperName: 'Paper L', date: '2026-11-02', got: 81, total: 100 }],
          },
        ],
        termTests: [{ term: 1, label: 'Term 1', physics: { got: 82, total: 100 } }],
        examCampaigns: [
          {
            id: 'camp_loc',
            subject: 'physics',
            targetDate: '2027-08-01',
            startDate: '2026-11-02',
            complexityPct: 85,
            includeTheory: true,
            targetPapers: 15,
            createdAt: '2026-11-02T00:00:00Z',
            unitIds: ['u_physics_1'],
          },
        ],
      },
      plan
    );

    const merged = mergeWorklogConflict(serverDb, localDb);
    assert.equal(merged.rev, 10);
    assert.ok(merged.unitMarks.u_maths_1?.['2022'] && merged.unitMarks.u_physics_1?.['2023']);
    assert.equal((merged.pastPapers as Record<string, Record<string, { p1?: boolean; p2?: boolean }>>).u_maths_1?.['2022']?.p1, true);
    assert.equal((merged.pastPapers as Record<string, Record<string, { p1?: boolean; p2?: boolean }>>).u_maths_1?.['2023']?.p2, true);
    assert.equal(merged.paperClasses?.[0].entries.length, 2);
    assert.equal(merged.termTests?.[0].maths?.got, 75);
    assert.equal(merged.termTests?.[0].physics?.got, 82);
    assert.equal(merged.examCampaigns?.length, 2);
    assert.equal(merged.academicProfile?.setupCompleted, true);
    assert.ok(merged.academicProfile?.subjects.includes('maths') && merged.academicProfile?.subjects.includes('chemistry'));
    assert.equal(merged.academicProfile?.customSubjects?.length, 2);
  });

  await test('26. Behavioral loops: vtaper light protection, honest readiness, 7d sprint cap, body check-in, weekday sleep guard & temptation bundling', () => {
    setNowProvider(() => new Date('2026-12-02T08:00:00Z').getTime());
    try {
      // 1) vtaper pin in blueprint & protected in light mode packing
      const emptyDb = createEmptyWorklogDb();
      emptyDb.intensity = 'light';
      emptyDb.routineBlueprint = {
        wakeUpClassMin: 360,
        wakeUpHomeMin: 390,
        goalTitle: 'Test Blueprint',
        targetExamDate: '2027-08-01',
        examYear: 2027,
        paperGoal: 40,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [1, 2, 3, 4, 5],
        schoolStartMin: 450,
        schoolEndMin: 810,
        recurringClasses: [],
        freeTimes: [],
        bodyTraining: {
          enabled: true,
          style: 'vtaper_calisthenics',
          title: 'V-Taper Calisthenics',
          days: [0, 1, 2, 3, 4, 5, 6],
          preferredStartMin: 1020,
          durationMin: 45,
          exercises: [],
        },
        hobbies: [],
        autoAdaptEnabled: false,
      };
      const builtBlocks = buildDayTemplate('2026-12-02', 'home', plan, emptyDb);
      const vtBlock = builtBlocks.find((b) => b.cat === 'vtaper');
      assert.ok(vtBlock, 'expected vtaper block from blueprint');
      assert.equal(vtBlock.pin, true);

      // Even without pin, light mode must not demote vtaper behind walk/english in tight capacity
      const lightPackDb = createEmptyWorklogDb();
      lightPackDb.intensity = 'light';
      lightPackDb.days['2026-12-03'] = {
        track: 'home',
        intensity: 'light',
        focus: 'balanced',
        hardcoreHours: 2,
        cutoff: 480,
        home: [
          {
            id: 'lt_eng',
            start: 360,
            end: 420,
            orig: [360, 420],
            ideal: 60,
            cat: 'english',
            unit: null,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: 'English',
          },
          {
            id: 'lt_walk',
            start: 360,
            end: 405,
            orig: [360, 405],
            ideal: 45,
            cat: 'walk',
            unit: null,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: 'Walk',
          },
          {
            id: 'lt_vt',
            start: 360,
            end: 420,
            orig: [360, 420],
            ideal: 60,
            cat: 'vtaper',
            unit: null,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: 'V-Taper Workout',
          },
        ],
        class: [],
      };
      packDaySchedule('2026-12-03', lightPackDb, plan, { pullFromNow: false });
      const packedVt = lightPackDb.days['2026-12-03'].home?.find((b) => b.id === 'lt_vt');
      assert.equal(packedVt?.status, 'pending', 'vtaper block should stay scheduled in light mode');

      // 2) Honest readiness score (Level 15+ without unit mastery/papers does not clamp al >= 90)
      const highXpDb = createEmptyWorklogDb();
      for (let d = 0; d < 20; d++) {
        const dk = addDays('2026-11-01', d);
        highXpDb.days[dk] = {
          track: 'home',
          intensity: 'normal',
          focus: 'balanced',
          hardcoreHours: 6,
          questionsDone: 2000,
          home: [],
          class: [],
        };
      }
      const highStats = computeStats(highXpDb, plan);
      assert.ok(highStats.level >= 15, `expected level >= 15, got ${highStats.level}`);
      assert.ok(highStats.al < 90, `expected honest readiness < 90 without mastery/papers, got ${highStats.al}`);

      // 3) 7-day capped sprint (3500 XP) & recovery quests
      const sprintDb = createEmptyWorklogDb();
      sprintDb.sleepLogs = {};
      for (let i = 0; i < 7; i++) {
        const dk = addDays('2026-12-02', -i);
        sprintDb.sleepLogs[dk] = {
          date: dk,
          bedtimeMin: 1360,
          plannedCutoffMin: 1380,
          wakeMin: 360,
          sleepHours: 7.3,
          overrunMin: 0,
          shortNight: false,
        };
        const dayBlocks: ScheduleBlock[] = [
          {
            id: `sp_${i}`,
            start: 480,
            end: 540,
            orig: [480, 540],
            ideal: 60,
            cat: 'physics_practice',
            unit: null,
            stage: null,
            status: 'completed',
            elapsedSec: 3600,
            loggedMin: 60,
            title: 'Sprint Practice',
          },
        ];
        if (i < 2) {
          dayBlocks.push(
            {
              id: `vt_${i}`,
              start: 1020,
              end: 1065,
              orig: [1020, 1065],
              ideal: 45,
              cat: 'vtaper',
              unit: null,
              stage: null,
              status: 'completed',
              elapsedSec: 2700,
              loggedMin: 45,
              title: 'Workout',
            },
            {
              id: `rc_${i}`,
              start: 1080,
              end: 1100,
              orig: [1080, 1100],
              ideal: 20,
              cat: 'recall',
              unit: null,
              stage: null,
              status: 'completed',
              elapsedSec: 1200,
              loggedMin: 20,
              title: 'Error-Fix Recall',
            }
          );
        }
        sprintDb.days[dk] = {
          track: 'home',
          intensity: 'normal',
          focus: 'balanced',
          hardcoreHours: 6,
          home: dayBlocks,
          class: [],
        };
      }
      const sprint = computeWeeklySprintStats(sprintDb, plan, '2026-12-02');
      assert.equal(sprint.capXp, WEEKLY_SPRINT_CAP_XP);
      assert.ok(sprint.rawEarnedXp > WEEKLY_SPRINT_CAP_XP);
      assert.equal(sprint.earnedXp, WEEKLY_SPRINT_CAP_XP);
      assert.equal(sprint.capped, true);
      assert.equal(sprint.sprintDay, 7);
      assert.equal(sprint.quests.length, 4);
      assert.ok(sprint.quests.every((q) => q.unlocked), 'all 4 recovery quests should unlock');

      // 4) Daily body check-in 1.6g/kg protein evaluation
      const missProtein = evaluateBodyCheckIn({
        weightKg: 70,
        proteinGrams: 105,
        calorieDeficitHit: true,
        overloadBeatLast: true,
      });
      assert.equal(missProtein.proteinTargetG, 112);
      assert.equal(missProtein.proteinHit, false);
      assert.equal(missProtein.hitsCount, 2);

      const hitAll = evaluateBodyCheckIn({
        weightKg: 70,
        proteinGrams: 112,
        calorieDeficitHit: true,
        overloadBeatLast: true,
      });
      assert.equal(hitAll.proteinHit, true);
      assert.equal(hitAll.hitsCount, 3);

      // 5) Weekday <7h sleep warning (logged + projected)
      const sleepWarnDb = createEmptyWorklogDb();
      sleepWarnDb.sleepLogs = {};
      sleepWarnDb.days['2026-12-02'] = {
        track: 'home',
        intensity: 'normal',
        focus: 'balanced',
        hardcoreHours: 6,
        home: [
          {
            id: 'late_blk',
            start: 1200,
            end: 1410,
            orig: [1200, 1410],
            ideal: 210,
            cat: 'maths_practice',
            unit: null,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            title: 'Late Night Paper',
          },
        ],
        class: [],
      };
      const projectedWarnings = computeDayWarnings('2026-12-02', sleepWarnDb, plan, 'en');
      assert.ok(projectedWarnings.some((w) => w.code === 'short_sleep'), 'projected weekday <7h sleep should warn');

      sleepWarnDb.sleepLogs['2026-12-02'] = {
        date: '2026-12-02',
        bedtimeMin: 1440,
        plannedCutoffMin: 1380,
        wakeMin: 360,
        sleepHours: 6.2,
        overrunMin: 60,
        shortNight: true,
      };
      const loggedWarnings = computeDayWarnings('2026-12-02', sleepWarnDb, plan, 'en');
      assert.ok(loggedWarnings.some((w) => w.code === 'short_sleep' && w.message.includes('6.2h')));

      // 6) Temptation Bundling timer active only for vtaper / paper blocks / paperHubGuard
      const bundleDb = createEmptyWorklogDb();
      const thRunning: ScheduleBlock = {
        id: 'th_run',
        start: 480,
        end: 540,
        orig: [480, 540],
        ideal: 60,
        cat: 'maths_theory',
        unit: null,
        stage: null,
        status: 'running',
        elapsedSec: 120,
        title: 'Theory Reading',
      };
      bundleDb.days['2026-12-02'] = {
        track: 'home',
        intensity: 'normal',
        focus: 'balanced',
        hardcoreHours: 6,
        home: [thRunning],
        class: [],
      };
      assert.equal(isTemptationBundleTimerActive(bundleDb, plan, false), false);
      assert.equal(isTemptationBundleTimerActive(bundleDb, plan, true), true);
      thRunning.cat = 'vtaper';
      assert.equal(isTemptationBundleTimerActive(bundleDb, plan, false), true);
      thRunning.cat = 'maths_practice';
      thRunning.isPaper = true;
      assert.equal(isTemptationBundleTimerActive(bundleDb, plan, false), true);
    } finally {
      setNowProvider(null);
    }
  });

  await test('30. Weak-20% Hunter, >24h mistake recall auto-blocks, weekday sleep guard, theory runway guard & light workout protection', () => {
    const fixedMs = Date.UTC(2026, 11, 2, 4, 0, 0);
    setNowProvider(() => fixedMs);
    try {
      const planRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'plan.json'), 'utf8'));
      const sylRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'syllabus.json'), 'utf8'));
      const plan = buildEffectivePlan(planRaw, sylRaw);

      // 1) Weak-20% flagging until >= 85% + unresolved mistake density boost
      const weakDb = createEmptyWorklogDb();
      weakDb.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        subjects: ['maths', 'physics', 'chemistry'],
      };
      const uTarget = plan.units[0];
      assert.ok(uTarget);
      weakDb.unitMarks = {
        [uTarget.id]: {
          '2024': { mg: 55, mt: 100, sg: 55, st: 100, eg: 55, et: 100 },
        },
      };
      weakDb.mistakeNotebook = [
        {
          id: 'mk_stale_1',
          subject: uTarget.subject,
          topic: uTarget.title,
          unitId: uTarget.id,
          prompt: 'Sign flip in equilibrium',
          userAns: '-10',
          expectedAns: '10',
          errorType: 'sign_error',
          reason: 'Sign flip in equilibrium',
          fixRule: 'Draw axis arrows first',
          createdAt: fixedMs - 36 * 3600 * 1000,
          resolved: false,
        },
      ];
      const ranksWeak = rankTopicsByMarksPerHour(weakDb, plan, { todayKey: '2026-12-02' });
      const rankedTarget = ranksWeak.find((r) => r.unitId === uTarget.id);
      assert.ok(rankedTarget?.isWeak20, 'unit with 55% + unresolved mistakes should be Weak-20%');
      assert.equal(rankedTarget?.unresolvedMistakeCount, 1);

      // Clearing marks >= 85% removes isWeak20
      weakDb.unitMarks[uTarget.id] = {
        '2024': { mg: 90, mt: 100, sg: 90, st: 100, eg: 90, et: 100 },
      };
      weakDb.mistakeNotebook![0].resolved = true;
      const ranksStrong = rankTopicsByMarksPerHour(weakDb, plan, { todayKey: '2026-12-02' });
      const rankedStrongTarget = ranksStrong.find((r) => r.unitId === uTarget.id);
      assert.ok(!rankedStrongTarget?.isWeak20, 'unit >=85% with no unresolved mistakes should clear Weak-20%');

      // 2) Unresolved mistake >24h auto-enqueues Error-Fix & FSRS Retrieval block in packDaySchedule
      const errFixDb = createEmptyWorklogDb();
      errFixDb.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        subjects: ['maths', 'physics', 'chemistry'],
      };
      errFixDb.routineBlueprint = {
        wakeUpClassMin: 330,
        wakeUpHomeMin: 360,
        goalTitle: 'A/L Target',
        targetExamDate: '2027-08-01',
        paperGoal: 40,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [],
        schoolStartMin: 450,
        schoolEndMin: 810,
        recurringClasses: [],
        freeTimes: [],
        hobbies: [],
        bodyTraining: {
          enabled: true,
          style: 'vtaper_calisthenics',
          title: 'V-Taper Training',
          days: [1, 3, 5, 6],
          durationMin: 45,
          preferredStartMin: 960,
          exercises: [],
        },
        autoAdaptEnabled: true,
      };
      errFixDb.mistakeNotebook = [
        {
          id: 'mk_old_1',
          subject: 'physics',
          topic: uTarget.title,
          unitId: uTarget.id,
          prompt: 'Missed normal reaction component',
          userAns: 'mg',
          expectedAns: 'mg cos theta',
          errorType: 'concept_gap',
          reason: 'Missed normal reaction component',
          fixRule: 'Resolve perpendicular to incline',
          createdAt: fixedMs - 30 * 3600 * 1000,
          resolved: false,
        },
      ];
      errFixDb.days['2026-12-02'] = {
        track: 'home',
        intensity: 'normal',
        focus: 'balanced',
        hardcoreHours: 6,
        home: [],
        class: [],
      };
      packDaySchedule('2026-12-02', errFixDb, plan, { pullFromNow: false });
      const errBlk = (errFixDb.days['2026-12-02'].home || []).find((b) => (b.mistakeIds || []).includes('mk_old_1'));
      assert.ok(errBlk, 'stale unresolved mistake (>24h) should enqueue an Error-Fix recall block');
      assert.equal(errBlk?.cat, 'recall');

      // 3) Weekday Sleep-Restriction Guard (2+ consecutive weekdays <7h) & light workout protection
      const sleepGuardDb = createEmptyWorklogDb();
      sleepGuardDb.academicProfile = { setupCompleted: true, educationLevel: 'al', subjects: ['maths', 'physics', 'chemistry'] };
      // 2026-11-30 = Mon, 2026-12-01 = Tue (both weekdays <7h)
      sleepGuardDb.sleepLogs = {
        '2026-11-30': { date: '2026-11-30', plannedCutoffMin: 1380, wakeMin: 360, bedtimeMin: 1440, sleepHours: 6.0, overrunMin: 60, shortNight: true },
        '2026-12-01': { date: '2026-12-01', plannedCutoffMin: 1380, wakeMin: 360, bedtimeMin: 1410, sleepHours: 6.5, overrunMin: 30, shortNight: true },
      };
      const guardStats = computeSleepConsistency(sleepGuardDb, '2026-12-02');
      assert.equal(guardStats.consecutiveShortWeekdays, 2);
      assert.equal(guardStats.weekdaySleepGuardActive, true);
      assert.ok(guardStats.recoveryCutPct >= 25);

      // Light mode + weekday guard still protects pinned vtaper workout
      sleepGuardDb.days['2026-12-02'] = {
        track: 'home',
        intensity: 'light',
        focus: 'balanced',
        hardcoreHours: 6,
        home: [
          { id: 'vt1', start: 960, end: 1005, orig: [960, 1005], ideal: 45, cat: 'vtaper', unit: null, stage: 1, status: 'pending', elapsedSec: 0, title: 'V-Taper Calisthenics', pin: true },
          { id: 's1', start: 480, end: 600, orig: [480, 600], ideal: 120, cat: 'maths_practice', unit: null, stage: null, status: 'pending', elapsedSec: 0, title: 'Heavy Drill 1' },
          { id: 's2', start: 600, end: 720, orig: [600, 720], ideal: 120, cat: 'physics_practice', unit: null, stage: null, status: 'pending', elapsedSec: 0, title: 'Heavy Drill 2' },
          { id: 's3', start: 720, end: 840, orig: [720, 840], ideal: 120, cat: 'chem_practice', unit: null, stage: null, status: 'pending', elapsedSec: 0, title: 'Heavy Drill 3' },
        ],
        class: [],
      };
      const guardWarnings = computeDayWarnings('2026-12-02', sleepGuardDb, plan, 'en');
      assert.ok(guardWarnings.some((w) => w.code === 'sleep_recovery'));
      packDaySchedule('2026-12-02', sleepGuardDb, plan, { pullFromNow: false });
      const vtAfterPack = (sleepGuardDb.days['2026-12-02'].home || []).find((b) => b.id === 'vt1');
      assert.equal(vtAfterPack?.status, 'pending', 'pinned vtaper workout should never be dropped in light/recovery mode');

      // Logging an 8h+ recovery night clears the weekday sleep guard
      const rec = recordSleepNightEntry(sleepGuardDb, { dayKey: '2026-12-02', bedtimeMin: 1260 });
      assert.ok(rec.sleepHours >= 7);
      const clearedStats = computeSleepConsistency(sleepGuardDb, '2026-12-02');
      assert.equal(clearedStats.weekdaySleepGuardActive, false);
      assert.equal(clearedStats.consecutiveShortWeekdays, 0);

      // 4) Theory Runway Guard (behind pace <= 14d forces theoryBehindPace + Rapid Theory Sweep + drops hobby)
      const behindDb = createEmptyWorklogDb();
      behindDb.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        subjects: ['maths', 'physics', 'chemistry'],
      };
      behindDb.routineBlueprint = {
        ...errFixDb.routineBlueprint,
        targetExamDate: '2026-12-12', // 10 days away
      };
      const runwayBehind = computeRunwayPlanForDb(behindDb, plan);
      assert.equal(runwayBehind.theoryBehindPace, true);
      assert.equal(runwayBehind.triageHighYield, true);
      behindDb.days['2026-12-02'] = {
        track: 'home',
        intensity: 'normal',
        focus: 'balanced',
        hardcoreHours: 6,
        home: [
          { id: 'hb_drop', start: 1080, end: 1140, orig: [1080, 1140], ideal: 60, cat: 'hobby', unit: null, stage: null, status: 'pending', elapsedSec: 0, title: 'Guitar Practice' },
        ],
        class: [],
      };
      packDaySchedule('2026-12-02', behindDb, plan, { pullFromNow: false });
      const dayHome = behindDb.days['2026-12-02'].home || [];
      assert.ok(!dayHome.some((b) => b.id === 'hb_drop' && b.status !== 'unscheduled'), 'hobby should be dropped when theoryBehindPace');
      assert.ok(dayHome.some((b) => b.title.includes('Rapid Theory Sweep')), 'Rapid Theory Sweep should be injected when behind theory runway');
    } finally {
      setNowProvider(null);
    }
  });

  await test('31. Deep Focus mode, 4h sleep floor, Model Week allocator, Exam ROI XP & Weight Plateau diagnostics', () => {
    const fixedMs = Date.UTC(2026, 11, 2, 4, 0, 0); // 2026-12-02 (Wednesday)
    setNowProvider(() => fixedMs);
    try {
      const blankPlan = createBlankPlanConfig();
      const blankDb = sanitizeWorklogDB(createEmptyWorklogDb(), blankPlan, {
        preserveRunningTimers: false,
      });
      assert.equal(blankDb.focus, 'deep_focus');

      const planRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'plan.json'), 'utf8'));
      const sylRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'scripts', 'fixtures', 'syllabus.json'), 'utf8'));
      const plan = buildEffectivePlan(planRaw, sylRaw);

      // 1) 4h sleep floor allowed and respected
      const sleep4Db = sanitizeWorklogDB(
        { ...createEmptyWorklogDb(), minSleepHours: 4 },
        plan,
        { preserveRunningTimers: false }
      );
      assert.equal(sleep4Db.minSleepHours, 4);
      assert.equal(getMinSleepMinutes(sleep4Db), 240);

      // 2) Deep Focus single-topic contiguous block (bounded by pinned class, vtaper & sleep cutoff)
      const dfDb = createEmptyWorklogDb();
      dfDb.focus = 'deep_focus';
      dfDb.academicProfile = {
        setupCompleted: true,
        educationLevel: 'al',
        streamId: 'physical_science',
        subjects: ['maths', 'physics', 'chemistry'],
      };
      dfDb.routineBlueprint = {
        wakeUpClassMin: 360,
        wakeUpHomeMin: 360,
        goalTitle: 'A/L Deep Focus',
        targetExamDate: '2027-08-01',
        paperGoal: 40,
        studyBlockMin: 60,
        hasSchool: false,
        schoolLabel: 'School',
        schoolDays: [],
        schoolStartMin: 450,
        schoolEndMin: 810,
        recurringClasses: [
          {
            id: 'rc_wed_phys',
            title: 'Physics Revision',
            subject: 'physics',
            days: [3],
            startMin: 540,
            durationMin: 120,
          },
          {
            id: 'rc_fri_chem',
            title: 'Chemistry Discussion',
            subject: 'chemistry',
            days: [5],
            startMin: 600,
            durationMin: 120,
          },
        ],
        freeTimes: [],
        hobbies: [],
        bodyTraining: {
          enabled: true,
          style: 'vtaper_calisthenics',
          title: 'V-Taper Calisthenics',
          days: [0, 1, 2, 3, 4, 5, 6],
          durationMin: 45,
          preferredStartMin: 1080,
          exercises: [],
        },
        autoAdaptEnabled: true,
        minSleepHours: 6,
      };
      dfDb.minSleepHours = 6;
      const dfBlocks = buildDayTemplate('2026-12-03', 'home', plan, dfDb); // Thursday (no class)
      const dfStudy = dfBlocks.filter(
        (b) => b.cat !== 'vtaper' && b.cat !== 'adaptive_buffer' && b.cat !== 'class_session'
      );
      assert.equal(dfStudy.length, 1, 'Deep Focus on home day allocates single contiguous topic block');
      assert.ok((dfStudy[0].end - dfStudy[0].start) >= 180, 'Deep Focus block expands to multi-hour span');
      assert.ok(dfBlocks.some((b) => b.cat === 'vtaper' && b.pin === true), 'vtaper remains pinned in Deep Focus');

      // Adaptive scale-down: missed deep focus blocks scale span down from 420 -> <=240 -> 120 -> 60
      dfDb.days['2026-11-30'] = {
        track: 'home',
        intensity: 'normal',
        focus: 'deep_focus',
        hardcoreHours: 6,
        home: [
          {
            id: 'df_m1',
            start: 420,
            end: 840,
            orig: [420, 840],
            ideal: 420,
            cat: 'maths_practice',
            unit: plan.units[0]?.id || null,
            stage: null,
            status: 'missed',
            elapsedSec: 0,
            title: 'Deep Focus Miss 1',
          },
          {
            id: 'df_m2',
            start: 420,
            end: 660,
            orig: [420, 660],
            ideal: 240,
            cat: 'maths_practice',
            unit: plan.units[0]?.id || null,
            stage: null,
            status: 'missed',
            elapsedSec: 0,
            title: 'Deep Focus Miss 2',
          },
        ],
        class: [],
      };
      const adaptDf = computeAdaptiveInsights(dfDb, plan, 'en');
      assert.ok((adaptDf.deepFocusTargetMin ?? 420) < 420, 'Adaptive Deep Focus span should scale down after fallbacks');

      // 3) Model Week allocator (Mon-Sun)
      const week = allocateModelWeek(dfDb, plan, '2026-12-02');
      assert.equal(week.days.length, 7);
      assert.equal(week.budgets.length, 3);
      assert.ok(week.budgets.every((b) => b.fullPapersCount >= 1), 'All 3 core subjects get a timed paper slot');
      const paperDays = week.days.filter((d) => d.paperSubjects.length > 0).map((d) => d.dayKey);
      assert.ok(paperDays.length >= 3, '3 timed papers scheduled on 3 separate days');
      const physBudget = week.budgets.find((b) => b.subject === 'physics');
      assert.ok(physBudget && physBudget.classHours === 2);
      assert.equal(physBudget.ownWorkNeededHours, Math.max(0, physBudget.weeklyTargetHours - physBudget.classHours));

      // 4) Exam-mark ROI XP scaling & Practical / Essay weights
      const heavyUnit = plan.units.find((u) => (u.paperWeightMarks || 0) >= 18) || plan.units[0];
      assert.ok(heavyUnit);
      heavyUnit.paperWeightMarks = 23;
      const mult = getUnitExamRoiMultiplier(heavyUnit.id, dfDb, plan);
      assert.ok(mult > 1, `High-weight unit (${heavyUnit.id}) should give >1.0x ROI multiplier (got ${mult})`);
      const xpWeighted = getBlockXpDelta({
        id: 'x1',
        start: 480,
        end: 540,
        orig: [480, 540],
        ideal: 60,
        cat: 'maths_practice',
        unit: heavyUnit.id,
        stage: null,
        status: 'completed',
        elapsedSec: 3600,
        loggedMin: 60,
        title: 'Heavy Unit Drill',
      }, dfDb, plan);
      const xpUnweighted = getBlockXpDelta({
        id: 'x2',
        start: 480,
        end: 540,
        orig: [480, 540],
        ideal: 60,
        cat: 'maths_practice',
        unit: null,
        stage: null,
        status: 'completed',
        elapsedSec: 3600,
        loggedMin: 60,
        title: 'Generic Drill',
      });
      assert.ok(xpWeighted > xpUnweighted, 'Exam-mark weighted XP should exceed unweighted XP');

      // 5) 7-day <20% subject floor outside deep_focus & 14-day weight plateau diagnostic
      const floorDb = structuredClone(dfDb);
      floorDb.focus = 'balanced';
      floorDb.days['2026-12-01'] = {
        track: 'home',
        intensity: 'normal',
        focus: 'balanced',
        hardcoreHours: 6,
        home: [
          {
            id: 'h_m1',
            start: 480,
            end: 960,
            orig: [480, 960],
            ideal: 480,
            cat: 'maths_practice',
            unit: null,
            stage: null,
            status: 'completed',
            elapsedSec: 28800,
            loggedMin: 480,
            title: 'Maths Heavy Block',
          },
        ],
        class: [],
      };
      const balBlocks = buildDayTemplate('2026-12-03', 'home', plan, floorDb);
      assert.ok(
        balBlocks.some((b) => b.cat.startsWith('physics') || b.cat.startsWith('chem')),
        'Balanced mode should inject neglected (<20%) physics/chemistry blocks'
      );

      // Weight plateau diagnostic (14+ days of calorie deficit with zero drop)
      for (let d = 18; d <= 28; d++) {
        const dk = `2026-11-${String(d).padStart(2, '0')}`;
        floorDb.days[dk] = {
          track: 'home',
          intensity: 'normal',
          focus: 'balanced',
          bodyCheckIn: { calorieDeficitHit: true },
        };
      }
      floorDb.weightLogs = [
        { date: '2026-11-16', kg: 70.0 },
        { date: '2026-11-23', kg: 70.1 },
        { date: '2026-11-30', kg: 70.0 },
      ];
      const diag = computeWeightPlateauDiagnostic(floorDb, '2026-12-02');
      assert.equal(diag.plateauFlagged, true);
      assert.ok(Math.abs(diag.weightDelta14dKg ?? 99) < 0.25);

      // Early-morning 4:00 AM parseClockStr check
      assert.equal(parseClockStr('4:00 AM'), 240);
      assert.equal(parseClockStr('04:00'), 240);
      assert.equal(parseClockStr('3:59 AM'), 1679);
    } finally {
      setNowProvider(null);
    }
  });

  await test('31. P2P Leaderboard privacy defaults, signing, verification & anti-rollback', async () => {
    // 1. All 5 privacy switches MUST default to false
    assert.deepEqual(DEFAULT_LEADERBOARD_PRIVACY, {
      shareStudyTime: false,
      shareExercises: false,
      sharePapersXp: false,
      shareInsights: false,
      shareStudyRoom: false,
    });

    const plan = loadReadOnlyPlan();
    const today = '2026-12-02';
    const lbDb = sanitizeWorklogDB(
      {
        ...createEmptyWorklogDb(),
        userProfile: { displayName: 'Cryptographic Scholar' },
        days: {
          [today]: {
            track: 'home',
            intensity: 'normal',
            focus: 'balanced',
            questionsDone: 25,
            extraFullPapers: 1,
            home: [
              {
                id: 'lb_b1',
                start: 480,
                end: 600,
                orig: [480, 600],
                ideal: 120,
                cat: 'physics_practice',
                unit: plan.units[0]?.id || null,
                stage: null,
                status: 'completed',
                elapsedSec: 7200,
                loggedMin: 120,
                title: 'Optics Drill',
              },
            ],
            class: [],
          },
        },
      },
      plan
    );

    // With default privacy (all false), every bucket metric must be strictly null
    const hiddenBuckets = computeLocalLeaderboardBuckets(lbDb, plan, today);
    assert.equal(hiddenBuckets.day.studyMin, null);
    assert.equal(hiddenBuckets.day.exercises, null);
    assert.equal(hiddenBuckets.day.xpDelta, null);
    assert.equal(hiddenBuckets.day.focusScore, null);
    assert.equal(hiddenBuckets.day.studyRoomMin, null);

    // Enable selective sharing and verify signed packet
    lbDb.leaderboardPrivacy = {
      ...DEFAULT_LEADERBOARD_PRIVACY,
      shareStudyTime: true,
      shareExercises: true,
      sharePapersXp: true,
    };

    const nowFixed = Date.UTC(2026, 11, 2, 12, 0, 0);
    const packet = await buildSignedLeaderboardPacket({
      db: lbDb,
      plan,
      seq: 3,
      todayKey: today,
      issuedAt: nowFixed,
    });
    assert.ok(packet, 'Signed leaderboard packet must be built via WebCrypto');
    assert.equal(packet!.buckets.day.studyMin, 120);
    assert.equal(packet!.buckets.day.exercises, 25);
    assert.equal(packet!.buckets.day.papers, 2);
    assert.ok((packet!.buckets.day.xpDelta || 0) > 0);
    assert.equal(packet!.buckets.day.focusScore, null);

    const validRes = await verifyLeaderboardPacket(packet, nowFixed + 5000);
    assert.equal(validRes.valid, true, validRes.reason);

    // Tampering with XP breaks signature verification
    const tampered = {
      ...packet!,
      buckets: {
        ...packet!.buckets,
        day: { ...packet!.buckets.day, xpDelta: (packet!.buckets.day.xpDelta || 0) + 500 },
      },
    };
    const tamperedRes = await verifyLeaderboardPacket(tampered, nowFixed + 5000);
    assert.equal(tamperedRes.valid, false);

    // Plausibility checks catch forged impossible study minutes or non-monotonic buckets
    const impossible = {
      ...packet!,
      buckets: {
        ...packet!.buckets,
        day: { ...packet!.buckets.day, studyMin: 2000 },
      },
    };
    assert.equal((await verifyLeaderboardPacket(impossible, nowFixed + 5000)).valid, false);

    // Anti-rollback merge rejects older sequence numbers from same pubKey
    const olderSeq = { ...packet!, seq: 2, displayName: 'Rolled Back' };
    const merged = mergeLeaderboardPeers([packet!], [olderSeq]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].seq, 3);
    assert.equal(merged[0].displayName, 'Cryptographic Scholar');
  });

  await test('32. Scrolling & Navigation appearance defaults & round-trip', () => {
    assert.equal(DEFAULT_APPEARANCE.scrollBehavior, 'smooth');
    assert.equal(DEFAULT_APPEARANCE.rememberScrollPosition, true);
    assert.equal(DEFAULT_APPEARANCE.showScrollTopButton, true);

    const custom = resolveAppearance({
      scrollBehavior: 'instant',
      rememberScrollPosition: false,
      showScrollTopButton: false,
    });
    assert.equal(custom.scrollBehavior, 'instant');
    assert.equal(custom.rememberScrollPosition, false);
    assert.equal(custom.showScrollTopButton, false);
  });

  await test('33. Built-in Syllabus versioning, auto-update reconciliation & starter JSON templates', () => {
    // Catalog marks 'latest' as Recommended + Auto-Updates
    const latestInfo = SYLLABUS_CATALOG.find((s) => s.id === 'latest');
    const legacyInfo = SYLLABUS_CATALOG.find((s) => s.id === 'nie-2017');
    assert.ok(latestInfo && latestInfo.recommended && latestInfo.autoUpdates);
    assert.equal(latestInfo.version, LATEST_SYLLABUS_VERSION);
    assert.ok(legacyInfo && !legacyInfo.autoUpdates);

    // Minimal starter templates parse cleanly without errors
    const parsedPlan = parsePlanImportJson(JSON.parse(MINIMAL_PLAN_TEMPLATE_JSON));
    assert.equal(parsedPlan.ok, true, 'MINIMAL_PLAN_TEMPLATE_JSON must pass parsePlanImportJson');
    const parsedSyl = parseSyllabusImportJson(JSON.parse(MINIMAL_SYLLABUS_TEMPLATE_JSON));
    assert.equal(parsedSyl.ok, true, 'MINIMAL_SYLLABUS_TEMPLATE_JSON must pass parseSyllabusImportJson');

    // Auto-update triggers for older version on 'latest' choice, but NOT for 'nie-2017' or custom syllabus
    assert.equal(
      shouldAutoUpdateBuiltinSyllabus(
        {
          educationLevel: 'al',
          subjects: ['physics', 'chemistry', 'maths'],
          setupCompleted: true,
          syllabusChoice: 'latest',
          syllabusAppliedVersion: '2025.0',
          updatedAt: Date.now(),
        },
        false
      ),
      true
    );
    assert.equal(
      shouldAutoUpdateBuiltinSyllabus(
        {
          educationLevel: 'al',
          subjects: ['physics', 'chemistry', 'maths'],
          setupCompleted: true,
          syllabusChoice: 'nie-2017',
          syllabusAppliedVersion: '2017.0',
          updatedAt: Date.now(),
        },
        false
      ),
      false
    );
    assert.equal(
      shouldAutoUpdateBuiltinSyllabus(
        {
          educationLevel: 'al',
          subjects: ['physics', 'chemistry', 'maths'],
          setupCompleted: true,
          syllabusChoice: 'latest',
          syllabusAppliedVersion: '2025.0',
          updatedAt: Date.now(),
        },
        true
      ),
      false
    );

    // Reconciling workspace preserves matching unit progress and marks while updating applied version
    const builtinPlan = buildBuiltinPlan('latest');
    assert.ok(builtinPlan.units.length > 0);
    const firstUnitId = builtinPlan.units[0].id;
    const oldDb = sanitizeWorklogDB(
      {
        ...createEmptyWorklogDb(),
        academicProfile: {
          educationLevel: 'al',
          subjects: ['physics', 'chemistry', 'maths'],
          setupCompleted: true,
          syllabusChoice: 'latest',
          syllabusAppliedVersion: '2025.0',
          updatedAt: 1000,
        },
        theoryUnits: { [firstUnitId]: true },
        units: { [firstUnitId]: true },
        lessonChecks: { [`${firstUnitId}:1.1`]: true },
        unitMarks: {
          [firstUnitId]: {
            '2025': { mg: 46, mt: 50, sg: 37, st: 40, eg: 46, et: 50 },
          },
        },
        selectedEssayUnitIds: [firstUnitId],
      },
      builtinPlan
    );
    const updatedDb = reconcileWorkspaceForSyllabusUpdate(oldDb, builtinPlan, 'latest');
    assert.equal(updatedDb.theoryUnits[firstUnitId], true);
    assert.equal(updatedDb.units[firstUnitId], true);
    assert.equal(updatedDb.lessonChecks[`${firstUnitId}:1.1`], true);
    assert.equal(updatedDb.unitMarks[firstUnitId]?.['2025']?.mg, 46);
    assert.deepEqual(updatedDb.selectedEssayUnitIds, [firstUnitId]);
    assert.equal(updatedDb.academicProfile?.syllabusAppliedVersion, LATEST_SYLLABUS_VERSION);
  });

  await test('34. One-time Doom Easter egg flag sanitization and permanent merge preservation', () => {
    const plan = createBlankPlanConfig();
    const unseenSanitized = sanitizeWorklogDB(createEmptyWorklogDb(), plan);
    assert.equal(unseenSanitized.easterEggSeen, undefined);

    const seenSanitized = sanitizeWorklogDB(
      { ...createEmptyWorklogDb(), easterEggSeen: true },
      plan
    );
    assert.equal(seenSanitized.easterEggSeen, true);

    const mergedFromServer = mergeWorklogConflict(seenSanitized, unseenSanitized);
    assert.equal(mergedFromServer.easterEggSeen, true);

    const mergedFromLocal = mergeWorklogConflict(unseenSanitized, seenSanitized);
    assert.equal(mergedFromLocal.easterEggSeen, true);
  });

  await test('35. P2P Leaderboard known-peers-only defaults, SHA-256 room derivation & allowlist gating', async () => {
    const plan = createBlankPlanConfig();
    const blank = createEmptyWorklogDb();

    // 1. Default workspace is known-peers-only with empty group code & allowlist
    assert.equal(DEFAULT_LEADERBOARD_TRUSTED_ONLY, true);
    assert.equal(isLeaderboardTrustedOnly(blank), true);
    assert.equal(isLeaderboardTrustedOnly({}), true);
    assert.equal(blank.leaderboardRoomCode, undefined);
    assert.equal(blank.trustedPeerKeys, undefined);

    // 2. Empty group code derives null (no public global room); non-empty code derives deterministic SHA-256 room ID
    assert.equal(await deriveLeaderboardRoomId(''), null);
    assert.equal(await deriveLeaderboardRoomId('   '), null);
    const roomA1 = await deriveLeaderboardRoomId('PHYSICS-2027');
    const roomA2 = await deriveLeaderboardRoomId('  PHYSICS-2027  ');
    const roomB = await deriveLeaderboardRoomId('CHEM-2027');
    assert.ok(roomA1 && roomA1.startsWith('tantra-lb-'));
    assert.equal(roomA1, roomA2);
    assert.notEqual(roomA1, roomB);

    // 3. Trusted key matching accepts exact full key and shortKeyFingerprint
    const samplePubKey = 'MCowBQYDK2VwAyEA8x9aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789AbCdE';
    const sampleFp = shortKeyFingerprint(samplePubKey);
    const unknownKey = 'MCowBQYDK2VwAyEAzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz';
    assert.equal(isTrustedPeerKey(samplePubKey, [samplePubKey]), true);
    assert.equal(isTrustedPeerKey(samplePubKey, [sampleFp]), true);
    assert.equal(isTrustedPeerKey(samplePubKey, [sampleFp.replace('…', '...')]), true);
    assert.equal(isTrustedPeerKey(unknownKey, [samplePubKey, sampleFp]), false);

    // 4. Authorization checks under default allowlist vs private room vs allowlist-disabled
    assert.equal(
      isLeaderboardPeerAuthorized({
        pubKey: unknownKey,
        selfPubKey: 'self-key',
        trustedPeerKeys: [],
        leaderboardTrustedOnly: true,
        activeRoomId: null,
      }),
      false
    );
    assert.equal(
      isLeaderboardPeerAuthorized({
        pubKey: samplePubKey,
        selfPubKey: 'self-key',
        trustedPeerKeys: [samplePubKey],
        leaderboardTrustedOnly: true,
        activeRoomId: null,
      }),
      true
    );
    assert.equal(
      isLeaderboardPeerAuthorized({
        pubKey: unknownKey,
        selfPubKey: 'self-key',
        trustedPeerKeys: [],
        leaderboardTrustedOnly: true,
        activeRoomId: roomA1,
        fromActivePrivateRoom: true,
      }),
      true
    );
    assert.equal(
      isLeaderboardPeerAuthorized({
        pubKey: unknownKey,
        selfPubKey: 'self-key',
        trustedPeerKeys: [],
        leaderboardTrustedOnly: true,
        activeRoomId: roomA1,
        packetRoomIds: [roomB!],
      }),
      false
    );
    assert.equal(
      isLeaderboardPeerAuthorized({
        pubKey: unknownKey,
        selfPubKey: 'self-key',
        trustedPeerKeys: [],
        leaderboardTrustedOnly: false,
        activeRoomId: roomA1,
      }),
      true
    );

    // 5. sanitizeWorklogDB trims, deduplicates, and preserves allowlist settings
    const sanitizedLb = sanitizeWorklogDB(
      {
        ...createEmptyWorklogDb(),
        leaderboardRoomCode: '  TEAM-ALPHA  ',
        trustedPeerKeys: [`  ${samplePubKey}  `, samplePubKey, '', sampleFp],
        leaderboardTrustedOnly: false,
      },
      plan
    );
    assert.equal(sanitizedLb.leaderboardRoomCode, 'TEAM-ALPHA');
    assert.deepEqual(sanitizedLb.trustedPeerKeys, [samplePubKey, sampleFp]);
    assert.equal(sanitizedLb.leaderboardTrustedOnly, false);
  });

  await test('36. Stream presets, dynamic multi-subject syllabus loading & stream-scoped filtering', () => {
    // 1. Verify accurate G.C.E. A/L stream presets & optional electives
    const physCore = SUBJECT_PRESETS_BY_TRACK.al_physical_science.filter((x) => !x.optional).map((x) => x.id);
    const physOpt = SUBJECT_PRESETS_BY_TRACK.al_physical_science.filter((x) => x.optional).map((x) => x.id);
    assert.deepEqual(physCore, ['maths', 'physics', 'chemistry']);
    assert.deepEqual(physOpt, ['ict']);

    const bioCore = SUBJECT_PRESETS_BY_TRACK.al_bio_science.filter((x) => !x.optional).map((x) => x.id);
    const bioOpt = SUBJECT_PRESETS_BY_TRACK.al_bio_science.filter((x) => x.optional).map((x) => x.id);
    assert.deepEqual(bioCore, ['biology', 'chemistry', 'physics']);
    assert.deepEqual(bioOpt, ['agriculture']);

    const comCore = SUBJECT_PRESETS_BY_TRACK.al_commerce.filter((x) => !x.optional).map((x) => x.id);
    const comOpt = SUBJECT_PRESETS_BY_TRACK.al_commerce.filter((x) => x.optional).map((x) => x.id);
    assert.deepEqual(comCore, ['accounting', 'business_studies', 'economics']);
    assert.deepEqual(comOpt, ['ict']);

    const techCore = SUBJECT_PRESETS_BY_TRACK.al_technology.filter((x) => !x.optional).map((x) => x.id);
    assert.deepEqual(techCore, ['engineering_tech', 'biosystems_tech', 'science_for_tech', 'ict']);

    const artsCore = SUBJECT_PRESETS_BY_TRACK.al_arts.filter((x) => !x.optional).map((x) => x.id);
    const artsOpt = SUBJECT_PRESETS_BY_TRACK.al_arts.filter((x) => x.optional).map((x) => x.id);
    assert.deepEqual(artsCore, ['economics', 'political_science', 'logic', 'geography', 'english_lit']);
    assert.deepEqual(artsOpt, ['ict']);

    // 2. Dynamic multi-subject parseSyllabusImportJson + synthesizeUnitsFromRawSyllabus + unifySyllabusUnits
    const customSylInput = {
      biology: {
        units: [
          {
            unit_id: 'bi_u1',
            unit_title: 'Cellular Biology',
            total_periods: 18,
            levels: [{ level: '1.1', lesson: 'Cell Organelles', periods: 6, topics: ['Nucleus'] }],
          },
        ],
      },
      accounting: {
        units: [
          {
            unit_id: 'ac_u1',
            unit_title: 'Financial Statements',
            total_periods: 24,
            levels: [{ level: '2.1', lesson: 'Income Statement', periods: 8, topics: ['Revenue'] }],
          },
        ],
      },
      astronomy: {
        units: [
          {
            unit_id: 'as01',
            unit_title: 'Orbital Mechanics',
            total_periods: 12,
            levels: [{ level: '1.1', lesson: 'Kepler Laws', periods: 4, topics: ['Orbits'] }],
          },
        ],
      },
    };
    const parsedSyl = parseSyllabusImportJson(customSylInput);
    assert.equal(parsedSyl.ok, true);
    if (!parsedSyl.ok || !parsedSyl.syllabusRaw) {
      throw new Error('Expected custom multi-subject syllabus to parse cleanly');
    }
    const synth = synthesizeUnitsFromRawSyllabus(parsedSyl.syllabusRaw);
    assert.equal(synth.length, 3);
    assert.deepEqual(
      synth.map((u) => u.subject),
      ['biology', 'accounting', 'astronomy']
    );

    const unifiedWithExtras = unifySyllabusUnits([], parsedSyl.syllabusRaw, { includeExtraSubjects: true });
    assert.equal(unifiedWithExtras.length, 3);

    // 3. Builtin multi-subject syllabus includes all 16 stream subjects & filters cleanly by stream
    const builtinPlan = buildBuiltinPlan('latest');
    const coveredSubjects = new Set(builtinPlan.units.map((u) => u.subject));
    for (const subjId of [
      'maths',
      'physics',
      'chemistry',
      'biology',
      'agriculture',
      'accounting',
      'business_studies',
      'economics',
      'engineering_tech',
      'biosystems_tech',
      'science_for_tech',
      'ict',
      'political_science',
      'logic',
      'geography',
      'english_lit',
    ]) {
      assert.ok(coveredSubjects.has(subjId), `Builtin syllabus missing NIE units for ${subjId}`);
    }

    const dbBio = createEmptyWorklogDb();
    dbBio.academicProfile = {
      setupCompleted: true,
      educationLevel: 'al',
      streamId: 'bio_science',
      subjects: bioCore,
    };
    assert.deepEqual(getActiveExamSubjects(dbBio, builtinPlan), ['biology', 'chemistry', 'physics']);

    const dbCom = createEmptyWorklogDb();
    dbCom.academicProfile = {
      setupCompleted: true,
      educationLevel: 'al',
      streamId: 'commerce',
      subjects: comCore,
    };
    assert.deepEqual(
      getActiveExamSubjects(dbCom, builtinPlan),
      ['accounting', 'business_studies', 'economics']
    );

    const dbTech = createEmptyWorklogDb();
    dbTech.academicProfile = {
      setupCompleted: true,
      educationLevel: 'al',
      streamId: 'technology',
      subjects: techCore,
    };
    assert.deepEqual(getActiveExamSubjects(dbTech, builtinPlan), techCore);

    // Ensure ranking & day scheduling work cleanly for non-PCM streams
    const bioRanks = rankTopicsByMarksPerHour(dbBio, builtinPlan, { todayKey: getTodayKey() });
    assert.ok(bioRanks.some((r) => r.subject === 'biology'));
    assert.ok(!bioRanks.some((r) => r.subject === 'maths'));
    const comBlocks = buildDayTemplate(getTodayKey(), 'home', builtinPlan, dbCom);
    assert.ok(comBlocks.length > 0);
  });

  console.log(`\nALL ${passed} TEST SUITES PASSED`);
}

main().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
