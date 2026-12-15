export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch('/api/v1' + path, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.');
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* không có nội dung */ }
  if (!res.ok) throw new ApiError(res.status, data.error || 'Có lỗi xảy ra.');
  return data;
}
