import { useCallback, useEffect, useRef, useState } from 'react';

const TARGET_SAMPLE_RATE = 24000;
const CAPTURE_BUFFER_SIZE = 2048;
const SILENCE_RMS_THRESHOLD = 0.0025;
const VOICE_HANGOVER_MS = 500;

/**
 * Downsamples a Float32Array audio buffer from `inputRate` to `outputRate`
 * using anti-aliased box averaging over each output window.
 */
function downsampleBuffer(buffer, inputRate, outputRate) {
  if (inputRate <= outputRate) return buffer;
  const ratio = inputRate / outputRate;
  const newLength = Math.max(1, Math.round(buffer.length / ratio));
  const result = new Float32Array(newLength);

  let offsetBuffer = 0;
  for (let i = 0; i < newLength; i++) {
    const nextOffsetBuffer = Math.min(
      buffer.length,
      Math.round((i + 1) * ratio)
    );
    let accum = 0;
    let count = 0;
    for (let j = offsetBuffer; j < nextOffsetBuffer; j++) {
      accum += buffer[j];
      count++;
    }
    result[i] = count > 0 ? accum / count : buffer[offsetBuffer] ?? 0;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

/**
 * Converts a Float32Array [-1, 1] into an Int16Array PCM buffer.
 */
function float32ToInt16(float32) {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return int16;
}

/**
 * Converts an Int16Array (or ArrayBuffer / Uint8Array view) into Float32Array.
 */
function pcmToFloat32(rawAudio) {
  let int16;
  if (rawAudio instanceof Int16Array) {
    int16 = rawAudio;
  } else if (rawAudio instanceof ArrayBuffer) {
    int16 = new Int16Array(rawAudio);
  } else if (ArrayBuffer.isView(rawAudio)) {
    int16 = new Int16Array(
      rawAudio.buffer,
      rawAudio.byteOffset,
      Math.floor(rawAudio.byteLength / 2)
    );
  } else {
    return null;
  }

  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

/**
 * Applies a short edge fade (anti-click) on utterance start/end if needed.
 */
function applyEdgeFade(samples, fadeIn, fadeOut) {
  const fadeLen = Math.min(64, Math.floor(samples.length / 4));
  if (fadeIn) {
    for (let i = 0; i < fadeLen; i++) {
      samples[i] *= i / fadeLen;
    }
  }
  if (fadeOut) {
    for (let i = 0; i < fadeLen; i++) {
      samples[samples.length - 1 - i] *= i / fadeLen;
    }
  }
}

export function useVoiceChat({ socketRef, connected, room, playerId }) {
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [peerVoiceStates, setPeerVoiceStates] = useState({});
  const [locallyMutedIds, setLocallyMutedIds] = useState(() => new Set());
  const [speakingIds, setSpeakingIds] = useState(() => new Set());

  const localStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const captureSourceRef = useRef(null);
  const captureFilterRef = useRef(null);
  const captureCompressorRef = useRef(null);
  const processorRef = useRef(null);
  const silentGainRef = useRef(null);
  const masterCompressorRef = useRef(null);

  const peerGainsRef = useRef(new Map()); // remoteId -> GainNode
  const nextPlayTimeRef = useRef(new Map()); // remoteId -> number (AudioContext time)
  const speakingTimersRef = useRef(new Map()); // playerId -> timeoutId
  const lastVoiceActiveRef = useRef(0);
  const wasTransmittingRef = useRef(false);

  const locallyMutedRef = useRef(locallyMutedIds);
  const voiceEnabledRef = useRef(voiceEnabled);
  const isMutedRef = useRef(isMuted);
  const roomIdRef = useRef(room?.id || null);

  locallyMutedRef.current = locallyMutedIds;
  voiceEnabledRef.current = voiceEnabled;
  isMutedRef.current = isMuted;

  const roomId = room?.id || null;
  roomIdRef.current = roomId;

  const markSpeaking = useCallback((pid) => {
    setSpeakingIds((prev) => {
      if (prev.has(pid)) return prev;
      const next = new Set(prev);
      next.add(pid);
      return next;
    });

    const prevTimer = speakingTimersRef.current.get(pid);
    if (prevTimer) clearTimeout(prevTimer);
    const timer = setTimeout(() => {
      speakingTimersRef.current.delete(pid);
      setSpeakingIds((prev) => {
        if (!prev.has(pid)) return prev;
        const next = new Set(prev);
        next.delete(pid);
        return next;
      });
    }, VOICE_HANGOVER_MS);
    speakingTimersRef.current.set(pid, timer);
  }, []);

  const ensureAudioContext = useCallback(async () => {
    let ctx = audioCtxRef.current;
    if (!ctx || ctx.state === 'closed') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      audioCtxRef.current = ctx;

      // Master dynamics compressor so multiple overlapping voices stay smooth
      const masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.setValueAtTime(-16, ctx.currentTime);
      masterComp.knee.setValueAtTime(12, ctx.currentTime);
      masterComp.ratio.setValueAtTime(4, ctx.currentTime);
      masterComp.attack.setValueAtTime(0.004, ctx.currentTime);
      masterComp.release.setValueAtTime(0.15, ctx.currentTime);
      masterComp.connect(ctx.destination);
      masterCompressorRef.current = masterComp;
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }, []);

  const cleanupCaptureNodes = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (captureCompressorRef.current) {
      captureCompressorRef.current.disconnect();
      captureCompressorRef.current = null;
    }
    if (captureFilterRef.current) {
      captureFilterRef.current.disconnect();
      captureFilterRef.current = null;
    }
    if (captureSourceRef.current) {
      captureSourceRef.current.disconnect();
      captureSourceRef.current = null;
    }
    if (silentGainRef.current) {
      silentGainRef.current.disconnect();
      silentGainRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    wasTransmittingRef.current = false;
  }, []);

  const cleanupPlayback = useCallback(() => {
    for (const gain of peerGainsRef.current.values()) {
      gain.disconnect();
    }
    peerGainsRef.current.clear();
    nextPlayTimeRef.current.clear();

    if (masterCompressorRef.current) {
      masterCompressorRef.current.disconnect();
      masterCompressorRef.current = null;
    }

    for (const timer of speakingTimersRef.current.values()) {
      clearTimeout(timer);
    }
    speakingTimersRef.current.clear();
    setSpeakingIds(new Set());

    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const disableVoice = useCallback(() => {
    cleanupCaptureNodes();
    cleanupPlayback();
    voiceEnabledRef.current = false;
    isMutedRef.current = false;
    setVoiceEnabled(false);
    setIsMuted(false);
    if (socketRef.current && roomIdRef.current) {
      socketRef.current.emit('voice_state', {
        roomId: roomIdRef.current,
        playerId,
        voiceEnabled: false,
        isMuted: false,
      });
    }
  }, [cleanupCaptureNodes, cleanupPlayback, playerId, socketRef]);

  // Keep peerVoiceStates synced with room.players (handles late joiners & reconnects)
  useEffect(() => {
    if (!room?.players) return;
    const synced = {};
    for (const p of room.players) {
      if (p.id !== playerId) {
        synced[p.id] = {
          voiceEnabled: Boolean(p.voiceEnabled),
          isMuted: Boolean(p.voiceMuted),
        };
      }
    }
    setPeerVoiceStates((prev) => ({ ...prev, ...synced }));
  }, [playerId, room]);

  // Re-announce voice state if socket reconnects while voice is enabled
  useEffect(() => {
    if (connected && voiceEnabledRef.current && socketRef.current && roomId) {
      socketRef.current.emit('voice_state', {
        roomId,
        playerId,
        voiceEnabled: true,
        isMuted: isMutedRef.current,
      });
    }
  }, [connected, playerId, roomId, socketRef]);

  const enableVoice = useCallback(async () => {
    setVoiceError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Voice chat requires HTTPS or localhost with mic support.');
      return;
    }
    try {
      const ctx = await ensureAudioContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      localStreamRef.current = stream;

      const source = ctx.createMediaStreamSource(stream);

      // High-pass filter at 85Hz removes low-frequency room hum & mic thumps
      const highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.setValueAtTime(85, ctx.currentTime);
      highPass.Q.setValueAtTime(0.7, ctx.currentTime);

      // Gentle voice compressor keeps speech clear & consistent
      const micComp = ctx.createDynamicsCompressor();
      micComp.threshold.setValueAtTime(-24, ctx.currentTime);
      micComp.knee.setValueAtTime(14, ctx.currentTime);
      micComp.ratio.setValueAtTime(3.5, ctx.currentTime);
      micComp.attack.setValueAtTime(0.005, ctx.currentTime);
      micComp.release.setValueAtTime(0.12, ctx.currentTime);

      const processor = ctx.createScriptProcessor(CAPTURE_BUFFER_SIZE, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        if (
          !voiceEnabledRef.current ||
          isMutedRef.current ||
          !socketRef.current ||
          !roomIdRef.current
        ) {
          wasTransmittingRef.current = false;
          return;
        }
        const input = event.inputBuffer.getChannelData(0);
        const downsampled = downsampleBuffer(
          input,
          ctx.sampleRate,
          TARGET_SAMPLE_RATE
        );

        let sumSq = 0;
        for (let i = 0; i < downsampled.length; i++) {
          sumSq += downsampled[i] * downsampled[i];
        }
        const rms = Math.sqrt(sumSq / downsampled.length);
        const now = Date.now();
        if (rms >= SILENCE_RMS_THRESHOLD) {
          lastVoiceActiveRef.current = now;
        } else if (now - lastVoiceActiveRef.current > VOICE_HANGOVER_MS) {
          wasTransmittingRef.current = false;
          return;
        }

        const isNewUtterance = !wasTransmittingRef.current;
        wasTransmittingRef.current = true;
        if (isNewUtterance) {
          applyEdgeFade(downsampled, true, false);
        }

        markSpeaking(playerId);
        const int16 = float32ToInt16(downsampled);
        socketRef.current.emit('voice_audio', {
          roomId: roomIdRef.current,
          fromPlayerId: playerId,
          sampleRate: TARGET_SAMPLE_RATE,
          audio: int16.buffer,
        });
      };

      source.connect(highPass);
      highPass.connect(micComp);
      micComp.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      captureSourceRef.current = source;
      captureFilterRef.current = highPass;
      captureCompressorRef.current = micComp;
      processorRef.current = processor;
      silentGainRef.current = silentGain;

      voiceEnabledRef.current = true;
      isMutedRef.current = false;
      setVoiceEnabled(true);
      setIsMuted(false);

      if (socketRef.current && roomIdRef.current) {
        socketRef.current.emit('voice_state', {
          roomId: roomIdRef.current,
          playerId,
          voiceEnabled: true,
          isMuted: false,
        });
      }
    } catch {
      cleanupCaptureNodes();
      setVoiceError('Microphone permission denied or unavailable.');
    }
  }, [cleanupCaptureNodes, ensureAudioContext, markSpeaking, playerId, socketRef]);

  const toggleVoice = useCallback(() => {
    if (voiceEnabled) {
      disableVoice();
    } else {
      enableVoice();
    }
  }, [disableVoice, enableVoice, voiceEnabled]);

  const toggleMuteSelf = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    for (const track of localStreamRef.current.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    if (socketRef.current && roomIdRef.current) {
      socketRef.current.emit('voice_state', {
        roomId: roomIdRef.current,
        playerId,
        voiceEnabled: true,
        isMuted: nextMuted,
      });
    }
  }, [isMuted, playerId, socketRef]);

  const toggleMutePeer = useCallback((remoteId) => {
    setLocallyMutedIds((prev) => {
      const next = new Set(prev);
      if (next.has(remoteId)) {
        next.delete(remoteId);
      } else {
        next.add(remoteId);
      }
      const gain = peerGainsRef.current.get(remoteId);
      if (gain && audioCtxRef.current) {
        gain.gain.setValueAtTime(
          next.has(remoteId) ? 0 : 1,
          audioCtxRef.current.currentTime
        );
      }
      return next;
    });
  }, []);

  // Reset voice when leaving room
  useEffect(() => {
    if (!roomId && voiceEnabledRef.current) {
      disableVoice();
      setPeerVoiceStates({});
    }
  }, [disableVoice, roomId]);

  // Listen to Socket.IO voice state & audio relay events
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    function onPeerState({ playerId: remoteId, voiceEnabled: enabled, isMuted: muted }) {
      setPeerVoiceStates((prev) => ({
        ...prev,
        [remoteId]: { voiceEnabled: enabled, isMuted: muted },
      }));
      if (!enabled) {
        nextPlayTimeRef.current.delete(remoteId);
      }
    }

    async function onVoiceAudio({ fromPlayerId, sampleRate, audio }) {
      if (!voiceEnabledRef.current || !fromPlayerId || fromPlayerId === playerId) {
        return;
      }
      if (locallyMutedRef.current.has(fromPlayerId)) {
        return;
      }
      const float32 = pcmToFloat32(audio);
      if (!float32 || float32.length === 0) return;

      try {
        const ctx = await ensureAudioContext();
        let gain = peerGainsRef.current.get(fromPlayerId);
        if (!gain) {
          gain = ctx.createGain();
          gain.gain.value = locallyMutedRef.current.has(fromPlayerId) ? 0 : 1;
          gain.connect(masterCompressorRef.current || ctx.destination);
          peerGainsRef.current.set(fromPlayerId, gain);
        }

        const rate = sampleRate || TARGET_SAMPLE_RATE;
        const audioBuffer = ctx.createBuffer(1, float32.length, rate);
        audioBuffer.getChannelData(0).set(float32);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gain);

        const now = ctx.currentTime;
        let startTime = nextPlayTimeRef.current.get(fromPlayerId) || 0;

        if (startTime === 0 || now - startTime > 0.25) {
          // Fresh utterance: give a 60ms jitter cushion for smooth playback
          startTime = now + 0.06;
        } else if (startTime < now) {
          // Minor network jitter: catch up smoothly without a big gap
          startTime = now + 0.008;
        } else if (startTime - now > 0.45) {
          // Cap max buffered latency drift
          startTime = now + 0.06;
        }

        source.start(startTime);
        nextPlayTimeRef.current.set(fromPlayerId, startTime + audioBuffer.duration);

        markSpeaking(fromPlayerId);
      } catch {
        // Ignore transient audio decode/playback errors
      }
    }

    socket.on('voice_peer_state', onPeerState);
    socket.on('voice_audio', onVoiceAudio);

    return () => {
      socket.off('voice_peer_state', onPeerState);
      socket.off('voice_audio', onVoiceAudio);
    };
  }, [connected, ensureAudioContext, markSpeaking, playerId, roomId, socketRef]);

  return {
    voiceEnabled,
    isMuted,
    voiceError,
    peerVoiceStates,
    locallyMutedIds,
    speakingIds,
    toggleVoice,
    toggleMuteSelf,
    toggleMutePeer,
  };
}
