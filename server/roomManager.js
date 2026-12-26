export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const ROOM_CODE_LENGTH = 6;
export const DEFAULT_RECONNECT_GRACE_MS = 45_000;

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a unique 6-character alphanumeric room ID.
 * @param {Map<string, object>} existingRooms
 * @returns {string}
 */
export function generateRoomId(existingRooms) {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existingRooms.has(code)) {
      return code;
    }
  }
  throw new Error('Failed to generate a unique room ID.');
}

/**
 * Validates and normalizes a room ID.
 * @param {string} rawRoomId
 * @returns {string|null}
 */
export function normalizeRoomId(rawRoomId) {
  if (typeof rawRoomId !== 'string') return null;
  const normalized = rawRoomId.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) return null;
  return normalized;
}

/**
 * Sanitizes a player display name.
 * @param {string} rawName
 * @returns {string}
 */
export function sanitizePlayerName(rawName) {
  if (typeof rawName !== 'string') return '';
  return rawName.trim().slice(0, 24);
}

/**
 * Manages multiplayer rooms, lobbies, host privileges, and reconnection seats.
 */
export class RoomManager {
  /**
   * @param {object} [options]
   * @param {number} [options.reconnectGraceMs]
   */
  constructor({ reconnectGraceMs = DEFAULT_RECONNECT_GRACE_MS } = {}) {
    this.rooms = new Map();
    this.socketToPlayer = new Map(); // socketId -> { roomId, playerId }
    this.reconnectGraceMs = reconnectGraceMs;
  }

  /**
   * Creates a new room and assigns the creator as Host.
   */
  createRoom({ playerId, playerName, socketId }) {
    const cleanName = sanitizePlayerName(playerName);
    if (!cleanName) {
      return { ok: false, error: 'Please enter your name before creating a room.' };
    }
    if (!playerId) {
      return { ok: false, error: 'Missing player session ID.' };
    }

    const roomId = generateRoomId(this.rooms);
    const room = {
      id: roomId,
      status: 'waiting', // 'waiting' | 'in_game' | 'finished'
      hostId: playerId,
      players: [
        {
          id: playerId,
          name: cleanName,
          socketId,
          connectionStatus: 'connected',
          voiceEnabled: false,
          voiceMuted: false,
          disconnectedAt: null,
          reconnectTimer: null,
        },
      ],
      gameState: null,
      createdAt: Date.now(),
    };

    this.rooms.set(roomId, room);
    if (socketId) {
      this.socketToPlayer.set(socketId, { roomId, playerId });
    }

    return { ok: true, room };
  }

