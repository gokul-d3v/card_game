import { useEffect, useRef, useState } from 'react';
import PlayingCard, { getSuitMeta } from './PlayingCard.jsx';

function getAvatarInitials(name) {
  return (name || '?').trim().slice(0, 2).toUpperCase();
}

export default function GameTable({
  room,
  playerId,
  onPlayCard,
  onReturnToLobby,
  onLeaveRoom,
  voice,
  error,
}) {
  const [showRules, setShowRules] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [throwingCardId, setThrowingCardId] = useState(null);
  const [eventFeed, setEventFeed] = useState([]);
  const [revealRoundCards, setRevealRoundCards] = useState(null);
  const chatEndRef = useRef(null);
  const roundEndedRef = useRef(false);
  const roundClearTimerRef = useRef(null);

  const game = room.game;

  useEffect(() => {
    const ev = game?.lastEvent;
    const msg = ev?.message;
    if (!msg) return;

    const newItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: msg,
      type: ev.type || 'info',
    };

    if (ev.type === 'game_started') {
      if (roundClearTimerRef.current) {
        clearTimeout(roundClearTimerRef.current);
        roundClearTimerRef.current = null;
      }
      roundEndedRef.current = false;
      setRevealRoundCards(null);
      setEventFeed([newItem]);
      return;
    }

    if (ev.type === 'card_played') {
      setRevealRoundCards(null);
      if (roundClearTimerRef.current) {
        clearTimeout(roundClearTimerRef.current);
        roundClearTimerRef.current = null;
      }
      if (roundEndedRef.current) {
        roundEndedRef.current = false;
        setEventFeed([newItem]);
      } else {
        setEventFeed((prev) => {
          if (prev.length > 0 && prev[prev.length - 1].text === msg) return prev;
          return [...prev, newItem].slice(-10);
        });
      }
      return;
    }

    setEventFeed((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].text === msg) return prev;
      return [...prev, newItem].slice(-10);
    });

    // Briefly show the completed round or strike cards on the table (~2.2s),
    // then automatically clear both the revealed cards and the round's live feed.
    if (ev.type === 'strike' || ev.type === 'round_complete') {
      roundEndedRef.current = true;
      if (roundClearTimerRef.current) {
        clearTimeout(roundClearTimerRef.current);
      }

      if (ev.type === 'strike' && ev.struckCards?.length) {
        setRevealRoundCards({ type: 'strike', cards: ev.struckCards });
      } else if (ev.type === 'round_complete' && ev.roundCards?.length) {
        setRevealRoundCards({ type: 'round_complete', cards: ev.roundCards });
      }

      const delay = ev.type === 'strike' ? 2200 : 2000;
      roundClearTimerRef.current = setTimeout(() => {
        roundClearTimerRef.current = null;
        roundEndedRef.current = false;
        setRevealRoundCards(null);
        setEventFeed([]);
      }, delay);
    }
  }, [game?.lastEvent]);

  useEffect(() => {
    return () => {
      if (roundClearTimerRef.current) {
        clearTimeout(roundClearTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [eventFeed]);

  if (!game) return null;

  const isHost = room.hostId === playerId;
  const playersById = Object.fromEntries(room.players.map((p) => [p.id, p]));
  const me = playersById[playerId];
  const canonicalOrder = game.playerOrder || room.players.map((p) => p.id);
  const myOrderIdx = canonicalOrder.indexOf(playerId);
  const rotatedOpponentIds =
    myOrderIdx === -1
      ? canonicalOrder.filter((id) => id !== playerId)
      : [
          ...canonicalOrder.slice(myOrderIdx + 1),
          ...canonicalOrder.slice(0, myOrderIdx),
        ];
  const opponents = rotatedOpponentIds
    .map((id) => playersById[id])
    .filter(Boolean);
  const isMyTurn =
    game.phase === 'playing' && game.currentTurnPlayerId === playerId;
  const playableSet = new Set(game.playableCardIds || []);
  const activeSuitMeta = game.activeSuit ? getSuitMeta(game.activeSuit) : null;
  const currentTurnName =
    playersById[game.currentTurnPlayerId]?.name || '—';
  const kazhutaPlayer = game.kazhutaId ? playersById[game.kazhutaId] : null;

  const participants = game.roundParticipants || [];
  const currentIdx = participants.indexOf(game.currentTurnPlayerId);
  const nextTurnPlayerId =
    currentIdx !== -1 && currentIdx + 1 < participants.length
      ? participants[currentIdx + 1]
      : null;
  const nextTurnName = nextTurnPlayerId
    ? playersById[nextTurnPlayerId]?.name
    : null;

  const useRingLayout = opponents.length <= 3;
  const topOpponents = useRingLayout
    ? opponents.length === 3
      ? [opponents[1]]
      : opponents
    : opponents;
  const leftOpponent =
    useRingLayout && opponents.length === 3 ? opponents[0] : null;
  const rightOpponent =
    useRingLayout && opponents.length === 3 ? opponents[2] : null;

  function getThrowOrigin(pid) {
    if (pid === playerId) return 'self';
    if (leftOpponent && pid === leftOpponent.id) return 'left';
    if (rightOpponent && pid === rightOpponent.id) return 'right';
    return 'top';
  }

  function handleThrowCard(cardId) {
    if (throwingCardId) return;
    setThrowingCardId(cardId);
    setTimeout(() => {
      setThrowingCardId(null);
      onPlayCard(cardId);
    }, 180);
  }

  function handleLeaveClick() {
    if (game.phase === 'playing' && !confirmLeave) {
      setConfirmLeave(true);
      setTimeout(() => setConfirmLeave(false), 4000);
      return;
    }
    onLeaveRoom();
  }

  function renderOpponentCard(opp) {
    const cardCount = game.handCounts[opp.id] ?? 0;
    const isTurn = game.currentTurnPlayerId === opp.id;
    const isUpNext = !isTurn && opp.id === nextTurnPlayerId;
    const isFinished = game.finishedOrder.includes(opp.id);
    const isConnected = opp.connectionStatus === 'connected';
    const peerVoice = voice?.peerVoiceStates?.[opp.id];
    const isLocallyMuted = voice?.locallyMutedIds?.has(opp.id);
    const isSpeaking = voice?.speakingIds?.has(opp.id);
    const colorIdx = Math.max(0, canonicalOrder.indexOf(opp.id)) % 6;

    return (
      <div
        key={opp.id}
        className={[
          'opponent-seat minimal-seat',
          isTurn ? 'active-turn' : '',
          isFinished ? 'finished' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="opp-avatar-wrap">
          <span className={`avatar-circle avatar-${colorIdx}`}>
            {getAvatarInitials(opp.name)}
          </span>
          <span
            className={`status-dot-ring ${isConnected ? 'online' : 'offline'}`}
          />
        </div>

        <div className="minimal-seat-info">
          <div className="seat-name">
            <span>{opp.name}</span>
            {opp.isHost && <span className="badge badge-host">Host</span>}
          </div>
          <div className="minimal-seat-sub">
            {isFinished ? (
              <span className="minimal-tag safe">Safe</span>
            ) : isTurn ? (
              <span className="minimal-tag turn">Playing</span>
            ) : isUpNext ? (
              <span className="minimal-tag next">Next</span>
            ) : (
              <span className="minimal-tag">{isConnected ? 'Ready' : 'Offline'}</span>
            )}
            <span className="minimal-cards-count">
              {cardCount} {cardCount === 1 ? 'card' : 'cards'}
            </span>
          </div>
        </div>

        {peerVoice?.voiceEnabled && voice && (
          <button
            type="button"
            className="btn-icon-mute"
            onClick={() => voice.toggleMutePeer(opp.id)}
            title={
              isLocallyMuted
                ? `Unmute ${opp.name}`
                : `Mute ${opp.name} for yourself`
            }
          >
            {isLocallyMuted ? '🔇' : peerVoice.isMuted ? '🎙️✕' : isSpeaking ? '🗣️' : '🔊'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="game-layout">
      <header className="game-topbar">
        <div className="topbar-left">
          <div className="brand-mark" aria-hidden="true">
            ♠
          </div>
          <span className="topbar-title">Kazhutha Kali</span>
          <span className="room-pill" title={`Room ${room.id} • Round ${game.roundNumber}`}>
            <span className="dot-live" /> #{room.id} • R{game.roundNumber}
          </span>
        </div>

        <div className="topbar-right">
          {voice && (
            <div className="voice-nav-group">
              <button
                type="button"
                className={`btn btn-sm ${
                  voice.voiceEnabled ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={voice.toggleVoice}
                title={voice.voiceError || 'Toggle Voice Chat'}
              >
                {voice.voiceEnabled ? '🎙️ On' : '🎙️ Voice'}
              </button>
              {voice.voiceEnabled && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={voice.toggleMuteSelf}
                  title={voice.isMuted ? 'Unmute Mic' : 'Mute Mic'}
                >
                  {voice.isMuted ? '🔇' : '🎤'}
                </button>
              )}
            </div>
          )}

          <div className="nav-menu-wrap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setShowMenu((v) => !v);
                setConfirmLeave(false);
              }}
              aria-expanded={showMenu}
              aria-label="Game menu"
            >
              ☰ Menu
            </button>

            {showMenu && (
              <div className="nav-dropdown" role="menu">
                <div className="nav-dropdown-stats">
                  <span>Players: {room.connectedCount}/{room.maxPlayers}</span>
                  <span>Discarded: {game.discardCount}</span>
                </div>
                <button
                  type="button"
                  className="nav-dropdown-item"
                  onClick={() => {
                    setShowMenu(false);
                    setShowRules(true);
                  }}
                >
                  Rules
                </button>
                {confirmLeave ? (
                  <div className="nav-dropdown-confirm">
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={() => {
                        setShowMenu(false);
                        onLeaveRoom();
                      }}
                    >
                      Confirm Leave
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirmLeave(false)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="nav-dropdown-item danger"
                    onClick={handleLeaveClick}
                  >
                    Leave Room
                  </button>
                )}
              </div>
            )}
          </div>

          <span
            className={`avatar-circle sm avatar-${Math.max(0, myOrderIdx) % 6}`}
            title={me?.name || 'You'}
          >
            {getAvatarInitials(me?.name)}
          </span>
        </div>
      </header>

      {voice?.voiceError && (
        <div className="voice-error-banner">{voice.voiceError}</div>
      )}

      <div className="table-workspace">
        <div className="table-stage">
          <div className="opponents-top-row">
            {topOpponents.map((opp) => renderOpponentCard(opp))}
          </div>

          <div className="table-middle-grid">
            {leftOpponent && (
              <div className="side-seat left">
                {renderOpponentCard(leftOpponent)}
              </div>
            )}

            <main className="felt-table clean-felt">
              <div className="center-pile">
                {game.currentRoundCards.length > 0 ? (
                  game.currentRoundCards.map((entry) => (
                    <PlayingCard
                      key={entry.card.id}
                      card={entry.card}
                      compact
                      throwFrom={getThrowOrigin(entry.playerId)}
                      playedBy={
                        entry.playerId === playerId
                          ? 'You'
                          : playersById[entry.playerId]?.name || 'Player'
                      }
                    />
                  ))
                ) : revealRoundCards ? (
                  revealRoundCards.cards.map((entry) => (
                    <PlayingCard
                      key={entry.card.id}
                      card={entry.card}
                      compact
                      isStrikeCard={Boolean(entry.isStrikeCard)}
                      playedBy={
                        entry.playerId === playerId
                          ? 'You'
                          : playersById[entry.playerId]?.name || 'Player'
                      }
                    />
                  ))
                ) : null}

                {isMyTurn && game.phase === 'playing' && (
                  <div className="card-wrapper compact">
                    <div className="play-slot-placeholder">
                      <span className="play-slot-plus">+</span>
                      <span>
                        Play {activeSuitMeta ? activeSuitMeta.symbol : 'Card'}
                      </span>
                    </div>
                    <span className="played-by-tag you">You</span>
                  </div>
                )}
              </div>

              {error && <div className="error-banner">{error}</div>}
            </main>

            {rightOpponent && (
              <div className="side-seat right">
                {renderOpponentCard(rightOpponent)}
              </div>
            )}
          </div>
        </div>

        {/* Live Floating Chat Feed (no box background) */}
        <aside className="activity-chat-box live-feed" aria-label="Live game feed">
          <div className="chat-box-header">
            <span className="chat-dot" />
            <span>Live Feed</span>
          </div>
          <div className="chat-box-messages">
            {eventFeed.length === 0 ? (
              <div className="chat-msg muted">Waiting for first play...</div>
            ) : (
              eventFeed.map((item) => (
                <div
                  key={item.id}
                  className={`chat-msg ${item.type === 'strike' ? 'strike' : ''}`}
                >
                  {item.text}
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>
        </aside>
      </div>

      {game.phase === 'finished' ? (
        <section className="panel gameover-panel">
          <h2>Game Over!</h2>
          {kazhutaPlayer ? (
            <p className="kazhuta-result">
              <strong>{kazhutaPlayer.name}</strong> is the{' '}
              <span className="kazhuta-word">Kazhuta</span>!
            </p>
          ) : (
            <p className="kazhuta-result">Everyone shed their cards!</p>
          )}

          <div className="finish-order">
            <h3>Safe Players (in order)</h3>
            <ol>
              {game.finishedOrder.map((pid) => (
                <li key={pid}>{playersById[pid]?.name || 'Player'}</li>
              ))}
            </ol>
          </div>

          <div className="lobby-actions">
            <button
              type="button"
              className="btn btn-danger-outline"
              onClick={onLeaveRoom}
            >
              Leave Room
            </button>
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onReturnToLobby}
              >
                Return to Lobby
              </button>
            ) : (
              <span className="muted-text">
                Waiting for host to return to lobby...
              </span>
            )}
          </div>
        </section>
      ) : (
        <section className="my-hand-section">
          <div className={`my-hand-pill ${isMyTurn ? 'my-turn-blink' : ''}`}>
            <span className={`dot-live ${isMyTurn ? 'active' : ''}`} />
            <strong>You</strong>
            <span className="pill-divider">|</span>
            <span className="hand-count-blue">
              {game.myHand.length}{' '}
              {game.myHand.length === 1 ? 'card' : 'cards'} remaining
            </span>
          </div>

          <div className="hand-cards arch-hand">
            {game.myHand.length === 0 ? (
              <p className="safe-hand-msg">
                You shed all your cards — you are safe!
              </p>
            ) : (
              game.myHand.map((card, idx) => {
                const total = game.myHand.length;
                const t = total > 1 ? (idx / (total - 1)) * 2 - 1 : 0;
                const archY = Math.round(t * t * 14);
                const archRot = (t * 5).toFixed(2);
                const canPlay = playableSet.has(card.id);
                const hintTitle = canPlay
                  ? `Throw ${card.rank} of ${card.suit}`
                  : !isMyTurn
                    ? 'Wait for your turn'
                    : game.isFirstTurnOfGame
                      ? 'Start Round 1 with Ace of Spades'
                      : `Must follow ${game.activeSuit}`;
                return (
                  <div
                    key={card.id}
                    className="arch-card-slot"
                    style={{
                      '--arch-y': `${archY}px`,
                      '--arch-rot': `${archRot}deg`,
                    }}
                  >
                    <PlayingCard
                      card={card}
                      playable={canPlay}
                      disabled={!canPlay}
                      throwingOut={throwingCardId === card.id}
                      hintTitle={hintTitle}
                      onClick={handleThrowCard}
                    />
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {showRules && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
          onClick={() => setShowRules(false)}
        >
          <div
            className="panel modal-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="rules-modal-title">Kazhutha Kali Rules</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowRules(false)}
              >
                Close
              </button>
            </div>
            <ul className="rules-list">
              <li>
                <strong>Goal:</strong> Shed all your cards. The last player left
                holding cards is the <strong>Kazhuta</strong>.
              </li>
              <li>
                <strong>Round 1:</strong> Whoever holds the{' '}
                <strong>Ace of Spades ♠</strong> starts the game.
              </li>
              <li>
                <strong>Follow Suit:</strong> You must play a card of the active
                suit if you have one. Highest card wins the round and leads
                next (cards are discarded).
              </li>
              <li>
                <strong>Strike Rule:</strong> If you have no cards in the active
                suit, play any other suit to <strong>Strike</strong>. The player
                with the highest active-suit card collects all played cards and
                leads the next round.
              </li>
              <li>
                <strong>Card Rank:</strong> 2 (lowest) up to Ace (highest).
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
