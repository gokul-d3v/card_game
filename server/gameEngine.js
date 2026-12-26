const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const RANK_VALUES = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));

/**
 * Creates and shuffles a standard 52-card deck (no jokers).
 * @returns {Array<{id: string, suit: string, rank: string, value: number}>}
 */
export function createShuffledDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        value: RANK_VALUES[rank],
      });
    }
  }

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Sorts a hand by suit order then ascending rank value for clean UI display.
 */
export function sortHand(hand) {
  const suitOrder = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
  return [...hand].sort((a, b) => {
    if (suitOrder[a.suit] !== suitOrder[b.suit]) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return a.value - b.value;
  });
}

/**
 * Initializes a new Kazhutha Kali game state for the given room players.
 * @param {Array<{id: string, name: string}>} roomPlayers
 */
export function createGameState(roomPlayers) {
  const deck = createShuffledDeck();
  const hands = Object.fromEntries(roomPlayers.map((p) => [p.id, []]));

  // Deal anti-clockwise (index order) one card at a time
  for (let i = 0; i < deck.length; i++) {
    const targetPlayer = roomPlayers[i % roomPlayers.length];
    hands[targetPlayer.id].push(deck[i]);
  }

  for (const p of roomPlayers) {
    hands[p.id] = sortHand(hands[p.id]);
  }

  // Player holding Ace of Spades starts Round 1
  const playerOrder = roomPlayers.map((p) => p.id);
  let starterId = playerOrder[0];
  for (const p of roomPlayers) {
    if (hands[p.id].some((c) => c.id === 'spades-A')) {
      starterId = p.id;
      break;
    }
  }

  // Build Round 1 turn order starting from the Ace of Spades holder
  const starterIdx = playerOrder.indexOf(starterId);
  const roundParticipants = playerOrder.map(
    (_, i) => playerOrder[(starterIdx + i) % playerOrder.length]
  );

  return {
    phase: 'playing', // 'playing' | 'finished'
    roundNumber: 1,
    isFirstTurnOfGame: true,
    playerOrder,
    hands,
    finishedOrder: [], // playerIds who emptied their hands safely
    kazhutaId: null, // last player left with cards
    activeSuit: null,
    currentRoundCards: [], // [{ playerId, card }]
    roundParticipants,
    currentTurnPlayerId: starterId,
    discardCount: 0,
    lastEvent: {
      type: 'game_started',
      message: 'Game started! Whoever holds the Ace of Spades leads Round 1.',
    },
  };
}

/**
 * Returns the list of card IDs the given player is legally allowed to play right now.
 */
export function getPlayableCardIds(gameState, playerId) {
  if (gameState.phase !== 'playing') return [];
  if (gameState.currentTurnPlayerId !== playerId) return [];

  const hand = gameState.hands[playerId] || [];
  if (hand.length === 0) return [];

  if (gameState.isFirstTurnOfGame) {
    const aceOfSpades = hand.find((c) => c.id === 'spades-A');
    if (aceOfSpades) return [aceOfSpades.id];
  }

  if (!gameState.activeSuit || gameState.currentRoundCards.length === 0) {
    return hand.map((c) => c.id);
  }

  const matchingSuit = hand.filter((c) => c.suit === gameState.activeSuit);
  if (matchingSuit.length > 0) {
    return matchingSuit.map((c) => c.id);
  }

  // Cannot follow suit -> Strike! Any card may be played
  return hand.map((c) => c.id);
}

/**
 * Finds the next active (non-finished) player in anti-clockwise order after `fromPlayerId`.
 */
function getNextActivePlayer(gameState, fromPlayerId, finishedSet) {
  const order = gameState.playerOrder;
  const startIdx = order.indexOf(fromPlayerId);
  for (let offset = 1; offset <= order.length; offset++) {
    const candidate = order[(startIdx + offset) % order.length];
    if (!finishedSet.has(candidate) && gameState.hands[candidate].length > 0) {
      return candidate;
    }
  }
  return null;
}

/**
 * Plays a card for `playerId`, enforcing all Kazhutha Kali rules.
 * Mutates a cloned state and returns `{ ok, gameState, error }`.
 */
