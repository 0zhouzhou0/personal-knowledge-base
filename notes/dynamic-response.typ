// 从 LaTeX ElegantBook 笔记抽出正文；已去掉模板作者、封面、目录等样板。
#import "/template/note.typ": note

#show: note.with(
  title: "动态响应",
  date: "2024-04-01",
  summary: "卷积与传递函数的推导，以及反馈如何把不稳定对象的极点拉回左半平面。",
  example: false,
  tags: ("控制", "传递函数", "反馈"),
)

= 拉氏变换回顾

（1）线性系统响应服从叠加原理
（2）LTI（线性时不变）系统响应 = 系统输入和单位脉冲响应的卷积

== 卷积响应

叠加原理：多个输入输出可直接加在等号两侧。
将给定信号分解成基本信号，系统响应=基本信号响应的和。因此需要具有广泛代表性的基本信号：脉冲信号、指数信号...

时不变性：输入延时，输出同样延时

$
  u(t) = p(t), y(t) = h(t) \
  u(t) = p(t - tau), y(t) = h(t - tau)
$

单位面积脉冲信号,及对应响应

$
  p_triangle (t) = 1 \/ triangle , 0 <= t <= triangle \
  p_triangle (t) arrow.r.double h_triangle (t)
$

注意此时单位面积脉冲信号的幅值为 $1 \/ triangle$，根据叠加原理，单位幅值脉冲响应为

$
  triangle p_triangle (t) arrow.r.double triangle h_triangle (t)
$

对任意随时间变化的信号 $u(t)$，可由脉冲信号积分得到，结合叠加原和时不变性，响应为

$
  y(t) &= sum_(k=0)^(+infinity) Delta u(k Delta) h_Delta (t - Delta k) \
  y(t) &= integral_0^(+infinity) u(tau) h(t - tau) dif tau
$ <yt>

对于式 @yt，进行拉式变换得到

$
  Y(s)
  &= integral_0^(+infinity) integral_0^(+infinity) u(tau) h(t - tau) dif tau thin e^(-s t) dif t \
  &= integral_0^(+infinity) integral_0^(+infinity) h(t - tau) e^(-s t) dif t thin u(tau) dif tau \
  &quad "令" eta = t - tau \
  &= integral_0^(+infinity) integral_0^(+infinity) h(eta) e^(-s (eta + tau)) dif t thin u(tau) dif tau \
  &= integral_0^(+infinity) integral_0^(+infinity) h(eta) e^(-s eta) dif eta thin e^(-s tau) u(tau) dif tau \
  &= integral_0^(+infinity) h(eta) e^(-s eta) dif eta
    integral_0^(+infinity) e^(-s tau) u(tau) dif tau \
  Y(s) &= U(s) H(s)
$

这就是为什么说传递函数是单位脉冲响应的拉氏变换以及 $U(s)$ 与输入信号幅值有关因为他就是信号幅值函数-信号本身。注意这里的单位脉冲响应指的是面积为1的脉冲响应。

以前最困扰我的几句话：传递函数是系统输入输出的拉式变换之比；传递函数是单位脉冲响应的拉氏变换；
TMD垃圾教材，有一本教材有，那时我居然没耐心看下去

以上公式推导出了传递函数的概念，对于现实问题：一个已知的系统微分方程，表述了输入输出关系，可据此计算得到系统的传递函数。

头疼的时候别看一些有难度的内容，上午两个小时就写了下面10行内容。

== 传递函数与频率响应

输入 $u_t$ 的形式是 $e^(s t)$ 时，直接积分可得到响应为

$
  y(t) = H(s) e^(s t)
$

求解 $H(s)$ 可假设解的形式与上式相同

线性时不变系统的指数信号响应，常用于求系统频率响应——正弦信号响应
正弦信号的指数形式

$
  A cos(omega t) = A / 2 (e^(j omega t) + e^(-j omega t))
$

根据上式响应，$s = j omega$ 替换，可得到叠加响应

可以使用不同频率的正选信号驱动系统得到伯德图

终值定理
求稳态值

= 极点配置

= 反馈分析基本概念

预备概念：右边的极点会导致不稳定

== 系统稳定性

实际系统可能在右平面有极点，导致系统不稳定。反馈可解决这一问题

$
  G(s) = b(s) / a(s) \
  D(s) = c(s) / d(s) \
  G D = (b c) / (a d)
$

如果系统因为 $a(s)$ 在右平面有极点而不稳定，天真的工程师认为，可使用 $c(s)$ 的一个零点来抵消该极点。但这个不稳定的根依然存在，轻微噪声或扰动都会引起输出不断增大。类似，若 $b(s)$ 有零点导致响应很差，使用 $d(s)$ 的一个根去抵消零点也会导致系统不稳定。因此开环结构不能使一个不稳定的受控对象变得稳定。

当使用反馈，系统传递函数为 $T(s)$

$
  T(s) = (G D) / (1 + G D)
$

系统极点

$
  1 + G D = 0 \
  1 + (b c) / (a d) = 0 \
  a d + b c = 0
$

给出一个 $a(s)$ 在右平面有极点的例子

$
  G(s) &= 1 / (s^2 - 1) \
  D(s) &= (K (s + gamma)) / (s + sigma)
$

极点方程为下式，只需要简单的令 $gamma = 1$，这时我们做的是抵消了一个稳定的极点，而非开环时抵消不稳定极点，系统剩下的极点可以全部到左边。

$
  (s + 1)(s - 1)(s + sigma) + K (s + gamma) &= 0 \
  (s + 1)(s + sigma) + K &= 0 \
  s^2 + (sigma - 1) s - sigma + K &= 0
$
