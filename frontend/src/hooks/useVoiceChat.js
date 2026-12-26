import { useCallback, useEffect, useRef, useState } from 'react';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export function useVoiceChat({ socketRef, room, playerId }) {
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [peerVoiceStates, setPeerVoiceStates] = useState({});
  const [locallyMutedIds, setLocallyMutedIds] = useState(() => new Set());

  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // remotePlayerId -> RTCPeerConnection
  const audioElsRef = useRef(new Map()); // remotePlayerId -> HTMLAudioElement
  const locallyMutedRef = useRef(locallyMutedIds);
  const voiceEnabledRef = useRef(voiceEnabled);

  locallyMutedRef.current = locallyMutedIds;
  voiceEnabledRef.current = voiceEnabled;

  const roomId = room?.id || null;

  const cleanupPeer = useCallback((remoteId) => {
    const pc = peersRef.current.get(remoteId);
    if (pc) {
      pc.close();
      peersRef.current.delete(remoteId);
    }
    const audio = audioElsRef.current.get(remoteId);
    if (audio) {
      audio.srcObject = null;
      audioElsRef.current.delete(remoteId);
    }
  }, []);

  const cleanupAllPeers = useCallback(() => {
    for (const remoteId of Array.from(peersRef.current.keys())) {
      cleanupPeer(remoteId);
    }
  }, [cleanupPeer]);

  const disableVoice = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    cleanupAllPeers();
    setVoiceEnabled(false);
    setIsMuted(false);
    if (socketRef.current && roomId) {
      socketRef.current.emit('voice_state', {
        roomId,
        playerId,
        voiceEnabled: false,
        isMuted: false,
      });
    }
  }, [cleanupAllPeers, playerId, roomId, socketRef]);

  const createPeerConnection = useCallback(
    (remoteId) => {
      cleanupPeer(remoteId);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current && roomId) {
          socketRef.current.emit('voice_ice_candidate', {
            roomId,
            fromPlayerId: playerId,
            toPlayerId: remoteId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        let audio = audioElsRef.current.get(remoteId);
        if (!audio) {
          audio = new Audio();
          audio.autoplay = true;
          audioElsRef.current.set(remoteId, audio);
        }
        audio.srcObject = event.streams[0];
        audio.muted = locallyMutedRef.current.has(remoteId);
        audio.play().catch(() => {});
      };

      peersRef.current.set(remoteId, pc);
      return pc;
    },
    [cleanupPeer, playerId, roomId, socketRef]
  );

  const callPeer = useCallback(
    async (remoteId) => {
      if (!voiceEnabledRef.current || !socketRef.current || !roomId) return;
      try {
        const pc = createPeerConnection(remoteId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current.emit('voice_offer', {
          roomId,
          fromPlayerId: playerId,
          toPlayerId: remoteId,
          offer,
        });
      } catch {
        // Ignore transient signaling errors
      }
    },
    [createPeerConnection, playerId, roomId, socketRef]
  );

  const enableVoice = useCallback(async () => {
    setVoiceError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Voice chat requires HTTPS or localhost with mic support.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      voiceEnabledRef.current = true;
      setVoiceEnabled(true);
      setIsMuted(false);

      if (socketRef.current && roomId) {
        socketRef.current.emit('voice_state', {
          roomId,
          playerId,
          voiceEnabled: true,
          isMuted: false,
        });
      }

      // Connect to peers already in voice
      for (const [remoteId, state] of Object.entries(peerVoiceStates)) {
        if (state?.voiceEnabled && remoteId !== playerId) {
          callPeer(remoteId);
        }
      }
    } catch {
      setVoiceError('Microphone permission denied or unavailable.');
    }
  }, [callPeer, peerVoiceStates, playerId, roomId, socketRef]);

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
    setIsMuted(nextMuted);
    if (socketRef.current && roomId) {
      socketRef.current.emit('voice_state', {
        roomId,
        playerId,
        voiceEnabled: true,
        isMuted: nextMuted,
      });
    }
  }, [isMuted, playerId, roomId, socketRef]);

  const toggleMutePeer = useCallback((remoteId) => {
    setLocallyMutedIds((prev) => {
      const next = new Set(prev);
      if (next.has(remoteId)) {
        next.delete(remoteId);
      } else {
        next.add(remoteId);
      }
      const audio = audioElsRef.current.get(remoteId);
      if (audio) {
        audio.muted = next.has(remoteId);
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

  // Listen to signaling events
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    function onPeerState({ playerId: remoteId, voiceEnabled: enabled, isMuted: muted }) {
      setPeerVoiceStates((prev) => ({
        ...prev,
        [remoteId]: { voiceEnabled: enabled, isMuted: muted },
      }));
      if (!enabled) {
        cleanupPeer(remoteId);
      } else if (voiceEnabledRef.current && !peersRef.current.has(remoteId)) {
        // Deterministic initiator avoids glare
        if (playerId < remoteId) {
          callPeer(remoteId);
        }
      }
    }

    async function onOffer({ fromPlayerId, offer }) {
      if (!voiceEnabledRef.current || !roomId) return;
      try {
        const pc = createPeerConnection(fromPlayerId);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('voice_answer', {
          roomId,
          fromPlayerId: playerId,
          toPlayerId: fromPlayerId,
          answer,
        });
      } catch {
        // Ignore transient signaling errors
      }
    }

    async function onAnswer({ fromPlayerId, answer }) {
      const pc = peersRef.current.get(fromPlayerId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      } catch {
        // Ignore
      }
    }

    async function onIce({ fromPlayerId, candidate }) {
      const pc = peersRef.current.get(fromPlayerId);
      if (!pc || !candidate) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore
      }
    }

    socket.on('voice_peer_state', onPeerState);
    socket.on('voice_offer', onOffer);
    socket.on('voice_answer', onAnswer);
    socket.on('voice_ice_candidate', onIce);

    return () => {
      socket.off('voice_peer_state', onPeerState);
      socket.off('voice_offer', onOffer);
      socket.off('voice_answer', onAnswer);
      socket.off('voice_ice_candidate', onIce);
    };
  }, [callPeer, cleanupPeer, createPeerConnection, playerId, roomId, socketRef]);

  return {
    voiceEnabled,
    isMuted,
    voiceError,
    peerVoiceStates,
    locallyMutedIds,
    toggleVoice,
    toggleMuteSelf,
    toggleMutePeer,
  };
}
