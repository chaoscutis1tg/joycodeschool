// JOYCODER C++ runtime: cấp phát bộ nhớ, cin/cout, printf/scanf, Game SDK và các hàm xuất cho JavaScript.
// Được biên dịch sẵn một lần thành runtime.o rồi liên kết với chương trình của học sinh.
#include "joycoder.h"

#define JC_EXPORT(name) extern "C" __attribute__((export_name(#name)))
extern "C" {
JC_IMPORT(js_op_set) void js_op_set(int h, int f, double v);
JC_IMPORT(js_op_clone) void js_op_clone(int src, int nh, double x, double y);
JC_IMPORT(js_op_delete) void js_op_delete(int h);
JC_IMPORT(js_op_say) void js_op_say(int h, const char* p, int len, double secs);
JC_IMPORT(js_op_costume) void js_op_costume(int h, const char* p, int len);
JC_IMPORT(js_op_score) void js_op_score(double v);
JC_IMPORT(js_op_lives) void js_op_lives(double v);
JC_IMPORT(js_op_end) void js_op_end(int kind);
JC_IMPORT(js_op_sound) void js_op_sound(const char* p, int len);
JC_IMPORT(js_reg) void js_reg(int kind, int idx, int a, int b, double sec, const char* p, int len);
void __wasm_call_ctors(void);
extern unsigned char __heap_base;
}
// main() của học sinh: clang đặt tên __main_void (int main()) hoặc __main_argc_argv (int main(int, char**))
extern "C" int __main_void() __attribute__((weak));
extern "C" int __main_argc_argv(int, char**) __attribute__((weak));

// ================= Bộ nhớ =================
namespace {
struct Blk { size_t size; Blk* next; };
unsigned char* g_brk = nullptr;
unsigned char* g_end = nullptr;
Blk* g_free = nullptr;
const size_t MAX_MEM = 256u * 1024 * 1024;
}
extern "C" void* malloc(size_t n) {
  if (n == 0) n = 1;
  n = (n + 15) & ~(size_t)15;
  Blk** pp = &g_free;
  for (Blk* b = g_free; b; pp = &b->next, b = b->next) {
    if (b->size >= n) { *pp = b->next; return (unsigned char*)b + 16; }
  }
  if (!g_brk) { g_brk = (unsigned char*)(((size_t)&__heap_base + 15) & ~(size_t)15); g_end = (unsigned char*)(__builtin_wasm_memory_size(0) * 65536); }
  size_t need = n + 16;
  while (g_brk + need > g_end) {
    if ((size_t)g_end >= MAX_MEM) __builtin_trap();  // hết bộ nhớ
    if (__builtin_wasm_memory_grow(0, 16) == (size_t)-1) __builtin_trap();
    g_end += 16 * 65536;
  }
  Blk* b = (Blk*)g_brk; b->size = n; g_brk += need;
  return (unsigned char*)b + 16;
}
extern "C" void free(void* p) {
  if (!p) return;
  Blk* b = (Blk*)((unsigned char*)p - 16);
  b->next = g_free; g_free = b;
}
extern "C" void* memcpy(void* d, const void* s, size_t n) { unsigned char* a = (unsigned char*)d; const unsigned char* b = (const unsigned char*)s; while (n--) *a++ = *b++; return d; }
extern "C" void* memmove(void* d, const void* s, size_t n) {
  unsigned char* a = (unsigned char*)d; const unsigned char* b = (const unsigned char*)s;
  if (a < b) while (n--) *a++ = *b++; else { a += n; b += n; while (n--) *--a = *--b; } return d;
}
extern "C" void* memset(void* d, int c, size_t n) { unsigned char* a = (unsigned char*)d; while (n--) *a++ = (unsigned char)c; return d; }
extern "C" int memcmp(const void* x, const void* y, size_t n) { const unsigned char* a = (const unsigned char*)x; const unsigned char* b = (const unsigned char*)y; for (; n; n--, a++, b++) if (*a != *b) return *a - *b; return 0; }
extern "C" size_t strlen(const char* s) { size_t n = 0; while (s[n]) n++; return n; }
extern "C" int strcmp(const char* a, const char* b) { while (*a && *a == *b) { a++; b++; } return (unsigned char)*a - (unsigned char)*b; }
extern "C" void abort() { __builtin_trap(); }
extern "C" int __cxa_atexit(void (*)(void*), void*, void*) { return 0; }
extern "C" void __cxa_pure_virtual() { __builtin_trap(); }
void* __dso_handle = nullptr;
void* operator new(size_t n) { return malloc(n); }
void* operator new[](size_t n) { return malloc(n); }
void operator delete(void* p) noexcept { free(p); }
void operator delete[](void* p) noexcept { free(p); }
void operator delete(void* p, size_t) noexcept { free(p); }
void operator delete[](void* p, size_t) noexcept { free(p); }

