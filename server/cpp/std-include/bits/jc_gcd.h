// __gcd(a, b) như trên GCC (libc++ chỉ có bản nội bộ cho số không âm)
#ifndef JC_GCD_H
#define JC_GCD_H
namespace std {
inline int __jc_gcd(int a, int b) { while (b) { int t = a % b; a = b; b = t; } return a < 0 ? -a : a; }
inline long __jc_gcd(long a, long b) { while (b) { long t = a % b; a = b; b = t; } return a < 0 ? -a : a; }
inline long long __jc_gcd(long long a, long long b) { while (b) { long long t = a % b; a = b; b = t; } return a < 0 ? -a : a; }
inline unsigned __jc_gcd(unsigned a, unsigned b) { while (b) { unsigned t = a % b; a = b; b = t; } return a; }
inline unsigned long long __jc_gcd(unsigned long long a, unsigned long long b) { while (b) { unsigned long long t = a % b; a = b; b = t; } return a; }
}
using std::__jc_gcd;
#define __gcd __jc_gcd
#endif
