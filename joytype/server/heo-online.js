// Máy chủ Socket.IO cho Sảnh chơi Online của game "Heo Phú Hộ" (/heo-phu-ho).
// Kiến trúc Host-authoritative khớp giao thức client trong public/heo-phu-ho/index.html.
const { Server } = require('socket.io');

function attachHeoOnline(httpServer) {
  const io = new Server(httpServer, {
    path: '/socket.io',
    serveClient: true,
    maxHttpBufferSize: 1e6,
  });

  const users = new Map(); // socket.id -> { id, nick, roomId }
  const rooms = new Map(); // roomId -> { id, hostId, started, startXu, fillBots, seats[4], spectators[], lastState }
  let nextRoomId = 1;

  const cleanNick = raw => String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Bé Ngoan';

  function publicRoom(r) {
    return {
      id: r.id,
      hostId: r.hostId,
      started: r.started,
      startXu: r.startXu,
      fillBots: r.fillBots,
      seats: r.seats,
      spectators: r.spectators,
    };
  }

  function broadcastLobby() {
    io.emit('lobby', {
      users: Array.from(users.values()).map(u => ({ id: u.id, nick: u.nick, roomId: u.roomId })),
      rooms: Array.from(rooms.values()).map(publicRoom),
    });
  }

  function leaveCurrentRoom(socket) {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const r = rooms.get(u.roomId);
    u.roomId = null;
    if (!r) return;
    const chan = 'room:' + r.id;
    socket.leave(chan);

    if (r.started) {
      if (r.hostId === socket.id) {
        socket.to(chan).emit('g:abort', { reason: 'Chủ phòng đã rời ván nên phòng chơi kết thúc.' });
        for (const st of r.seats) {
          if (st && users.has(st.userId)) {
            users.get(st.userId).roomId = null;
            io.sockets.sockets.get(st.userId)?.leave(chan);
          }
        }
        for (const sp of r.spectators) {
          if (users.has(sp.userId)) {
            users.get(sp.userId).roomId = null;
            io.sockets.sockets.get(sp.userId)?.leave(chan);
          }
        }
        rooms.delete(r.id);
        broadcastLobby();
        return;
      }
      r.seats = r.seats.map(st => (st && st.userId === socket.id ? null : st));
      r.spectators = r.spectators.filter(sp => sp.userId !== socket.id);
      io.to(chan).emit('room', publicRoom(r));
      broadcastLobby();
      return;
    }

    r.seats = r.seats.map(st => (st && st.userId === socket.id ? null : st));
    r.spectators = r.spectators.filter(sp => sp.userId !== socket.id);
    const seated = r.seats.filter(Boolean);
    if (!seated.length && !r.spectators.length) {
      rooms.delete(r.id);
    } else {
      if (r.hostId === socket.id) {
        if (seated.length) {
          r.hostId = seated[0].userId;
        } else {
          const promoted = r.spectators.shift();
          r.seats[0] = promoted;
          r.hostId = promoted.userId;
        }
      }
      io.to(chan).emit('room', publicRoom(r));
    }
    broadcastLobby();
  }

  io.on('connection', socket => {
    socket.on('hello', payload => {
      const nick = cleanNick(payload?.nick);
      let u = users.get(socket.id);
      if (!u) {
        u = { id: socket.id, nick, roomId: null };
        users.set(socket.id, u);
      } else {
        u.nick = nick;
        if (u.roomId) {
          const r = rooms.get(u.roomId);
          if (r) {
            r.seats.forEach(st => { if (st && st.userId === u.id) st.nick = nick; });
            r.spectators.forEach(sp => { if (sp.userId === u.id) sp.nick = nick; });
            io.to('room:' + r.id).emit('room', publicRoom(r));
          }
        }
      }
      socket.emit('me', { id: u.id, nick: u.nick });
      broadcastLobby();
    });

    socket.on('createRoom', () => {
      const u = users.get(socket.id);
      if (!u) return;
      leaveCurrentRoom(socket);
      const id = nextRoomId++;
      const r = {
        id,
        hostId: u.id,
        started: false,
        startXu: 10,
        fillBots: true,
        seats: [{ userId: u.id, nick: u.nick }, null, null, null],
        spectators: [],
        lastState: null,
      };
      rooms.set(id, r);
      u.roomId = id;
      socket.join('room:' + id);
      socket.emit('room', publicRoom(r));
      broadcastLobby();
    });

    socket.on('joinRoom', payload => {
      const u = users.get(socket.id);
      if (!u) return;
      const roomId = Number(payload?.roomId);
      const wantSeat = Number.isInteger(Number(payload?.seat)) ? Number(payload.seat) : -1;
      const r = rooms.get(roomId);
      if (!r) return socket.emit('toast', 'Phòng này không còn nữa.');

      if (u.roomId && u.roomId !== r.id) leaveCurrentRoom(socket);

      if (!r.started && wantSeat >= 0 && wantSeat < 4) {
        if (r.seats[wantSeat] && r.seats[wantSeat].userId !== u.id) {
          return socket.emit('toast', 'Chỗ này đã có bạn khác ngồi rồi.');
        }
      }

      const wasInRoom = u.roomId === r.id;
      r.seats = r.seats.map(st => (st && st.userId === u.id ? null : st));
      r.spectators = r.spectators.filter(sp => sp.userId !== u.id);

      if (!r.started && wantSeat >= 0 && wantSeat < 4) {
        r.seats[wantSeat] = { userId: u.id, nick: u.nick };
      } else {
        r.spectators.push({ userId: u.id, nick: u.nick });
      }

      u.roomId = r.id;
      const chan = 'room:' + r.id;
      socket.join(chan);
      io.to(chan).emit('room', publicRoom(r));
      broadcastLobby();

      if (r.started && !wasInRoom) {
        socket.emit('g:start', publicRoom(r));
        if (r.lastState) socket.emit('g:state', r.lastState);
      }
    });

    socket.on('leaveRoom', () => leaveCurrentRoom(socket));

    socket.on('roomSettings', payload => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || r.hostId !== socket.id || r.started) return;
      if ([10, 15, 20].includes(Number(payload?.startXu))) r.startXu = Number(payload.startXu);
      if (typeof payload?.fillBots === 'boolean') r.fillBots = payload.fillBots;
      io.to('room:' + r.id).emit('room', publicRoom(r));
      broadcastLobby();
    });

    socket.on('invite', payload => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || r.hostId !== socket.id || r.started) return;
      const targetId = String(payload?.userId || '');
      const target = users.get(targetId);
      if (!target || target.roomId === r.id) return;
      io.to(targetId).emit('invited', { roomId: r.id, from: u.nick });
    });

    socket.on('start', () => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || r.hostId !== socket.id || r.started) return;
      const totalPlayers = r.fillBots ? 4 : r.seats.filter(Boolean).length;
      if (totalPlayers < 2) {
        return socket.emit('toast', 'Cần ít nhất 2 người chơi hoặc bật "Cho máy chơi vào chỗ trống".');
      }
      r.started = true;
      r.lastState = null;
      const chan = 'room:' + r.id;
      const pub = publicRoom(r);
      io.to(chan).emit('room', pub);
      io.to(chan).emit('g:start', pub);
      broadcastLobby();
    });

    socket.on('g:state', st => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || !r.started || r.hostId !== socket.id || !st || typeof st !== 'object') return;
      r.lastState = st;
      socket.to('room:' + r.id).emit('g:state', st);
    });

    socket.on('g:ui', ev => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || !r.started || r.hostId !== socket.id || !ev || typeof ev !== 'object') return;
      socket.to('room:' + r.id).emit('g:ui', ev);
    });

    socket.on('g:input', data => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || !r.started || !data || typeof data !== 'object') return;
      const seat = r.seats.findIndex(st => st && st.userId === socket.id);
      if (seat < 0) return;
      io.to(r.hostId).emit('g:input', { seat, data });
    });

    socket.on('g:end', () => {
      const u = users.get(socket.id);
      const r = u?.roomId ? rooms.get(u.roomId) : null;
      if (!r || r.hostId !== socket.id) return;
      r.started = false;
      r.lastState = null;
      io.to('room:' + r.id).emit('room', publicRoom(r));
      broadcastLobby();
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom(socket);
      if (users.delete(socket.id)) broadcastLobby();
    });
  });

  return io;
}

module.exports = attachHeoOnline;

