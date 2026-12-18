// Entrevistas técnicas con IA: prompts por bloque, rúbrica, intentos, historial y validación del informe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { createContent, seedContent } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import {
  createInterviews, validateInterviewReport, readinessFor,
  INTERVIEW_RUBRIC, INTERVIEW_TOTAL, EXAM_TOTAL, TOTAL_SCORE,
  INTERVIEW_STATUSES, EVALUATION_SOURCES, INTERVIEW_TTL_MS,
} from '../src/server/interviews.js';
import { MODULES, PHASES } from './helpers/seed.js';

const setup = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  let clock = 1_000_000;
  const interviews = createInterviews(db, { content, now: () => clock });
  const service = createService(db, { content, cooldownMs: 0 });
  const user = service.register({ name: 'Ana Pérez', email: 'ana@example.com', password: 'clave-segura-1' }).user.id;
  const other = service.register({ name: 'Beto Ruiz', email: 'beto@example.com', password: 'clave-segura-1' }).user.id;
  return { db, content, interviews, service, user, other, advance: (ms) => { clock += ms; } };
};

function reportFor(phase = 'fase-1', overrides = {}) {
  return {
    version: 1,
    phase,
    blockTitle: 'Bloque',
    interview: {
      criteria: { conceptual: 12, reasoning: 11, application: 10, clarity: 7, justification: 4 },
      questions: [
        {
          question: 'Explique cómo modelaría el problema', type: 'aplicación', answerSummary: 'Propone clases y métodos',
          studentAnswer: 'Crearía una clase base y clases derivadas con métodos pequeños.',
          evidence: 'Menciona clases, métodos y reutilización sin duplicar.',
          score: 8, maxScore: 10, feedback: 'Correcto y con ejemplo', improvement: 'Añadir validación de entrada',
        },
      ],
      followUps: [
        {
          question: '¿Por qué eligió esa solución?', answerSummary: 'Porque evita duplicar código',
          studentAnswer: 'Porque así reutilizo comportamiento común sin duplicar código.',
          evidence: 'Justifica la reutilización y menciona el mantenimiento.',
          assessment: 'Justificación suficiente', score: 2, maxScore: 2,
        },
      ],
    },
    exam: {
      exercises: Array.from({ length: 8 }, (_, i) => ({
        number: i + 1, type: i % 3 === 0 ? 'multiple-choice' : i % 3 === 1 ? 'output' : 'bug',
        prompt: `Ejercicio ${i + 1} del bloque`, answerSummary: 'Respuesta del estudiante',
        studentAnswer: `Respuesta literal del ejercicio ${i + 1}`, evidence: `El estudiante aplicó correctamente el concepto ${i + 1}.`,
        correct: i !== 2, score: [5, 4, 4, 4, 3, 4, 3, 3][i], maxScore: 5, feedback: 'Evaluación del ejercicio',
        solution: 'Solución esperada', improvement: 'Mejora sugerida',
      })),
    },
    competencies: [
      { name: 'Resolución de problemas', score: 80, evidence: 'Aplicó el concepto en el ejercicio 2' },
      { name: 'Análisis de código', score: 75, evidence: 'Detectó el error del ejercicio 3' },
    ],
    strengths: ['Explica con claridad'],
    weaknesses: ['Le falta profundizar en casos límite'],
    conceptualErrors: ['Confunde asignación con comparación'],
    recommendations: ['Repasar el tema de variables y tipos'],
    topicsToReview: ['Variables y tipos'],
    improvedAnswers: [{ question: '¿Qué es una variable?', original: 'Un dato', improvement: 'Un nombre que guarda un valor de un tipo concreto' }],
    summary: 'Buen desempeño general con oportunidades de mejora.',
    ...overrides,
  };
}

