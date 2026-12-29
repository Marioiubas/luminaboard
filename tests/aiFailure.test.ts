/** What people read when the AI fails: never the provider's own words, always in their language. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { aiFailure, NO_ANSWER } from '../server/ai/failure';
import { AIKeyRejectedError, AIProviderError, NothingUsable, refused } from '../server/ai/errors';
import { GarbledReplyError } from '../server/ai/jsonHelper';
import { AIBudgetExceededError, AIUnavailableError, demoOr } from '../server/aiContext';
import { CannotUse } from '../server/requestErrors';
import { translate } from '../server/i18n';

test('what the provider, the database or the code says stays in the log', () => {
  const secret = 'org-123 max_tokens: 5 > 4';
  const broken = new TypeError('fetch failed');
  const sqlite = Object.assign(new Error('UNIQUE constraint failed: rooms.code'), { code: 'ERR_SQLITE_ERROR' });
  for (const [err, status] of [[new AIProviderError(secret, 400), 502], [new GarbledReplyError(secret), 502], [broken, 500], [sqlite, 500], [new RangeError(secret), 500], ['text', 500]] as const) {
    const said = aiFailure(err, 'The cards couldn’t be made. Try again.');
    assert.equal(said.status, status);
    assert.ok([NO_ANSWER, 'The cards couldn’t be made. Try again.'].includes(said.error), said.error);
  }
  assert.deepEqual([429, 529].map((s) => aiFailure(refused(s, secret, true)).error), Array(2).fill('Lumina has too much work right now. Try again in a minute.'));
  assert.equal(aiFailure(new DOMException('x', 'TimeoutError')).status, 504);
});

test('what was written for people is shown, with the right status', () => {
  assert.deepEqual(aiFailure(new CannotUse('Nothing typed yet.')), { status: 400, error: 'Nothing typed yet.' });
  assert.deepEqual(aiFailure(new AIUnavailableError('Not now.')), { status: 503, error: 'Not now.' });
  assert.equal(aiFailure(new AIBudgetExceededError('your account')).status, 429);
  assert.equal(aiFailure(new Error('Nothing has been taught yet.')).error, 'Nothing has been taught yet.');
  assert.deepEqual(aiFailure(new NothingUsable('No slides.')), { status: 502, error: 'No slides.' });
});

test('a refused key or an account without credit says who has to act, and is not called a passing trouble', () => {
  assert.match(refused(401, '', true).message, /Tell the person who runs the site/);
  assert.match(refused(400, 'API key not valid. Please pass a valid API key.', false).message, /Check it in the AI settings/);
  const empty = refused(400, 'Your credit balance is too low to access the Anthropic API.', true);
  assert.ok(empty instanceof AIKeyRejectedError);
  assert.match(aiFailure(empty).error, /run out of credit/);
  const was = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try { assert.throws(() => demoOr('help with that', () => 1, empty), AIKeyRejectedError); } finally { process.env.NODE_ENV = was; }
});

/** Said only to the log, between servers or while the questions are written. */
const INTERNAL = /^server\/(cloudSync|gateway|together|security|exam\/(coverage|informatics|classTables|classStore|school\/greekA)|ai\/(tutorTalk|tutorEngine|translatorEngine))\.ts$/;
const INTERNAL_TEXT = new Set(['Anthropic connection failed', 'Gemini connection failed', 'Invalid provider. Use "gemini" or "anthropic".', 'Timed out', 'Garbled answer', '7 is still at another server.', '7 could not be saved', '7 could not be uploaded']);

test('every message of the server has its Greek', () => {
  const missing: string[] = [];
  let seen = 0;
  for (const f of fs.readdirSync('server', { recursive: true }) as string[]) {
    const file = `server/${f.replaceAll('\\', '/')}`;
    if (!file.endsWith('.ts') || INTERNAL.test(file)) continue;
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const look = (e?: ts.Expression): void => {
      if (!e) return;
      if (ts.isParenthesizedExpression(e)) return look(e.expression);
      // `el ? 'Ναι' : 'Yes'`: its Greek stands beside it.
      if (ts.isConditionalExpression(e) && e.condition.getText() === 'el' && /[α-ω]/.test(e.whenTrue.getText()) && !/[α-ω]/.test(e.whenFalse.getText())) return;
      if (ts.isConditionalExpression(e)) { look(e.whenTrue); return look(e.whenFalse); }
      if (ts.isBinaryExpression(e)) { look(e.left); return look(e.right); }
      const text = ts.isStringLiteralLike(e) ? e.text : ts.isTemplateExpression(e) ? e.head.text + e.templateSpans.map((s) => `7${s.literal.text}`).join('') : '';
      if (!/[a-z] [a-zA-Z]/.test(text) || /[α-ω]/.test(text) || INTERNAL_TEXT.has(text)) return;
      seen += 1;
      if (translate('el', text) === text) missing.push(`${file}:${sf.getLineAndCharacterOfPosition(e.getStart()).line + 1} ${text}`);
    };
    const visit = (n: ts.Node): void => {
      if (ts.isPropertyAssignment(n) && /^(error|note|message|reply|lastError|reason)$/.test(n.name.getText())) look(n.initializer);
      if (ts.isNewExpression(n) && /(^CannotUse|^NothingUsable|Error)$/.test(n.expression.getText()) && n.expression.getText() !== 'AIProviderError') n.arguments?.forEach(look);
      if (ts.isCallExpression(n) && n.expression.getText() === 'fail') n.arguments.forEach(look);
      if (ts.isCallExpression(n) && n.expression.getText() === 'failAI') look(n.arguments[3]);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.ok(seen > 200, `only ${seen} messages were found: does the test still read them?`);
  assert.deepEqual(missing, []);
});
