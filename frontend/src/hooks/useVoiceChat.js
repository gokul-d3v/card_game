import { useCallback, useEffect, useRef, useState } from 'react';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export function useVoiceChat({ socketRef, room, playerId }) {
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [peerVoiceStates, setPeerVoiceStates] = useState({});
  const [locallyMutedIds, setLocallyMutedIds] = useState(() => new Set());

  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // remotePlayerId -> RTCPeerConnection
  const pendingIceRef = useRef(new Map()); // remotePlayerId -> RTCIceCandidateInit[]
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
    pendingIceRef.current.delete(remoteId);
    const audio = audioElsRef.current.get(remoteId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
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
    voiceEnabledRef.current = false;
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

  const flushPendingIce = useCallback(async (remoteId, pc) => {
    const queue = pendingIceRef.current.get(remoteId);
    if (!queue || queue.length === 0) return;
    pendingIceRef.current.delete(remoteId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidates
      }
    }
  }, []);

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
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.playsInline = true;
          audio.style.display = 'none';
          document.body.appendChild(audio);
          audioElsRef.current.set(remoteId, audio);
        }
        audio.srcObject = event.streams[0];
        audio.muted = locallyMutedRef.current.has(remoteId);
        audio.onloadedmetadata = () => {
          audio.play().catch(() => {});
        };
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
      if (peersRef.current.has(remoteId)) return;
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

    // If we are in voice, initiate connections to peers with larger IDs
    if (voiceEnabledRef.current) {
      for (const p of room.players) {
        if (
          p.id !== playerId &&
          p.voiceEnabled &&
          p.connectionStatus === 'connected' &&
          playerId < p.id &&
          !peersRef.current.has(p.id)
        ) {
          callPeer(p.id);
        } else if (p.id !== playerId && !p.voiceEnabled && peersRef.current.has(p.id)) {
          cleanupPeer(p.id);
        }
      }
    }
  }, [callPeer, cleanupPeer, playerId, room]);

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

      // Deterministic initiator: only call peers where playerId < remoteId
      const players = room?.players || [];
      for (const p of players) {
        if (
          p.id !== playerId &&
          (p.voiceEnabled || peerVoiceStates[p.id]?.voiceEnabled) &&
          playerId < p.id
        ) {
          callPeer(p.id);
        }
      }
    } catch {
      setVoiceError('Microphone permission denied or unavailable.');
    }
  }, [callPeer, peerVoiceStates, playerId, room?.players, roomId, socketRef]);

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
        await flushPendingIce(fromPlayerId, pc);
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
        await flushPendingIce(fromPlayerId, pc);
      } catch {
        // Ignore
      }
    }

    async function onIce({ fromPlayerId, candidate }) {
      if (!candidate) return;
      const pc = peersRef.current.get(fromPlayerId);
      if (!pc || !pc.remoteDescription) {
        const queue = pendingIceRef.current.get(fromPlayerId) || [];
        queue.push(candidate);
        pendingIceRef.current.set(fromPlayerId, queue);
        return;
      }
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
  }, [
    callPeer,
    cleanupPeer,
    createPeerConnection,
    flushPendingIce,
    playerId,
    roomId,
    socketRef,
  ]);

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
