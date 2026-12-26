import { useState } from 'react';

function getAvatarInitials(name) {
  return (name || '?').trim().slice(0, 2).toUpperCase();
}

export default function Lobby({
  room,
  playerId,
  onStartGame,
  onLeaveRoom,
  voice,
  error,
}) {
  const [copiedType, setCopiedType] = useState(null); // 'code' | 'link' | null

  const isHost = room.hostId === playerId;
  const hostPlayer = room.players.find((p) => p.isHost);
  const canStart = isHost && room.connectedCount >= room.minPlayers;
  const capacityPct = Math.min(
    100,
    Math.round((room.connectedCount / room.maxPlayers) * 100)
  );

  async function copyText(text, type) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setCopiedType(null);
    }
  }

  function handleCopyRoomId() {
    copyText(room.id, 'code');
  }

  function handleCopyInviteLink() {
    const url = `${window.location.origin}/?room=${room.id}`;
    copyText(url, 'link');
  }

  return (
    <div className="panel lobby-panel gemini-host-card">
      <div className="lobby-header">
        <div className="room-code-box">
          <span className="eyebrow">✦ Hosting Room</span>
          <div className="room-code-row">
            <h2 className="room-code" data-testid="room-id">
              {room.id}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopyRoomId}
            >
              {copiedType === 'code' ? 'Copied!' : 'Copy Code'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopyInviteLink}
            >
              {copiedType === 'link' ? 'Link Copied!' : 'Copy Link'}
            </button>
          </div>
        </div>
        <div className="player-count-pill">
          {room.connectedCount}/{room.maxPlayers} Connected
        </div>
      </div>

      {voice && (
        <div className="voice-toolbar">
          <div className="voice-toolbar-left">
            <span className={`voice-badge ${voice.voiceEnabled ? 'on' : ''}`}>
              {voice.voiceEnabled ? '🎙️ Voice On' : '🎙️ Voice Off'}
            </span>
            {voice.voiceError && (
              <span className="voice-error-text">{voice.voiceError}</span>
            )}
          </div>
          <div className="voice-toolbar-actions">
            <button
              type="button"
              className={`btn btn-sm ${
                voice.voiceEnabled ? 'btn-danger-outline' : 'btn-secondary'
              }`}
              onClick={voice.toggleVoice}
            >
              {voice.voiceEnabled ? 'Leave Voice' : 'Join Voice'}
            </button>
            {voice.voiceEnabled && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={voice.toggleMuteSelf}
              >
                {voice.isMuted ? '🔇 Unmute Mic' : '🎙️ Mute Mic'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="capacity-bar-wrap" aria-label="Room capacity">
        <div className="capacity-bar-track">
          <div
            className="capacity-bar-fill"
            style={{ width: `${capacityPct}%` }}
          />
          <div
            className="capacity-min-marker"
            style={{ left: `${(room.minPlayers / room.maxPlayers) * 100}%` }}
            title={`Minimum ${room.minPlayers} players required`}
          />
        </div>
        <span className="capacity-hint">Min {room.minPlayers} to start</span>
      </div>

      <div className="host-summary">
        Host: <strong>{hostPlayer ? hostPlayer.name : '—'}</strong>{' '}
        <span className="badge badge-host">Host</span>
      </div>

      <ul className="player-list">
        {room.players.map((p, idx) => {
          const isMe = p.id === playerId;
          const isConnected = p.connectionStatus === 'connected';
          const peerVoice = isMe
            ? { voiceEnabled: voice?.voiceEnabled, isMuted: voice?.isMuted }
            : voice?.peerVoiceStates?.[p.id];
          const isLocallyMuted = voice?.locallyMutedIds?.has(p.id);
          const isSpeaking = voice?.speakingIds?.has(p.id);

          return (
            <li key={p.id} className="player-item">
              <div className="player-identity">
                <span className={`avatar-circle avatar-${idx % 6}`}>
                  {getAvatarInitials(p.name)}
                </span>
                <span
                  className={`status-dot ${isConnected ? 'online' : 'offline'}`}
                  title={isConnected ? 'Connected' : 'Disconnected'}
                />
                <span className="player-name">
                  {p.name} {isMe && <span className="you-tag">(You)</span>}
                </span>
                {p.isHost && <span className="badge badge-host">Host</span>}
              </div>

              <div className="player-item-right">
                {peerVoice?.voiceEnabled && (
                  <span className="voice-mini-pill">
                    {peerVoice.isMuted ? '🔇 Muted' : isSpeaking ? '🗣️ Speaking' : '🎙️ Live'}
                  </span>
                )}
                {!isMe && peerVoice?.voiceEnabled && voice && (
                  <button
                    type="button"
                    className="btn-icon-mute"
                    onClick={() => voice.toggleMutePeer(p.id)}
                    title={
                      isLocallyMuted
                        ? `Unmute ${p.name}`
                        : `Mute ${p.name} for yourself`
                    }
                  >
                    {isLocallyMuted ? '🔇' : '🔊'}
                  </button>
                )}
                <span
                  className={`connection-label ${isConnected ? 'online' : 'offline'}`}
                >
                  {isConnected ? 'Connected' : 'Reconnecting...'}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {error && <div className="error-banner">{error}</div>}

      <div className="lobby-status-box">
        {isHost ? (
          room.connectedCount < room.minPlayers ? (
            <p className="muted-text">
              Waiting for at least {room.minPlayers} players to join (
              {room.minPlayers - room.connectedCount} more needed).
            </p>
          ) : (
            <p className="ready-text">
              Ready to play! You control when the game starts.
            </p>
          )
        ) : (
          <p className="muted-text">
            Waiting for host ({hostPlayer?.name}) to start the game...
          </p>
        )}
      </div>

      <div className="lobby-actions">
        <button
          type="button"
          className="btn btn-danger-outline"
          onClick={onLeaveRoom}
        >
          Leave Room
        </button>

        {isHost && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canStart}
            onClick={onStartGame}
          >
            Start Game ({room.connectedCount}/{room.minPlayers}+)
          </button>
        )}
      </div>
    </div>
  );
}
