const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const WORDS = require('./words');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// ---------- إعدادات اللعبة ----------
const TURN_SECONDS = 80;     // مدة دور الرسم
const ROUNDS = 3;            // عدد الجولات (كل لاعب يرسم مرة في كل جولة)
const MAX_PLAYERS = 12;
const BREAK_MS = 5000;       // الاستراحة بين الأدوار
const GAME_OVER_MS = 12000;  // الانتظار بعد نهاية اللعبة
const MAX_STROKES = 30000;

const rooms = new Map();

// ---------- أدوات مساعدة ----------
// توحيد النص العربي عند مقارنة التخمين: حذف التشكيل وتوحيد الألف والتاء المربوطة والياء
const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();

const shuffle = (arr) => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const clean = (s, max) => String(s || '').replace(/[<>]/g, '').trim().slice(0, max);

function getRoom(id) {
  if (!rooms.has(id)) {
    rooms.set(id, {
      id,
      players: new Map(),
      state: 'waiting', // waiting | drawing | between
      round: 0,
      queue: [],
      drawer: null,
      word: '',
      revealed: [],
      strokes: [],
      used: new Set(),
      endsAt: 0,
      timers: [],
      startPending: false,
    });
  }
  return rooms.get(id);
}

function clearTimers(r) {
  r.timers.forEach(clearTimeout);
  r.timers = [];
}

function playersList(r) {
  return [...r.players.entries()].map(([id, p]) => ({
    id,
    name: p.name,
    score: p.score,
    guessed: p.guessed,
    drawing: id === r.drawer && r.state === 'drawing',
  }));
}

const emitPlayers = (r) => io.to(r.id).emit('players', playersList(r));
const say = (r, text, kind) => io.to(r.id).emit('chat', { system: true, text, kind });

function hintArray(r) {
  return [...r.word].map((ch, i) => (ch === ' ' ? ' ' : r.revealed.includes(i) ? ch : '_'));
}

function pickWord(r) {
  if (r.used.size >= WORDS.length) r.used.clear();
  let w;
  do {
    w = WORDS[Math.floor(Math.random() * WORDS.length)];
  } while (r.used.has(w));
  r.used.add(w);
  return w;
}

function turnInfo(r) {
  return {
    drawer: r.drawer,
    drawerName: r.players.get(r.drawer)?.name || '',
    round: r.round,
    rounds: ROUNDS,
    ms: Math.max(0, r.endsAt - Date.now()),
    hint: hintArray(r),
  };
}

// ---------- سير اللعبة ----------
function scheduleStart(r, delay = 3000) {
  if (r.startPending || r.state !== 'waiting' || r.players.size < 2) return;
  r.startPending = true;
  setTimeout(() => {
    r.startPending = false;
    if (r.state === 'waiting' && r.players.size >= 2) startGame(r);
  }, delay);
}

function startGame(r) {
  r.round = 0;
  r.queue = [];
  r.used.clear();
  for (const p of r.players.values()) p.score = 0;
  say(r, 'بدأت اللعبة! بالتوفيق للجميع', 'info');
  nextTurn(r);
}

function nextTurn(r) {
  clearTimers(r);

  if (r.players.size < 2) {
    toWaiting(r);
    return;
  }

  if (r.queue.length === 0) {
    r.round += 1;
    if (r.round > ROUNDS) return endGame(r);
    r.queue = shuffle([...r.players.keys()]);
  }

  let drawer = null;
  while (r.queue.length) {
    const id = r.queue.shift();
    if (r.players.has(id)) {
      drawer = id;
      break;
    }
  }
  if (!drawer) return nextTurn(r);

  r.state = 'drawing';
  r.drawer = drawer;
  r.word = pickWord(r);
  r.revealed = [];
  r.strokes = [];
  r.endsAt = Date.now() + TURN_SECONDS * 1000;
  for (const p of r.players.values()) p.guessed = false;

  io.to(r.id).emit('turn', turnInfo(r));
  io.to(drawer).emit('word', r.word);
  emitPlayers(r);

  r.timers.push(setTimeout(() => endTurn(r, 'time'), TURN_SECONDS * 1000));
  [0.4, 0.7].forEach((f) =>
    r.timers.push(setTimeout(() => revealLetter(r), TURN_SECONDS * 1000 * f))
  );
}

function revealLetter(r) {
  if (r.state !== 'drawing') return;
  const letters = [...r.word]
    .map((ch, i) => i)
    .filter((i) => r.word[i] !== ' ' && !r.revealed.includes(i));
  // لا نكشف إذا بقي حرفان أو أقل
  if (letters.length <= 2) return;
  r.revealed.push(letters[Math.floor(Math.random() * letters.length)]);
  io.to(r.id).emit('hint', hintArray(r));
}

