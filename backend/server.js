const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } }); 

const rooms = {};
const ROLES = ['A', 'B', 'C', 'D'];
const DEFAULT_COLORS = { A: '#ef4444', B: '#3b82f6', C: '#22c55e', D: '#eab308' };

const generateRoomCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

io.on('connection', (socket) => {
  
  socket.on('create_room', ({ playerName }) => {
    const roomId = generateRoomCode();
    const finalName = playerName || '匿名';
    // 🌟 建立時，加上 isHost: true
    rooms[roomId] = { players: [{ id: socket.id, role: 'A', name: finalName, color: DEFAULT_COLORS['A'], isHost: true }] };
    socket.join(roomId);
    
    socket.emit('room_created', { roomId, role: 'A', isHost: true });
    io.to(roomId).emit('room_state_update', { players: rooms[roomId].players });
  });

  socket.on('join_room', ({ roomId, playerName }) => {
    const room = rooms[roomId];
    if (!room) return socket.emit('error', '找不到該房間');
    if (room.players.length >= 4) return socket.emit('error', '房間已滿');

    const finalName = playerName || '匿名';
    if (room.players.some(p => p.name === finalName)) {
      return socket.emit('error', '名字已有人使用，請重新輸入！');
    }

    const takenRoles = room.players.map(p => p.role);
    const role = ROLES.find(r => !takenRoles.includes(r));

    // 🌟 加入時，預設 isHost: false
    room.players.push({ id: socket.id, role, name: finalName, color: DEFAULT_COLORS[role], isHost: false });
    socket.join(roomId);

    socket.emit('room_joined', { roomId, role, isHost: false });
    io.to(roomId).emit('room_state_update', { players: room.players });
  });

  socket.on('change_color', ({ roomId, color }) => {
    const room = rooms[roomId];
    if (room) {
      const player = room.players.find(p => p.id === socket.id);
      if (player) {
        player.color = color;
        io.to(roomId).emit('room_state_update', { players: room.players });
      }
    }
  });

  socket.on('color_cell', ({ roomId, row, col, role }) => {
    socket.to(roomId).emit('update_cell', { row, col, role });
  });

  socket.on('clear_grid', ({ roomId }) => {
    io.to(roomId).emit('reset_grid');
  });

  socket.on('disconnect', () => {
    for (const roomId in rooms) {
      const room = rooms[roomId];
      const playerIndex = room.players.findIndex(p => p.id === socket.id);
      
      if (playerIndex !== -1) {
        // 紀錄斷線玩家是否為房主
        const wasHost = room.players[playerIndex].isHost;
        room.players.splice(playerIndex, 1);
        
        if (room.players.length === 0) {
          delete rooms[roomId]; // 沒人就刪除房間
        } else {
          // 🌟 如果斷線的是房主，就把權限移交給目前的第 0 位 (下一個順位)
          if (wasHost) {
            room.players[0].isHost = true;
            io.to(room.players[0].id).emit('promoted_to_host'); // 通知新房主
          }
          io.to(roomId).emit('room_state_update', { players: room.players });
        }
        break;
      }
    }
  });
});

server.listen(3001, () => console.log('伺服器運行在 Port 3001'));