// ================= Số thực ↔ chữ =================
namespace std {
ostream cout;
ostream cerr;
istream cin;

static double p10(int e) { double r = 1; if (e >= 0) while (e--) r *= 10; else while (e++) r /= 10; return r; }
static string fixed_str(double v, int prec) {
  if (prec > 15) prec = 15;
  string out; if (v < 0) { out.push_back('-'); v = -v; }
  double scaled = v * p10(prec) + 0.5;
  if (scaled >= 9.0e18) { // quá lớn: in phần nguyên gần đúng
    int e = 0; while (v >= 10) { v /= 10; e++; }
    string s = __fmt_double(v, 6, false); out += s; out += "e+"; out += to_string(e); return out;
  }
  unsigned long long n = (unsigned long long)scaled, m = 1;
  for (int i = 0; i < prec; i++) m *= 10;
  out += to_string((long long)(n / m));
  if (prec > 0) {
    out.push_back('.');
    string fr = to_string((long long)(n % m));
    for (int i = (int)fr.size(); i < prec; i++) out.push_back('0');
    out += fr;
  }
  return out;
}
string __fmt_double(double v, int prec, bool fixed) {
  if (v != v) return "nan";
  if (v == 1.0 / 0.0) return "inf";
  if (v == -1.0 / 0.0) return "-inf";
  if (fixed) return fixed_str(v, prec);
  if (prec <= 0) prec = 1;
  if (v == 0) return "0";
  bool neg = v < 0; double a = neg ? -v : v;
  int e = (int)floor(log10(a));
  if (a / p10(e) >= 10) e++; else if (a / p10(e) < 1) e--;
  string s;
  if (e < -5 || e >= prec) {
    double mant = a / p10(e);
    s = fixed_str(mant, prec - 1);
    if (s.size() >= 2 && s[0] == '1' && s[1] == '0' && s.find('.') == 2) { e++; s = fixed_str(a / p10(e), prec - 1); }
    if (s.find('.') != string::npos) { while (s.back() == '0') s.pop_back(); if (s.back() == '.') s.pop_back(); }
    s += e < 0 ? "e-" : "e+"; int ae = e < 0 ? -e : e; if (ae < 10) s.push_back('0'); s += to_string(ae);
  } else {
    s = fixed_str(a, prec - 1 - e);
    if (s.find('.') != string::npos) { while (s.back() == '0') s.pop_back(); if (s.back() == '.') s.pop_back(); }
  }
  return neg ? "-" + s : s;
}
double __parse_double(const char* s, const char** end) {
  const char* p = s; bool neg = false; double r = 0;
  if (*p == '-' || *p == '+') neg = *p++ == '-';
  bool any = false;
  while (*p >= '0' && *p <= '9') { r = r * 10 + (*p++ - '0'); any = true; }
  if (*p == '.') { p++; double f = 0.1; while (*p >= '0' && *p <= '9') { r += (*p++ - '0') * f; f /= 10; any = true; } }
  if (any && (*p == 'e' || *p == 'E')) {
    const char* q = p + 1; bool en = false; int ev = 0;
    if (*q == '-' || *q == '+') en = *q++ == '-';
    if (*q >= '0' && *q <= '9') { while (*q >= '0' && *q <= '9') ev = ev * 10 + (*q++ - '0'); r *= p10(en ? -ev : ev); p = q; }
  }
  if (!any) p = s;
  if (end) *end = p;
  return neg ? -r : r;
}
}  // namespace std