function endTurn(r, reason) {
  if (r.state !== 'drawing') return;
  clearTimers(r);
  r.state = 'between';
  io.to(r.id).emit('turnEnd', { word: r.word, reason });
  emitPlayers(r);
  r.timers.push(setTimeout(() => nextTurn(r), BREAK_MS));
}

function endGame(r) {
  clearTimers(r);
  const ranking = playersList(r)
    .sort((a, b) => b.score - a.score)
    .map((p) => ({ name: p.name, score: p.score }));
  r.state = 'waiting';
  r.drawer = null;
  r.word = '';
  io.to(r.id).emit('gameOver', { ranking });
  emitPlayers(r);
  r.timers.push(
    setTimeout(() => {
      if (r.players.size >= 2) startGame(r);
      else toWaiting(r);
    }, GAME_OVER_MS)
  );
}

function toWaiting(r) {
  clearTimers(r);
  r.state = 'waiting';
  r.drawer = null;
  r.word = '';
  io.to(r.id).emit('state', { state: 'waiting' });
  emitPlayers(r);
}

// ---------- الاتصال ----------
io.on('connection', (socket) => {
  let room = null;

  socket.on('join', (data) => {
    if (room) return;
    const name = clean(data && data.name, 16) || 'لاعب';
    const roomId = clean(data && data.room, 20) || 'عام';
    const r = getRoom(roomId);

    if (r.players.size >= MAX_PLAYERS) {
      socket.emit('err', 'الغرفة ممتلئة، جرّب غرفة أخرى');
      return;
    }

    room = r;
    socket.join(r.id);
    r.players.set(socket.id, { name, score: 0, guessed: false });

    socket.emit('joined', {
      id: socket.id,
      room: r.id,
      state: r.state,
      turn: r.state === 'drawing' ? turnInfo(r) : null,
      strokes: r.strokes,
    });
    if (r.state === 'drawing' && r.drawer === socket.id) socket.emit('word', r.word);

    say(r, `${name} انضم للغرفة`, 'info');
    emitPlayers(r);
    scheduleStart(r);
  });

  socket.on('draw', (d) => {
    const r = room;
    if (!r || r.state !== 'drawing' || r.drawer !== socket.id || !d) return;
    const ok = ['x0', 'y0', 'x1', 'y1'].every((k) => typeof d[k] === 'number' && d[k] >= 0 && d[k] <= 1);
    if (!ok || typeof d.c !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(d.c)) return;
    const s = Math.min(60, Math.max(1, Number(d.s) || 6));
    const seg = { x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, c: d.c, s };
    if (r.strokes.length < MAX_STROKES) r.strokes.push(seg);
    socket.to(r.id).emit('draw', seg);
  });

  socket.on('clear', () => {
    const r = room;
    if (!r || r.state !== 'drawing' || r.drawer !== socket.id) return;
    r.strokes = [];
    io.to(r.id).emit('clear');
  });

  socket.on('chat', (raw) => {
    const r = room;
    if (!r) return;
    const text = clean(raw, 100);
    if (!text) return;
    const p = r.players.get(socket.id);
    if (!p) return;

    const knowsWord = r.state === 'drawing' && (r.drawer === socket.id || p.guessed);

    // تخمين صحيح
    if (r.state === 'drawing' && r.drawer !== socket.id && !p.guessed) {
      if (norm(text) === norm(r.word)) {
        const remaining = Math.max(0, r.endsAt - Date.now()) / 1000;
        const gain = 50 + Math.round(remaining * 1.5);
        p.guessed = true;
        p.score += gain;
        const drawer = r.players.get(r.drawer);
        if (drawer) drawer.score += 20;
        say(r, `${p.name} خمّن الكلمة! (+${gain})`, 'ok');
        emitPlayers(r);

        const guessers = [...r.players.entries()].filter(([id]) => id !== r.drawer);
        if (guessers.every(([, pl]) => pl.guessed)) endTurn(r, 'all');
        return;
      }
    }

    const msg = { name: p.name, text, hidden: knowsWord };
    if (knowsWord) {
      // من يعرف الكلمة يتحدث مع من يعرفها فقط، حتى لا يُسرَّب الجواب
      for (const [id, pl] of r.players) {
        if (id === r.drawer || pl.guessed) io.to(id).emit('chat', msg);
      }
    } else {
      io.to(r.id).emit('chat', msg);
    }
  });

  socket.on('disconnect', () => {
    const r = room;
    if (!r) return;
    const p = r.players.get(socket.id);
    r.players.delete(socket.id);
    if (p) say(r, `${p.name} غادر الغرفة`, 'info');

    if (r.players.size === 0) {
      clearTimers(r);
      rooms.delete(r.id);
      return;
    }

    emitPlayers(r);

    if (r.state === 'drawing' && r.drawer === socket.id) {
      endTurn(r, 'left');
    } else if (r.players.size < 2 && r.state !== 'waiting') {
      toWaiting(r);
    }
  });
});

// صفحة غير موجودة
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`اللعبة تعمل على المنفذ ${PORT}`));
