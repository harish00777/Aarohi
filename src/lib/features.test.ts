import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVoiceFeatures } from './features';

function synthVoicedSignal(sampleRate: number, durationSec: number, freqHz: number, amp = 0.25) {
  const len = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    // Syllable-like 3 Hz amplitude modulation so syllable peaks are detectable
    const env = 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * 3 * t));
    out[i] = amp * env * Math.sin(2 * Math.PI * freqHz * t);
  }
  return out;
}

test('extractVoiceFeatures rejects speech shorter than 8 seconds', () => {
  const sr = 16000;
  const sig = synthVoicedSignal(sr, 4, 160);
  const res = extractVoiceFeatures(sig, sr);
  assert.equal(res.valid, false);
  assert.match(res.rejectionReason ?? '', /8s/);
});

test('extractVoiceFeatures measures pauses, pitch, and syllable rate on valid 14s speech', () => {
  const sr = 16000;
  const totalSec = 14;
  const buf = new Float32Array(sr * totalSec);

  // Add 0.8s response delay, then two 5s voiced blocks separated by a 0.6s pause
  const block1 = synthVoicedSignal(sr, 5, 160, 0.25);
  const block2 = synthVoicedSignal(sr, 5.5, 200, 0.25);
  buf.set(block1, Math.floor(0.8 * sr));
  buf.set(block2, Math.floor(6.4 * sr));

  const res = extractVoiceFeatures(buf, sr);
  assert.equal(res.valid, true);
  assert.ok(res.features.speechDurationSec >= 9.5);
  assert.ok(res.features.pauseCount >= 1);
  assert.ok(res.features.meanPauseSec >= 0.45);
  assert.ok(res.features.responseDelaySec >= 0.6 && res.features.responseDelaySec <= 1.0);
  assert.ok(res.features.medianPitchHz >= 150 && res.features.medianPitchHz <= 210);
  assert.ok(res.features.pitchRangeHz >= 20);
  assert.ok(res.features.speechRateSps > 1.5);
});

test('extractVoiceFeatures rejects excessively noisy signal', () => {
  const sr = 16000;
  const buf = new Float32Array(sr * 12);
  for (let i = 0; i < buf.length; i++) {
    // High constant broadband noise floor (~ -15 dB)
    buf[i] = ((i * 9301 + 49297) % 233280) / 233280 * 0.4 - 0.2;
  }
  const res = extractVoiceFeatures(buf, sr);
  assert.equal(res.valid, false);
});

test('extractVoiceFeatures filters isolated octave jumps and keeps pitch range realistic', () => {
  const sr = 16000;
  const totalSec = 13;
  const buf = new Float32Array(sr * totalSec);
  let phase = 0;
  const startSample = Math.floor(0.6 * sr);
  const pauseStart = Math.floor(6.0 * sr);
  const pauseEnd = Math.floor(7.2 * sr);
  const endSample = Math.floor(12.6 * sr);

  for (let i = startSample; i < endSample; i++) {
    if (i >= pauseStart && i < pauseEnd) continue;
    const t = i / sr;
    const env = 0.4 + 0.6 * Math.max(0, Math.sin(2 * Math.PI * 3 * t));
    // Natural pitch 145..165 Hz, with brief 320 Hz octave spikes every 2.0s
    const inSpike = t % 2.0 < 0.04;
    const f0 = inSpike ? 320 : 155 + 10 * Math.sin(2 * Math.PI * 0.25 * t);
    phase += (2 * Math.PI * f0) / sr;
    buf[i] = 0.24 * env * Math.sin(phase);
  }
  const res = extractVoiceFeatures(buf, sr);
  assert.equal(res.valid, true, res.rejectionReason);
  assert.ok(res.features.medianPitchHz >= 140 && res.features.medianPitchHz <= 170);
  assert.ok(res.features.pitchRangeHz < 45, `Expected realistic range < 45 Hz, got ${res.features.pitchRangeHz}`);
});
