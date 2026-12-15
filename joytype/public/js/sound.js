let AC = null;
let enabled = true;
export const setSound = on => { enabled = !!on; };

export function sfx(t) {
  if (!enabled) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const tone = (f, d, type = 'sine', v = 0.08, at = 0) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(v, AC.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + at + d);
      o.connect(g).connect(AC.destination); o.start(AC.currentTime + at); o.stop(AC.currentTime + at + d + 0.02);
    };
    if (t === 'ok') tone(880, 0.08, 'triangle', 0.06);
    else if (t === 'err') tone(170, 0.16, 'square', 0.035);
    else if (t === 'pop') { tone(520, 0.12, 'triangle', 0.08); tone(1040, 0.1, 'sine', 0.05, 0.05); }
    else if (t === 'tick') tone(600, 0.1, 'sine', 0.06);
    else if (t === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, i * 0.12));
    else if (t === 'lose') [392, 330, 262].forEach((f, i) => tone(f, 0.2, 'triangle', 0.07, i * 0.15));
    else if (t === 'coin') { tone(988, 0.08, 'square', 0.04); tone(1319, 0.16, 'square', 0.04, 0.08); }
  } catch (e) { /* trình duyệt chặn âm thanh */ }
}
