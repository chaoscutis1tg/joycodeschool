// Bổ sung cho libc++ trên WebAssembly (bản biên dịch không có ngoại lệ - exceptions).
// Khi thư viện cần "ném lỗi" (vd. vector.at() vượt chỉ số, stoi("abc"), hết bộ nhớ), in lời báo rồi dừng.
#include <cstdio>
#include <cstdlib>
#include <cstddef>
extern "C" void* __cxa_allocate_exception(size_t) {
  fflush(stdout);
  fputs("\n[JOYCODER_EXCEPTION]\n", stderr);
  abort();
}
extern "C" void __cxa_throw(void*, void*, void (*)(void*)) { abort(); }

// system("pause"), system("cls")… quen dùng trên Dev-C++: trên web không cần, bỏ qua.
extern "C" int system(const char*) { return 0; }

// freopen("bai.inp", "r", stdin) / freopen("bai.out", "w", stdout) trong bài thi chuyên Tin:
// trên web không có file, nên vẫn đọc từ bàn phím (ô Dữ liệu vào) và in ra khung Kết quả.
extern "C" FILE* freopen(const char*, const char*, FILE* f) { return f; }

// In ra ngay (không giữ trong bộ đệm) để lời nhắc như printf("Nhap n: ") hiện trước khi chương trình chờ nhập.
__attribute__((constructor)) static void jc_unbuffered_stdout() { setvbuf(stdout, nullptr, _IONBF, 0); }
