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
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [throwingCardId, setThrowingCardId] = useState(null);
  const [eventFeed, setEventFeed] = useState([]);
  const [showStrikeFlash, setShowStrikeFlash] = useState(false);
  const chatEndRef = useRef(null);

  const game = room.game;

  useEffect(() => {
    const msg = game?.lastEvent?.message;
    if (!msg) return;
    setEventFeed((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].text === msg) return prev;
      const next = [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: msg,
          type: game.lastEvent.type || 'info',
        },
      ];
      return next.slice(-10);
    });
  }, [game?.lastEvent]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [eventFeed]);

  // Briefly flash the strike card on the table, then clear so cards go to the collector
  useEffect(() => {
    if (game?.lastEvent?.type === 'strike' && game?.lastEvent?.strikeCard) {
      setShowStrikeFlash(true);
      const timer = setTimeout(() => setShowStrikeFlash(false), 1800);
      return () => clearTimeout(timer);
    }
    setShowStrikeFlash(false);
  }, [game?.lastEvent]);

  if (!game) return null;

  const isHost = room.hostId === playerId;
  const playersById = Object.fromEntries(room.players.map((p) => [p.id, p]));
  const me = playersById[playerId];
  const opponents = room.players.filter((p) => p.id !== playerId);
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

  function renderOpponentCard(opp, idx) {
    const cardCount = game.handCounts[opp.id] ?? 0;
    const isTurn = game.currentTurnPlayerId === opp.id;
    const isUpNext = !isTurn && opp.id === nextTurnPlayerId;
    const isFinished = game.finishedOrder.includes(opp.id);
    const isConnected = opp.connectionStatus === 'connected';
    const peerVoice = voice?.peerVoiceStates?.[opp.id];
    const isLocallyMuted = voice?.locallyMutedIds?.has(opp.id);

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
          <span className={`avatar-circle avatar-${idx % 6}`}>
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
            {isLocallyMuted ? '🔇' : peerVoice.isMuted ? '🎙️✕' : '🔊'}
          </button>
        )}
      </div>
    );
  }

  const showStrikeSpotlight =
    showStrikeFlash &&
    game.lastEvent?.type === 'strike' &&
    game.lastEvent?.strikeCard &&
    game.currentRoundCards.length === 0;

  return (
    <div className="game-layout">
      <header className="game-topbar">
        <div className="topbar-left">
          <div className="brand-mark" aria-hidden="true">
            ♠
          </div>
          <span className="topbar-title">Kazhutha Kali</span>
          <span className="room-pill">
            <span className="dot-live" /> Room #{room.id} • Round {game.roundNumber}
          </span>
        </div>

        <nav className="topbar-nav" aria-label="Game views">
          <span className="nav-tab active">Table</span>
          <span className="nav-tab muted">
            Players ({room.connectedCount}/{room.maxPlayers})
          </span>
          <span className="nav-tab muted">Discarded ({game.discardCount})</span>
        </nav>

        <div className="topbar-right">
          {voice && (
            <>
              <button
                type="button"
                className={`btn btn-sm ${
                  voice.voiceEnabled ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={voice.toggleVoice}
                title={voice.voiceError || 'Toggle Voice Chat'}
              >
                {voice.voiceEnabled ? '🎙️ Voice On' : '🎙️ Join Voice'}
              </button>
              {voice.voiceEnabled && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={voice.toggleMuteSelf}
                >
                  {voice.isMuted ? '🔇 Unmute' : 'Mute Mic'}
                </button>
              )}
            </>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowRules(true)}
          >
            Rules
          </button>
          {confirmLeave ? (
            <div className="confirm-leave-group">
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                onClick={onLeaveRoom}
              >
                Confirm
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
              className="btn btn-danger-outline btn-sm"
              onClick={handleLeaveClick}
            >
              Leave
            </button>
          )}
          <span className="avatar-circle sm avatar-0" title={me?.name || 'You'}>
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
            {topOpponents.map((opp, idx) => renderOpponentCard(opp, idx))}
          </div>

          {/* Sleek Suit & Turn HUD positioned cleanly outside the felt table */}
          <div className="table-hud-bar">
            {activeSuitMeta ? (
              <div className={`hud-suit-pill ${activeSuitMeta.color}`}>
                <span className="hud-suit-sym">{activeSuitMeta.symbol}</span>
                <span>Suit: {activeSuitMeta.label}</span>
              </div>
            ) : (
              <div className="hud-suit-pill neutral">
                {game.isFirstTurnOfGame
                  ? '♠ Ace of Spades Starts'
                  : 'Leader chooses suit'}
              </div>
            )}

            {game.phase === 'playing' && (
              <div className="hud-turn-group">
                <div className={`hud-turn-pill ${isMyTurn ? 'my-turn' : ''}`}>
                  <span className="hud-turn-dot" />
                  <span>
                    {isMyTurn ? 'Your Turn' : `${currentTurnName}'s Turn`}
                  </span>
                </div>
                {nextTurnName && (
                  <div className="hud-next-pill">
                    Next → {nextTurnPlayerId === playerId ? 'You' : nextTurnName}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="table-middle-grid">
            {leftOpponent && (
              <div className="side-seat left">
                {renderOpponentCard(leftOpponent, 4)}
              </div>
            )}

            <main className="felt-table clean-felt">
              {showStrikeSpotlight ? (
                <div className="strike-spotlight">
                  <div className="strike-spotlight-header">
                    <span className="strike-pill-tag">⚡ STRIKE CARD</span>
                    <span>
                      {playersById[game.lastEvent.strikerId]?.name || 'Player'}{' '}
                      striked!{' '}
                      <strong>
                        {playersById[game.lastEvent.collectorId]?.name || 'Player'}
                      </strong>{' '}
                      collected {game.lastEvent.collectedCount} cards
                    </span>
                  </div>
                  <div className="strike-cards-row">
                    {(game.lastEvent.struckCards || []).map((entry) => (
                      <PlayingCard
                        key={entry.card.id}
                        card={entry.card}
                        compact
                        isStrikeCard={entry.isStrikeCard}
                        playedBy={
                          entry.playerId === playerId
                            ? 'You'
                            : playersById[entry.playerId]?.name || 'Player'
                        }
                      />
                    ))}
                    {isMyTurn && game.phase === 'playing' && (
                      <div className="card-wrapper compact">
                        <div className="play-slot-placeholder">
                          <span className="play-slot-plus">+</span>
                          <span>Lead</span>
                        </div>
                        <span className="played-by-tag you">You</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="center-pile">
                  {game.currentRoundCards.map((entry) => (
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
                  ))}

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
              )}

              {error && <div className="error-banner">{error}</div>}
            </main>

            {rightOpponent && (
              <div className="side-seat right">
                {renderOpponentCard(rightOpponent, 2)}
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
          <div className="my-hand-pill">
            <span className={`dot-live ${isMyTurn ? 'active' : ''}`} />
            <strong>You</strong>
            <span className="pill-divider">|</span>
            <span className="hand-count-blue">
              {game.myHand.length}{' '}
              {game.myHand.length === 1 ? 'card' : 'cards'} remaining
            </span>
            <span className="pill-divider">|</span>
            <span className="hand-hint-text">
              {isMyTurn
                ? game.isFirstTurnOfGame
                  ? 'Click the Ace of Spades to start'
                  : 'Click a highlighted card to throw'
                : `Waiting for ${currentTurnName}`}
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
                const archY = Math.round(t * t * 26);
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
                    style={{ '--arch-y': `${archY}px` }}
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