test('each block generates a different prompt from its real academic content', () => {
  const { db, interviews } = setup();
  const prompts = new Set();
  assert.equal(INTERVIEW_RUBRIC.reduce((sum, item) => sum + item.max, 0), INTERVIEW_TOTAL);
  assert.equal(INTERVIEW_TOTAL + EXAM_TOTAL, TOTAL_SCORE);
  for (const phase of PHASES) {
    const slug = `fase-${phase.number}`;
    const definition = interviews.phase(slug);
    assert.ok(definition, slug);
    prompts.add(definition.prompt);
    assert.ok(definition.prompt.length > 5000, slug);
    assert.equal(definition.promptHash.length, 64);
    assert.ok(definition.prompt.includes(phase.title), slug);
    assert.ok(definition.prompt.includes(MODULES[phase.number - 1].description), slug);
    assert.ok(definition.prompt.includes(MODULES[phase.number - 1].project.name), slug);
    for (const lesson of MODULES[phase.number - 1].lessons) {
      assert.ok(definition.prompt.includes(lesson.title), `${slug}: ${lesson.title}`);
      assert.ok(definition.prompt.includes(lesson.objectives[0]), `${slug}: objetivos`);
    }
    for (const other of PHASES.filter((item) => item.number !== phase.number)) {
      assert.ok(!definition.prompt.includes(other.title), `${slug} no debe incluir ${other.title}`);
    }
    for (const label of ['Comprensión conceptual', 'Capacidad de razonamiento', 'Aplicación práctica', 'Claridad y profundidad técnica', 'Capacidad de justificar decisiones', 'Entrevista verbal: 60 puntos', 'Examen técnico: 40 puntos']) {
      assert.ok(definition.prompt.includes(label), `${slug}: ${label}`);
    }
    for (const question of [...MODULES[phase.number - 1].exam, ...MODULES[phase.number - 1].lessons.flatMap((lesson) => lesson.quiz)]) {
      assert.ok(!definition.prompt.includes(question.why), `${slug}: no debe filtrar explicaciones de respuestas`);
    }
    assert.ok(definition.prompt.includes('No reveles las preguntas de antemano'), slug);
    assert.ok(definition.prompt.includes('Evidencia observable'), slug);
    assert.ok(definition.prompt.includes('"studentAnswer"') && definition.prompt.includes('"evidence"'), slug);
    assert.ok(definition.prompt.includes('no verificada') && definition.prompt.includes('no constituye una certificación oficial'), slug);
    assert.ok(definition.meta.mainQuestions >= 8 && definition.meta.mainQuestions <= 12, slug);
    assert.ok(definition.meta.followUpQuestions >= 2 && definition.meta.followUpQuestions <= 4, slug);
    assert.ok(definition.meta.examExercises >= 8 && definition.meta.examExercises <= 12, slug);
    assert.ok(definition.meta.durationMinutes >= 15 && definition.meta.durationMinutes <= 25, slug);
    assert.equal(definition.meta.required, false);
    assert.ok(definition.meta.competencies.length > 0, slug);
    assert.ok(definition.meta.technologies.length > 0, slug);
  }
  assert.equal(prompts.size, PHASES.length);
  const p1 = interviews.phase('fase-1').prompt;
  const p3 = interviews.phase('fase-3').prompt;
  const p5 = interviews.phase('fase-5').prompt;
  assert.ok(p1.includes('Variables, tipos y entrada del usuario') && !p1.includes('Clases, objetos y constructores'));
  assert.ok(p3.includes('Clases, objetos y constructores') && p3.includes('Gestor de biblioteca orientado a objetos') && !p3.includes('Variables, tipos y entrada del usuario'));
  assert.ok(p5.includes('ASP.NET Core profesional') && p5.includes('Pipeline y middleware'));
  assert.equal(interviews.phase('fase-999'), null);
  db.close();
});

