import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMeasuredSpeed,
  computeTubeResonancesMm,
  evaluateAirColumnWave,
  evaluateOscilloscopeAnalytical,
  evaluateTubeAcoustics,
  findRisingZeroCrossing,
  soundWavelengthMm,
  TRUE_SOUND_SPEED_MS,
} from './acoustics.physics';

test('findRisingZeroCrossing locates sub-sample rising trigger accurately', () => {
  const sampleRate = 48000;
  const freq = 440;
  const phaseOffset = 1.7;
  const buf = new Float32Array(1024);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate + phaseOffset);
  }

  const trig = findRisingZeroCrossing(buf, 1, 512);
  assert.equal(trig.found, true);

  // Interpolated value at trigger index must be ~0 with positive slope
  const idx = Math.floor(trig.sampleIndex);
  const frac = trig.sampleIndex - idx;
  const val = buf[idx] + frac * (buf[idx + 1] - buf[idx]);
  assert.ok(Math.abs(val) < 1e-4);
  assert.ok(buf[idx + 1] > buf[idx]);
});

test('analytical oscilloscope signal has exact period T = 1/f', () => {
  const f = 500;
  const T = 1 / f;
  assert.ok(Math.abs(evaluateOscilloscopeAnalytical(0, f, 2.0)) < 1e-12);
  assert.ok(Math.abs(evaluateOscilloscopeAnalytical(T / 4, f, 2.0) - 2.0) < 1e-12);
  assert.ok(Math.abs(evaluateOscilloscopeAnalytical(T, f, 2.0)) < 1e-11);
});

test('closed-open resonance tube computes exact l1 and l2 at 500 Hz (v = 340 m/s)', () => {
  const lambda = soundWavelengthMm(500, TRUE_SOUND_SPEED_MS);
  assert.equal(lambda, 680);

  const res = computeTubeResonancesMm(500, 340, 660);
  assert.deepEqual(res, [170, 510]);

  const atL1 = evaluateTubeAcoustics(170, 500);
  const offRes = evaluateTubeAcoustics(340, 500);
  assert.ok(atL1.resonanceFactor > 0.99);
  assert.ok(atL1.decibelLevel > 85);
  assert.ok(offRes.resonanceFactor < 0.05);
  assert.ok(atL1.audioGain > offRes.audioGain * 5);

  const measured = computeMeasuredSpeed(170, 510, 500);
  assert.equal(measured.deltaLMm, 340);
  assert.ok(Math.abs(measured.speedMs - 340) < 1e-10);
});

test('air column standing wave has exact node at piston face and antinode at open bottom at resonance', () => {
  const pistonMm = 170;
  const freq = 500;
  const atPiston = evaluateAirColumnWave(pistonMm, pistonMm, 0, freq, 340);
  const atMouth = evaluateAirColumnWave(0, pistonMm, 0, freq, 340);
  assert.ok(Math.abs(atPiston) < 1e-12);
  assert.ok(Math.abs(Math.abs(atMouth) - 1) < 1e-10);
});
