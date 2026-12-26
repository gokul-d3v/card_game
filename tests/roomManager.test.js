import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  RoomManager,
  MIN_PLAYERS,
  MAX_PLAYERS,
} from '../server/roomManager.js';

describe('RoomManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a room with a 6-char alphanumeric ID and sets creator as host', () => {
    const rm = new RoomManager();
    const res = rm.createRoom({
      playerId: 'p1',
      playerName: 'Alice',
      socketId: 's1',
    });

    expect(res.ok).toBe(true);
    expect(res.room.id).toMatch(/^[A-Z0-9]{6}$/);
    expect(res.room.hostId).toBe('p1');
    expect(res.room.status).toBe('waiting');
    expect(res.room.players).toHaveLength(1);
  });

  it('validates room ID on join and rejects unknown rooms', () => {
    const rm = new RoomManager();
    expect(
      rm.joinRoom({ roomId: 'BAD', playerId: 'p2', playerName: 'Bob', socketId: 's2' })
        .ok
    ).toBe(false);

    const missing = rm.joinRoom({
      roomId: 'ZZZZZZ',
      playerId: 'p2',
      playerName: 'Bob',
      socketId: 's2',
    });
    expect(missing.ok).toBe(false);
    expect(missing.error).toMatch(/not found/i);
  });

  it('prevents duplicate player entries and enforces max 8 players', () => {
    const rm = new RoomManager();
    const { room } = rm.createRoom({
      playerId: 'p1',
      playerName: 'Player1',
      socketId: 's1',
    });

    // Duplicate playerId
    const dupId = rm.joinRoom({
      roomId: room.id,
      playerId: 'p1',
      playerName: 'Other',
      socketId: 's1b',
    });
    expect(dupId.ok).toBe(false);

    // Duplicate name
    const dupName = rm.joinRoom({
      roomId: room.id,
      playerId: 'p2',
      playerName: 'player1',
      socketId: 's2',
    });
    expect(dupName.ok).toBe(false);

    // Fill up to 8 players
    for (let i = 2; i <= MAX_PLAYERS; i++) {
      const joined = rm.joinRoom({
        roomId: room.id,
        playerId: `p${i}`,
        playerName: `Player${i}`,
        socketId: `s${i}`,
      });
      expect(joined.ok).toBe(true);
    }

    // 9th player rejected
    const ninth = rm.joinRoom({
      roomId: room.id,
      playerId: 'p9',
      playerName: 'Player9',
      socketId: 's9',
    });
    expect(ninth.ok).toBe(false);
    expect(ninth.error).toMatch(/full/i);
  });

  it('enforces min 3 players, host-only start, and blocks joining after game starts', () => {
    const rm = new RoomManager();
    const { room } = rm.createRoom({
      playerId: 'p1',
      playerName: 'Alice',
      socketId: 's1',
    });
    rm.joinRoom({ roomId: room.id, playerId: 'p2', playerName: 'Bob', socketId: 's2' });

    // Only 2 players -> cannot start
    const tooFew = rm.startGame({
      roomId: room.id,
      playerId: 'p1',
      createGameState: () => ({ phase: 'playing' }),
    });
    expect(tooFew.ok).toBe(false);
    expect(tooFew.error).toMatch(new RegExp(`${MIN_PLAYERS}`));

    rm.joinRoom({
      roomId: room.id,
      playerId: 'p3',
      playerName: 'Charlie',
      socketId: 's3',
    });

    // Non-host cannot start
    const nonHost = rm.startGame({
      roomId: room.id,
      playerId: 'p2',
      createGameState: () => ({ phase: 'playing' }),
    });
    expect(nonHost.ok).toBe(false);

    // Host starts game
    const started = rm.startGame({
      roomId: room.id,
      playerId: 'p1',
      createGameState: () => ({ phase: 'playing' }),
    });
    expect(started.ok).toBe(true);
    expect(room.status).toBe('in_game');

    // Only one game can run per room
    const secondStart = rm.startGame({
      roomId: room.id,
      playerId: 'p1',
      createGameState: () => ({ phase: 'playing' }),
    });
    expect(secondStart.ok).toBe(false);

    // New player cannot join once game started
    const lateJoin = rm.joinRoom({
      roomId: room.id,
      playerId: 'p4',
      playerName: 'Dave',
      socketId: 's4',
    });
    expect(lateJoin.ok).toBe(false);
    expect(lateJoin.error).toMatch(/already started/i);
  });

  it('transfers host on disconnect, retains seat temporarily, and allows reconnection', () => {
    const rm = new RoomManager({ reconnectGraceMs: 10_000 });
    const { room } = rm.createRoom({
      playerId: 'p1',
      playerName: 'Alice',
      socketId: 's1',
    });
    rm.joinRoom({ roomId: room.id, playerId: 'p2', playerName: 'Bob', socketId: 's2' });

    // Host p1 disconnects
    rm.handleDisconnect('s1');
    expect(room.hostId).toBe('p2');
    expect(room.players).toHaveLength(2);
    expect(room.players[0].connectionStatus).toBe('disconnected');

    // p1 reconnects before grace period expires
    vi.advanceTimersByTime(5_000);
    const reconn = rm.reconnectPlayer({
      roomId: room.id,
      playerId: 'p1',
      socketId: 's1-new',
    });
    expect(reconn.ok).toBe(true);
    expect(room.players[0].connectionStatus).toBe('connected');

    // p2 disconnects and does not return -> removed after grace period
    const onExpire = vi.fn();
    rm.handleDisconnect('s2', onExpire);
    vi.advanceTimersByTime(10_000);
    expect(onExpire).toHaveBeenCalled();
    expect(room.players).toHaveLength(1);
    expect(room.hostId).toBe('p1');
  });
});