test('the report validation enforces the rubric and recalculates scores on the server', () => {
  const title = MODULES[0].title;
  const valid = validateInterviewReport(reportFor('fase-1'), { phaseSlug: 'fase-1', phaseTitle: title });
  assert.equal(valid.interviewScore, 44);
  assert.equal(valid.examScore, 30);
  assert.equal(valid.totalScore, 74);
  assert.equal(valid.readiness.label, 'Dominio aceptable');
  assert.equal(valid.report.blockTitle, title);
  assert.equal(valid.report.interview.score, 44);
  assert.equal(valid.report.exam.score, 30);
  assert.equal(valid.report.readiness, 'Dominio aceptable');
  assert.equal(valid.report.competencies[0].score, 80);
  assert.equal(valid.report.interview.questions[0].studentAnswer, 'Crearía una clase base y clases derivadas con métodos pequeños.');
  assert.ok(valid.report.interview.questions[0].evidence.includes('Menciona clases'));
  assert.ok(valid.report.exam.exercises[0].studentAnswer.startsWith('Respuesta literal'));
  assert.ok(valid.report.exam.exercises[0].evidence.startsWith('El estudiante aplicó'));
  // Compatibilidad: un informe anterior sin studentAnswer/evidence sigue siendo válido y se normaliza.
  const legacy = reportFor('fase-1');
  delete legacy.interview.questions[0].studentAnswer;
  delete legacy.interview.questions[0].evidence;
  delete legacy.exam.exercises[0].studentAnswer;
  delete legacy.exam.exercises[0].evidence;
  const normalizedLegacy = validateInterviewReport(legacy, { phaseSlug: 'fase-1', phaseTitle: title });
  assert.equal(normalizedLegacy.report.interview.questions[0].studentAnswer, 'Propone clases y métodos');
  assert.equal(normalizedLegacy.report.interview.questions[0].evidence, '');
  assert.deepEqual(INTERVIEW_STATUSES, ['in_progress', 'completed', 'abandoned', 'expired']);
  // Acepta el JSON envuelto en un bloque markdown, como lo entrega un agente.
  const fenced = validateInterviewReport('Aquí tienes:\n```json\n' + JSON.stringify(reportFor('fase-1')) + '\n```', { phaseSlug: 'fase-1', phaseTitle: title });
  assert.equal(fenced.totalScore, 74);

  const bad = (mutator, pattern) => {
    const report = reportFor('fase-1');
    mutator(report);
    assert.throws(() => validateInterviewReport(report, { phaseSlug: 'fase-1', phaseTitle: title }), (error) => error.status === 400 && (!pattern || pattern.test(error.message)));
  };
  bad((r) => { r.interview.criteria.conceptual = 16; }, /Comprensión conceptual/);
  bad((r) => { r.interview.criteria.application = -1; }, /Aplicación práctica/);
  bad((r) => { r.interview.questions = []; }, /preguntas/);
  bad((r) => { r.exam.exercises = r.exam.exercises.slice(0, 7); }, /entre 8 y 12/);
  bad((r) => { r.exam.exercises[0].maxScore = 6; }, /suma de los máximos/);
  bad((r) => { r.exam.exercises[0].score = 6; }, /puntuación del ejercicio/);
  bad((r) => { r.competencies[0].score = 101; }, /porcentaje de la competencia/);
  bad((r) => { r.version = 2; }, /versión/);
  bad((r) => { r.phase = 'fase-2'; }, /bloque debe ser/);
  bad((r) => { r.strengths = 'no es lista'; }, /fortalezas/);
  assert.throws(() => validateInterviewReport('no es json', { phaseSlug: 'fase-1', phaseTitle: title }), (error) => error.status === 400);
  assert.throws(() => validateInterviewReport('', { phaseSlug: 'fase-1', phaseTitle: title }), (error) => error.status === 400);

  assert.equal(readinessFor(100).label, 'Dominio excelente');
  assert.equal(readinessFor(90).label, 'Dominio excelente');
  assert.equal(readinessFor(89).label, 'Buen dominio');
  assert.equal(readinessFor(79).label, 'Dominio aceptable');
  assert.equal(readinessFor(69).label, 'Necesita reforzar');
  assert.equal(readinessFor(59).label, 'Dominio insuficiente');
});

test('attempts are isolated per user, immutable once completed, and keep the whole history', () => {
  const { db, interviews, service, user, other, advance } = setup();
  const progressBefore = service.progress(user);
  const first = interviews.start(user, 'fase-1');
  assert.equal(first.status, 'in_progress');
  assert.ok(first.id && first.prompt.length > 5000);
  assert.equal(first.promptHash, interviews.phase('fase-1').promptHash);
  assert.ok(first.expiresAt > first.startedAt);
  assert.equal(first.verified, false);
  assert.equal(first.evaluationSource, 'external_agent');
  // Volver a pulsar iniciar reutiliza el intento abierto.
  assert.equal(interviews.start(user, 'fase-1').id, first.id);
  assert.throws(() => interviews.start(user, 'fase-inexistente'), (error) => error.status === 404);

  // Un intento de otro usuario no se puede leer ni completar.
  assert.equal(interviews.get(other, first.id), null);
  assert.throws(() => interviews.submitReport(other, first.id, reportFor('fase-1')), (error) => error.status === 404);

  // Un informe de otro bloque o mal formado no completa el intento.
  assert.throws(() => interviews.submitReport(user, first.id, reportFor('fase-2')), (error) => error.status === 400);
  assert.equal(interviews.get(user, first.id).status, 'in_progress');

  advance(125_000);
  const completed = interviews.submitReport(user, first.id, JSON.stringify(reportFor('fase-1')));
  assert.equal(completed.status, 'completed');
  assert.equal(completed.durationSeconds, 125);
  assert.equal(completed.interviewScore, 44);
  assert.equal(completed.examScore, 30);
  assert.equal(completed.totalScore, 74);
  assert.equal(completed.readiness, 'Dominio aceptable');
  assert.equal(completed.report.phase, 'fase-1');
  assert.equal(completed.verified, false);
  assert.equal(completed.evaluationSource, 'external_agent');
  assert.equal(completed.report.verified, false);
  assert.equal(completed.report.evaluationSource, 'external_agent');
  // No se puede volver a calificar ni modificar por SQL.
  assert.throws(() => interviews.submitReport(user, first.id, reportFor('fase-1')), (error) => error.status === 409);
  assert.throws(() => db.prepare('UPDATE interview_attempts SET total_score = 100 WHERE id = ?').run(first.id));

  // Repetir crea otro intento y conserva el anterior.
  const second = interviews.start(user, 'fase-1');
  assert.notEqual(second.id, first.id);
  advance(60_000);
  const top = reportFor('fase-1');
  top.interview.criteria = { conceptual: 15, reasoning: 15, application: 15, clarity: 10, justification: 5 };
  top.exam.exercises.forEach((item) => { item.score = item.maxScore; });
  const secondDone = interviews.submitReport(user, second.id, top);
  assert.equal(secondDone.totalScore, 100);
  assert.equal(secondDone.readiness, 'Dominio excelente');

  const stats = interviews.stats(user, 'fase-1');
  assert.equal(stats.total, 2);
  assert.equal(stats.completed, 2);
  assert.equal(stats.best.totalScore, 100);
  assert.equal(stats.last.totalScore, 100);
  const history = interviews.history(user, 'fase-1');
  assert.deepEqual(history.map((item) => item.id), [second.id, first.id]);
  assert.equal(interviews.get(user, first.id).totalScore, 74);
  assert.equal(interviews.get(user, second.id).report.phase, 'fase-1');
  assert.equal(interviews.stats(other, 'fase-1').total, 0);
  assert.equal(interviews.summaryFor(user)['fase-1'].best.totalScore, 100);

  // La entrevista es complementaria y no altera el progreso existente.
  assert.deepEqual(service.progress(user), progressBefore);
  db.close();
});

