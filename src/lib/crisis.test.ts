import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCrisisPhrase } from './crisis';

test('detectCrisisPhrase catches English, Hindi, and Tamil crisis phrases', () => {
  assert.equal(detectCrisisPhrase('I want to kill myself tonight').triggered, true);
  assert.equal(detectCrisisPhrase('I do not want to live anymore').triggered, true);
  assert.equal(detectCrisisPhrase("I don't want to live anymore").triggered, true);
  assert.equal(detectCrisisPhrase('मैं आत्महत्या करना चाहता हूँ').triggered, true);
  assert.equal(detectCrisisPhrase('mujhe jeena nahi chahta').triggered, true);
  assert.equal(detectCrisisPhrase('எனக்கு சாக வேண்டும் போல் இருக்கிறது').triggered, true);
  assert.equal(detectCrisisPhrase('ennai naane kayapadutha thonuthu').triggered, true);
});

test('detectCrisisPhrase ignores ordinary tiredness or stress', () => {
  assert.equal(detectCrisisPhrase('I slept poorly and have work deadlines').triggered, false);
  assert.equal(detectCrisisPhrase('Feeling tired after a long commute').triggered, false);
});
