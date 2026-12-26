import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import Lobby from './components/Lobby.jsx';
import GameTable from './components/GameTable.jsx';
import { useVoiceChat } from './hooks/useVoiceChat.js';

function getOrCreatePlayerId() {
  const existing = sessionStorage.getItem('kazhuta_player_id');
  if (existing) return existing;
  const created =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `p_${Math.random().toString(36).slice(2, 11)}`;
  sessionStorage.setItem('kazhuta_player_id', created);
  return created;
}

const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL ||
  (import.meta.env.DEV ? undefined : 'https://card-game-q3ik.onrender.com');

export default function App() {
  const [playerId] = useState(getOrCreatePlayerId);
  const [playerName, setPlayerName] = useState(
    () => sessionStorage.getItem('kazhuta_player_name') || ''
  );
  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room') || '';
    return code.trim().toUpperCase().slice(0, 6);
  });
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'create' | 'join' | null

  const socketRef = useRef(null);
  const nameInputRef = useRef(null);
  const voice = useVoiceChat({ socketRef, connected, room, playerId });

  useEffect(() => {
    const socket = io(BACKEND_URL);
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const savedRoomId = sessionStorage.getItem('kazhuta_room_id');
      if (savedRoomId) {
        socket.emit(
          'reconnect_room',
          { roomId: savedRoomId, playerId },
          (res) => {
            if (res?.ok) {
              setRoom(res.room);
              setError('');
            } else {
              sessionStorage.removeItem('kazhuta_room_id');
              setRoom(null);
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room_state', (updatedRoom) => {
      setRoom(updatedRoom);
      if (updatedRoom?.id) {
        sessionStorage.setItem('kazhuta_room_id', updatedRoom.id);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [playerId]);

  function saveName(name) {
    setPlayerName(name);
    sessionStorage.setItem('kazhuta_player_name', name);
  }

  function handleCreateRoom(e) {
    e.preventDefault();
    setError('');
    if (!playerName.trim()) {
      setError('Please enter your display name first.');
      nameInputRef.current?.focus();
      return;
    }
    setPendingAction('create');
    socketRef.current.emit(
      'create_room',
      { playerId, playerName: playerName.trim() },
      (res) => {
        setPendingAction(null);
        if (!res?.ok) {
          setError(res?.error || 'Could not create room.');
          return;
        }
        sessionStorage.setItem('kazhuta_room_id', res.room.id);
        setRoom(res.room);
      }
    );
  }

  function handleJoinRoom(e) {
    e.preventDefault();
    setError('');
    if (!playerName.trim()) {
      setError('Please enter your display name first.');
      nameInputRef.current?.focus();
      return;
    }
    const cleanCode = joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
      setError('Enter a valid 6-character alphanumeric room ID.');
      return;
    }
    setPendingAction('join');
    socketRef.current.emit(
      'join_room',
      { roomId: cleanCode, playerId, playerName: playerName.trim() },
      (res) => {
        setPendingAction(null);
        if (!res?.ok) {
          setError(res?.error || 'Could not join room.');
          return;
        }
        sessionStorage.setItem('kazhuta_room_id', res.room.id);
        setRoom(res.room);
      }
    );
  }

  function handleLeaveRoom() {
    if (!room) return;
    socketRef.current.emit(
      'leave_room',
      { roomId: room.id, playerId },
      () => {
        sessionStorage.removeItem('kazhuta_room_id');
        setRoom(null);
        setError('');
      }
    );
  }

  function handleStartGame() {
    if (!room) return;
    setError('');
    socketRef.current.emit(
      'start_game',
      { roomId: room.id, playerId },
      (res) => {
        if (!res?.ok) {
          setError(res?.error || 'Could not start game.');
        }
      }
    );
  }

  function handlePlayCard(cardId) {
    if (!room) return;
    setError('');
    socketRef.current.emit(
      'play_card',
      { roomId: room.id, playerId, cardId },
      (res) => {
        if (!res?.ok) {
          setError(res?.error || 'Invalid move.');
        }
      }
    );
  }

  function handleReturnToLobby() {
    if (!room) return;
    setError('');
    socketRef.current.emit(
      'return_to_lobby',
      { roomId: room.id, playerId },
      (res) => {
        if (!res?.ok) {
          setError(res?.error || 'Could not return to lobby.');
        }
      }
    );
  }

  return (
    <div className="app-shell">
      {!room ? (
        <div className="home-container">
          <div className="brand-header">
            <div className="brand-eyebrow">
              <span className="gemini-sparkle">✦</span> Multiplayer Card Table
            </div>
            <h1>Kazhutha Kali</h1>
            <p className="subtitle">
              3–8 player classic · Shed your cards, don&apos;t be the Kazhuta!
            </p>
            <div className="brand-meta-row">
              <span
                className={`server-pill ${connected ? 'online' : 'offline'}`}
              >
                {connected ? '● Server Connected' : '○ Connecting...'}
              </span>
              <span className="suits-pill" aria-hidden="true">
                <span className="suit-blue">♠</span>{' '}
                <span className="suit-red">♥</span>{' '}
                <span className="suit-violet">♣</span>{' '}
                <span className="suit-red">♦</span>
              </span>
            </div>
          </div>

          <div className="panel home-panel gemini-home-panel">
            <div className="field-group">
              <label htmlFor="player-name">Player Name</label>
              <input
                ref={nameInputRef}
                id="player-name"
                type="text"
                maxLength={24}
                placeholder="Enter your display name"
                value={playerName}
                onChange={(e) => saveName(e.target.value)}
              />
            </div>

            {error && <div className="error-banner">{error}</div>}

            <div className="home-actions-grid">
              <form onSubmit={handleCreateRoom} className="action-card host-card">
                <div className="action-card-top">
                  <span className="gemini-chip">✦ Host Room</span>
                </div>
                <h3>Host a Game</h3>
                <p>Generate a 6-character room code and invite friends.</p>
                <button
                  type="submit"
                  className="btn btn-primary btn-full"
                  disabled={!connected || pendingAction !== null}
                >
                  {pendingAction === 'create' ? 'Creating...' : 'Create Room'}
                </button>
              </form>

              <form onSubmit={handleJoinRoom} className="action-card join-card">
                <div className="action-card-top">
                  <span className="gemini-chip join">Join via Code</span>
                </div>
                <h3>Join a Game</h3>
                <p>Enter the 6-character room ID shared by the host.</p>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="e.g. A7K9Q2"
                  className="code-input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                />
                <button
                  type="submit"
                  className="btn btn-secondary btn-full"
                  disabled={!connected || pendingAction !== null}
                >
                  {pendingAction === 'join' ? 'Joining...' : 'Join Room'}
                </button>
              </form>
            </div>
          </div>

          <div className="home-rules-strip">
            <span className="rule-chip">3–8 Players</span>
            <span className="rule-chip">♠ Ace of Spades Starts</span>
            <span className="rule-chip">Follow Suit or Strike</span>
          </div>
        </div>
      ) : room.status === 'waiting' ? (
        <div className="home-container">
          <Lobby
            room={room}
            playerId={playerId}
            onStartGame={handleStartGame}
            onLeaveRoom={handleLeaveRoom}
            voice={voice}
            error={error}
          />
        </div>
      ) : (
        <GameTable
          room={room}
          playerId={playerId}
          onPlayCard={handlePlayCard}
          onReturnToLobby={handleReturnToLobby}
          onLeaveRoom={handleLeaveRoom}
          voice={voice}
          error={error}
        />
      )}
    </div>
  );
}