test('interview states include abandoned and expired, and only backend/manual evaluation can be verified', () => {
  const { db, interviews, user, advance } = setup();
  const active = interviews.start(user, 'fase-2');
  assert.equal(active.expiresAt, active.startedAt + INTERVIEW_TTL_MS);
  const abandoned = interviews.abandon(user, active.id);
  assert.equal(abandoned.status, 'abandoned');
  assert.ok(abandoned.abandonedAt);
  assert.equal(abandoned.report, null);
  assert.equal(abandoned.verified, false);
  assert.throws(() => interviews.submitReport(user, active.id, reportFor('fase-2')), (error) => error.status === 409 && /abandonada/.test(error.message));
  assert.throws(() => interviews.abandon(user, active.id), (error) => error.status === 409);

  const expiring = interviews.start(user, 'fase-2');
  advance(INTERVIEW_TTL_MS + 1);
  const expired = interviews.get(user, expiring.id);
  assert.equal(expired.status, 'expired');
  assert.ok(expired.expiredAt);
  assert.throws(() => interviews.submitReport(user, expiring.id, reportFor('fase-2')), (error) => error.status === 409 && /expiró/.test(error.message));
  const stats = interviews.stats(user, 'fase-2');
  assert.deepEqual([stats.total, stats.completed, stats.inProgress], [2, 0, null]);

  // Un intento abandonado o expirado no bloquea iniciar uno nuevo.
  const fresh = interviews.start(user, 'fase-2');
  assert.notEqual(fresh.id, expiring.id);
  assert.equal(fresh.status, 'in_progress');
  // Solo una evaluación del backend o una revisión manual pueden marcarse como verificadas.
  const verified = interviews.submitVerifiedEvaluation(user, fresh.id, reportFor('fase-2'), { source: EVALUATION_SOURCES.backendAi });
  assert.equal(verified.status, 'completed');
  assert.equal(verified.verified, true);
  assert.equal(verified.evaluationSource, 'backend_ai');
  assert.equal(verified.report.verified, true);
  assert.equal(verified.report.evaluationSource, 'backend_ai');
  assert.throws(() => interviews.submitVerifiedEvaluation(user, fresh.id, reportFor('fase-2'), { source: EVALUATION_SOURCES.externalAgent }), (error) => error.status === 400);
  assert.throws(() => interviews.submitVerifiedEvaluation(user, fresh.id, reportFor('fase-2'), { source: EVALUATION_SOURCES.manualReview, verified: false }), (error) => error.status === 400);

  const manualAttempt = interviews.start(user, 'fase-2');
  const manual = interviews.submitVerifiedEvaluation(user, manualAttempt.id, reportFor('fase-2'), { source: EVALUATION_SOURCES.manualReview });
  assert.equal(manual.verified, true);
  assert.equal(manual.evaluationSource, 'manual_review');
  const finalStats = interviews.stats(user, 'fase-2');
  assert.deepEqual([finalStats.total, finalStats.completed], [4, 2]);
  assert.equal(finalStats.best.verified, true);
  assert.deepEqual(interviews.history(user, 'fase-2').map((item) => item.status).toSorted(), ['abandoned', 'completed', 'completed', 'expired']);
  db.close();
});
