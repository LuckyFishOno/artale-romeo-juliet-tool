const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CORS_ORIGIN || '*' } });

const ROWS = 10;
const COLS = 4;
const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;
const rooms = {};
const ROLES = ['A', 'B', 'C', 'D'];
const DEFAULT_COLORS = { A: '#ef4444', B: '#3b82f6', C: '#22c55e', D: '#eab308' };

const createEmptyGrid = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

const generateRoomCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms[code]);
  return code;
};

// roleInfo 記錄每個角色「最後一位使用者」的名字和顏色，
// 讓離線玩家標的格子仍能顯示是誰的，並讓同名玩家重連時拿回原本的格子。
const broadcastState = (roomId) => {
  const room = rooms[roomId];
  if (!room) return;
  io.to(roomId).emit('room_state_update', {
    players: room.players,
    grid: room.grid,
    roleInfo: room.roleInfo,
  });
};

const clearRoleCells = (room, role) => {
  room.grid = room.grid.map(row => row.map(cell => (cell === role ? null : cell)));
};

io.on('connection', (socket) => {

  socket.on('create_room', ({ playerName }) => {
    const roomId = generateRoomCode();
    const finalName = (playerName || '匿名').slice(0, 20);
    rooms[roomId] = {
      players: [{ id: socket.id, role: 'A', name: finalName, color: DEFAULT_COLORS.A, isHost: true }],
      grid: createEmptyGrid(),
      roleInfo: { A: { name: finalName, color: DEFAULT_COLORS.A } },
    };
    socket.join(roomId);

    socket.emit('room_created', { roomId, role: 'A', isHost: true });
    broadcastState(roomId);
  });

  socket.on('join_room', ({ roomId, playerName }) => {
    const room = rooms[roomId];
    if (!room) return socket.emit('error', '找不到該房間');
    if (room.players.some(p => p.id === socket.id)) return;
    if (room.players.length >= 4) return socket.emit('error', '房間已滿');

    const finalName = (playerName || '匿名').slice(0, 20);
    if (room.players.some(p => p.name === finalName)) {
      return socket.emit('error', '名字已有人使用，請重新輸入！');
    }

    const takenRoles = room.players.map(p => p.role);
    const freeRoles = ROLES.filter(r => !takenRoles.includes(r));
    // 同名玩家重連：拿回原本的角色與格子
    const reclaimed = freeRoles.find(r => room.roleInfo[r]?.name === finalName);
    const role = reclaimed || freeRoles.find(r => !room.roleInfo[r]) || freeRoles[0];

    let color = DEFAULT_COLORS[role];
    if (reclaimed) {
      color = room.roleInfo[role].color;
    } else {
      // 新的人接手這個角色：清掉前一位離開者留下的格子
      clearRoleCells(room, role);
    }
    room.roleInfo[role] = { name: finalName, color };

    // 房間空了之後第一個回來的人當房主
    const isHost = !room.players.some(p => p.isHost);
    room.players.push({ id: socket.id, role, name: finalName, color, isHost });
    socket.join(roomId);

    socket.emit('room_joined', { roomId, role, isHost });
    broadcastState(roomId);
  });

  socket.on('change_color', ({ roomId, color }) => {
    const room = rooms[roomId];
    if (!room || typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    player.color = color;
    room.roleInfo[player.role] = { name: player.name, color };
    broadcastState(roomId);
  });

  // 點格子：只能點空格或自己的格子；同一層只能有一格是自己的
  socket.on('color_cell', ({ roomId, row, col }) => {
    const room = rooms[roomId];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    if (!Number.isInteger(row) || !Number.isInteger(col)) return;
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return;

    const current = room.grid[row][col];
    if (current === player.role) {
      room.grid[row][col] = null;
    } else if (current === null) {
      room.grid[row] = room.grid[row].map(cell => (cell === player.role ? null : cell));
      room.grid[row][col] = player.role;
    } else {
      return socket.emit('error', '這個平台已經被別人標記了');
    }
    broadcastState(roomId);
  });

  socket.on('clear_grid', ({ roomId }) => {
    const room = rooms[roomId];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player?.isHost) return;
    room.grid = createEmptyGrid();
    broadcastState(roomId);
  });

  socket.on('disconnect', () => {
    for (const roomId in rooms) {
      const room = rooms[roomId];
      const playerIndex = room.players.findIndex(p => p.id === socket.id);
      if (playerIndex === -1) continue;

      const wasHost = room.players[playerIndex].isHost;
      room.players.splice(playerIndex, 1);

      if (room.players.length === 0) {
        // 保留空房間一段時間，讓重新整理或斷線的人能回來
        setTimeout(() => {
          if (rooms[roomId] && rooms[roomId].players.length === 0) delete rooms[roomId];
        }, EMPTY_ROOM_TTL_MS);
      } else {
        if (wasHost) {
          room.players[0].isHost = true;
          io.to(room.players[0].id).emit('promoted_to_host');
        }
        broadcastState(roomId);
      }
      break;
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`伺服器運行在 Port ${PORT}`));
