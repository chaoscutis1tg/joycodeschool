// Tự kiểm tra bài (mục 6.8 đề án): kiểm tra cấu trúc (khối / mẫu code) và kết quả in ra.
// Kết quả chỉ dùng để tính tiến độ tự học; điểm chính thức do giáo viên chấm.
//
// Định dạng một tiêu chí:
//   { kind: 'block',  type: 'jc_on_collide', min: 1, msg: 'Có khối khi Mèo chạm Xu', hint: '…', t: 125 }
//   { kind: 'code',   pattern: 'add_score\\(10\\)', msg: 'Cộng 10 điểm', hint: '…' }
//   { kind: 'output', stdin: [], expected: '2 x 1 = 2\n…', msg: 'In đúng bảng nhân 2', hint: '…' }
//   (t = giây trong video để "xem lại từ …")

export async function runChecks(checks, studio) {
  const items = [];
  const code = studio.effectiveCode();
  for (const c of checks || []) {
    let ok = false;
    try {
      if (c.kind === 'block') {
        const n = studio.countBlocks(c.type);
        if (n === null) ok = c.pattern ? new RegExp(c.pattern, 'm').test(code) : true; // code đã sửa tay: dùng mẫu code nếu có
        else ok = n >= (c.min || 1);
      } else if (c.kind === 'code') {
        ok = new RegExp(c.pattern, 'm').test(stripComments(code));
      } else if (c.kind === 'output') {
        const r = await studio.runPlainCurrent(c.stdin || []);
        if (r.type === 'error') { items.push({ ok: false, msg: c.msg, hint: 'Chương trình đang báo lỗi: ' + (r.friendly || r.raw), t: c.t }); continue; }
        ok = norm((r.prints || []).join('\n')) === norm(c.expected || '');
      }
    } catch (e) { ok = false; }
    items.push({ ok, msg: c.msg || 'Tiêu chí', hint: ok ? '' : (c.hint || ''), t: c.t });
  }
  return { ok: items.length > 0 && items.every(i => i.ok), items };
}

function norm(s) { return String(s).split('\n').map(l => l.replace(/\s+$/, '')).join('\n').trim(); }
function stripComments(code) { return code.split('\n').map(l => l.replace(/\s+#.*$/, '').replace(/^\s*#.*$/, '')).join('\n'); }