// ================= printf / scanf =================
extern "C" int printf(const char* fmt, ...) {
  __builtin_va_list ap; __builtin_va_start(ap, fmt);
  std::string out;
  for (const char* p = fmt; *p; p++) {
    if (*p != '%') { out.push_back(*p); continue; }
    p++;
    if (*p == '%') { out.push_back('%'); continue; }
    bool left = false, zero = false; while (*p == '-' || *p == '0' || *p == '+' || *p == ' ') { if (*p == '-') left = true; if (*p == '0') zero = true; p++; }
    int width = 0; while (*p >= '0' && *p <= '9') width = width * 10 + (*p++ - '0');
    int prec = -1; if (*p == '.') { p++; prec = 0; while (*p >= '0' && *p <= '9') prec = prec * 10 + (*p++ - '0'); }
    int lng = 0; while (*p == 'l' || *p == 'h' || *p == 'z') { if (*p == 'l') lng++; p++; }
    std::string s;
    switch (*p) {
      case 'd': case 'i': s = std::to_string(lng >= 2 ? __builtin_va_arg(ap, long long) : lng == 1 ? (long long)__builtin_va_arg(ap, long) : (long long)__builtin_va_arg(ap, int)); break;
      case 'u': s = std::to_string(lng >= 2 ? (long long)__builtin_va_arg(ap, unsigned long long) : (long long)__builtin_va_arg(ap, unsigned)); break;
      case 'f': case 'F': s = std::__fmt_double(__builtin_va_arg(ap, double), prec < 0 ? 6 : prec, true); break;
      case 'g': case 'G': s = std::__fmt_double(__builtin_va_arg(ap, double), prec < 0 ? 6 : prec, false); break;
      case 'c': s.push_back((char)__builtin_va_arg(ap, int)); break;
      case 's': { const char* t = __builtin_va_arg(ap, const char*); s = t ? t : "(null)"; if (prec >= 0 && (int)s.size() > prec) s = s.substr(0, prec); break; }
      case 'x': { unsigned long long v = lng >= 2 ? __builtin_va_arg(ap, unsigned long long) : __builtin_va_arg(ap, unsigned); const char* hx = "0123456789abcdef"; do { s.insert(0, std::string(1, hx[v % 16])); v /= 16; } while (v); break; }
      default: s.push_back(*p);
    }
    int pad = width - (int)s.size();
    if (pad > 0 && !left) { std::string padding((size_t)pad, zero && *p != 's' ? '0' : ' '); if (zero && s[0] == '-') { s = "-" + padding + s.substr(1); } else s = padding + s; }
    else if (pad > 0) s += std::string((size_t)pad, ' ');
    out += s;
  }
  __builtin_va_end(ap);
  std::cout << out;
  return (int)out.size();
}
extern "C" int puts(const char* s) { std::cout << s << '\n'; return 0; }
extern "C" int putchar(int c) { std::cout << (char)c; return c; }
extern "C" int scanf(const char* fmt, ...) {
  __builtin_va_list ap; __builtin_va_start(ap, fmt);
  int n = 0;
  for (const char* p = fmt; *p; p++) {
    if (*p != '%') continue;
    p++;
    int lng = 0; while (*p == 'l' || *p == 'h') { if (*p == 'l') lng++; p++; }
    if (*p == 'd' || *p == 'i') {
      if (lng >= 2) { long long* v = __builtin_va_arg(ap, long long*); std::cin >> *v; }
      else if (lng == 1) { long* v = __builtin_va_arg(ap, long*); std::cin >> *v; }
      else { int* v = __builtin_va_arg(ap, int*); std::cin >> *v; }
    } else if (*p == 'f') {
      if (lng) { double* v = __builtin_va_arg(ap, double*); std::cin >> *v; } else { float* v = __builtin_va_arg(ap, float*); std::cin >> *v; }
    } else if (*p == 'c') { char* v = __builtin_va_arg(ap, char*); std::cin >> *v; }
    else if (*p == 's') { char* v = __builtin_va_arg(ap, char*); std::string t; std::cin >> t; memcpy(v, t.c_str(), t.size() + 1); }
    else continue;
    if (!std::cin) break;
    n++;
  }
  __builtin_va_end(ap);
  return n;
}

// ================= Game SDK =================
namespace {
const int MAXS = 4096;
Sprite* g_reg[MAXS];
const char* g_name[MAXS];
bool g_deleted[MAXS];
int g_n = 0;
double g_score = 0, g_lives = 3;
int g_keys = 0;
int key_bit(const char* k) {
  const char* names[] = {"left", "right", "up", "down", "space", "a", "d", "w", "s"};
  for (int i = 0; i < 9; i++) if (strcmp(k, names[i]) == 0) return 1 << i;
  return 0;
}
struct Handler { int arity; void* fn; };
enum { K_START, K_KEY, K_CLICK, K_COLLIDE, K_FRAME, K_EVERY, K_AFTER, K_N };
Handler g_h[K_N][256];
int g_hn[K_N];
int add_handler(int kind, int arity, void* fn) {
  if (g_hn[kind] >= 256) __builtin_trap();
  g_h[kind][g_hn[kind]] = {arity, fn};
  return g_hn[kind]++;
}
}

Prop::operator double() const { return s->v[f]; }
Prop& Prop::operator=(double val) { s->set_(f, val); return *this; }

