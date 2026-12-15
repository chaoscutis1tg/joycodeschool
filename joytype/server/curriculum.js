// Chương trình 120 bài / 6 thế giới (GDD mục 3.1, 4.1). Dữ liệu này được nạp vào bảng lessons khi khởi tạo;
// sau đó đội nội dung sửa trong trang Quản trị (CMS), không cần sửa code.

const WORLDS = [
  { id: 1, code: 'keyboard-island', name_vi: 'Đảo Bàn Phím', name_en: 'Keyboard Island', level: 'Starter', description: 'Tư thế, làm quen bàn phím, hàng phím cơ sở', color: '#ffb020' },
  { id: 2, code: 'snow-mountain', name_vi: 'Núi Tuyết', name_en: 'Snow Mountain', level: 'Basic', description: 'Hàng phím trên, hàng dưới, phối hợp ngón', color: '#3fa2e8' },
  { id: 3, code: 'mystery-jungle', name_vi: 'Rừng Bí Ẩn', name_en: 'Mystery Jungle', level: 'Elementary', description: 'Từ đơn, từ ghép, từ vựng song ngữ', color: '#2fae5a' },
  { id: 4, code: 'ocean-kingdom', name_vi: 'Vương quốc Đại Dương', name_en: 'Ocean Kingdom', level: 'Intermediate', description: 'Câu, dấu câu, chữ hoa và số', color: '#1e88c7' },
  { id: 5, code: 'dragon-kingdom', name_vi: 'Vương quốc Rồng', name_en: 'Dragon Kingdom', level: 'Advanced', description: 'Đoạn văn, tốc độ và phản xạ', color: '#e0533f' },
  { id: 6, code: 'galaxy-champion', name_vi: 'Nhà vô địch Ngân Hà', name_en: 'Galaxy Champion', level: 'Expert', description: 'Bài tổng hợp, thi đấu, kỹ năng nâng cao', color: '#7c5cff' },
];

const GAMES = [
  { code: 'g1', name_vi: 'Phiêu lưu Đảo Phím', name_en: 'Keyboard Island', skill: 'Nhận diện phím', input_mode: 'key' },
  { code: 'g2', name_vi: 'Ếch nhảy lá sen', name_en: 'Jumping Frog', skill: 'Hàng phím', input_mode: 'key' },
  { code: 'g3', name_vi: 'Xưởng Robot', name_en: 'Robot Factory', skill: 'Chuỗi phím', input_mode: 'key' },
  { code: 'g4', name_vi: 'Đua xe gõ phím', name_en: 'Typing Racing', skill: 'Tốc độ và chính xác', input_mode: 'text' },
  { code: 'g5', name_vi: 'Chiến đấu vũ trụ', name_en: 'Space Defender', skill: 'Gõ từ phản xạ', input_mode: 'text' },
];

const HOME_WORDS = 'sad lad fall glad ask flask dash salad half gas hall lash flag has shall add dad all lag jag sash'.split(' ');
const W1K = ['fj', 'dk', 'fjdk', 'sl', 'a;', 'asdf', 'jkl;', 'asdfjkl;', 'gh', 'asdfghjkl;'];
const W2NEW = ['ei', 'ru', 'ty', 'wo', 'qp', 'cm', 'vn', 'bx', 'z,', './'];
const HOME = 'asdfghjkl;';

const VI_WORDS = ('mẹ bố bà ông em anh chị cô thầy bạn nhà cửa sách vở bút bàn ghế lớp trường học chơi vui mèo chó gà vịt cá chim ong bướm hoa lá cây quả táo cam chuối xoài dưa nho mưa nắng gió mây trời biển sông núi rừng đảo xanh đỏ vàng tím trắng đen hồng nhanh chậm cao thấp to nhỏ đẹp ngoan giỏi chăm bánh sữa cơm canh phở kẹo tàu xe máy bay sao trăng thỏ voi khỉ rùa cua tôm phím chuột').split(' ')
  .concat(['ngôi sao', 'mặt trăng', 'mặt trời', 'con thỏ', 'con voi', 'bàn phím', 'máy tính', 'gõ phím', 'ngón tay', 'cầu vồng', 'khủng long', 'siêu nhân', 'kho báu', 'phi thuyền', 'tàu ngầm', 'công chúa', 'hiệp sĩ', 'lâu đài', 'rồng lửa', 'tên lửa', 'màn hình', 'cá heo', 'sư tử', 'hươu cao cổ']);
