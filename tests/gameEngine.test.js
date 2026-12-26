import { describe, it, expect } from 'vitest';
import {
  createGameState,
  getPlayableCardIds,
  playCard,
} from '../server/gameEngine.js';

function card(suit, rank, value) {
  return { id: `${suit}-${rank}`, suit, rank, value };
}

describe('Kazhutha Kali GameEngine', () => {
  it('deals all 52 cards and starts Round 1 with the Ace of Spades holder', () => {
    const players = [
      { id: 'p1', name: 'A' },
      { id: 'p2', name: 'B' },
      { id: 'p3', name: 'C' },
    ];
    const state = createGameState(players);

    const totalDealt = Object.values(state.hands).reduce(
      (sum, hand) => sum + hand.length,
      0
    );
    expect(totalDealt).toBe(52);

    const starter = state.currentTurnPlayerId;
    expect(state.hands[starter].some((c) => c.id === 'spades-A')).toBe(true);
    expect(getPlayableCardIds(state, starter)).toEqual(['spades-A']);
    expect(state.roundParticipants[0]).toBe(starter);
    expect(state.roundParticipants).toHaveLength(3);

    // Play Ace of Spades and verify turn advances to the next player in roundParticipants
    const afterAce = playCard(state, starter, 'spades-A');
    expect(afterAce.ok).toBe(true);
    expect(afterAce.gameState.currentTurnPlayerId).toBe(state.roundParticipants[1]);
  });

  it('enforces following suit and completes normal rounds', () => {
    const state = {
      phase: 'playing',
      roundNumber: 2,
      isFirstTurnOfGame: false,
      playerOrder: ['p1', 'p2', 'p3'],
      hands: {
        p1: [card('hearts', '5', 5), card('clubs', '2', 2)],
        p2: [card('hearts', 'K', 13), card('diamonds', '3', 3)],
        p3: [card('hearts', '9', 9), card('spades', '4', 4)],
      },
      finishedOrder: [],
      kazhutaId: null,
      activeSuit: null,
      currentRoundCards: [],
      roundParticipants: ['p1', 'p2', 'p3'],
      currentTurnPlayerId: 'p1',
      discardCount: 0,
      lastEvent: null,
    };

    // p1 leads hearts-5
    let res = playCard(state, 'p1', 'hearts-5');
    expect(res.ok).toBe(true);
    expect(res.gameState.activeSuit).toBe('hearts');
    expect(res.gameState.currentTurnPlayerId).toBe('p2');

    // p2 must follow hearts (cannot play diamonds-3)
    const badPlay = playCard(res.gameState, 'p2', 'diamonds-3');
    expect(badPlay.ok).toBe(false);

    // p2 plays hearts-K
    res = playCard(res.gameState, 'p2', 'hearts-K');
    expect(res.ok).toBe(true);

    // p3 plays hearts-9 -> round completes, p2 had highest (K) and leads Round 3
    res = playCard(res.gameState, 'p3', 'hearts-9');
    expect(res.ok).toBe(true);
    expect(res.gameState.roundNumber).toBe(3);
    expect(res.gameState.discardCount).toBe(3);
    expect(res.gameState.currentTurnPlayerId).toBe('p2');
    expect(res.gameState.currentRoundCards).toHaveLength(0);
  });

  it('applies the strike rule: highest active-suit player collects cards and leads next', () => {
    const state = {
      phase: 'playing',
      roundNumber: 2,
      isFirstTurnOfGame: false,
      playerOrder: ['p1', 'p2', 'p3'],
      hands: {
        p1: [card('hearts', 'Q', 12), card('clubs', '2', 2)],
        p2: [card('clubs', '7', 7), card('diamonds', '3', 3)], // no hearts -> strike!
        p3: [card('hearts', '4', 4)],
      },
      finishedOrder: [],
      kazhutaId: null,
      activeSuit: null,
      currentRoundCards: [],
      roundParticipants: ['p1', 'p2', 'p3'],
      currentTurnPlayerId: 'p1',
      discardCount: 0,
      lastEvent: null,
    };

    let res = playCard(state, 'p1', 'hearts-Q');
    expect(res.ok).toBe(true);

    // p2 strikes with clubs-7; p3 forfeits turn; p1 collects both cards and leads next
    res = playCard(res.gameState, 'p2', 'clubs-7');
    expect(res.ok).toBe(true);
    expect(res.gameState.lastEvent.type).toBe('strike');
    expect(res.gameState.hands.p1).toHaveLength(3); // had 1 left + collected 2
    expect(res.gameState.hands.p3).toHaveLength(1); // p3 forfeited turn
    expect(res.gameState.currentTurnPlayerId).toBe('p1');
    expect(res.gameState.roundNumber).toBe(3);
  });

  it('detects game over and identifies the Kazhuta when 1 player remains with cards', () => {
    const state = {
      phase: 'playing',
      roundNumber: 10,
      isFirstTurnOfGame: false,
      playerOrder: ['p1', 'p2', 'p3'],
      hands: {
        p1: [card('spades', '10', 10)],
        p2: [card('spades', 'A', 14), card('clubs', '6', 6)],
        p3: [card('spades', '2', 2)],
      },
      finishedOrder: [],
      kazhutaId: null,
      activeSuit: null,
      currentRoundCards: [],
      roundParticipants: ['p1', 'p2', 'p3'],
      currentTurnPlayerId: 'p1',
      discardCount: 48,
      lastEvent: null,
    };

    let res = playCard(state, 'p1', 'spades-10');
    res = playCard(res.gameState, 'p2', 'spades-A');
    res = playCard(res.gameState, 'p3', 'spades-2');

    expect(res.ok).toBe(true);
    expect(res.gameState.phase).toBe('finished');
    expect(res.gameState.finishedOrder).toEqual(['p1', 'p3']);
    expect(res.gameState.kazhutaId).toBe('p2');
  });
});
