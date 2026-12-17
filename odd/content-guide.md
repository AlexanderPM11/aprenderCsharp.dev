# Content guide for phase writers

## Files (only these, for your phase N)
- `src/content/lecciones/fase-N/leccion-M.astro` (one per lesson in `src/data/course.js`)
- `src/content/examenes/fase-N.js`
Do not touch anything else. No git commands. No `npm install`. Do not run `npm run build` (other writers work in this tree).

## Reader
Spanish, neutral, "tú". Has never programmed; knows no SQL or technical English.
- Short sentences. One idea per paragraph.
- No technical term before it is defined. Translate or explain English terms the first time.
- Each lesson stands on its own: redefine the basics it relies on.
- If a topic needs a lot of theory, split the explanation into "Parte 1" and "Parte 2" (`<h3>`) and say so. Keep one page per lesson.
- Cover every item named in the lesson title.
- When there are pros and cons, show both and a rule for choosing.
- C# 12 / .NET 8. T-SQL for SQL Server. Facts must be accurate; if a library changed its licence or status, say so only if you are sure.

## Lesson skeleton
```astro
---
import LessonBody from '../../../components/LessonBody.astro';

const code = String.raw`// comentarios en español
Console.WriteLine("Hola");`;
---
<LessonBody
  objectives={['...', '...', '...']}
  analogy="..."
  definition="Una sola frase."
  code={code}
  output="Hola"
  warning="Un error común y cómo evitarlo."
  quiz={[
    { q: '¿...?', options: ['a', 'b', 'c'], answer: 1, why: 'Porque ...' },
    { q: '¿...?', options: ['a', 'b', 'c'], answer: 0, why: 'Porque ...' },
  ]}
>
  <p>Explicación (slot por defecto). Usa h3, p, ul y table.</p>
  <svg slot="diagram" viewBox="0 0 600 200" role="img" aria-label="Descripción completa del diagrama">...</svg>
</LessonBody>
```
- `objectives`: exactly 3, plain language.
- `code`: at most 25 lines, comments in Spanish. `output` only if the code prints something; omit otherwise. It must be the real output.
- `quiz`: 2 or 3 questions, 3 or 4 options. `answer` is 0-based; vary its position. `why` explains why the right option is right. Do not refer to options by letter or position.
- `diagram`: include when there is structure (flow, layers, relations, comparisons); most lessons have it.

## Astro and SVG pitfalls
- In template HTML, `<`, `>`, `{`, `}` must not appear raw: write `List&lt;T&gt;`, or `{'List<T>'}`.
- Inside `String.raw` backticks: no backtick and no `${`.
- SVG: inline, only `currentColor` and `var(--accent)`, `var(--soft)`, `var(--surface)`, `var(--border)`, `var(--muted)`, `var(--on-accent)`, so dark mode works. viewBox width about 600, `font-size` 16 or more, text must fit inside its box. No `<style>`, no external references, unique `id` values (prefix `fN-lM-`).

## Exam
`export default [ { q, options: [4 strings], answer, why } ]`: exactly 10, covering every lesson of the phase, answer positions varied.

## Verify your C#
`dotnet` 10 SDK is installed. Compile and run console examples in a `mktemp -d`-style folder under the system temp directory (outside the repo) with `<LangVersion>12</LangVersion>`; report the scratch paths. Examples needing packages or a server: check API names carefully and say they were not compiled.

## Report back (short)
Files written; which examples were compiled and which were not; technical terms used that are missing from `src/data/glossary.js` (term + one-line plain definition).

## Diagrams inside the explanation (second pass)
Each explanation (default slot) needs diagrams placed right next to the idea they illustrate, not grouped at the end: at least 2 per lesson, ideally one per main idea or "Parte" (usually 3 or 4). Keep the existing `slot="diagram"` one.
```astro
<figure class="diagram">
  <svg viewBox="0 0 600 180" role="img" aria-label="Descripción completa">...</svg>
  <figcaption>Una frase sencilla que dice qué mirar.</figcaption>
</figure>
```
- Each diagram teaches one thing: step-by-step flow, before/after, good vs bad, boxes and arrows, memory picture, timeline. Vary the kinds. No decoration-only art.
- Few words, large text (font-size 17 or more), generous spacing. Text must fit its box (about 9.5 units per character at 17); no overlapping text; arrows do not cross text.
- Same SVG rules as above (theme colors, unique ids with `fN-lM-` prefix, including markers). On `var(--accent)` fills use `var(--on-accent)` text.
- A term must be defined in the text before a diagram uses it.

## Review (second pass)
While there, proofread the lesson as a total beginner: fix unclear sentences, undefined terms, factual mistakes and typos. Keep edits targeted; do not rewrite what works. Do not change quiz answers unless wrong (report it).
