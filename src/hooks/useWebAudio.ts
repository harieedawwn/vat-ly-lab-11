import { useCallback, useEffect, useRef, useState } from 'react';

const RAMP_TIME_CONSTANT_SEC = 0.015;
const ANALYSER_FFT_SIZE = 8192;

interface AudioNodes {
  ctx: AudioContext;
  osc: OscillatorNode;
  gain: GainNode;
  analyser: AnalyserNode;
}

export function useWebAudio() {
  const nodesRef = useRef<AudioNodes | null>(null);
  const [isAudioEnabled, setIsAudioEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const isMutedRef = useRef(false);
  const targetGainRef = useRef(0.14);
  const targetFreqRef = useRef(440);

  const ensureContext = useCallback((): AudioNodes | null => {
    if (nodesRef.current) {
      if (nodesRef.current.ctx.state === 'suspended') {
        void nodesRef.current.ctx.resume();
      }
      return nodesRef.current;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(targetFreqRef.current, ctx.currentTime);
    gain.gain.setValueAtTime(0, ctx.currentTime);

    analyser.fftSize = ANALYSER_FFT_SIZE;
    analyser.smoothingTimeConstant = 0;

    osc.connect(gain);
    gain.connect(analyser);
    analyser.connect(ctx.destination);
    osc.start();

    const nodes = { ctx, osc, gain, analyser };
    nodesRef.current = nodes;
    return nodes;
  }, []);

  const applyGain = useCallback((gainVal: number) => {
    targetGainRef.current = gainVal;
    const nodes = nodesRef.current;
    if (!nodes) return;
    const now = nodes.ctx.currentTime;
    const effective = isMutedRef.current ? 0 : Math.max(0, Math.min(0.4, gainVal));
    nodes.gain.gain.setTargetAtTime(effective, now, RAMP_TIME_CONSTANT_SEC);
  }, []);

  const setFrequency = useCallback((freqHz: number) => {
    targetFreqRef.current = freqHz;
    const nodes = nodesRef.current;
    if (!nodes) return;
    const now = nodes.ctx.currentTime;
    nodes.osc.frequency.setTargetAtTime(
      Math.max(20, Math.min(4000, freqHz)),
      now,
      RAMP_TIME_CONSTANT_SEC
    );
  }, []);

  const enableAudio = useCallback(
    (freqHz: number, gainVal: number) => {
      targetFreqRef.current = freqHz;
      targetGainRef.current = gainVal;
      const nodes = ensureContext();
      if (!nodes) return;
      isMutedRef.current = false;
      setIsMuted(false);
      setIsAudioEnabled(true);
      const now = nodes.ctx.currentTime;
      nodes.osc.frequency.setTargetAtTime(freqHz, now, RAMP_TIME_CONSTANT_SEC);
      nodes.gain.gain.setTargetAtTime(
        Math.max(0, Math.min(0.4, gainVal)),
        now,
        RAMP_TIME_CONSTANT_SEC
      );
    },
    [ensureContext]
  );

  const disableAudio = useCallback(() => {
    setIsAudioEnabled(false);
    const nodes = nodesRef.current;
    if (!nodes) return;
    const now = nodes.ctx.currentTime;
    nodes.gain.gain.setTargetAtTime(0, now, RAMP_TIME_CONSTANT_SEC);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      const nodes = nodesRef.current;
      if (nodes) {
        const now = nodes.ctx.currentTime;
        const effective = next || !isAudioEnabled ? 0 : targetGainRef.current;
        nodes.gain.gain.setTargetAtTime(effective, now, RAMP_TIME_CONSTANT_SEC);
      }
      return next;
    });
  }, [isAudioEnabled]);

  const triggerForkStrike = useCallback(
    (freqHz: number, peakGain = 0.24, sustainGain = 0.12) => {
      targetFreqRef.current = freqHz;
      targetGainRef.current = sustainGain;
      const nodes = ensureContext();
      if (!nodes) return;
      isMutedRef.current = false;
      setIsMuted(false);
      setIsAudioEnabled(true);
      const now = nodes.ctx.currentTime;
      nodes.osc.frequency.setTargetAtTime(freqHz, now, RAMP_TIME_CONSTANT_SEC);
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setTargetAtTime(peakGain, now, RAMP_TIME_CONSTANT_SEC);
      nodes.gain.gain.setTargetAtTime(sustainGain, now + 0.14, 0.35);
    },
    [ensureContext]
  );

  const readTimeDomainSamples = useCallback(
    (target: Float32Array<ArrayBuffer>): { sampleRate: number; hasLiveSignal: boolean } => {
      const nodes = nodesRef.current;
      if (!nodes || !isAudioEnabled || isMutedRef.current || nodes.ctx.state !== 'running') {
        return { sampleRate: 48000, hasLiveSignal: false };
      }
      nodes.analyser.getFloatTimeDomainData(target);
      return { sampleRate: nodes.ctx.sampleRate, hasLiveSignal: true };
    },
    [isAudioEnabled]
  );

  useEffect(() => {
    return () => {
      const nodes = nodesRef.current;
      if (nodes) {
        try {
          nodes.osc.stop();
          nodes.osc.disconnect();
          nodes.gain.disconnect();
          nodes.analyser.disconnect();
          void nodes.ctx.close();
        } catch {
          // Ignore teardown errors if context already closed
        }
        nodesRef.current = null;
      }
    };
  }, []);

  return {
    isAudioEnabled,
    isMuted,
    enableAudio,
    disableAudio,
    toggleMute,
    setFrequency,
    setGain: applyGain,
    triggerForkStrike,
    readTimeDomainSamples,
  };
}