Sprite::Sprite(const char* name) : x{this, JC_X}, y{this, JC_Y}, vx{this, JC_VX}, vy{this, JC_VY}, size{this, JC_SIZE}, angle{this, JC_ANGLE} {
  h = ++g_n; base = h;
  for (int i = 0; i < JC_NFIELD; i++) v[i] = 0;
  v[JC_X] = 240; v[JC_Y] = 180; v[JC_SIZE] = 100; v[JC_VISIBLE] = 1; w = 48;
  if (h < MAXS) { g_reg[h] = this; g_name[h] = name; }
}
Sprite::Sprite(int handle, int baseHandle) : x{this, JC_X}, y{this, JC_Y}, vx{this, JC_VX}, vy{this, JC_VY}, size{this, JC_SIZE}, angle{this, JC_ANGLE} {
  h = handle; base = baseHandle;
  for (int i = 0; i < JC_NFIELD; i++) v[i] = 0;
  w = 48;
  if (h < MAXS) { g_reg[h] = this; g_name[h] = g_name[baseHandle]; }
}
void Sprite::set_(int f, double value) {
  v[f] = value;
  if (f == JC_SIZE) w = 48 * value / 100;
  js_op_set(h, f, value);
}
void Sprite::Show() { set_(JC_VISIBLE, 1); }
void Sprite::Hide() { set_(JC_VISIBLE, 0); }
void Sprite::Bounce(bool on) { set_(JC_BOUNCE, on ? 1 : 0); }
void Sprite::KeepInside(bool on) { set_(JC_KEEP, on ? 1 : 0); }
void Sprite::Say(const char* text, double seconds) { js_op_say(h, text, (int)strlen(text), seconds); }
void Sprite::SetCostume(const char* e) { js_op_costume(h, e, (int)strlen(e)); }
void Sprite::GoRandom() { set_(JC_X, RandomInt(24, 456)); set_(JC_Y, RandomInt(24, 336)); }
const char* Sprite::Name() const { return g_name[base]; }
Sprite& Sprite::Clone() { return Clone(RandomInt(24, 456), RandomInt(24, 336)); }
Sprite& Sprite::Clone(double nx, double ny) {
  if (g_n + 1 >= MAXS) return *this;
  int nh = ++g_n;
  Sprite* c = new Sprite(nh, base);
  for (int i = 0; i < JC_NFIELD; i++) c->v[i] = v[i];
  c->w = w; c->v[JC_X] = nx; c->v[JC_Y] = ny; c->v[JC_VISIBLE] = 1;
  js_op_clone(h, nh, nx, ny);
  return *c;
}
void Sprite::Delete() { js_op_delete(h); v[JC_VISIBLE] = 0; if (base != h) g_deleted[h] = true; }
bool Sprite::Touching(Sprite& other) {
  if (!Visible()) return false;
  for (int i = 1; i <= g_n; i++) {
    Sprite* o = g_reg[i];
    if (!o || o == this || g_deleted[i] || o->base != other.base || !o->Visible()) continue;
    double dx = v[JC_X] - o->v[JC_X], dy = v[JC_Y] - o->v[JC_Y];
    if (dx < 0) dx = -dx; if (dy < 0) dy = -dy;
    if (dx * 2 < (w + o->w) * 0.8 && dy * 2 < (w + o->w) * 0.8) return true;
  }
  return false;
}

void AddScore(double n) { g_score += n; js_op_score(g_score); }
void SetScore(double n) { g_score = n; js_op_score(g_score); }
double GetScore() { return g_score; }
void LoseLife(double n) { g_lives -= n; js_op_lives(g_lives); }
void SetLives(double n) { g_lives = n; js_op_lives(g_lives); }
double GetLives() { return g_lives; }
void GameOver() { js_op_end(0); }
void Win() { js_op_end(1); }
void PlaySound(const char* name) { js_op_sound(name, (int)strlen(name)); }
bool KeyPressed(const char* key) { return (g_keys & key_bit(key)) != 0; }
int RandomInt(int a, int b) { if (b < a) { int t = a; a = b; b = t; } return a + (int)(js_random() * (b - a + 1)); }
double RandomX() { return RandomInt(24, 456); }
double RandomY() { return RandomInt(24, 336); }

