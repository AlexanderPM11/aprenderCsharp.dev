// Experiencia de aprendizaje: mapa de competencias, recomendaciones, laboratorios guiados y repaso.
// No modifica el progreso ni el certificado: son herramientas formativas.

export const COMPETENCIES = [
  {
    id: 'fundamentos-csharp', name: 'Fundamentos de C#', icon: 'braces',
    description: 'Programas, variables, tipos, operadores, decisiones, bucles, métodos, texto y archivos.',
    phases: [1, 2], examKeys: ['inicio', 'logica'], lessonKeys: null,
    retos: ['sumar-pares', 'contar-vocales'],
  },
  {
    id: 'poo', name: 'POO y diseño de clases', icon: 'cube',
    description: 'Clases, objetos, encapsulación, herencia, polimorfismo, interfaces, composición y SOLID.',
    phases: [3], examKeys: ['poo'], extraLessonKeys: ['fase-4/leccion-2', 'fase-4/leccion-3'], lessonKeys: null,
    retos: ['validar-retiro'],
  },
  {
    id: 'csharp-moderno', name: 'C# moderno', icon: 'bolt',
    description: 'Tipos por valor y referencia, records, nullable reference types, delegados, async y memoria.',
    phases: [], examKeys: ['1'], lessonKeys: ['fase-4/leccion-1', 'fase-4/leccion-5', 'fase-4/leccion-6', 'fase-4/leccion-7'],
    retos: [],
  },
  {
    id: 'colecciones-linq', name: 'Colecciones y LINQ', icon: 'list',
    description: 'Listas, diccionarios, conjuntos, LINQ, ejecución diferida y complejidad.',
    phases: [], examKeys: ['1'], lessonKeys: ['fase-2/leccion-3', 'fase-4/leccion-4'],
    retos: ['tiene-duplicados', 'normalizar-nombres'],
  },
  {
    id: 'algoritmos', name: 'Algoritmos y estructuras de datos', icon: 'tree',
    description: 'Big O, pilas, colas, árboles, grafos, búsqueda, two pointers y hashing.',
    phases: [], examKeys: ['1'], lessonKeys: ['fase-4/leccion-8'],
    retos: ['segundo-mayor'],
  },
  {
    id: 'aspnet-core', name: 'ASP.NET Core', icon: 'flow',
    description: 'Middlewares, inyección de dependencias, APIs REST, validación, seguridad, configuración y observabilidad.',
    phases: [5], examKeys: ['2'], lessonKeys: null,
    retos: [],
  },
  {
    id: 'datos-persistencia', name: 'Datos y persistencia', icon: 'database',
    description: 'SQL Server, EF Core, Dapper, normalización, caché y NoSQL.',
    phases: [6], examKeys: ['3'], lessonKeys: null,
    retos: [],
  },
  {
    id: 'arquitectura', name: 'Arquitectura y patrones', icon: 'layers',
    description: 'Clean Architecture, DDD, CQRS, patrones de diseño, mensajería, microservicios, jobs y tiempo real.',
    phases: [7], examKeys: ['4'], lessonKeys: null,
    retos: [],
  },
  {
    id: 'calidad-devops', name: 'Calidad, DevOps y nube', icon: 'cloud',
    description: 'Testing, Docker, CI/CD, Azure, rendimiento y flujo de trabajo Git.',
    phases: [8], examKeys: ['5'], lessonKeys: null,
    retos: [],
  },
];

const truncate = (text, max) => {
  const value = String(text ?? '').trim();
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value;
};
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const STATUS = (mastery, activity) => {
  if (!activity) return { code: 'sin_datos', label: 'Sin actividad' };
  if (mastery >= 80) return { code: 'domina', label: 'Dominado' };
  if (mastery >= 50) return { code: 'en_desarrollo', label: 'En desarrollo' };
  return { code: 'reforzar', label: 'Necesita reforzar' };
};

