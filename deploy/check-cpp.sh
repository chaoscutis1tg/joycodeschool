#!/usr/bin/env bash
# Kiểm tra máy chủ đã sẵn sàng chạy C++ cho JOYCODER chưa.
# Cách dùng:  bash deploy/check-cpp.sh            (kiểm tra trên máy chủ)
#             bash deploy/check-cpp.sh https://ten-mien-cua-ban   (kiểm tra thêm qua web)
ok=1
echo "== 1. Trình biên dịch"
if command -v clang++ >/dev/null; then clang++ --version | head -1; else echo "❌ Chưa có clang++  →  sudo apt install clang lld"; ok=0; fi
if command -v wasm-ld >/dev/null || ls /usr/bin/wasm-ld* >/dev/null 2>&1; then echo "✅ Có wasm-ld"; else echo "❌ Chưa có wasm-ld  →  sudo apt install lld"; ok=0; fi
V=$(clang++ --version 2>/dev/null | grep -oE 'version [0-9]+' | grep -oE '[0-9]+' | head -1)
echo "== 2. Thư viện C++ chuẩn cho WebAssembly (map, set, queue, printf…)"
T=$(mktemp -d)
printf '#include <map>\n#include <cstdio>\n#include <cstdlib>\nextern "C" void* __cxa_allocate_exception(size_t){ abort(); }\nextern "C" void __cxa_throw(void*,void*,void(*)(void*)){ abort(); }\nint main(){ std::map<int,int> m; m[1]=2; printf("%%d", m[1]); }\n' > "$T/t.cpp"
if clang++ --target=wasm32-wasi -fno-exceptions "$T/t.cpp" -lc++abi -o "$T/t.wasm" 2>"$T/err"; then echo "✅ Đủ thư viện"; else
  echo "❌ Thiếu thư viện. Cài:"; echo "   sudo apt install wasi-libc libc++-${V:-18}-dev-wasm32 libc++abi-${V:-18}-dev-wasm32 libclang-rt-${V:-18}-dev-wasm32"
  head -3 "$T/err"; ok=0; fi
rm -rf "$T"
if [ -n "$1" ]; then
  echo "== 3. Trang web: $1/api/cpp/status"
  curl -fsS "$1/api/cpp/status"; echo
  echo "   Cần thấy: \"available\":true và \"std\":true. Nếu vẫn false: pm2 restart joycoder"
fi
[ $ok = 1 ] && echo "🎉 Máy chủ sẵn sàng cho C++." || echo "⚠️  Cài các gói còn thiếu ở trên, rồi khởi động lại: pm2 restart joycoder"
