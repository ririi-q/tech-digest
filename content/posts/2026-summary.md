title: TypeScript のツールが、Go と Rust に置き換わった
lead: 2026年のまとめ。TypeScript のコンパイラは Go に、Vite の中身と Bun は Rust になった。
cover: typescript-go
===
## 1年の流れ

| 時期 | 起きたこと |
|---|---|
| 1月 | Astro が Cloudflare に加わる |
| 2月 | React が Meta から、Linux Foundation の下の財団に移る |
| 3月 | Vite 8 が Rolldown を採用。TypeScript 6.0 |
| 4月 | Linux 7.0。Node.js 20 のサポートが終わる |
| 6月 | Vite の開発元 VoidZero が Cloudflare に加わる |
| 7月 | TypeScript 7.0。npm 12。MCP の新しい仕様 |
| 8月 | Bun 1.4 が Rust で書き直される。Mojo 1.0 |
| 9月 | React 19.3 |
| 10月 | Deno が Cloudflare に加わる。Lambda Web Functions。Node.js 26 が LTS になる |
| 11月 | Lambda の実行時間が30分に延びる。AWS Emulator |
| 12月 | TypeScript 7.1、Bun 1.5、Hono 5.0 |

出典：[JavaScript の2026年](https://www.matthewswong.com/en/blog/javascript-2026-year-in-review/)、[Astro](https://astro.build/blog/joining-cloudflare/)、[React の財団](https://react.dev/blog/2026/02/24/the-react-foundation)、[Mojo 1.0](https://modular.com/blog/modular-26-5-mojo-1-0-is-here)、[Bun 1.4](https://bun.com/blog/bun-v1.4)

## AI ワークフロー

### MCP が接続の状態を持たなくなった | 7月28日 | 破壊的変更 | mcp | mcp-stateless

どのサーバーが要求を受けても処理できるため、Lambda や Workers に置きやすい。それまでは、最初に受け取った ID を付けて、同じサーバーに送り続ける必要があった。

```flow
クライアント
-> 要求ごとに、版と能力を送る
ロードバランサー
-> どちらに送ってもよい
サーバー A | サーバー B
```

新しい仕様だけのクライアントは、古い仕様だけのサーバーにつながらない。両方の仕様に対応した実装とはつながる。

出典：[MCP](https://blog.modelcontextprotocol.io/posts/2026-07-28/)、[版の互換性](https://modelcontextprotocol.io/specification/2026-07-28/basic/lifecycle)

### GitHub で取り込まれる変更が、1年足らずで3倍になった | 10月 | 集計 | github | github-prs

プルリクエストの取り込みは、月2.2億件に達した。

出典：[Simon Willison](https://simonwillison.net/tags/agentic-engineering/)

## 主要ライブラリ

### 多くのツールが、大きな版を1つ以上進めた | 1月〜12月 | 集計 | npm vite react nodejs | versions-2026

年の初めと12月25日の版を比べる。

| ツール | 1月1日 | 12月25日 |
|---|---|---|
| TypeScript | 5.9.3 | 7.1.2 |
| Node.js（LTS） | 24.12.0 | 26.15.1 |
| Next.js | 16.1.1 | 16.5.3 |
| React | 19.2.3 | 19.3.1 |
| Vite | 7.3.0 | 8.4.6 |
| ESLint | 9.39.2 | 10.17.0 |
| npm | 11.7.0 | 12.2.3 |
| Bun | 1.3.5 | 1.5.0 |

- Vite 8 は、esbuild と Rollup の2つを、Rust で書いた Rolldown の1つに替えた
- npm 12 は、インストール時のスクリプトを既定で止める
- Node.js 26 は、日付を扱う Temporal が既定で使える
- React 19.3 は、View Transitions が安定版になった

出典：[JavaScript の2026年](https://www.matthewswong.com/en/blog/javascript-2026-year-in-review/)、[React 19.3](https://react.dev/blog/2026/09/09/react-19-3)

## 言語

### TypeScript のコンパイラが Go になった | 7月8日 | 使える | typescript | typescript-go

Microsoft は、全体のビルドが8〜12倍速くなったと報告した。リンターなどの型を使う検査は、同じようには速くならない。typescript-eslint の開発者は、多くの場合はわずかに速いだけだと測定した。

出典：[TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)、[typescript-eslint の測定](https://github.com/typescript-eslint/typescript-eslint/issues/10940)

### Rust が JavaScript を抜いて3位になった | 12月 | 集計 | rust | rust-third

GitHub のプルリクエストの数で、TypeScript と Python に次ぐ。Rust の言語チームの Niko Matsakis が書いた。

出典：[本人のブログ](https://smallcultfollowing.com/babysteps/blog/2026/12/21/reflecting-on-2026/)

## インフラ

### Lambda で普通の Web サーバーが動く | 10月13日 | 使える | aws | lambda-web

Lambda Web Functions は、Express・Fastify・Hono のサーバーをそのまま動かす。通常の関数も、11月19日に実行時間の上限が30分に延びた。

| 項目 | 前 | 今 |
|---|---|---|
| 実行時間の上限 | 15分 | 30分 |
| 書き方 | イベントを受ける関数 | HTTP サーバーも動く |
| 同時に受ける数 | 1つの環境で1件 | Web Functions は128件まで（既定は64件） |
| CPU の料金 | 待ち時間も含む | Web Functions は動いた時間だけ。メモリーと要求の数は別に課金 |

公開時の環境は、Node.js 24・Arm64・2 vCPU・2 GB。AWS の API を手元で動かす無料の AWS Emulator も出た。

出典：[AWS](https://aws.amazon.com/blogs/compute/exploring-aws-lambda-web-functions-for-building-web-applications/)、[30分への延長](https://aws.amazon.com/blogs/compute/announcing-30-minute-timeout-for-on-demand-aws-lambda-event-functions/)、[Ran Isenberg](https://ranthebuilder.cloud/blog/aws-pre-invent-2026-top-announcements-and-takeaways/)

### Cloudflare が JavaScript の開発元を3つ取り込んだ | 1月〜10月 | 移行の期限あり | cloudflare deno vite | cloudflare-acquisitions

Astro、Vite の開発元の VoidZero、Deno が加わった。Deno の実行環境の開発はあと1年で終わり、Deno Deploy は6か月で閉じる。

Deno のチームは、Workers を自分のサーバーで動かす仕組みを作る。Vite などのライセンスは MIT のまま変わらない。

出典：[Deno](https://deno.com/blog/cloudflare)、[VoidZero](https://voidzero.dev/posts/voidzero-cloudflare)

## LLM の仕組み

### 公開モデルの遅れは2〜6か月 | 12月3日 | 集計 | llm | open-models-gap

主な公開モデルは、公開された日の成績で、非公開モデルの2〜6か月前に並ぶ。Sebastian Raschka が比べた。

出典：[Sebastian Raschka](https://sebastianraschka.com/blog/2026/how-far-behind-are-open-weight-models.html)

## OS・低レイヤー

### カーネルの Rust が、実験の扱いを終えた | 4月〜12月 | 使える | linux rust | linux-rust

Linux は 7.0 から 7.4 まで進んだ。

| 版 | 公開日 | 主な変化 |
|---|---|---|
| 7.0 | 4月12日 | Rust が実験の扱いを終えた |
| 7.3 | 10月18日 | スケジューラーを BPF で書く sched_ext が、入れ子に対応した。12月に長期サポート版に決まった |
| 7.4 | 12月20日 | 変更の数が過去最大級 |

出典：[カーネルの版の履歴](https://en.wikipedia.org/wiki/Linux_kernel_version_history)、[Igalia](https://www.igalia.com/2026/10/26/Linux-73-just-got-released,-check-Igalia-contributions.html)、[7.0 の Rust](https://phoronix.com/news/linux-7.0-rust)

## 発言

### Ryan Dahl | 10月9日、公式ブログ | Node.js と Deno の作者 | deno | ryan-dahl

独自の実行環境とホスティングを保つより、Cloudflare との共通の基盤に力を集める。計算・保存・通信をまとめて扱う書き方を広げる。

出典：[Deno](https://deno.com/blog/cloudflare)

### Werner Vogels | 11月24日、年の予測 | Amazon の CTO | aws | werner-vogels

2027年には、公開の前に自社のエージェントがソフトウェアを攻撃して試す工程が、開発の全体に入る。

出典：[Amazon](https://www.aboutamazon.com/news/aws/werner-vogels-tech-predictions-2027)

### Armin Ronacher | 11月、講演 | Flask の作者 | - | armin-ronacher

1年で141のリポジトリを作り、5日より長く手を入れたのは10〜15だけだった。書く量が増えても、人の注意の量が上限になる。

出典：[AI Weekly](https://aiweekly.co/alerts/ronachers-pi-audit-human-attention-caps-ai-code-gains)

### lauren | 5月26日、X の記事 | pstack の作者 | - | lauren

エージェントは、広く並べるより、1つか少数の問題を深く解くために使う。制約になるのは検証。

出典：[How I Use Cursor](https://x.com/poteto/status/2058975157503570132)

## 2027年に期限が来るもの

| 時期 | 対象 |
|---|---|
| 1月31日 | Next.js 15 のサポートが終わる |
| 年の初め | Next.js 17。webpack が外れる |
| 2月28日 | npm で、2要素認証を省く直接の公開が終わる予定 |
| 4月ごろ | Deno Deploy が閉じる |
| 4月30日 | Node.js 22 のサポートが終わる |
| 10月ごろ | Deno の実行環境の開発が終わる |

Deno の2つの時期は、10月9日の発表から数えた目安。

出典：[JavaScript の2026年](https://www.matthewswong.com/en/blog/javascript-2026-year-in-review/)、[Deno](https://deno.com/blog/cloudflare)