/** Laboratorio guiado y pistas progresivas de una lección, sin revelar la respuesta del ejercicio. */
export function lessonLab(lesson, exercise = null) {
  const type = exercise?.type ?? 'practice';
  const guides = {
    output: [
      'Lee el programa completo e identifica qué datos entran y qué se imprime.',
      'Recorre el código línea por línea y anota el valor de cada variable.',
      'Escribe la salida exacta, respetando mayúsculas, espacios y saltos de línea.',
    ],
    order: [
      'Lee todas las líneas y busca cuál debe ejecutarse primero.',
      'Agrupa las líneas que dependen de un resultado anterior.',
      'Comprueba el orden completo como si ejecutaras el programa de arriba abajo.',
    ],
    code: [
      'Revisa la firma pedida y escribe primero la estructura mínima que compile.',
      'Resuelve un caso pequeño a mano antes de programar.',
      'Prueba tu solución con un caso normal, uno vacío y uno límite.',
    ],
    problem: [
      'Separa los datos del enunciado y escribe qué te piden calcular.',
      'Haz las operaciones en el orden correcto y comprueba las unidades.',
      'Revisa el resultado con una estimación rápida antes de enviarlo.',
    ],
    practice: [
      'Relee la explicación y el ejemplo de código de la lección.',
      'Escribe en tus palabras qué regla quieres aplicar.',
      'Comprueba tu respuesta con un caso concreto.',
    ],
  };
  const steps = guides[type] ?? guides.practice;
  const hints = [
    'Pista 1: vuelve al ejemplo de la lección y localiza la idea que se aplica en este ejercicio.',
    `Pista 2: aplica la definición clave: ${truncate(lesson.definition || lesson.title, 220)}`,
    `Pista 3: cuidado con este error común: ${truncate(lesson.warning || 'revisa los casos límite y la sintaxis.', 220)}`,
  ];
  return {
    title: 'Laboratorio práctico',
    intro: 'Sigue los pasos y pide pistas solo si las necesitas. No revelan la solución del ejercicio.',
    steps,
    hints,
    explanation: 'Cuando resuelvas el ejercicio, recibirás la explicación de por qué tu respuesta es correcta. Si falla, revisa el error común de la lección y vuelve a intentarlo.',
  };
}

function normalizeMastery(parts) {
  const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
  if (!totalWeight) return 0;
  const value = parts.reduce((sum, part) => sum + part.score * part.weight, 0) / totalWeight;
  return clamp(Math.round(value), 0, 100);
}

/**
 * Calcula el mapa de competencias del usuario a partir de sus intentos y lecciones completadas.
 * No altera notas ni certificados; las entrevistas externas se muestran solo como orientación.
 */
