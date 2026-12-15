// Game mẫu công khai + dự án khởi đầu của khóa học mẫu.
// File dùng được cả trên trình duyệt (window.JoyTemplates) và Node (seed.js).
(function (root) {
  const num = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const txt = v => ({ shadow: { type: 'text', fields: { TEXT: v } } });
  const st = (type, fields, inputs, extra) => ({ type, ...(fields ? { fields } : {}), ...(inputs ? { inputs } : {}), ...(extra || {}) });
  function chain(list) {
    const items = list.filter(Boolean);
    if (!items.length) return undefined;
    const first = JSON.parse(JSON.stringify(items[0]));
    let cur = first;
    for (let i = 1; i < items.length; i++) {
      cur.next = { block: JSON.parse(JSON.stringify(items[i])) };
      cur = cur.next.block;
    }
    return first;
  }
  const hat = (type, fields, x, y, body) => {
    const b = { type, x, y, ...(fields ? { fields } : {}) };
    const c = chain(body || []);
    if (c) b.inputs = { DO: { block: c } };
    return b;
  };
  const ws = (blocks, variables) => ({ blocks: { languageVersion: 0, blocks }, ...(variables ? { variables } : {}) });
  const move = (s, axis, n) => st('jc_change_xy', { SPRITE: s, AXIS: axis }, { N: num(n) });
  const getScore = { block: { type: 'jc_score' } };
  const ifBlock = (op, a, b, body) => st('controls_if', null, {
    IF0: { block: { type: 'logic_compare', fields: { OP: op }, inputs: { A: a, B: b } } },
    DO0: { block: chain(body) },
  });
  const project = (scene, blocks, extra) => ({ version: 1, level: 2, scene, workspace: ws(blocks), ...(extra || {}) });

  const arrows = (s, step, x0, y0 = 170) => [
    hat('jc_on_key', { KEY: 'left' }, x0, y0, [move(s, 'x', -step)]),
    hat('jc_on_key', { KEY: 'right' }, x0, y0 + 120, [move(s, 'x', step)]),
    hat('jc_on_key', { KEY: 'up' }, x0, y0 + 240, [move(s, 'y', -step)]),
    hat('jc_on_key', { KEY: 'down' }, x0, y0 + 360, [move(s, 'y', step)]),
  ];

  // ---------- Game mẫu công khai (sân chơi) ----------
  const coinCollector = project(
    { bg: 'night', sprites: [
      { name: 'cat', label: 'Mèo', emoji: '🐱', x: 240, y: 290, size: 100 },
      { name: 'coin', label: 'Xu', emoji: '🪙', x: 240, y: 80, size: 80 },
    ] },
    [
      hat('jc_on_start', null, 20, 20, [st('jc_keep_inside', { SPRITE: 'cat' }), st('jc_say', { SPRITE: 'cat' }, { TEXT: txt('Nhặt 10 đồng xu nhé!') })]),
      ...arrows('cat', 20, 20, 200),
      hat('jc_every', { SEC: 1.5 }, 520, 20, [st('jc_clone_random', { SPRITE: 'coin' })]),
      hat('jc_on_collide', { A: 'cat', B: 'coin' }, 520, 160, [
        st('jc_add_score', null, { N: num(10) }),
        st('jc_delete', { SPRITE: 'coin' }),
        st('jc_play_sound', { SOUND: 'ting' }),
        ifBlock('GTE', getScore, num(100), [st('jc_win')]),
      ]),
    ]);

  const spaceDefender = project(
    { bg: 'space', sprites: [
      { name: 'rocket', label: 'Tên lửa', emoji: '🚀', x: 240, y: 320, size: 100 },
      { name: 'rock', label: 'Thiên thạch', emoji: '☄️', x: 240, y: -60, size: 90 },
      { name: 'bullet', label: 'Đạn', emoji: '🔥', x: 240, y: -60, size: 50 },
    ] },
    [
      hat('jc_on_start', null, 20, 20, [
        st('jc_keep_inside', { SPRITE: 'rocket' }),
        st('jc_set_lives', null, { N: num(3) }),
        st('jc_show_hide', { OP: 'hide', SPRITE: 'rock' }),
        st('jc_show_hide', { OP: 'hide', SPRITE: 'bullet' }),
        st('jc_set_velocity', { SPRITE: 'rock' }, { VX: num(0), VY: num(2.5) }),
        st('jc_set_velocity', { SPRITE: 'bullet' }, { VX: num(0), VY: num(-8) }),
      ]),
      hat('jc_on_key', { KEY: 'left' }, 20, 420, [move('rocket', 'x', -25)]),
      hat('jc_on_key', { KEY: 'right' }, 20, 540, [move('rocket', 'x', 25)]),
      hat('jc_on_key', { KEY: 'space' }, 20, 660, [
        st('jc_clone_xy', { SPRITE: 'bullet' }, { X: { shadow: { type: 'math_number', fields: { NUM: 240 } }, block: { type: 'jc_get_xy', fields: { SPRITE: 'rocket', AXIS: 'x' } } }, Y: num(290) }),
        st('jc_play_sound', { SOUND: 'jump' }),
      ]),
      hat('jc_every', { SEC: 1 }, 560, 20, [
        st('jc_clone_xy', { SPRITE: 'rock' }, { X: { shadow: { type: 'math_number', fields: { NUM: 240 } }, block: { type: 'math_random_int', inputs: { FROM: num(20), TO: num(460) } } }, Y: num(-20) }),
      ]),
      hat('jc_on_collide', { A: 'bullet', B: 'rock' }, 560, 170, [
        st('jc_delete', { SPRITE: 'rock' }), st('jc_delete', { SPRITE: 'bullet' }),
        st('jc_add_score', null, { N: num(10) }), st('jc_play_sound', { SOUND: 'boom' }),
        ifBlock('GTE', getScore, num(200), [st('jc_win')]),
      ]),
      hat('jc_on_collide', { A: 'rock', B: 'rocket' }, 560, 720, [
        st('jc_delete', { SPRITE: 'rock' }), st('jc_lose_life', null, { N: num(1) }), st('jc_play_sound', { SOUND: 'lose' }),
        ifBlock('LTE', { block: { type: 'jc_lives' } }, num(0), [st('jc_game_over')]),
      ]),
    ]);
  const walls = [[120, 40], [120, 80], [120, 120], [120, 160], [120, 200], [240, 320], [240, 280], [240, 240], [240, 200], [240, 160], [360, 40], [360, 80], [360, 120], [360, 160], [360, 200], [360, 240]];
  const mazeEscape = project(
    { bg: 'grass', sprites: [
      { name: 'cat', label: 'Mèo', emoji: '🐱', x: 40, y: 40, size: 70 },
      { name: 'flag', label: 'Cờ đích', emoji: '🏁', x: 440, y: 320, size: 80 },
      { name: 'wall', label: 'Tường', emoji: '🧱', x: -100, y: -100, size: 80 },
    ] },
    [
      hat('jc_on_start', null, 20, 20, [
        st('jc_keep_inside', { SPRITE: 'cat' }),
        ...walls.map(([x, y]) => st('jc_clone_xy', { SPRITE: 'wall' }, { X: num(x), Y: num(y) })),
        st('jc_say', { SPRITE: 'cat' }, { TEXT: txt('Tìm đường tới cờ đích!') }),
      ]),
      ...arrows('cat', 20, 520, 20),
      hat('jc_on_collide', { A: 'cat', B: 'wall' }, 520, 520, [
        st('jc_set_xy', { SPRITE: 'cat', AXIS: 'x' }, { N: num(40) }), st('jc_set_xy', { SPRITE: 'cat', AXIS: 'y' }, { N: num(40) }),
        st('jc_play_sound', { SOUND: 'lose' }), st('jc_say', { SPRITE: 'cat' }, { TEXT: txt('Ối! Về lại vạch xuất phát') }),
      ]),
      hat('jc_on_collide', { A: 'cat', B: 'flag' }, 520, 760, [st('jc_win')]),
    ]);

  const blank = project({ bg: 'night', sprites: [{ name: 'cat', label: 'Mèo', emoji: '🐱', x: 240, y: 180, size: 100 }] },
    [hat('jc_on_start', null, 30, 30, [st('jc_say', { SPRITE: 'cat' }, { TEXT: txt('Xin chào!') })])]);

  const pythonBlank = { version: 1, mode: 'python', level: 4, code: '# Viết chương trình Python của em ở đây\nten = "JoyCoder"\nfor i in range(3):\n    print("Xin chào", ten, i + 1)\n' };

  const cppBlank = { version: 1, mode: 'cpp', level: 4, code: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;                 // đọc một số từ ô Dữ liệu nhập\n    for (int i = 1; i <= n; i++) {\n        cout << "Xin chào lần " << i << endl;\n    }\n    return 0;\n}\n' };

  const TEMPLATES = [
    { id: 'coin', title: 'Nhặt xu', emoji: '🪙', desc: 'Sự kiện, di chuyển, va chạm, điểm', project: coinCollector },
    { id: 'space', title: 'Bắn thiên thạch', emoji: '🚀', desc: 'Hẹn giờ, bản sao, va chạm, số mạng', project: spaceDefender },
    { id: 'maze', title: 'Thoát mê cung', emoji: '🏁', desc: 'Điều khiển, va chạm tường, chiến thắng', project: mazeEscape },
    { id: 'blank', title: 'Dự án trống', emoji: '✨', desc: 'Tự làm game của em', project: blank },
    { id: 'python', title: 'Python thuần', emoji: '🐍', desc: 'Viết code Python, in kết quả', project: pythonBlank },
    { id: 'cpp', title: 'C++ thuần', emoji: '⚙️', desc: 'cin/cout, printf/scanf, vector, map, sort – luyện thi HSG, chuyên Tin', project: cppBlank },
  ];

  // ---------- Dự án khởi đầu của khóa học mẫu ----------
  const catCoinScene = { bg: 'night', sprites: [
    { name: 'cat', label: 'Mèo', emoji: '🐱', x: 240, y: 290, size: 100 },
    { name: 'coin', label: 'Xu', emoji: '🪙', x: 240, y: 100, size: 80 },
  ] };
  const COURSE_STARTERS = {
    l1: project({ bg: 'night', sprites: [catCoinScene.sprites[0]] }, [
      hat('jc_on_key', { KEY: 'left' }, 20, 20, [move('cat', 'x', -20)]),
    ], { level: 2, toolbox: ['Sự kiện', 'Chuyển động', 'Hiển thị'] }),
    l2: project(catCoinScene, [
      ...arrows('cat', 20, 20, 20),
      hat('jc_on_collide', { A: 'cat', B: 'coin' }, 420, 20, []),
    ], { level: 2, toolbox: ['Sự kiện', 'Chuyển động', 'Hiển thị', 'Trò chơi', 'Âm thanh'] }),
    l3: project(catCoinScene, [
      ...arrows('cat', 20, 20, 20),
      hat('jc_on_collide', { A: 'cat', B: 'coin' }, 420, 20, [st('jc_add_score', null, { N: num(10) }), st('jc_delete', { SPRITE: 'coin' }), st('jc_play_sound', { SOUND: 'ting' })]),
    ], { level: 2, toolbox: ['Sự kiện', 'Hẹn giờ', 'Chuyển động', 'Hiển thị', 'Trò chơi', 'Âm thanh'] }),
    l5: { version: 1, mode: 'cpp', level: 4, code: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // In bảng nhân 3: từ "3 x 1 = 3" đến "3 x 10 = 30"\n    for (int i = 1; i <= 10; i++) {\n        // viết lệnh cout ở đây\n    }\n    return 0;\n}\n' },
    l4: { version: 1, mode: 'python', level: 4, code: '# In bảng nhân 2: từ "2 x 1 = 2" đến "2 x 10 = 20"\nfor i in range(1, 11):\n    pass  # thay dòng này bằng lệnh print\n' },
  };

  const api = { TEMPLATES, COURSE_STARTERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JoyTemplates = api;
})(typeof self !== 'undefined' ? self : this);