export function playCard(gameState, playerId, cardId, playerNamesById = {}) {
  if (gameState.phase !== 'playing') {
    return { ok: false, error: 'The game has already finished.' };
  }
  if (gameState.currentTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }

  const hand = gameState.hands[playerId];
  if (!hand) {
    return { ok: false, error: 'Player not found in game.' };
  }

  const cardIndex = hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    return { ok: false, error: 'You do not hold that card.' };
  }

  const playableIds = getPlayableCardIds(gameState, playerId);
  if (!playableIds.includes(cardId)) {
    if (gameState.isFirstTurnOfGame) {
      return { ok: false, error: 'You must start Round 1 with the Ace of Spades.' };
    }
    return {
      ok: false,
      error: `You must follow the active suit (${gameState.activeSuit}).`,
    };
  }

  // Clone state cleanly
  const next = structuredClone(gameState);
  const [card] = next.hands[playerId].splice(cardIndex, 1);
  const playerName = playerNamesById[playerId] || 'Player';

  if (next.currentRoundCards.length === 0) {
    next.activeSuit = card.suit;
  }

  next.isFirstTurnOfGame = false;
  next.currentRoundCards.push({ playerId, card });

  const isStrike = card.suit !== next.activeSuit;

  // Case 1: STRIKE! Player could not follow suit
  if (isStrike) {
    const activeSuitPlays = next.currentRoundCards.filter(
      (entry) => entry.card.suit === next.activeSuit
    );
    let highestEntry = activeSuitPlays[0];
    for (const entry of activeSuitPlays) {
      if (entry.card.value > highestEntry.card.value) {
        highestEntry = entry;
      }
    }

    const collectorId = highestEntry.playerId;
    const collectorName = playerNamesById[collectorId] || 'Player';
    const collectedCards = next.currentRoundCards.map((e) => e.card);

    next.hands[collectorId] = sortHand([...next.hands[collectorId], ...collectedCards]);

    next.lastEvent = {
      type: 'strike',
      strikerId: playerId,
      collectorId,
      collectedCount: collectedCards.length,
      strikeCard: card,
      struckCards: next.currentRoundCards.map((e) => ({
        playerId: e.playerId,
        card: e.card,
        isStrikeCard: e.card.id === card.id,
        isCollectorCard: e.playerId === collectorId && e.card.id !== card.id,
      })),
      message: `STRIKE by ${playerName} (${card.rank} of ${card.suit})! ${collectorName} collects ${collectedCards.length} cards.`,
    };

    return _finalizeRound(next, collectorId, playerNamesById);
  }

  // Case 2: Normal play - check if all participants in this round have played
  if (next.currentRoundCards.length >= next.roundParticipants.length) {
    let highestEntry = next.currentRoundCards[0];
    for (const entry of next.currentRoundCards) {
      if (entry.card.value > highestEntry.card.value) {
        highestEntry = entry;
      }
    }

    const winnerId = highestEntry.playerId;
    const winnerName = playerNamesById[winnerId] || 'Player';
    next.discardCount += next.currentRoundCards.length;

    next.lastEvent = {
      type: 'round_complete',
      winnerId,
      roundCards: next.currentRoundCards.map((e) => ({
        playerId: e.playerId,
        card: e.card,
      })),
      message: `${winnerName} played the highest ${next.activeSuit} (${highestEntry.card.rank}) and leads the next round.`,
    };

    return _finalizeRound(next, winnerId, playerNamesById);
  }

  // Case 3: Round continues to next participant
  const currentParticipantIdx = next.roundParticipants.indexOf(playerId);
  const nextTurnId = next.roundParticipants[currentParticipantIdx + 1];
  next.currentTurnPlayerId = nextTurnId;
  next.lastEvent = {
    type: 'card_played',
    playerId,
    card,
    message: `${playerName} played ${card.rank} of ${card.suit}.`,
  };

  return { ok: true, gameState: next };
}

/**
 * Resolves finished players at the end of a round, checks for Kazhuta,
 * and sets up the next round.
 */
function _finalizeRound(state, nextLeaderCandidateId, playerNamesById) {
  const finishedSet = new Set(state.finishedOrder);

  // Mark any players who now have 0 cards as finished
  for (const pid of state.playerOrder) {
    if (!finishedSet.has(pid) && state.hands[pid].length === 0) {
      finishedSet.add(pid);
      state.finishedOrder.push(pid);
    }
  }

  const remainingPlayers = state.playerOrder.filter(
    (pid) => !finishedSet.has(pid) && state.hands[pid].length > 0
  );

  // Check if game is over (1 or 0 players left with cards)
  if (remainingPlayers.length <= 1) {
    state.phase = 'finished';
    state.currentRoundCards = [];
    state.roundParticipants = [];
    state.activeSuit = null;
    state.currentTurnPlayerId = null;

    if (remainingPlayers.length === 1) {
      state.kazhutaId = remainingPlayers[0];
      const kazhutaName = playerNamesById[state.kazhutaId] || 'Player';
      state.lastEvent = {
        type: 'game_over',
        kazhutaId: state.kazhutaId,
        message: `Game Over! ${kazhutaName} is the Kazhuta!`,
      };
    } else {
      state.kazhutaId = null;
      state.lastEvent = {
        type: 'game_over',
        kazhutaId: null,
        message: 'Game Over! Everyone shed their last card simultaneously!',
      };
    }
    return { ok: true, gameState: state };
  }

  // Determine next round leader (must still have cards)
  let leaderId = nextLeaderCandidateId;
  if (finishedSet.has(leaderId) || state.hands[leaderId].length === 0) {
    leaderId = getNextActivePlayer(state, leaderId, finishedSet);
  }

  // Build ordered list of participants for the next round starting from leaderId
  const order = state.playerOrder;
  const leaderIdx = order.indexOf(leaderId);
  const participants = [];
  for (let i = 0; i < order.length; i++) {
    const pid = order[(leaderIdx + i) % order.length];
    if (!finishedSet.has(pid) && state.hands[pid].length > 0) {
      participants.push(pid);
    }
  }

  state.roundNumber += 1;
  state.activeSuit = null;
  state.currentRoundCards = [];
  state.roundParticipants = participants;
  state.currentTurnPlayerId = leaderId;

  return { ok: true, gameState: state };
}

/**
 * Serializes game state for a specific viewer so they only see their own cards.
 */
export function serializeGameState(gameState, viewerPlayerId) {
  if (!gameState) return null;

  const handCounts = {};
  for (const pid of gameState.playerOrder) {
    handCounts[pid] = gameState.hands[pid]?.length ?? 0;
  }

  return {
    phase: gameState.phase,
    roundNumber: gameState.roundNumber,
    isFirstTurnOfGame: gameState.isFirstTurnOfGame,
    playerOrder: gameState.playerOrder,
    handCounts,
    myHand: gameState.hands[viewerPlayerId] || [],
    playableCardIds: getPlayableCardIds(gameState, viewerPlayerId),
    finishedOrder: gameState.finishedOrder,
    kazhutaId: gameState.kazhutaId,
    activeSuit: gameState.activeSuit,
    currentRoundCards: gameState.currentRoundCards,
    roundParticipants: gameState.roundParticipants,
    currentTurnPlayerId: gameState.currentTurnPlayerId,
    discardCount: gameState.discardCount,
    lastEvent: gameState.lastEvent,
  };
}
