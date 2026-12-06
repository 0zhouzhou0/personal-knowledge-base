// 示例笔记。新笔记复制这份文件头，改 title / date / summary，正文接在后面。
#import "/template/note.typ": note, diagram
#import "/template/figures.typ": first-order-block, rc-lowpass

#show: note.with(
  title: "一阶滞后与 PID 的直觉",
  date: "2026-12-06",
  summary: "串联 RC 的时间常数，以及比例、积分、微分各自在看什么。",
  example: true,
  tags: ("控制", "示例"),
)

这是一篇示例笔记，用来核对中文、公式和电路能不能一起排出来。下面只留一阶滞后里最常用的几件事，以及 PID 三项各自在看什么。

= 一阶滞后

工作点附近，不少慢过程可以收成同一个形状：热惯性、简单液位，还有后面的 RC 滤波。

$ G(s) = K / (tau s + 1) $

$K$ 是稳态增益，$tau$ 是时间常数。零初始条件、单位阶跃、并且 $K = 1$ 时，

$ y(t) = 1 - e^(-t / tau) $

$t = tau$ 时，输出走到终值的 $1 - e^(-1)$，约 63.2%；$t = 3 tau$ 时约 95%。极点在负实轴上，曲线只按指数靠近终值，不振荡。

= 对应的 RC 电路

电阻与电容串联，输出取电容两端。电容电流也流过电阻，于是

$ R C frac(dif v_C, dif t) + v_C = v_s $

零初始条件下，

$ frac(V_C (s), V_s (s)) = 1 / (R C s + 1) $

对照上一节，$K = 1$，$tau = R C$。电阻或电容越大，电容电压跟得越慢。

#figure(
  diagram(rc-lowpass()),
  caption: [串联 RC。$v_C$ 是输出，时间常数 $tau = R C$。],
)

#figure(
  image("/assets/rc-lowpass.svg", width: 86%),
  caption: [同一电路的另一种画法，便于对照元件符号。],
)

= PID 在看什么

误差写成 $e = r - y$。理想 PID 是

$
  u(t) = K_p (
    e(t) + 1 / T_i integral_0^t e(sigma) dif sigma + T_d frac(dif e(t), dif t)
  )
$

对象若就是上面的一阶滞后，控制器接成单位负反馈，三项可以分开看。

- 比例看当前误差。纯比例 $K_p$ 把闭环仍留成一阶，单位阶跃的稳态余差是 $1 / (1 + K_p K)$。
- 积分把这个余差积到零。闭环稳定时，阶跃的稳态误差会被消掉；积分越猛，越容易冲过终值。
- 微分看误差的变化率，输出可以提前收回。测量噪声会被一起放大。给定若作阶跃，微分宜加在测量值上，阶跃就不会直接打进微分项。

#figure(
  diagram(first-order-block()),
  caption: [把对象看成一个方块。$K = 1$ 时，方块里就是 $1 / (tau s + 1)$。],
)

先把 $K$ 和 $tau$ 读出来，再决定要不要积分。微分只在噪声还忍得住的时候加一点。
