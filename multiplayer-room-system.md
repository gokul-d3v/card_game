## Multiplayer Room System (Simple Host & Join)

Implement a simple room-based multiplayer system.

### 1. Host – Create Room
- Display a **Create Room** button.
- When a player creates a room, automatically generate a unique room ID (6-character alphanumeric code).
- The creator becomes the **Host**.
- Display the room ID prominently.
- Provide a copy button to share the room ID with friends.
- The host waits in a lobby until other players join.
- The host can start the game once at least 3 players have joined.
- The host controls when the game starts.

### 2. Joiner – Join Room
- Display a **Join Room** button.
- Allow players to enter the room ID.
- Validate the room ID.
- If the room exists and is waiting for players, allow them to join.
- If the room doesn't exist or the game has already started, display an appropriate error message.
- Automatically add the joining player to the room lobby.

### 3. Room Lobby
Display:
- Room ID.
- Host name with a Host badge.
- List of joined players.
- Number of connected players (e.g. 4/8).
- Player connection status.
- Waiting for host message.
- Start Game button (visible only to the host).
- Leave Room button.

### 4. Room Rules
- Minimum players: 3.
- Maximum players: 8.
- Only the host can start the game.
- Only one game can run per room.
- Prevent duplicate player entries.
- If the host disconnects, transfer host privileges to another connected player.
- If a player disconnects, retain their seat temporarily to allow reconnection.
- Once the game starts, prevent new players from joining.
- All players in the room must receive synchronized game updates.

### 5. User Flow

1. Player A opens the game and clicks Create Room.
2. A unique room ID is generated.
3. Player A shares the room ID with friends.
4. Players B, C, D, etc. enter the room ID and join.
5. Everyone waits in the lobby.
6. Host clicks Start Game.
7. The game begins and all players receive the same synchronized game state.

**Important:** Do not implement matchmaking, public rooms, invitations, friend lists, or complicated lobby systems. Only Create Room and Join Room using a room ID are required.