export function competencyMap(db, content, userId) {
  const tree = content.publishedTree();
  const modules = tree.flatMap((course) => course.modules);
  const allLessons = new Map();
  for (const module of modules) {
    for (const lesson of module.lessons) allLessons.set(lesson.key, { ...lesson, module });
  }

  const attempts = db.prepare(`SELECT kind, target, MAX(score) AS best, MAX(passed) AS passed,
      COUNT(*) AS attempts, SUM(CASE WHEN passed = 0 THEN 1 ELSE 0 END) AS failed
    FROM attempts WHERE user_id = ? AND submitted_at IS NOT NULL GROUP BY kind, target`).all(userId);
  const best = new Map(attempts.map((row) => [`${row.kind}|${row.target}`, row]));
  const completed = new Set(db.prepare('SELECT lesson_id FROM completions WHERE user_id = ?').all(userId).map((row) => row.lesson_id));

  const lessonScore = (key) => {
    const quiz = best.get(`quiz|${key}`)?.best ?? 0;
    const exercise = best.get(`exercise|${key}`);
    const exerciseScore = exercise ? (exercise.passed ? 100 : exercise.best ?? 0) : 0;
    const completionScore = completed.has(key) ? 100 : 0;
    const parts = [
      { score: quiz, weight: 2 },
      { score: exerciseScore, weight: 1 },
      { score: completionScore, weight: 1 },
    ];
    const activity = quiz > 0 || Boolean(exercise) || completed.has(key);
    return { score: normalizeMastery(parts), activity, quiz, exercise: exerciseScore, completed: completed.has(key) };
  };

  const lessonsFor = (catalog) => {
    const keys = new Set();
    for (const phase of catalog.phases ?? []) {
      for (const module of modules.filter((item) => item.number === phase)) {
        for (const lesson of module.lessons) keys.add(lesson.key);
      }
    }
    for (const key of catalog.extraLessonKeys ?? []) keys.add(key);
    for (const key of catalog.lessonKeys ?? []) keys.add(key);
    return [...keys].filter((key) => allLessons.has(key)).map((key) => allLessons.get(key));
  };

  const competencyRows = COMPETENCIES.map((catalog) => {
    const mappedLessons = lessonsFor(catalog);
    const lessonParts = [];
    let activity = false;
    const lessonDetails = mappedLessons.map((lesson) => {
      const score = lessonScore(lesson.key);
      activity ||= score.activity;
      lessonParts.push(
        { score: score.quiz, weight: 2 },
        { score: score.exercise, weight: 1 },
        { score: score.completed ? 100 : 0, weight: 1 },
      );
      return { key: lesson.key, title: lesson.title, path: lesson.path, ...score };
    });
    const exams = (catalog.examKeys ?? []).map((examKey) => {
      const module = modules.find((item) => item.examKey === String(examKey));
      const row = best.get(`exam|${examKey}`);
      const examScore = row?.best ?? 0;
      if (row) activity = true;
      lessonParts.push({ score: examScore, weight: 4 });
      return module ? {
        examKey: String(examKey), title: module.title, path: module.examPath, score: examScore,
        attempts: row?.attempts ?? 0, failed: row?.failed ?? 0,
      } : null;
    }).filter(Boolean);
    const mastery = normalizeMastery(lessonParts);
    const status = STATUS(mastery, activity);
    return {
      id: catalog.id, name: catalog.name, icon: catalog.icon, description: catalog.description,
      mastery, status, retos: catalog.retos ?? [],
      lessons: lessonDetails.map(({ key, title, path, score, completed: done }) => ({ key, title, path, score, completed: done })),
      exams,
      weakLessons: lessonDetails.filter((lesson) => lesson.score > 0 && lesson.score < 70).toSorted((a, b) => a.score - b.score).slice(0, 3),
    };
  });

  // Recomendaciones por competencias y por intentos fallidos recientes.
  const recommendations = [];
  const recommendationRank = (item) => (item.status.code === 'sin_datos' ? 1 : 0);
  for (const item of competencyRows.toSorted((a, b) => (recommendationRank(a) - recommendationRank(b)) || a.mastery - b.mastery)) {
    if (item.status.code === 'domina') continue;
    const firstLesson = item.lessons.find((lesson) => !lesson.completed) ?? item.lessons[0];
    const failed = item.lessons.reduce((sum, lesson) => {
      const quizFailed = best.get(`quiz|${lesson.key}`)?.failed ?? 0;
      const exerciseFailed = best.get(`exercise|${lesson.key}`)?.failed ?? 0;
      return sum + quizFailed + exerciseFailed;
    }, 0) + item.exams.reduce((sum, exam) => sum + exam.failed, 0);
    let message;
    if (item.status.code === 'sin_datos') message = `Empieza por «${item.name}»: todavía no tienes actividad en sus lecciones ni exámenes.`;
    else if (item.mastery < 50) message = `Refuerza «${item.name}» (${item.mastery}%): repasa las lecciones con menor puntuación y vuelve a intentar sus evaluaciones.`;
    else message = `Consolida «${item.name}» (${item.mastery}%): te falta poco para dominarla; practica con los retos y repite los ejercicios con menor nota.`;
    recommendations.push({
      kind: item.status.code === 'sin_datos' ? 'inicio' : 'competencia',
      competencyId: item.id, title: item.name, message,
      link: firstLesson?.path ?? '/competencias', linkLabel: firstLesson ? 'Ir a la lección' : 'Ver competencias',
      failed,
    });
    if (recommendations.length >= 4) break;
  }

  const failedTargets = attempts.filter((row) => row.failed > 0 && (row.kind === 'quiz' || row.kind === 'exercise' || row.kind === 'exam'))
    .toSorted((a, b) => b.failed - a.failed).slice(0, 3);
  for (const row of failedTargets) {
    if (row.kind === 'exam') {
      const module = modules.find((item) => item.examKey === String(row.target));
      if (!module) continue;
      recommendations.push({
        kind: 'error-frecuente', title: `Examen de ${module.title}`,
        message: `Has tenido ${row.failed} intento(s) fallido(s) en el examen de esta fase. Repasa las lecciones y vuelve a intentarlo.`,
        link: module.examPath, linkLabel: 'Volver al examen', failed: row.failed,
      });
    } else {
      const lesson = allLessons.get(row.target);
      if (!lesson) continue;
      recommendations.push({
        kind: 'error-frecuente', title: lesson.title,
        message: `Has tenido ${row.failed} intento(s) fallido(s) en ${row.kind === 'quiz' ? 'la evaluación' : 'el ejercicio'} de «${lesson.title}». Revisa el laboratorio y la explicación antes de reintentar.`,
        link: lesson.path, linkLabel: 'Repasar lección', failed: row.failed,
      });
    }
  }

  // Las entrevistas externas son autodeclaradas; solo se usan como pistas orientativas.
  const latestInterviews = db.prepare(`SELECT phase_slug, phase_title, readiness, report FROM interview_attempts
    WHERE user_id = ? AND status = 'completed' ORDER BY completed_at DESC`).all(userId);
  const seenPhases = new Set();
  for (const row of latestInterviews) {
    if (seenPhases.has(row.phase_slug)) continue;
    seenPhases.add(row.phase_slug);
    try {
      const report = JSON.parse(row.report);
      const points = [...(report.conceptualErrors ?? []), ...(report.topicsToReview ?? [])].filter(Boolean).slice(0, 2);
      if (points.length) {
        recommendations.push({
          kind: 'entrevista', title: `Entrevista de ${row.phase_title}`,
          message: `Orientación de tu entrevista (autodeclarada, no verificada): repasa ${points.join('; ')}.`,
          link: `/${row.phase_slug}/entrevista`, linkLabel: 'Ver entrevista', failed: 0,
        });
      }
    } catch { /* informe antiguo o incompleto */ }
    if (recommendations.length >= 8) break;
  }

  return {
    competencies: competencyRows,
    recommendations: recommendations.slice(0, 8),
    summary: {
      mastered: competencyRows.filter((item) => item.status.code === 'domina').length,
      developing: competencyRows.filter((item) => item.status.code === 'en_desarrollo').length,
      reinforce: competencyRows.filter((item) => item.status.code === 'reforzar').length,
      noData: competencyRows.filter((item) => item.status.code === 'sin_datos').length,
    },
  };
}