const EN_WORDS = 'cat dog sun map cup red blue tree fish bird book desk pen home star moon rain wind cake milk frog duck bear lion apple grape lemon mango green happy smile jump run play read write school friend family robot rocket planet ocean island jungle dragon castle garden flower rainbow monkey rabbit turtle pencil window yellow purple orange banana keyboard computer finger treasure dinosaur teacher brother sister mother father winter summer spring travel music dance paint light quick brave kind clever'.split(' ');
const VI_SENT = ['Em yêu bố mẹ.', 'Hôm nay trời nắng đẹp.', 'Con mèo nằm trên ghế.', 'Bé đi học lúc 7 giờ.', 'Lớp em có 35 bạn.', 'Mẹ mua 3 quả táo đỏ.', 'Chú ếch nhảy qua lá sen.', 'Robot nhỏ biết gõ phím.', 'Hà Nội là thủ đô của Việt Nam.', 'Em gõ phím bằng 10 ngón tay.', 'Biển xanh có nhiều cá.', 'Bạn Lan hát rất hay!', 'Bạn có thích đọc sách không?', 'Chúng em trồng 5 cây hoa.', 'Tàu vũ trụ bay lên mặt trăng.', 'Khủng long sống từ rất lâu.', 'Ông kể chuyện cổ tích.', 'Mùa hè, cả nhà đi biển.', 'Em ngồi thẳng lưng khi học.', 'Chú chó nhỏ vẫy đuôi.', 'Cầu vồng có 7 màu.', 'Bé uống sữa mỗi sáng.', 'Học vui, chơi càng vui!', 'Ngày mai em sẽ cố gắng hơn.', 'Mèo con đang chơi trong vườn hoa.', 'Cả lớp có 12 bạn nữ và 15 bạn nam.', 'Joy và Mia cùng khám phá đảo bàn phím.', 'Botty là chú robot rất thông minh.'];
const EN_SENT = ['I love my family.', 'The sun is bright today.', 'My cat sleeps on the chair.', 'I go to school at 7 am.', 'There are 35 kids in my class.', 'Mom buys 3 red apples.', 'The frog jumps on a lily pad.', 'A little robot can type.', 'London is a big city.', 'I type with 10 fingers.', 'The sea is blue and deep.', 'Lan sings very well!', 'Do you like reading books?', 'We plant 5 small trees.', 'The rocket flies to the moon.', 'Dinosaurs lived long ago.', 'Grandpa tells a fun story.', 'In summer, we go to the beach.', 'Sit up straight when you type.', 'The puppy wags its tail.', 'A rainbow has 7 colors.', 'I drink milk every morning.', 'Learning is fun, playing is fun!', 'Tomorrow I will try harder.', 'The kitten plays in the garden.', 'Our class has 12 girls and 15 boys.', 'Joy and Mia explore Keyboard Island.', 'Botty is a very smart robot.'];

const BASE_WPM = [6, 9, 12, 15, 20, 25];