  /**
   * Joins an existing room in 'waiting' state, or reconnects a disconnected player.
   */
  joinRoom({ roomId: rawRoomId, playerId, playerName, socketId }) {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) {
      return { ok: false, error: 'Invalid room ID. Enter a 6-character alphanumeric code.' };
    }

    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Room not found. Please check the room ID and try again.' };
    }

    const cleanName = sanitizePlayerName(playerName);
    if (!cleanName) {
      return { ok: false, error: 'Please enter your name before joining a room.' };
    }

    // Check if this player already holds a seat in the room (prevent duplicates / allow reconnect)
    const existingPlayer = room.players.find((p) => p.id === playerId);
    if (existingPlayer) {
      if (existingPlayer.connectionStatus === 'disconnected') {
        return this.reconnectPlayer({ roomId, playerId, socketId });
      }
      return { ok: false, error: 'You are already in this room.' };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'Cannot join: the game has already started.' };
    }

    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: `Room is full (maximum ${MAX_PLAYERS} players).` };
    }

    const duplicateName = room.players.some(
      (p) => p.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateName) {
      return { ok: false, error: 'A player with that name is already in this room.' };
    }

    const newPlayer = {
      id: playerId,
      name: cleanName,
      socketId,
      connectionStatus: 'connected',
      voiceEnabled: false,
      voiceMuted: false,
      disconnectedAt: null,
      reconnectTimer: null,
    };

    room.players.push(newPlayer);
    if (socketId) {
      this.socketToPlayer.set(socketId, { roomId, playerId });
    }

    return { ok: true, room };
  }

  /**
   * Reconnects a player whose seat was temporarily retained.
   */
  reconnectPlayer({ roomId: rawRoomId, playerId, socketId }) {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) {
      return { ok: false, error: 'Invalid room ID.' };
    }
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Room no longer exists.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) {
      return { ok: false, error: 'Your seat in this room has expired.' };
    }

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }
    if (player.socketId && player.socketId !== socketId) {
      this.socketToPlayer.delete(player.socketId);
    }

    player.socketId = socketId;
    player.connectionStatus = 'connected';
    player.disconnectedAt = null;

    if (socketId) {
      this.socketToPlayer.set(socketId, { roomId, playerId });
    }

    return { ok: true, room, reconnected: true };
  }

  /**
   * Explicitly removes a player from a room (e.g., Leave Room button).
   */
  leaveRoom({ roomId, playerId }) {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Room not found.' };
    }

    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) {
      return { ok: false, error: 'Player not in room.' };
    }

    const [removed] = room.players.splice(idx, 1);
    if (removed.reconnectTimer) {
      clearTimeout(removed.reconnectTimer);
    }
    if (removed.socketId) {
      this.socketToPlayer.delete(removed.socketId);
    }

    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      return { ok: true, roomDeleted: true, roomId };
    }

    if (room.hostId === playerId) {
      this._transferHost(room);
    }

    return { ok: true, roomDeleted: false, room };
  }

  /**
   * Marks a player disconnected on socket drop, transfers host if needed,
   * and retains their seat for `reconnectGraceMs`.
   */
  handleDisconnect(socketId, onExpire) {
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return null;

    this.socketToPlayer.delete(socketId);
    const { roomId, playerId } = mapping;
    const room = this.rooms.get(roomId);
    if (!room) return null;

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    player.connectionStatus = 'disconnected';
    player.voiceEnabled = false;
    player.voiceMuted = false;
    player.disconnectedAt = Date.now();
    player.socketId = null;

    // Transfer host immediately to another connected player if host disconnected
    if (room.hostId === playerId) {
      this._transferHost(room);
    }

    // If nobody is connected anymore, still allow grace window before cleanup
    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
    }

    player.reconnectTimer = setTimeout(() => {
      player.reconnectTimer = null;
      const currentRoom = this.rooms.get(roomId);
      if (!currentRoom) return;

      const target = currentRoom.players.find((p) => p.id === playerId);
      if (!target || target.connectionStatus === 'connected') return;

      if (currentRoom.status === 'waiting') {
        // Free the seat in the lobby
        currentRoom.players = currentRoom.players.filter((p) => p.id !== playerId);
      }

      const anyConnected = currentRoom.players.some(
        (p) => p.connectionStatus === 'connected'
      );

      if (currentRoom.players.length === 0 || !anyConnected) {
        for (const p of currentRoom.players) {
          if (p.reconnectTimer) clearTimeout(p.reconnectTimer);
          if (p.socketId) this.socketToPlayer.delete(p.socketId);
        }
        this.rooms.delete(roomId);
        if (onExpire) onExpire({ roomId, roomDeleted: true });
        return;
      }

      if (currentRoom.hostId === playerId) {
        this._transferHost(currentRoom);
      }

      if (onExpire) onExpire({ roomId, roomDeleted: false, room: currentRoom });
    }, this.reconnectGraceMs);

    return { roomId, playerId, room };
  }

  /**
   * Starts the game if the requester is the host and rules are satisfied.
   */
  startGame({ roomId, playerId, createGameState }) {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Room not found.' };
    }
    if (room.hostId !== playerId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'A game is already running or finished in this room.' };
    }

    const connectedPlayers = room.players.filter(
      (p) => p.connectionStatus === 'connected'
    );
    if (room.players.length < MIN_PLAYERS) {
      return {
        ok: false,
        error: `At least ${MIN_PLAYERS} players are required to start the game.`,
      };
    }
    if (connectedPlayers.length < MIN_PLAYERS) {
      return {
        ok: false,
        error: `At least ${MIN_PLAYERS} connected players are required to start.`,
      };
    }

    room.status = 'in_game';
    room.gameState = createGameState(room.players);

    return { ok: true, room };
  }

  /**
   * Resets a finished room back to 'waiting' (host only).
   */
  resetToLobby({ roomId, playerId }) {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Room not found.' };
    }
    if (room.hostId !== playerId) {
      return { ok: false, error: 'Only the host can return the room to the lobby.' };
    }
    // Drop disconnected players when returning to lobby
    room.players = room.players.filter((p) => p.connectionStatus === 'connected');
    room.status = 'waiting';
    room.gameState = null;

    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      return { ok: true, roomDeleted: true, roomId };
    }

    return { ok: true, room };
  }

  /**
   * Transfers host privileges to the next connected player.
   */
  _transferHost(room) {
    const nextConnected = room.players.find(
      (p) => p.id !== room.hostId && p.connectionStatus === 'connected'
    );
    if (nextConnected) {
      room.hostId = nextConnected.id;
      return nextConnected.id;
    }
    const fallback = room.players.find((p) => p.id !== room.hostId);
    if (fallback) {
      room.hostId = fallback.id;
      return fallback.id;
    }
    return room.hostId;
  }

  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  getMappingBySocket(socketId) {
    return this.socketToPlayer.get(socketId) || null;
  }

  /**
   * Builds a safe, client-ready snapshot of the room (hiding other players' hands).
   */
  serializeRoom(room, viewerPlayerId, serializeGameState) {
    return {
      id: room.id,
      status: room.status,
      hostId: room.hostId,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.id === room.hostId,
        connectionStatus: p.connectionStatus,
        voiceEnabled: Boolean(p.voiceEnabled),
        voiceMuted: Boolean(p.voiceMuted),
      })),
      connectedCount: room.players.filter((p) => p.connectionStatus === 'connected').length,
      totalCount: room.players.length,
      game:
        room.gameState && serializeGameState
          ? serializeGameState(room.gameState, viewerPlayerId)
          : null,
    };
  }
}
