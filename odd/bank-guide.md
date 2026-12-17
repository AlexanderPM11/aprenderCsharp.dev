# Assessment bank guide (hard questions, graded only on the server)

## File (only yours): `src/server/bank/fase-N.js`
```js
export default {
  lessons: {
    1: { questions: [ /* exactly 6 */ ], exercise: { /* one */ } },
    // one entry per lesson of the phase
  },
  exam: [ /* exactly 16 */ ],
};
```
Each attempt shows a random 5 of a lesson's 6 questions (pass: 4 of 5) and 10 of the 16 exam questions (pass 70%). Options are shuffled by the server, so never refer to letters or positions, and never use "todas las anteriores".

## Question types
```js
{ type: 'choice', q: '¿...?', code: 'optional C#/SQL snippet', options: ['','','',''], answer: 2, why: '...' }
{ type: 'case', scenario: 'A realistic situation, 2-4 sentences.', q: '¿Qué harías?', code: optional, options: [4], answer: 0, why: '...' }
{ type: 'multi', q: 'Marca todas las que ...', options: [4 or 5], answers: [0, 3], why: '...' }   // 2+ correct, not all
{ type: 'truefalse', q: 'An affirmation.', answer: false, reasons: [3 justifications], reason: 1, why: '...' }
```
`truefalse` needs both the verdict and the justification right. Each reason must be plausible; the wrong ones must not be obviously tied to the other verdict.

## Exercise (one per lesson, must be solved exactly)
```js
{ type: 'output', prompt: '¿Qué escribe este programa? Escribe la salida exacta.', code: '...', answer: 'line1\nline2', why: '...' }
{ type: 'order', prompt: 'Ordena los pasos/líneas para ...', lines: [4 to 7 strings in the CORRECT order], why: '...' }
```
`output`: only deterministic console C#; you must compile and run it and paste the real output. `order`: the order must be the only valid one.

## Difficulty
- Require analysis, prediction, debugging, design decisions, trade-offs applied to a situation. No pure definitions or recall.
- Each 6-question lesson pool: at least 2 `case`, 1 `truefalse`, 1 `multi`, and at least 2 questions with `code` (or concrete config/SQL) when the topic allows.
- Distractors = real misconceptions, similar length and tone to the correct one. The correct option must not be the longest more often than chance. Vary answer positions.
- Answerable from the lesson's content (read it). Hard does not mean obscure or tricky wording. Cover all topics named in the lesson title.
- Exam: integrates several lessons, at least 2 questions per... cover every lesson; at least 4 `case`, 2 `truefalse`, 2 `multi`; do not repeat lesson questions.
- Spanish, neutral, "tú". `why` teaches: why the right answer is right and why the tempting one fails.
- Verify C# by compiling/running it in a temp dir outside the repo; verify technical claims.
No git commands, no npm build, touch nothing else.
Check your file: `node --test --test-name-pattern "phase N " tests/bank.test.js`
