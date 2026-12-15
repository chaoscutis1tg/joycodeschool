// JOYCODER C++ – thư viện chuẩn rút gọn cho WebAssembly (không cần libc/Emscripten).
// Hỗ trợ: iostream (cin/cout, endl, fixed, setprecision), string, vector, pair, algorithm (sort, min, max...),
// cmath, cstdlib (rand), cstdio (printf/scanf cơ bản), climits. Đây là "C++ subset" của đề án (mục 9.6).
#pragma once

typedef __SIZE_TYPE__ size_t;
typedef __PTRDIFF_TYPE__ ptrdiff_t;
typedef long long int64_t;
typedef unsigned long long uint64_t;
typedef int int32_t;
typedef unsigned int uint32_t;
#define NULL nullptr

#define JC_IMPORT(name) __attribute__((import_module("env"), import_name(#name)))
extern "C" {
JC_IMPORT(js_print) void js_print(const char* p, int len);
JC_IMPORT(js_stdin_len) int js_stdin_len();
JC_IMPORT(js_stdin_read) void js_stdin_read(char* dst);
JC_IMPORT(js_random) double js_random();
JC_IMPORT(js_exit) void js_exit(int code);
JC_IMPORT(js_need_input) int js_need_input();
void* malloc(size_t n);
void free(void* p);
void* memcpy(void* d, const void* s, size_t n);
void* memset(void* d, int c, size_t n);
void* memmove(void* d, const void* s, size_t n);
int memcmp(const void* a, const void* b, size_t n);
size_t strlen(const char* s);
int strcmp(const char* a, const char* b);
void abort();
}

inline void* operator new(size_t, void* p) noexcept { return p; }
inline void* operator new[](size_t, void* p) noexcept { return p; }
void* operator new(size_t n);
void* operator new[](size_t n);
void operator delete(void* p) noexcept;
void operator delete[](void* p) noexcept;
void operator delete(void* p, size_t) noexcept;
void operator delete[](void* p, size_t) noexcept;

#define INT_MAX 2147483647
#define INT_MIN (-2147483647 - 1)
#define LLONG_MAX 9223372036854775807LL
#define LLONG_MIN (-9223372036854775807LL - 1)
#define UINT_MAX 4294967295U
#define RAND_MAX 2147483647
#define M_PI 3.14159265358979323846
#define EOF (-1)

