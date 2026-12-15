// JOYCODER Game SDK cho C++ – cùng hành vi với SDK Python (joycoder.py).
// Vòng lặp game do JoyRuntime (JavaScript) giữ; chương trình chỉ đăng ký hàm xử lý sự kiện rồi Run().
#pragma once
#include "jc_core.h"

enum JcField { JC_X = 0, JC_Y, JC_VX, JC_VY, JC_SIZE, JC_ANGLE, JC_VISIBLE, JC_BOUNCE, JC_KEEP, JC_NFIELD };

struct Sprite;
struct Prop {
  Sprite* s; int f;
  operator double() const;
  Prop& operator=(double v);
  Prop& operator=(const Prop& o) { return *this = (double)o; }
  Prop& operator+=(double v) { return *this = (double)*this + v; }
  Prop& operator-=(double v) { return *this = (double)*this - v; }
  Prop& operator*=(double v) { return *this = (double)*this * v; }
  Prop& operator/=(double v) { return *this = (double)*this / v; }
  Prop& operator++() { return *this += 1; }
  Prop& operator--() { return *this -= 1; }
  double operator++(int) { double o = *this; *this += 1; return o; }
  double operator--(int) { double o = *this; *this -= 1; return o; }
};

struct Sprite {
  int h;          // mã số do runtime cấp
  int base;       // mã số nhân vật gốc (bản sao trỏ về gốc)
  double v[JC_NFIELD];
  double w;
  Prop x, y, vx, vy, size, angle;
  explicit Sprite(const char* name);   // nhân vật trên sân khấu (tên trùng tên trong tab Nhân vật)
  Sprite(int handle, int baseHandle);  // dùng nội bộ cho bản sao
  Sprite(const Sprite&) = delete;
  Sprite& operator=(const Sprite&) = delete;
  void Show();
  void Hide();
  bool Visible() const { return v[JC_VISIBLE] != 0; }
  void Say(const char* text, double seconds = 2);
  void Say(const std::string& text, double seconds = 2) { Say(text.c_str(), seconds); }
  void Say(double number, double seconds = 2) { Say(std::__fmt_double(number, 6, false).c_str(), seconds); }
  void SetCostume(const char* emoji);
  void Bounce(bool on = true);
  void KeepInside(bool on = true);
  void GoRandom();
  Sprite& Clone();
  Sprite& Clone(double x, double y);
  void Delete();
  bool Touching(Sprite& other);
  const char* Name() const;
  void set_(int f, double value);
};

// ---------- Trò chơi ----------
void AddScore(double n = 1);
void SetScore(double n);
double GetScore();
void LoseLife(double n = 1);
void SetLives(double n);
double GetLives();
void GameOver();
void Win();
void PlaySound(const char* name);
bool KeyPressed(const char* key);
int RandomInt(int a, int b);
double RandomX();
double RandomY();
const double STAGE_W = 480, STAGE_H = 360;

// ---------- Đăng ký sự kiện ----------
typedef void (*JcFn0)();
typedef void (*JcFn1)(Sprite&);
typedef void (*JcFn2)(Sprite&, Sprite&);
void OnStart(JcFn0 f);
void OnFrame(JcFn0 f);
void OnKey(const char* key, JcFn0 f);
void OnClick(Sprite& s, JcFn0 f);
void OnClick(Sprite& s, JcFn1 f);
void OnCollide(Sprite& a, Sprite& b, JcFn0 f);
void OnCollide(Sprite& a, Sprite& b, JcFn1 f);   // f nhận vật bị chạm (b)
void OnCollide(Sprite& a, Sprite& b, JcFn2 f);   // f nhận (b, a)
void Every(double seconds, JcFn0 f);
void After(double seconds, JcFn0 f);
inline void Run() {}

using namespace std;