void OnStart(JcFn0 f) { js_reg(K_START, add_handler(K_START, 0, (void*)f), 0, 0, 0, "", 0); }
void OnFrame(JcFn0 f) { js_reg(K_FRAME, add_handler(K_FRAME, 0, (void*)f), 0, 0, 0, "", 0); }
void OnKey(const char* key, JcFn0 f) { js_reg(K_KEY, add_handler(K_KEY, 0, (void*)f), 0, 0, 0, key, (int)strlen(key)); }
void OnClick(Sprite& s, JcFn0 f) { js_reg(K_CLICK, add_handler(K_CLICK, 0, (void*)f), s.base, 0, 0, "", 0); }
void OnClick(Sprite& s, JcFn1 f) { js_reg(K_CLICK, add_handler(K_CLICK, 1, (void*)f), s.base, 0, 0, "", 0); }
void OnCollide(Sprite& a, Sprite& b, JcFn0 f) { js_reg(K_COLLIDE, add_handler(K_COLLIDE, 0, (void*)f), a.base, b.base, 0, "", 0); }
void OnCollide(Sprite& a, Sprite& b, JcFn1 f) { js_reg(K_COLLIDE, add_handler(K_COLLIDE, 1, (void*)f), a.base, b.base, 0, "", 0); }
void OnCollide(Sprite& a, Sprite& b, JcFn2 f) { js_reg(K_COLLIDE, add_handler(K_COLLIDE, 2, (void*)f), a.base, b.base, 0, "", 0); }
void Every(double sec, JcFn0 f) { js_reg(K_EVERY, add_handler(K_EVERY, 0, (void*)f), 0, 0, sec, "", 0); }
void After(double sec, JcFn0 f) { js_reg(K_AFTER, add_handler(K_AFTER, 0, (void*)f), 0, 0, sec, "", 0); }

static void call(const Handler& hd, Sprite* a, Sprite* b) {
  if (hd.arity == 0) ((JcFn0)hd.fn)();
  else if (hd.arity == 1) { if (a) ((JcFn1)hd.fn)(*a); }
  else if (a && b) ((JcFn2)hd.fn)(*a, *b);
}

// ================= Hàm xuất cho JavaScript =================
JC_EXPORT(jc_init) void jc_init() { __wasm_call_ctors(); }
JC_EXPORT(jc_start) int jc_start() {
  int r;
  if (__main_void) r = __main_void();
  else if (__main_argc_argv) { static char prog[] = "main"; static char* argv[] = {prog, nullptr}; r = __main_argc_argv(1, argv); }
  else return -999;  // không có hàm main
  std::cout.flush();
  return r;
}
JC_EXPORT(jc_flush) void jc_flush() { std::cout.flush(); }
JC_EXPORT(jc_sprite_count) int jc_sprite_count() { return g_n; }
JC_EXPORT(jc_sprite_name) const char* jc_sprite_name(int h) { return (h > 0 && h <= g_n) ? g_name[h] : ""; }
JC_EXPORT(jc_sprite_base) int jc_sprite_base(int h) { return (h > 0 && h <= g_n && g_reg[h]) ? g_reg[h]->base : 0; }
JC_EXPORT(jc_set) void jc_set(int h, int f, double val) {
  if (h <= 0 || h > g_n || !g_reg[h] || f < 0 || f >= JC_NFIELD) return;
  g_reg[h]->v[f] = val;
  if (f == JC_SIZE) g_reg[h]->w = 48 * val / 100;
}
JC_EXPORT(jc_mark_deleted) void jc_mark_deleted(int h) { if (h > 0 && h <= g_n) { g_deleted[h] = true; if (g_reg[h]) g_reg[h]->v[JC_VISIBLE] = 0; } }
JC_EXPORT(jc_get_score) double jc_get_score() { return g_score; }
JC_EXPORT(jc_get_lives) double jc_get_lives() { return g_lives; }
JC_EXPORT(jc_set_globals) void jc_set_globals(double score, double lives, int keys) { g_score = score; g_lives = lives; g_keys = keys; }
JC_EXPORT(jc_event) void jc_event(int kind, int idx, int a, int b) {
  if (kind < 0 || kind >= K_N) return;
  Sprite* sa = (a > 0 && a <= g_n) ? g_reg[a] : nullptr;
  Sprite* sb = (b > 0 && b <= g_n) ? g_reg[b] : nullptr;
  if (kind == K_START || kind == K_FRAME) { for (int i = 0; i < g_hn[kind]; i++) call(g_h[kind][i], nullptr, nullptr); }
  else if (idx >= 0 && idx < g_hn[kind]) {
    if (kind == K_COLLIDE) call(g_h[kind][idx], sb, sa);  // giống Python: hàm nhận (vật bị chạm, vật chạm)
    else call(g_h[kind][idx], sa, sb);
  }
  std::cout.flush();
}
