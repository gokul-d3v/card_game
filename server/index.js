import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';
import { createGameState, playCard, serializeGameState } from './gameEngine.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = join(__dirname, '..', 'frontend', 'dist');

const PORT = Number(process.env.PORT) || 3001;

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
  },
});

const roomManager = new RoomManager();

/**
 * Sends a personalized room snapshot (hiding other players' cards) to every
 * connected player in the room.
 */
function broadcastRoomState(room) {
  if (!room) return;
  for (const player of room.players) {
    if (player.connectionStatus === 'connected' && player.socketId) {
      const payload = roomManager.serializeRoom(room, player.id, serializeGameState);
      io.to(player.socketId).emit('room_state', payload);
    }
  }
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: roomManager.rooms.size });
});

if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(join(distDir, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ playerId, playerName } = {}, ack) => {
    const result = roomManager.createRoom({
      playerId,
      playerName,
      socketId: socket.id,
    });
    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    const state = roomManager.serializeRoom(result.room, playerId, serializeGameState);
    if (ack) ack({ ok: true, room: state });
    broadcastRoomState(result.room);
  });

  socket.on('join_room', ({ roomId, playerId, playerName } = {}, ack) => {
    const result = roomManager.joinRoom({
      roomId,
      playerId,
      playerName,
      socketId: socket.id,
    });
    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    const state = roomManager.serializeRoom(result.room, playerId, serializeGameState);
    if (ack) ack({ ok: true, room: state });
    broadcastRoomState(result.room);
  });

  socket.on('reconnect_room', ({ roomId, playerId } = {}, ack) => {
    const result = roomManager.reconnectPlayer({
      roomId,
      playerId,
      socketId: socket.id,
    });
    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    const state = roomManager.serializeRoom(result.room, playerId, serializeGameState);
    if (ack) ack({ ok: true, room: state });
    broadcastRoomState(result.room);
  });

  socket.on('leave_room', ({ roomId, playerId } = {}, ack) => {
    const result = roomManager.leaveRoom({ roomId, playerId });
    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    if (ack) ack({ ok: true });
    if (!result.roomDeleted && result.room) {
      broadcastRoomState(result.room);
    }
  });

  socket.on('start_game', ({ roomId, playerId } = {}, ack) => {
    const result = roomManager.startGame({
      roomId,
      playerId,
      createGameState,
    });
    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    if (ack) ack({ ok: true });
    broadcastRoomState(result.room);
  });

  socket.on('play_card', ({ roomId, playerId, cardId } = {}, ack) => {
    const room = roomManager.getRoom(roomId);
    if (!room || !room.gameState) {
      if (ack) ack({ ok: false, error: 'Active game not found.' });
      return;
    }

    const namesById = Object.fromEntries(room.players.map((p) => [p.id, p.name]));
    const moveResult = playCard(room.gameState, playerId, cardId, namesById);
    if (!moveResult.ok) {
      if (ack) ack({ ok: false, error: moveResult.error });
      return;
    }

    room.gameState = moveResult.gameState;
    if (room.gameState.phase === 'finished') {
      room.status = 'finished';
    }

    if (ack) ack({ ok: true });
    broadcastRoomState(room);
  });

  socket.on('return_to_lobby', ({ roomId, playerId } = {}, ack) => {
    const result = roomManager.resetToLobby({ roomId, playerId });
    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    if (ack) ack({ ok: true });
    if (!result.roomDeleted && result.room) {
      broadcastRoomState(result.room);
    }
  });

  socket.on('disconnect', () => {
    const res = roomManager.handleDisconnect(socket.id, ({ roomDeleted, room }) => {
      if (!roomDeleted && room) {
        broadcastRoomState(room);
      }
    });

    if (res && res.room) {
      broadcastRoomState(res.room);
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`Kazhutha Kali server listening on http://localhost:${PORT}`);
});