namespace std {
using ::size_t;
using ::ptrdiff_t;
// ---------- initializer_list (trình biên dịch dùng cho {1, 2, 3}) ----------
template <class E> class initializer_list {
  const E* b_; size_t n_;
  constexpr initializer_list(const E* b, size_t n) : b_(b), n_(n) {}
 public:
  constexpr initializer_list() : b_(nullptr), n_(0) {}
  constexpr size_t size() const { return n_; }
  constexpr const E* begin() const { return b_; }
  constexpr const E* end() const { return b_ + n_; }
};

template <class T> struct remove_reference { typedef T type; };
template <class T> struct remove_reference<T&> { typedef T type; };
template <class T> struct remove_reference<T&&> { typedef T type; };
template <class T> constexpr typename remove_reference<T>::type&& move(T&& t) noexcept { return static_cast<typename remove_reference<T>::type&&>(t); }
template <class T> constexpr T&& forward(typename remove_reference<T>::type& t) noexcept { return static_cast<T&&>(t); }
template <class T> void swap(T& a, T& b) { T t = move(a); a = move(b); b = move(t); }
template <class T> const T& max(const T& a, const T& b) { return a < b ? b : a; }
template <class T> const T& min(const T& a, const T& b) { return b < a ? b : a; }
template <class T> T max(initializer_list<T> l) { const T* p = l.begin(); T m = *p; for (; p != l.end(); ++p) if (m < *p) m = *p; return m; }
template <class T> T min(initializer_list<T> l) { const T* p = l.begin(); T m = *p; for (; p != l.end(); ++p) if (*p < m) m = *p; return m; }

// ---------- toán ----------
inline double fabs(double x) { return __builtin_fabs(x); }
inline double sqrt(double x) { return __builtin_sqrt(x); }
inline double floor(double x) { return __builtin_floor(x); }
inline double ceil(double x) { return __builtin_ceil(x); }
inline double trunc(double x) { return __builtin_trunc(x); }
inline double round(double x) { return x < 0 ? -__builtin_floor(-x + 0.5) : __builtin_floor(x + 0.5); }
inline int abs(int x) { return x < 0 ? -x : x; }
inline long long abs(long long x) { return x < 0 ? -x : x; }
inline long abs(long x) { return x < 0 ? -x : x; }
inline double abs(double x) { return __builtin_fabs(x); }
inline long long llabs(long long x) { return x < 0 ? -x : x; }
inline double exp(double x) {
  if (x > 709) return 1.0 / 0.0; if (x < -745) return 0;
  int k = (int)__builtin_floor(x / 0.6931471805599453 + 0.5); double r = x - k * 0.6931471805599453;
  double s = 1, t = 1; for (int i = 1; i < 25; i++) { t *= r / i; s += t; }
  while (k > 0) { s *= 2; k--; } while (k < 0) { s *= 0.5; k++; } return s;
}
inline double log(double x) {
  if (x <= 0) return x == 0 ? -1.0 / 0.0 : 0.0 / 0.0;
  int k = 0; while (x > 2) { x *= 0.5; k++; } while (x < 0.5) { x *= 2; k--; }
  double y = (x - 1) / (x + 1), y2 = y * y, s = 0, t = y;
  for (int i = 1; i < 60; i += 2) { s += t / i; t *= y2; }
  return 2 * s + k * 0.6931471805599453;
}
inline double log2(double x) { return log(x) / 0.6931471805599453; }
inline double log10(double x) { return log(x) / 2.302585092994046; }
inline double pow(double b, double e) {
  if (e == __builtin_trunc(e) && __builtin_fabs(e) < 1e9) {
    long long n = (long long)e; bool neg = n < 0; if (neg) n = -n; double r = 1, x = b;
    while (n) { if (n & 1) r *= x; x *= x; n >>= 1; } return neg ? 1 / r : r;
  }
  if (b < 0) return 0.0 / 0.0; return exp(e * log(b));
}
inline double sin(double x) {
  const double PI2 = 6.283185307179586; x = x - PI2 * __builtin_floor(x / PI2 + 0.5);
  double s = 0, t = x; for (int i = 1; i < 30; i += 2) { s += t; t *= -x * x / ((i + 1) * (i + 2)); } return s;
}
inline double cos(double x) { return sin(x + 1.5707963267948966); }
inline double tan(double x) { return sin(x) / cos(x); }
inline double atan(double x) {
  if (x > 1) return 1.5707963267948966 - atan(1 / x); if (x < -1) return -1.5707963267948966 - atan(1 / x);
  double r = 0; int n = 1000; for (int i = n; i >= 1; i--) r = (i * i * x * x) / (2 * i + 1 + r); return x / (1 + r);
}
inline double atan2(double y, double x) {
  if (x > 0) return atan(y / x); if (x < 0) return atan(y / x) + (y >= 0 ? M_PI : -M_PI);
  return y > 0 ? M_PI / 2 : (y < 0 ? -M_PI / 2 : 0);
}
template <class T> T __gcd(T a, T b) { while (b) { T t = a % b; a = b; b = t; } return a < 0 ? -a : a; }
template <class T> T gcd(T a, T b) { return __gcd(a, b); }

// ---------- string ----------
class string {
  char* d_; size_t n_, c_;
  void grow(size_t need) {
    if (need + 1 <= c_) return;
    size_t nc = c_ ? c_ * 2 : 16; while (nc < need + 1) nc *= 2;
    char* nd = (char*)malloc(nc); if (n_) memcpy(nd, d_, n_); nd[n_] = 0; if (c_) free(d_); d_ = nd; c_ = nc;
  }
 public:
  static const size_t npos = (size_t)-1;
  string() : d_((char*)""), n_(0), c_(0) {}
  string(const char* s) : string() { append(s, strlen(s)); }
  string(const char* s, size_t n) : string() { append(s, n); }
  string(size_t n, char ch) : string() { grow(n); for (size_t i = 0; i < n; i++) d_[i] = ch; n_ = n; d_[n_] = 0; }
  string(const string& o) : string() { append(o.d_, o.n_); }
  string(string&& o) noexcept : d_(o.d_), n_(o.n_), c_(o.c_) { o.d_ = (char*)""; o.n_ = o.c_ = 0; }
  ~string() { if (c_) free(d_); }
  string& operator=(const string& o) { if (this != &o) { n_ = 0; if (c_) d_[0] = 0; append(o.d_, o.n_); } return *this; }
  string& operator=(string&& o) noexcept { if (this != &o) { if (c_) free(d_); d_ = o.d_; n_ = o.n_; c_ = o.c_; o.d_ = (char*)""; o.n_ = o.c_ = 0; } return *this; }
  string& operator=(const char* s) { n_ = 0; if (c_) d_[0] = 0; return append(s, strlen(s)); }
  string& append(const char* s, size_t n) { grow(n_ + n); memcpy(d_ + n_, s, n); n_ += n; d_[n_] = 0; return *this; }
  string& operator+=(const string& o) { return append(o.d_, o.n_); }
  string& operator+=(const char* s) { return append(s, strlen(s)); }
  string& operator+=(char ch) { push_back(ch); return *this; }
  void push_back(char ch) { grow(n_ + 1); d_[n_++] = ch; d_[n_] = 0; }
  void pop_back() { if (n_) d_[--n_] = 0; }
  size_t size() const { return n_; }
  size_t length() const { return n_; }
  bool empty() const { return n_ == 0; }
  void clear() { n_ = 0; if (c_) d_[0] = 0; }
  const char* c_str() const { return d_; }
  const char* data() const { return d_; }
  char& operator[](size_t i) { return d_[i]; }
  const char& operator[](size_t i) const { return d_[i]; }
  char& at(size_t i) { if (i >= n_) __builtin_trap(); return d_[i]; }
  char& back() { return d_[n_ - 1]; }
  char& front() { return d_[0]; }
  char* begin() { return d_; } char* end() { return d_ + n_; }
  const char* begin() const { return d_; } const char* end() const { return d_ + n_; }
  string substr(size_t pos, size_t len = npos) const { if (pos > n_) pos = n_; if (len > n_ - pos) len = n_ - pos; return string(d_ + pos, len); }
  size_t find(char ch, size_t from = 0) const { for (size_t i = from; i < n_; i++) if (d_[i] == ch) return i; return npos; }
  size_t find(const string& s, size_t from = 0) const {
    if (s.n_ == 0) return from <= n_ ? from : npos;
    for (size_t i = from; i + s.n_ <= n_; i++) if (memcmp(d_ + i, s.d_, s.n_) == 0) return i; return npos;
  }
  void insert(size_t pos, const string& s) { string r = substr(0, pos); r += s; r += substr(pos); *this = move(r); }
  void erase(size_t pos, size_t len = npos) { string r = substr(0, pos); if (len != npos && pos + len < n_) r += substr(pos + len); *this = move(r); }
  int compare(const string& o) const { size_t m = n_ < o.n_ ? n_ : o.n_; int c = memcmp(d_, o.d_, m); return c ? c : (n_ < o.n_ ? -1 : (n_ > o.n_ ? 1 : 0)); }
  bool operator==(const string& o) const { return n_ == o.n_ && memcmp(d_, o.d_, n_) == 0; }
  bool operator!=(const string& o) const { return !(*this == o); }
  bool operator<(const string& o) const { return compare(o) < 0; }
  bool operator>(const string& o) const { return compare(o) > 0; }
  bool operator<=(const string& o) const { return compare(o) <= 0; }
  bool operator>=(const string& o) const { return compare(o) >= 0; }
  void resize(size_t n, char ch = 0) { grow(n); for (size_t i = n_; i < n; i++) d_[i] = ch; n_ = n; d_[n_] = 0; }
};
inline string operator+(const string& a, const string& b) { string r = a; r += b; return r; }
inline string operator+(const string& a, const char* b) { string r = a; r += b; return r; }
inline string operator+(const char* a, const string& b) { string r = a; r += b; return r; }
inline string operator+(const string& a, char b) { string r = a; r += b; return r; }
inline bool operator==(const string& a, const char* b) { return a == string(b); }

inline string to_string(long long v) {
  char buf[24]; int i = 23; buf[i] = 0; bool neg = v < 0; unsigned long long u = neg ? 0ULL - (unsigned long long)v : (unsigned long long)v;
  do { buf[--i] = '0' + u % 10; u /= 10; } while (u); if (neg) buf[--i] = '-'; return string(buf + i);
}
inline string to_string(int v) { return to_string((long long)v); }
inline string to_string(long v) { return to_string((long long)v); }
inline string to_string(unsigned v) { return to_string((long long)v); }
string __fmt_double(double v, int prec, bool fixed);
inline string to_string(double v) { return __fmt_double(v, 6, true); }
inline long long stoll(const string& s) { long long r = 0; size_t i = 0; bool neg = false; while (i < s.size() && s[i] == ' ') i++; if (i < s.size() && (s[i] == '-' || s[i] == '+')) neg = s[i++] == '-'; while (i < s.size() && s[i] >= '0' && s[i] <= '9') r = r * 10 + (s[i++] - '0'); return neg ? -r : r; }
inline int stoi(const string& s) { return (int)stoll(s); }
double __parse_double(const char* s, const char** end);
inline double stod(const string& s) { return __parse_double(s.c_str(), nullptr); }
// tiện cho học sinh: ghép chữ với số
inline string operator+(const string& a, int b) { return a + to_string(b); }
inline string operator+(const string& a, long long b) { return a + to_string(b); }
inline string operator+(const string& a, double b) { return a + __fmt_double(b, 6, false); }

// ---------- vector ----------
template <class T> class vector {
  T* d_; size_t n_, c_;
  void reserve_(size_t need) {
    if (need <= c_) return; size_t nc = c_ ? c_ * 2 : 4; while (nc < need) nc *= 2;
    T* nd = (T*)malloc(nc * sizeof(T));
    for (size_t i = 0; i < n_; i++) { new (nd + i) T(move(d_[i])); d_[i].~T(); }
    if (d_) free(d_); d_ = nd; c_ = nc;
  }
 public:
  typedef T* iterator; typedef const T* const_iterator; typedef T value_type;
  vector() : d_(nullptr), n_(0), c_(0) {}
  explicit vector(size_t n) : vector() { resize(n); }
  vector(size_t n, const T& v) : vector() { resize(n, v); }
  vector(initializer_list<T> l) : vector() { reserve_(l.size()); for (const T* p = l.begin(); p != l.end(); ++p) push_back(*p); }
  template <class It> vector(It a, It b) : vector() { for (; a != b; ++a) push_back(*a); }
  vector(const vector& o) : vector() { reserve_(o.n_); for (size_t i = 0; i < o.n_; i++) push_back(o.d_[i]); }
  vector(vector&& o) noexcept : d_(o.d_), n_(o.n_), c_(o.c_) { o.d_ = nullptr; o.n_ = o.c_ = 0; }
  ~vector() { clear(); if (d_) free(d_); }
  vector& operator=(const vector& o) { if (this != &o) { clear(); reserve_(o.n_); for (size_t i = 0; i < o.n_; i++) push_back(o.d_[i]); } return *this; }
  vector& operator=(vector&& o) noexcept { if (this != &o) { clear(); if (d_) free(d_); d_ = o.d_; n_ = o.n_; c_ = o.c_; o.d_ = nullptr; o.n_ = o.c_ = 0; } return *this; }
  void push_back(const T& v) { if (n_ == c_) { T tmp(v); reserve_(n_ + 1); new (d_ + n_++) T(move(tmp)); } else new (d_ + n_++) T(v); }
  void push_back(T&& v) { reserve_(n_ + 1); new (d_ + n_++) T(move(v)); }
  template <class... A> void emplace_back(A&&... a) { reserve_(n_ + 1); new (d_ + n_++) T(forward<A>(a)...); }
  void pop_back() { if (n_) d_[--n_].~T(); }
  size_t size() const { return n_; }
  bool empty() const { return n_ == 0; }
  void clear() { for (size_t i = 0; i < n_; i++) d_[i].~T(); n_ = 0; }
  void reserve(size_t n) { reserve_(n); }
  void resize(size_t n, const T& v = T()) { reserve_(n); while (n_ < n) new (d_ + n_++) T(v); while (n_ > n) d_[--n_].~T(); }
  void assign(size_t n, const T& v) { clear(); resize(n, v); }
  T& operator[](size_t i) { return d_[i]; }
  const T& operator[](size_t i) const { return d_[i]; }
  T& at(size_t i) { if (i >= n_) __builtin_trap(); return d_[i]; }
  T& front() { return d_[0]; } T& back() { return d_[n_ - 1]; }
  T* begin() { return d_; } T* end() { return d_ + n_; }
  const T* begin() const { return d_; } const T* end() const { return d_ + n_; }
  T* data() { return d_; }
  T* erase(T* pos) { for (T* p = pos; p + 1 < d_ + n_; ++p) *p = move(*(p + 1)); pop_back(); return pos; }
  T* insert(T* pos, const T& v) { size_t i = pos - d_; push_back(v); for (size_t j = n_ - 1; j > i; j--) swap(d_[j], d_[j - 1]); return d_ + i; }
  bool operator==(const vector& o) const { if (n_ != o.n_) return false; for (size_t i = 0; i < n_; i++) if (!(d_[i] == o.d_[i])) return false; return true; }
};

// ---------- pair ----------
template <class A, class B> struct pair {
  A first; B second;
  pair() : first(), second() {}
  pair(const A& a, const B& b) : first(a), second(b) {}
  bool operator<(const pair& o) const { return first < o.first || (!(o.first < first) && second < o.second); }
  bool operator>(const pair& o) const { return o < *this; }
  bool operator==(const pair& o) const { return first == o.first && second == o.second; }
};
template <class A, class B> pair<A, B> make_pair(A a, B b) { return pair<A, B>(a, b); }

// ---------- algorithm ----------
template <class T> struct less { bool operator()(const T& a, const T& b) const { return a < b; } };
template <class T> struct greater { bool operator()(const T& a, const T& b) const { return b < a; } };
template <class It, class C> void __isort(It a, It b, C c) { for (It i = a + 1; i < b; ++i) for (It j = i; j > a && c(*j, *(j - 1)); --j) swap(*j, *(j - 1)); }
template <class It, class C> void __qsort(It a, It b, C c, int depth) {
  while (b - a > 16) {
    if (depth-- == 0) { __isort(a, b, c); return; }
    It m = a + (b - a) / 2;
    if (c(*m, *a)) swap(*m, *a); if (c(*(b - 1), *a)) swap(*(b - 1), *a); if (c(*(b - 1), *m)) swap(*(b - 1), *m);
    auto pv = *m; It i = a, j = b - 1;
    while (i <= j) { while (c(*i, pv)) ++i; while (c(pv, *j)) --j; if (i <= j) { swap(*i, *j); ++i; --j; } }
    if (j - a < b - i) { __qsort(a, j + 1, c, depth); a = i; } else { __qsort(i, b, c, depth); b = j + 1; }
  }
  __isort(a, b, c);
}
template <class It, class C> void sort(It a, It b, C c) { if (b - a > 1) __qsort(a, b, c, 64); }
struct __lt { template <class X> bool operator()(const X& a, const X& b) const { return a < b; } };
template <class It> void sort(It a, It b) { if (b - a > 1) __qsort(a, b, __lt(), 64); }
template <class It, class C> void stable_sort(It a, It b, C c) { __isort(a, b, c); }
template <class It> void stable_sort(It a, It b) { __isort(a, b, __lt()); }
template <class It> void reverse(It a, It b) { while (a < b) { --b; swap(*a, *b); ++a; } }
template <class It, class T> void fill(It a, It b, const T& v) { for (; a != b; ++a) *a = v; }
template <class It, class T> long count(It a, It b, const T& v) { long n = 0; for (; a != b; ++a) if (*a == v) n++; return n; }
template <class It, class T> It find(It a, It b, const T& v) { for (; a != b; ++a) if (*a == v) return a; return b; }
template <class It> It max_element(It a, It b) { It m = a; for (; a != b; ++a) if (*m < *a) m = a; return m; }
template <class It> It min_element(It a, It b) { It m = a; for (; a != b; ++a) if (*a < *m) m = a; return m; }
template <class It, class T> It lower_bound(It a, It b, const T& v) { while (a < b) { It m = a + (b - a) / 2; if (*m < v) a = m + 1; else b = m; } return a; }
template <class It, class T> It upper_bound(It a, It b, const T& v) { while (a < b) { It m = a + (b - a) / 2; if (!(v < *m)) a = m + 1; else b = m; } return a; }
template <class It, class T> bool binary_search(It a, It b, const T& v) { It p = lower_bound(a, b, v); return p != b && !(v < *p); }
template <class It, class T> T accumulate(It a, It b, T init) { for (; a != b; ++a) init = init + *a; return init; }
template <class It> bool next_permutation(It a, It b) {
  if (b - a < 2) return false; It i = b - 1;
  while (true) { It j = i; --i; if (*i < *j) { It k = b; while (!(*i < *--k)) {} swap(*i, *k); reverse(j, b); return true; } if (i == a) { reverse(a, b); return false; } }
}

// ---------- iostream ----------
struct __setprecision { int n; };
inline __setprecision setprecision(int n) { return {n}; }
struct __setw { int n; };
inline __setw setw(int n) { return {n}; }
class ostream {
  char buf_[1024]; int len_ = 0; int prec_ = 6; bool fixed_ = false; int width_ = 0;
  void put(const char* s, int n) {
    for (int pad = width_ - n; pad > 0; pad--) putc_(' ');
    width_ = 0;
    for (int i = 0; i < n; i++) putc_(s[i]);
  }
  void putc_(char ch) { buf_[len_++] = ch; if (ch == '\n' || len_ == (int)sizeof(buf_)) flush(); }
 public:
  void flush() { if (len_) { js_print(buf_, len_); len_ = 0; } }
  ostream& operator<<(const char* s) { put(s, (int)strlen(s)); return *this; }
  ostream& operator<<(const string& s) { put(s.c_str(), (int)s.size()); return *this; }
  ostream& operator<<(char ch) { put(&ch, 1); return *this; }
  ostream& operator<<(bool b) { return *this << (b ? "1" : "0"); }
  ostream& operator<<(long long v) { string s = to_string(v); put(s.c_str(), (int)s.size()); return *this; }
  ostream& operator<<(int v) { return *this << (long long)v; }
  ostream& operator<<(long v) { return *this << (long long)v; }
  ostream& operator<<(unsigned v) { return *this << (long long)v; }
  ostream& operator<<(unsigned long v) { return *this << (long long)v; }
  ostream& operator<<(unsigned long long v) { return *this << (long long)v; }
  ostream& operator<<(short v) { return *this << (long long)v; }
  ostream& operator<<(double v) { string s = __fmt_double(v, prec_, fixed_); put(s.c_str(), (int)s.size()); return *this; }
  ostream& operator<<(float v) { return *this << (double)v; }
  ostream& operator<<(__setprecision p) { prec_ = p.n; return *this; }
  ostream& operator<<(__setw w) { width_ = w.n; return *this; }
  ostream& operator<<(ostream& (*f)(ostream&)) { return f(*this); }
  void set_fixed(bool f) { fixed_ = f; }
  ostream* tie(void*) { return nullptr; }
};
inline ostream& endl(ostream& o) { o << '\n'; o.flush(); return o; }
inline ostream& fixed(ostream& o) { o.set_fixed(true); return o; }
extern ostream cout;
extern ostream cerr;

class istream {
  char* d_ = nullptr; int n_ = 0, p_ = 0; bool loaded_ = false, fail_ = false;
  void load() { if (!loaded_) { loaded_ = true; n_ = js_stdin_len(); d_ = (char*)malloc(n_ + 1); js_stdin_read(d_); d_[n_] = 0; } }
  // hết dữ liệu: ở chế độ nhập trực tiếp, trình duyệt dừng chương trình, hỏi em rồi chạy lại với dữ liệu mới
  void need() { cout.flush(); js_need_input(); }
  void skip() { load(); while (p_ < n_ && (d_[p_] == ' ' || d_[p_] == '\n' || d_[p_] == '\r' || d_[p_] == '\t')) p_++; if (p_ >= n_) need(); }
 public:
  istream& operator>>(long long& v) {
    skip(); if (p_ >= n_) { fail_ = true; return *this; }
    bool neg = false; if (d_[p_] == '-' || d_[p_] == '+') neg = d_[p_++] == '-';
    if (p_ >= n_ || d_[p_] < '0' || d_[p_] > '9') { fail_ = true; return *this; }
    long long r = 0; while (p_ < n_ && d_[p_] >= '0' && d_[p_] <= '9') r = r * 10 + (d_[p_++] - '0'); v = neg ? -r : r; return *this;
  }
  istream& operator>>(int& v) { long long t = 0; *this >> t; if (!fail_) v = (int)t; return *this; }
  istream& operator>>(long& v) { long long t = 0; *this >> t; if (!fail_) v = (long)t; return *this; }
  istream& operator>>(unsigned& v) { long long t = 0; *this >> t; if (!fail_) v = (unsigned)t; return *this; }
  istream& operator>>(double& v) { skip(); if (p_ >= n_) { fail_ = true; return *this; } const char* e; v = __parse_double(d_ + p_, &e); if (e == d_ + p_) fail_ = true; p_ = (int)(e - d_); return *this; }
  istream& operator>>(float& v) { double t = 0; *this >> t; v = (float)t; return *this; }
  istream& operator>>(char& c) { skip(); if (p_ >= n_) { fail_ = true; return *this; } c = d_[p_++]; return *this; }
  istream& operator>>(string& s) { skip(); s.clear(); if (p_ >= n_) { fail_ = true; return *this; } while (p_ < n_ && d_[p_] != ' ' && d_[p_] != '\n' && d_[p_] != '\r' && d_[p_] != '\t') s.push_back(d_[p_++]); return *this; }
  bool getline(string& s) { load(); s.clear(); if (p_ >= n_) need(); if (p_ >= n_) { fail_ = true; return false; } while (p_ < n_ && d_[p_] != '\n') { if (d_[p_] != '\r') s.push_back(d_[p_]); p_++; } if (p_ < n_) p_++; return true; }
  void ignore(int n = 1, char delim = '\n') { load(); while (n-- > 0 && p_ < n_) if (d_[p_++] == delim) break; }
  explicit operator bool() const { return !fail_; }
  bool eof() { skip(); return p_ >= n_; }
  istream* tie(void*) { return nullptr; }
  int get() { load(); if (p_ >= n_) need(); return p_ < n_ ? d_[p_++] : -1; }
};
extern istream cin;
inline istream& getline(istream& in, string& s) { in.getline(s); return in; }
struct ios_base { static bool sync_with_stdio(bool = true) { return true; } };
typedef ios_base ios;

// ---------- cstdlib ----------
inline int rand() { return (int)(js_random() * 2147483647.0); }
inline void srand(unsigned) {}
[[noreturn]] inline void exit(int code) { cout.flush(); js_exit(code); __builtin_trap(); }
}  // namespace std

// printf / scanf rút gọn (%d %i %u %lld %f %lf %.Nf %s %c %%)
extern "C" int printf(const char* fmt, ...);
extern "C" int scanf(const char* fmt, ...);
extern "C" int puts(const char* s);
extern "C" int putchar(int c);
