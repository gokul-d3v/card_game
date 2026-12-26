import { useState } from 'react';
import PlayingCard, { getSuitMeta } from './PlayingCard.jsx';

function getAvatarInitials(name) {
  return (name || '?').trim().slice(0, 2).toUpperCase();
}

function MiniCardBacks({ count }) {
  const shown = Math.min(5, Math.max(1, count));
  return (
    <div className="mini-card-fan" aria-hidden="true">
      {Array.from({ length: shown }).map((_, i) => (
        <span key={i} className="mini-card-back" />
      ))}
    </div>
  );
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

  const game = room.game;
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

  const playedCardByPlayer = Object.fromEntries(
    game.currentRoundCards.map((e) => [e.playerId, e.card])
  );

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
    const playedCard = playedCardByPlayer[opp.id];
    const peerVoice = voice?.peerVoiceStates?.[opp.id];
    const isLocallyMuted = voice?.locallyMutedIds?.has(opp.id);

    let statusBadge = null;
    if (isFinished) {
      statusBadge = <span className="opp-pill safe">Safe</span>;
    } else if (isTurn) {
      statusBadge = <span className="opp-pill active">Playing Now</span>;
    } else if (isUpNext) {
      statusBadge = <span className="opp-pill next">Next Up</span>;
    } else if (playedCard) {
      statusBadge = <span className="opp-pill played">Played</span>;
    }

    let subtitle = isConnected ? 'In game' : 'Reconnecting...';
    if (playedCard) {
      const s = getSuitMeta(playedCard.suit).symbol;
      subtitle = `Played ${playedCard.rank}${s}`;
    } else if (isTurn) {
      subtitle = 'Choosing a card...';
    } else if (isMyTurn) {
      subtitle = 'Waiting for you';
    }

    return (
      <div
        key={opp.id}
        className={[
          'opponent-seat',
          isTurn ? 'active-turn' : '',
          isFinished ? 'finished' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="opp-top-row">
          {statusBadge || <span className="opp-pill">Waiting</span>}
          <div className="opp-top-right">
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
            <span className="opp-card-count">
              {cardCount} {cardCount === 1 ? 'card' : 'cards'}
            </span>
          </div>
        </div>

        <div className="opp-profile-row">
          <div className="opp-avatar-wrap">
            <span className={`avatar-circle avatar-${idx % 6}`}>
              {getAvatarInitials(opp.name)}
            </span>
            <span
              className={`status-dot-ring ${isConnected ? 'online' : 'offline'}`}
            />
          </div>
          <div className="opp-name-col">
            <div className="seat-name">
              {opp.name} {opp.isHost && <span className="badge badge-host">Host</span>}
            </div>
            <div className="opp-subtitle">
              {subtitle}
              {peerVoice?.voiceEnabled && (
                <span className="voice-seat-tag">
                  {' '}
                  • {peerVoice.isMuted ? 'Mic Muted' : 'Voice On'}
                </span>
              )}
            </div>
          </div>
        </div>

        {!isFinished && cardCount > 0 && <MiniCardBacks count={cardCount} />}
      </div>
    );
  }

  const showStrikeSpotlight =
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

      <div className="table-stage">
        <div className="opponents-top-row">
          {topOpponents.map((opp, idx) => renderOpponentCard(opp, idx))}
        </div>

        <div className="table-middle-grid">
          {leftOpponent && (
            <div className="side-seat left">
              {renderOpponentCard(leftOpponent, 4)}
            </div>
          )}

          <main className="felt-table">
            <div className="table-info-row">
              {activeSuitMeta ? (
                <div className={`active-suit-badge ${activeSuitMeta.color}`}>
                  <span>{activeSuitMeta.symbol}</span> Active Suit:{' '}
                  <strong>{activeSuitMeta.label}</strong>
                </div>
              ) : (
                <div className="active-suit-badge neutral">
                  {game.isFirstTurnOfGame
                    ? '♠ Lead with Ace of Spades'
                    : 'Leader chooses active suit'}
                </div>
              )}

              {game.phase === 'playing' && (
                <div className="turn-indicators">
                  <div className={`turn-banner ${isMyTurn ? 'my-turn' : ''}`}>
                    <span className="dot-live" />
                    {isMyTurn ? 'Your Turn' : `Turn: ${currentTurnName}`}
                  </div>
                  {nextTurnName && (
                    <div className="next-turn-pill">
                      Next: {nextTurnPlayerId === playerId ? 'You' : nextTurnName}
                    </div>
                  )}
                </div>
              )}
            </div>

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
                {game.currentRoundCards.length === 0 && !isMyTurn && (
                  <div className="empty-pile">
                    Waiting for {currentTurnName} to lead the round...
                  </div>
                )}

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
                        Play{' '}
                        {activeSuitMeta ? activeSuitMeta.symbol : 'Card'}
                      </span>
                    </div>
                    <span className="played-by-tag you">You</span>
                  </div>
                )}
              </div>
            )}

            <div className="table-footer-hint">
              {game.lastEvent?.type === 'strike' ? (
                <div className="event-banner strike">
                  {game.lastEvent.message}
                </div>
              ) : activeSuitMeta ? (
                <span>
                  Follow the active suit ({activeSuitMeta.symbol}{' '}
                  {activeSuitMeta.label}) to stay in the round.
                </span>
              ) : (
                <span>
                  {game.lastEvent?.message ||
                    'Play any card to set the active suit.'}
                </span>
              )}
            </div>

            {error && <div className="error-banner">{error}</div>}
          </main>

          {rightOpponent && (
            <div className="side-seat right">
              {renderOpponentCard(rightOpponent, 2)}
            </div>
          )}
        </div>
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

          <div className="hand-cards">
            {game.myHand.length === 0 ? (
              <p className="safe-hand-msg">
                You shed all your cards — you are safe!
              </p>
            ) : (
              game.myHand.map((card) => {
                const canPlay = playableSet.has(card.id);
                const hintTitle = canPlay
                  ? `Throw ${card.rank} of ${card.suit}`
                  : !isMyTurn
                    ? 'Wait for your turn'
                    : game.isFirstTurnOfGame
                      ? 'Start Round 1 with Ace of Spades'
                      : `Must follow ${game.activeSuit}`;
                return (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    playable={canPlay}
                    disabled={!canPlay}
                    throwingOut={throwingCardId === card.id}
                    hintTitle={hintTitle}
                    onClick={handleThrowCard}
                  />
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
