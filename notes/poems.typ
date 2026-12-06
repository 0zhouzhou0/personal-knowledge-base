#import "/template/note.typ": note

#let verse(body) = {
  set par(first-line-indent: 0pt, justify: false, leading: 1.05em, spacing: 0.55em)
  align(center, body)
}

#show: note.with(
  title: "诗词与摘录",
  date: "2024-04-01",
  summary: "盘铭、苏轼《定风波》、泰戈尔摘句，以及江上渔者、静夜思。",
  example: false,
  tags: ("诗词", "摘录"),
)

= 盘铭

#verse[
  盘铭\
  苟日新，日日新，又日新。
]

商汤王刻在洗澡用具的箴言说：“如果能够一天新，就应保持天天新，新了还要更新。
是故君子无所不用其极：所以品德高尚的人无处不追求完善。是故，所以。君子，有时候指贵族，有时指品德高尚的人，根据上下文不同的语言环境而有不同的意思。

= 苏轼

#verse[
  定风波\
  莫听穿林打叶声，何妨吟啸且徐行。\
  竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。\
  料峭春风吹酒醒，微冷，山头斜照却相迎。\
  回首向来萧瑟处，归去，也无风雨也无晴。
]

一生风雨，细细前行。来处萧瑟，回首之时，只是发现彼时自陷。

= 泰戈尔

1955.4\
I ask for a moment's indulgence to sit by thy side. The works that I have in hand I will finish afterwards.\
Away from the sight of thy face my hearts knows no rest nor respite, and my work becomes an endless toil in shoreless sea of toil.\
Today the summer has come at my window with its sights and murmurs; and the beers are playing their minstrelsy at the court of the flowering grove.\
Now it is time to sit quiet, face to face with thee, and to sing dedication of life in this silent and overflowing leisure.

1922.6\
Stray birds of summer come to my window to sing and fly away.And yellow leaves of autumn, which have no songs, flutter and fall there with a sigh.

1922.6\
#verse[
  "What Language is thine ,O sea？\
  "The language of eternal question.“\
  What language is thy answer,  O sky?\
  The language of eternal silence.
]

It is the most distant course that comes nearest to thyself, and that training is the most intricate which leads to the utter simplicity of a tune. 离你最近的地方，路途最远，最简单的音调，需要最苦的练习。 《吉檀迦利》一二 冰心译 一九五五年四月

= 唐

== 范仲淹

#verse[
  江上渔者\
  江上往来人，但爱鲈鱼美。\
  君看一叶舟，出没风波里。
]

== 李白

#verse[
  静夜思\
  床前明月光，疑是地上霜。\
  举头望明月，低头思故乡。
]