function rng(seed) {
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 7;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (a, r) => a[Math.floor(r() * a.length)];
function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function drill(keys, newK, len, r) {
  const out = []; let n = 0;
  while (n < len) {
    const g = 2 + Math.floor(r() * 3); let s = '';
    for (let i = 0; i < g; i++) s += (newK && r() < 0.6) ? pick([...newK], r) : pick([...keys], r);
    out.push(s); n += g + 1;
  }
  return out.join(' ');
}
function keyNames(s) {
  return [...s].map(c => c === ';' ? 'chấm phẩy' : c === ',' ? 'phẩy' : c === '.' ? 'chấm' : c === '/' ? 'gạch chéo' : c.toUpperCase()).join(', ');
}
function gameFor(w, n) {
  if (w === 1) return n % 5 === 0 ? 'g3' : n % 2 ? 'g1' : 'g2';
  if (w === 2) return ['g1', 'g2', 'g3'][n % 3];
  if (w === 3) return n % 2 ? 'g5' : 'g4';
  if (w === 4) return n % 3 === 0 ? 'g5' : 'g4';
  if (w === 5) return n % 2 ? 'g4' : 'g5';
  return n === 20 ? 'g4' : n % 2 ? 'g5' : 'g4';
}

function buildLesson(w, n) {
  const r = rng(w * 1000 + n * 7);
  const L = { id: `${w}-${n}`, world_id: w, num: n, game: gameFor(w, n), target_wpm: BASE_WPM[w - 1], new_keys: '' };
  if (w === 1) {
    L.input_mode = 'key';
    if (n <= 10) {
      const keys = W1K[n - 1]; const prev = new Set(W1K.slice(0, n - 1).join(''));
      const nk = [...keys].filter(c => !prev.has(c)).join('');
      L.new_keys = nk || keys;
      L.title_vi = nk ? `Phím ${keyNames(nk)}` : `Ôn tập ${keyNames(keys)}`;
      L.title_en = nk ? `Keys ${nk.toUpperCase().split('').join(' ')}` : `Review ${keys.toUpperCase()}`;
      L.goal = n === 1 ? 'Ngồi thẳng lưng, đặt hai ngón trỏ lên F và J (có gờ nổi), gõ chính xác trước, nhanh sau.' : `Dùng đúng ngón cho phím ${keyNames(L.new_keys)}, giữ tay trên hàng cơ sở.`;
      L.content = { text: drill(keys, nk, 22 + n * 2, r) };
    } else {
      L.title_vi = `Từ hàng phím cơ sở ${n - 10}`; L.title_en = `Home row words ${n - 10}`;
      L.goal = 'Gõ các từ chỉ dùng hàng phím cơ sở, ngón cái nhấn Space.';
      L.content = { text: shuffle(HOME_WORDS, r).slice(0, 5 + Math.floor((n - 10) / 2)).join(' ') };
    }
  } else if (w === 2) {
    L.input_mode = 'key';
    if (n <= 10) {
      const nk = W2NEW[n - 1]; const keys = HOME + W2NEW.slice(0, n).join('');
      L.new_keys = nk; L.title_vi = `Phím ${keyNames(nk)}`; L.title_en = `Keys ${nk.toUpperCase().split('').join(' ')}`;
      L.goal = `Với tới phím ${keyNames(nk)} rồi đưa ngón về hàng cơ sở ngay.`;
      L.content = { text: drill(keys, nk, 26 + n * 2, r) };
    } else {
      L.title_vi = `Từ khắp bàn phím ${n - 10}`; L.title_en = `All-row words ${n - 10}`;
      L.goal = 'Phối hợp cả ba hàng phím trong từ tiếng Anh ngắn.';
      L.content = { text: shuffle(EN_WORDS.filter(x => /^[a-z]+$/.test(x)), r).slice(0, 6 + Math.floor((n - 10) / 2)).join(' ') };
    }
  } else {
    L.input_mode = 'text';
    if (w === 3) {
      const pickWords = list => { const srt = list.slice().sort((a, b) => a.length - b.length); const st = Math.floor((n - 1) / 19 * (srt.length - 24)); return shuffle(srt.slice(st, st + 24), r).slice(0, 10 + Math.floor(n / 4)); };
      L.title_vi = `Từ vựng ${n}`; L.title_en = `Vocabulary ${n}`; L.goal = 'Gõ đúng từng từ, tiếng Việt có dấu dùng Telex hoặc VNI.';
      L.content = { vi: pickWords(VI_WORDS), en: pickWords(EN_WORDS) };
    } else if (w === 4) {
      const k = 2 + Math.floor(n / 8);
      L.title_vi = `Câu và dấu câu ${n}`; L.title_en = `Sentences ${n}`; L.goal = 'Chú ý chữ hoa (Shift tay đối diện), số và dấu câu.';
      const idx = shuffle([...Array(VI_SENT.length).keys()], r).slice(0, k);
      L.content = { vi: idx.map(i => VI_SENT[i]).join(' ').split(' '), en: idx.map(i => EN_SENT[i]).join(' ').split(' ') };
    } else if (w === 5) {
      const k = 4 + Math.floor(n / 7);
      L.title_vi = `Đoạn văn ${n}`; L.title_en = `Paragraph ${n}`; L.goal = 'Giữ nhịp gõ đều trong đoạn văn dài, không vội.';
      const idx = shuffle([...Array(VI_SENT.length).keys()], r).slice(0, k);
      L.content = { vi: idx.map(i => VI_SENT[i]).join(' ').split(' '), en: idx.map(i => EN_SENT[i]).join(' ').split(' ') };
    } else {
      const idx = shuffle([...Array(VI_SENT.length).keys()], r).slice(0, 3);
      L.title_vi = n === 20 ? 'Trận chung kết Ngân Hà' : `Thử thách ${n}`; L.title_en = n === 20 ? 'Galaxy Final' : `Challenge ${n}`;
      L.goal = 'Tổng hợp mọi kỹ năng: từ, câu, số, dấu câu với tốc độ cao.';
      L.content = {
        vi: shuffle(idx.map(i => VI_SENT[i]).join(' ').split(' ').concat(shuffle(VI_WORDS, r).slice(0, 8)), r),
        en: shuffle(idx.map(i => EN_SENT[i]).join(' ').split(' ').concat(shuffle(EN_WORDS, r).slice(0, 8)), r),
      };
    }
  }
  return L;
}

function allLessons() {
  const out = [];
  for (let w = 1; w <= 6; w++) for (let n = 1; n <= 20; n++) out.push(buildLesson(w, n));
  return out;
}

module.exports = { WORLDS, GAMES, BASE_WPM, allLessons, VI_WORDS, EN_WORDS, VI_SENT, EN_SENT, W1K, HOME, rng, shuffle, drill };
