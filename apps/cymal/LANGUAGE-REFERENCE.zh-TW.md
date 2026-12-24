# Cymal 語言參考

<!-- 由 apps/cymal/src/language/ 從編輯器的文件產生。請勿手動編輯：執行 `pnpm --filter @cymal/playground reference`。 -->

其他語言：[English](LANGUAGE-REFERENCE.md)

Cymal 對語言的承諾、snippet 的寫法，以及 Cymal 編輯器會自動完成並說明的每個名稱，簽名與說明都和編輯器的提示相同。

## 目錄

- [穩定性](#stability)
- [Snippet 結構](#snippets)
- [音樂：函式](#functions)
- [音樂：pattern 方法](#methods)
- [音樂：mini-notation](#mini-notation)
- [音樂：音階](#scales)
- [音樂：聲音](#sounds)
- [視覺：全域名稱](#visual-globals)
- [視覺：來源](#visual-sources)
- [視覺：方法](#visual-methods)

<a id="stability"></a>

## 穩定性

- 只使用以下名稱的程式碼，在整個 1.x 版本中都能繼續執行，聽起來、看起來也都一樣。
- 標示為 *暫定* 的分組（進階的 `fxlang` 3D、光線步進與流場元件）在 1.0 之前仍可能變動。
- 底層 Strudel 求值器的其他函式與方法可能也能用，但不在這個承諾之內。

<a id="snippets"></a>

## Snippet 結構

Cymal 的 snippet 是 JavaScript，音樂和視覺在同一個作用域裡求值：

- **速度：**在最上面呼叫 `setcps(cyclesPerSecond)` 或 `setcpm(cyclesPerMinute)`。
- **音樂：**使用 `$:`／`$name:` 標籤區塊（會自動疊在一起），或以最外層的 pattern 運算式結尾（`stack(...)`、`arrange(...)`、`note(...)`、`s(...)`）。只有視覺的 snippet 會播放靜音。
- **視覺：**視覺鏈以 `.out()` 結尾，取代目前的 Visual 預設。中間的視覺階段保持不設上限的 HDR；輸出只在 `.out()` 時夾到 `[0, 1]` 一次。

<a id="functions"></a>

## 音樂：函式

單獨呼叫，用來開始一個 pattern、組合 pattern、設定速度或產生訊號。

### 建立 pattern

- <a id="fn-s"></a>**`s("sounds")`**：依名稱播放聲音，pattern 的每一步一個：取樣（bd、sd、hh…）或合成器波形（sawtooth、sine…）。

  ```js
  s("bd sd bd sd")
  ```

- <a id="fn-sound"></a>**`sound("sounds")`**：和 s() 相同：依名稱播放聲音，pattern 的每一步一個。

- <a id="fn-note"></a>**`note("notes")`**：播放音高。音符是名稱加八度（c3、eb4、f#2）或 MIDI 編號（60 = 中央 C）。用 .s() 選樂器。

  ```js
  note("c3 eb3 g3").s("piano")
  ```

- <a id="fn-n"></a>**`n("numbers")`**：用數字挑選：聲音的取樣變體（bd:0、bd:1…），或在使用 .scale() 時代表音階的第幾級。

- <a id="fn-chord"></a>**`chord("symbols")`**：一串和弦符號的 pattern（C、Am7、F^7…）。加上 .voicing() 把每個和弦變成實際播放的音符。

  ```js
  chord("<C Am F G>").voicing()
  ```

- <a id="fn-pure"></a>**`pure(value)`**：每個循環重複同一個值的 pattern。

- <a id="fn-silence"></a>**`silence`**：什麼都不播放的 pattern。適合用來把某一層靜音。

### 組合

- <a id="fn-stack"></a>**`stack(a, b, …)`**：同時播放多個 pattern，疊在一起：鼓、貝斯和和弦一起響。

  ```js
  stack(s("bd*4"), note("c2").s("sawtooth"))
  ```

- <a id="fn-cat"></a>**`cat(a, b, …)`**：一個接一個播放 pattern，每個循環一個。

- <a id="fn-slowcat"></a>**`slowcat(a, b, …)`**：一個接一個播放 pattern，每個循環一個（和 cat 相同）。

- <a id="fn-fastcat"></a>**`fastcat(a, b, …)`**：把這些 pattern 擠進一個循環，一個接一個。

- <a id="fn-arrange"></a>**`arrange([cycles, pattern], …)`**：編排一首歌：每個 pattern 播放指定的循環數，再換下一個。

  ```js
  arrange([8, verse], [8, chorus])
  ```

### 速度

- <a id="fn-setcps"></a>**`setcps(cycles per second)`**：以每秒循環數設定速度。寫成 setcps(bpm / 60 / beats)，beats 是一個循環的拍數：setcps(120 / 60 / 4) 就是 120 BPM、一個循環 4 拍。換句話說，一個循環算作 4 拍。

  ```js
  setcps(120 / 60 / 4)  // 120 BPM
  ```

- <a id="fn-setcpm"></a>**`setcpm(cycles per minute)`**：以每分鐘循環數設定速度。在 4/4 拍中，每分鐘循環數 = BPM / 4。

### 連續訊號

- <a id="fn-sine"></a>**`sine`**：每個循環平滑地升降一次的波，範圍 0 到 1。用來讓數值隨時間變化。

  ```js
  .lpf(sine.range(400, 2000).slow(4))
  ```

- <a id="fn-cosine"></a>**`cosine`**：和 sine 一樣，但晚四分之一個循環。

- <a id="fn-saw"></a>**`saw`**：每個循環從 0 上升到 1，再跳回起點的斜坡。

- <a id="fn-isaw"></a>**`isaw`**：每個循環從 1 下降到 0 的斜坡。

- <a id="fn-tri"></a>**`tri`**：以直線升降的波，每個循環從 0 到 1 再回來一次。

- <a id="fn-perlin"></a>**`perlin`**：在 0 到 1 之間平滑隨機地遊走。適合做細微、自然的飄移。

  ```js
  .gain(perlin.range(0.6, 0.9))
  ```

- <a id="fn-rand"></a>**`rand`**：每個事件都給一個新的 0 到 1 之間的隨機值。

<a id="methods"></a>

## 音樂：pattern 方法

在 pattern 上呼叫，例如 `s("bd sd").gain(0.8)`。

### 聲音與音高

- <a id="method-s"></a>**`.s("sound")`**：為這些音符選擇樂器：合成器波形（sawtooth、triangle、sine）或取樣樂器（piano…）。

  ```js
  note("c3 e3").s("triangle")
  ```

- <a id="method-sound"></a>**`.sound("sound")`**：和 .s() 相同：為這些音符選擇樂器。

- <a id="method-n"></a>**`.n("numbers")`**：用數字挑選取樣變體（0 是第一個），或搭配 .scale() 代表音階的第幾級。

- <a id="method-note"></a>**`.note("notes")`**：設定每個事件的音高，用音名（c3、f#4）或 MIDI 編號。

- <a id="method-bank"></a>**`.bank("name")`**：使用某台鼓機的鼓聲，例如 RolandTR808 或 RolandTR909，套用到 bd、sd、hh…

  ```js
  s("bd sd").bank("RolandTR909")
  ```

- <a id="method-chord"></a>**`.chord("names")`**：依名稱設定要播放的和弦（Am7、Dm7、G7）；搭配 n() 時，n 依序挑選和弦音：就是琶音。

- <a id="method-voicing"></a>**`.voicing()`**：把和弦符號變成音符，像鍵盤手那樣把音分散排開。

  ```js
  chord("<C Am F G>").voicing().s("piano")
  ```

- <a id="method-scale"></a>**`.scale("root:mode")`**：把數字變成音階裡的音，所以 n("0 2 4") 會播放音階的第一、第三和第五個音。

  ```js
  n("0 2 4").scale("C:minor")
  ```

- <a id="method-transpose"></a>**`.transpose(semitones)`**：把音符往上（負數則往下）移這麼多個半音。

- <a id="method-octave"></a>**`.octave(n)`**：把音符往上（負數則往下）移這麼多個八度，合成器和取樣聲音都一樣，和弦裡的每個音也是。沒有音符的聲音（例如鼓）維持原樣。（Strudel 只會移動合成器。）

  ```js
  note("c3 e3 g3").s("piano").octave(1)
  ```

- <a id="method-add"></a>**`.add(amount)`**：每個值都加上這個數。要移動音符，就加上一個音符：note("c3 e3").add(note(12)) 高一個八度（只寫 .add(12) 音符不會變）。

- <a id="method-sub"></a>**`.sub(amount)`**：每個值都減去這個數。

- <a id="method-mul"></a>**`.mul(amount)`**：每個值都乘上這個數。

### 音量與立體聲

- <a id="method-gain"></a>**`.gain(amount)`**：音量。1 是全音量，0.5 較小聲，0 是無聲。給一串值的 pattern，每一步就有各自的音量。

  ```js
  s("hh*8").gain("0.3 0.15")
  ```

- <a id="method-velocity"></a>**`.velocity(0..1)`**：每個音符彈奏的力度，0 到 1。會按比例調整音量。

- <a id="method-pan"></a>**`.pan(0..1)`**：左右位置：0 是左，0.5 是中間，1 是右。

- <a id="method-orbit"></a>**`.orbit(number)`**：把聲音送到一條效果匯流排。同一個 orbit 上的聲音共用一個殘響和延遲；給各聲部各自的 orbit，讓效果互不干擾。

### 濾波器

- <a id="method-lpf"></a>**`.lpf(hz)`**：低通濾波器：讓低頻通過，濾掉高於這個頻率的聲音。數值越低，聲音越暗、越悶。

  ```js
  .lpf(800)
  ```

- <a id="method-cutoff"></a>**`.cutoff(hz)`**：和 .lpf() 相同：低通濾波器的截止頻率，單位 Hz。

- <a id="method-lpq"></a>**`.lpq(amount)`**：低通濾波器的共振：加強截止頻率附近的聲音。數值越高，越會鳴響、發出哨聲。

  ```js
  .lpf(600).lpq(8)
  ```

- <a id="method-resonance"></a>**`.resonance(amount)`**：和 .lpq() 相同：低通濾波器的共振。

- <a id="method-hpf"></a>**`.hpf(hz)`**：高通濾波器：濾掉低於這個頻率的聲音。讓聲音變薄，例如不讓 pad 跟貝斯打架。

  ```js
  .hpf(300)
  ```

- <a id="method-bpf"></a>**`.bpf(hz)`**：帶通濾波器：保留這個頻率附近的一段，濾掉上下兩側。

- <a id="method-lpenv"></a>**`.lpenv(amount)`**：濾波器包絡深度：每個音符開頭時低通濾波器打開多少，然後再回穩。做出「wow」或撥弦感。

- <a id="method-lpattack"></a>**`.lpattack(seconds)`**：每個音符開頭時，濾波器包絡要多久才打開。

- <a id="method-lpdecay"></a>**`.lpdecay(seconds)`**：每個音符開始後，濾波器包絡要多久才落回原處。

- <a id="method-vowel"></a>**`.vowel("a e i o u")`**：母音形狀的濾波器，讓聲音像在唸 a、e、i、o 或 u。

### 空間與失真

- <a id="method-room"></a>**`.room(amount)`**：殘響：把聲音放進一個空間。0 是乾聲；約 0.3 是小房間，接近 1 是大廳。

  ```js
  .room(0.5)
  ```

- <a id="method-size"></a>**`.size(amount)`**：殘響空間的大小；數值越大，尾音越長。

- <a id="method-roomsize"></a>**`.roomsize(amount)`**：和 .size() 相同：殘響空間的大小。

- <a id="method-delay"></a>**`.delay(amount)`**：回音：重複聲有多大聲，0 到 1。用 .delaytime() 設定間隔，用 .delayfeedback() 設定持續多久。

  ```js
  .delay(0.4).delayfeedback(0.5)
  ```

- <a id="method-delaytime"></a>**`.delaytime(cycles)`**：回音之間的時間，單位是循環（在 4/4 拍中 0.25 是四分之一小節）。

- <a id="method-delayfeedback"></a>**`.delayfeedback(0..1)`**：每次回音有多少送回下一次：數值越高，重複越久。請保持在 1 以下。

- <a id="method-distort"></a>**`.distort(amount)`**：失真：把聲音推爆，帶來顆粒感和破音。小數值讓聲音變暖；大數值很刺耳。聲音變大時要把增益調低。

  ```js
  .distort(1.5).gain(0.5)
  ```

- <a id="method-shape"></a>**`.shape(0..1)`**：波形塑形失真；數值越高，泛音和響度越多。

- <a id="method-crush"></a>**`.crush(bits)`**：位元壓縮：位元越少，聲音越 lo-fi、越數位（16 是乾淨的，4 非常破）。

- <a id="method-coarse"></a>**`.coarse(factor)`**：降低取樣率，做出帶混疊的復古聲音。1 是不變。

### 包絡與調變

- <a id="method-attack"></a>**`.attack(seconds)`**：每個音符淡入要多久。0 是立刻出聲；數值越大越慢慢湧現，像 pad 一樣。

- <a id="method-decay"></a>**`.decay(seconds)`**：起音之後，音符要多久才降到延持音量。

- <a id="method-sustain"></a>**`.sustain(0..1)`**：衰減之後，持續按住的音符停留的音量，以峰值的比例表示。0 會做出短促的撥弦聲。

- <a id="method-release"></a>**`.release(seconds)`**：音符結束後還會繼續響多久並淡出。數值越長，音符越會彼此交融。

- <a id="method-vib"></a>**`.vib(hz)`**：顫音：每秒讓音高晃動這麼多次。

- <a id="method-vibmod"></a>**`.vibmod(semitones)`**：顫音深度：音高晃動的幅度，單位是半音。

- <a id="method-fm"></a>**`.fm(index)`**：調頻深度：為合成器波形加上像鐘聲或金屬般的泛音。搭配 .fmh() 和 .fmdecay() 使用。

  ```js
  note("e4 g4").s("sine").fm(2).fmh(3)
  ```

- <a id="method-fmh"></a>**`.fmh(ratio)`**：FM 諧波比：調變器頻率相對於音符音高的比例（2 或 3 適合鐘聲）。

- <a id="method-fmdecay"></a>**`.fmdecay(seconds)`**：起音之後，FM 帶來的明亮感消退得多快。

### 取樣播放

- <a id="method-begin"></a>**`.begin(0..1)`**：從取樣的哪裡開始播放，以長度的比例表示。

- <a id="method-end"></a>**`.end(0..1)`**：在取樣的哪裡停止，以長度的比例表示。

- <a id="method-speed"></a>**`.speed(rate)`**：取樣的播放速度：2 是高八度並快一倍，負數則倒著播放。

- <a id="method-chop"></a>**`.chop(n)`**：把每個取樣切成 n 段，依序播放。

- <a id="method-clip"></a>**`.clip(factor)`**：乘上每個音符的長度：小於 1 讓音符變短，大於 1 讓它們重疊。

- <a id="method-legato"></a>**`.legato(factor)`**：和 .clip() 相同：調整每個音符的長度。

### 時間與結構

- <a id="method-slow"></a>**`.slow(factor)`**：把 pattern 拉長到更多循環：.slow(2) 以一半速度播放，花兩個循環。

  ```js
  note("<c3 f3>").slow(2)
  ```

- <a id="method-fast"></a>**`.fast(factor)`**：壓縮 pattern：.fast(2) 每個循環播放兩次。

- <a id="method-density"></a>**`.density(factor)`**：和 .fast() 相同：每個循環播放 pattern 這麼多次。

- <a id="method-early"></a>**`.early(cycles)`**：把 pattern 往前移這麼多個循環。

- <a id="method-late"></a>**`.late(cycles)`**：把 pattern 往後移這麼多個循環（0.01 是微微推一下，適合慵懶的感覺）。

- <a id="method-struct"></a>**`.struct("pattern")`**：給 pattern 新的節奏：只在 struct pattern 有 x（或 true）的地方播放，其他地方休止。

  ```js
  note("c2").struct("x ~ x x ~ x ~ ~")
  ```

- <a id="method-mask"></a>**`.mask("pattern")`**：把 mask pattern 為 0（或 ~）的步靜音，其餘保留。

- <a id="method-rev"></a>**`.rev()`**：把 pattern 的每個循環倒過來播放。

- <a id="method-ply"></a>**`.ply(n)`**：在每個事件自己的步裡重複 n 次。

- <a id="method-arp"></a>**`.arp("pattern")`**：把每個和弦的音一個一個播放，照指定的順序（up、down、0 2 1…）。

- <a id="method-swingBy"></a>**`.swingBy(amount, n)`**：搖擺：每個循環分成 n 組，每隔一步就延後 `amount` 步。

  ```js
  .swingBy(1/6, 4)
  ```

### 訊號與隨機

- <a id="method-range"></a>**`.range(min, max)`**：把一個訊號（sine、saw、perlin…）從原本的 0 到 1，改成在 min 和 max 之間變化。

  ```js
  sine.range(300, 3000)
  ```

- <a id="method-segment"></a>**`.segment(steps)`**：每個循環對連續訊號取樣這麼多次，把它變成一步一步。

- <a id="method-every"></a>**`.every(n, fn)`**：每 n 個循環才套用一次這個函式。

- <a id="method-sometimes"></a>**`.sometimes(fn)`**：隨機對大約一半的事件套用函式。

- <a id="method-sometimesBy"></a>**`.sometimesBy(0..1, fn)`**：隨機對這個比例的事件套用函式。

  ```js
  .sometimesBy(0.3, x => x.add(note(12)))
  ```

- <a id="method-degrade"></a>**`.degrade()`**：隨機丟掉大約一半的事件。

- <a id="method-degradeBy"></a>**`.degradeBy(0..1)`**：隨機丟掉這個比例的事件。

- <a id="method-off"></a>**`.off(time, fn)`**：加上一份往後移 `time`（單位是循環）的 pattern 副本，並套用函式。

  ```js
  .off(1/8, x => x.add(note(7)))
  ```

- <a id="method-jux"></a>**`.jux(fn)`**：把 pattern 播放兩次，一個全左、一個全右，右邊套用這個函式。

### 視覺標記

- <a id="method-color"></a>**`.color("css colour")`**：這個聲部在視覺回饋中的顏色。不會改變聲音。

<a id="mini-notation"></a>

## 音樂：mini-notation

寫在 pattern 字串的引號裡，例如 `s("bd*2 [sd sd]")`。

### 符號

- <a id="mini-u7e"></a>**`~`**：休止：什麼都不播放的一步。

  ```js
  "bd ~ sd ~"
  ```

- <a id="mini-u2d"></a>**`-`**：休止，和 ~ 相同。

- <a id="mini-u2a"></a>**`x*n`**：在這一步自己的空間裡播放 n 次：變快。

  ```js
  "hh*8"
  ```

- <a id="mini-u2f"></a>**`x/n`**：每 n 個循環才播放這一步一次：變慢。

  ```js
  "bd/2"
  ```

- <a id="mini-u5b"></a>**`[a b]`**：把裡面的步依序塞進一步裡：[sd sd] 在一步的時間內打兩下小鼓。

  ```js
  "bd [sd sd]"
  ```

- <a id="mini-u3c"></a>**`<a b c>`**：每個循環輪流播放其中一個：第一個循環播 a，下一個播 b，依此類推。

  ```js
  note("<c3 f3 g3>")
  ```

- <a id="mini-u7b"></a>**`{a b c}%n`**：固定長度的步，跨越整個循環：{a b c}%4 每個循環播放四步，重複 a b c，所以這個循環會和小節錯開。

  ```js
  "{bd sd hh}%4"
  ```

- <a id="mini-u2c"></a>**`a, b`**：兩者同時播放，疊在一起：一個和弦，或兩個節奏一起。

  ```js
  note("[c3,e3,g3]")
  ```

- <a id="mini-u40"></a>**`x@n`**：讓這一步的長度是其他步的 n 倍。

  ```js
  "c3@3 e3"
  ```

- <a id="mini-u21"></a>**`x!n`**：把這一步重複 n 次，每次都佔完整的一步。

  ```js
  "bd!3 sd"
  ```

- <a id="mini-u3f"></a>**`x?`**：這一步只會隨機地偶爾播放（一半的機率；x?0.2 則有 20% 的機率不播）。

- <a id="mini-u3a"></a>**`name:n`**：挑選取樣的第 n 個變體：bd:0 是第一個，bd:1 是下一個。

  ```js
  "bd:3"
  ```

- <a id="mini-u28"></a>**`x(k,n)`**：歐幾里得節奏：把 k 下打擊盡量平均地分散在 n 步裡。

  ```js
  "bd(3,8)"
  ```

- <a id="mini-u7c"></a>**`a | b`**：每個循環從這些選項中隨機挑一個。

- <a id="mini-u25"></a>**`{a b c}%n`**：把大括號裡的步以每個循環 n 步播放並重複：短的循環會和拍子錯開。

  ```js
  "{bd sd hh}%8"
  ```

- <a id="mini-_"></a>**`x _`**：把前一步再延長一步。

- <a id="mini-."></a>**`a . b`**：把 pattern 分成長度相等的幾組。

<a id="scales"></a>

## 音樂：音階

`.scale("root:name")` 用的名稱，例如 `n("0 2 4").scale("C:minor")`。

### 音階

| 名稱 | 說明 |
| --- | --- |
| <a id="scale-major"></a>`major` | 明亮、最常見的音階（do re mi）。 |
| <a id="scale-minor"></a>`minor` | 自然小調音階：比大調更暗、更憂傷。 |
| <a id="scale-dorian"></a>`dorian` | 升高第 6 音的小調：是小調但帶著希望，常見於放克和爵士。 |
| <a id="scale-phrygian"></a>`phrygian` | 降低第 2 音的小調：緊張，帶有西班牙或金屬樂的味道。 |
| <a id="scale-lydian"></a>`lydian` | 升高第 4 音的大調：夢幻、飄浮，常見於電影配樂。 |
| <a id="scale-mixolydian"></a>`mixolydian` | 降低第 7 音的大調：有藍調味，像搖滾。 |
| <a id="scale-locrian"></a>`locrian` | 最暗的調式：不穩定，很少作為整首歌的調性。 |
| <a id="scale-harmonicu3aminor"></a>`harmonic:minor` | 升高第 7 音的小調：戲劇化，帶點異國風情。 |
| <a id="scale-melodicu3aminor"></a>`melodic:minor` | 升高第 6 和第 7 音的小調：流暢、有爵士味。 |
| <a id="scale-majoru3apentatonic"></a>`major:pentatonic` | 大調的五個音：怎麼彈都不衝突；聽起來像民謠或流行。 |
| <a id="scale-minoru3apentatonic"></a>`minor:pentatonic` | 小調的五個音：搖滾和藍調獨奏的音階。 |
| <a id="scale-minoru3ablues"></a>`minor:blues` | 小調五聲音階加上「藍調音」：粗獷的藍調。 |
| <a id="scale-chromatic"></a>`chromatic` | 全部十二個音。 |
| <a id="scale-wholeu3atone"></a>`whole:tone` | 相隔全音的六個音：朦朧、如夢似幻。 |

<a id="sounds"></a>

## 音樂：聲音

`s("…")` 用的名稱。授權與來源請見 [CREDITS.md](CREDITS.md)。

### 內建鼓組（MIT）

| 名稱 | 說明 |
| --- | --- |
| <a id="sound-bd"></a>`bd` | 大鼓：低沉的咚聲，通常落在拍點上。 |
| <a id="sound-sd"></a>`sd` | 小鼓：清脆的啪聲，通常在第 2 和第 4 拍。 |
| <a id="sound-rim"></a>`rim` | 鼓框聲：敲在小鼓邊緣的清脆喀聲。 |
| <a id="sound-cp"></a>`cp` | 拍手。 |
| <a id="sound-lt"></a>`lt` | 低音通鼓。 |
| <a id="sound-mt"></a>`mt` | 中音通鼓。 |
| <a id="sound-ht"></a>`ht` | 高音通鼓。 |
| <a id="sound-hh"></a>`hh` | 閉合腳踏鈸：短促的滴答聲，用來維持節拍。 |
| <a id="sound-oh"></a>`oh` | 開放腳踏鈸：比較長、比較散的腳踏鈸聲。 |
| <a id="sound-cr"></a>`cr` | 碎音鈸：段落開頭的一大聲。 |
| <a id="sound-rd"></a>`rd` | 疊音鈸。 |
| <a id="sound-cb"></a>`cb` | 牛鈴。 |

### 貝斯（MIT）

| 名稱 | 說明 |
| --- | --- |
| <a id="sound-bass"></a>`bass` | 取樣的貝斯。 |

### 合成器與雜訊

| 名稱 | 說明 |
| --- | --- |
| <a id="sound-sawtooth"></a>`sawtooth` | 合成器：鋸齒波，明亮、嗡嗡作響。經典的貝斯和主旋律音色；用 .lpf() 讓它柔和一點。 |
| <a id="sound-square"></a>`square` | 合成器：方波，空洞、帶簧片感，像老遊戲機。 |
| <a id="sound-triangle"></a>`triangle` | 合成器：三角波，柔和、像長笛。 |
| <a id="sound-sine"></a>`sine` | 合成器：正弦波，最純粹的音色。圓潤的超低音或柔和的鐘聲。 |
| <a id="sound-supersaw"></a>`supersaw` | 合成器：多個走音的鋸齒波疊在一起，寬闊閃亮（trance 主旋律、厚重的 pad）。 |
| <a id="sound-white"></a>`white` | 雜訊：白雜訊，明亮的嘶嘶聲。適合做漸強音效和腳踏鈸。 |
| <a id="sound-pink"></a>`pink` | 雜訊：粉紅雜訊，比白雜訊更柔和、圓潤的嘶嘶聲。 |
| <a id="sound-brown"></a>`brown` | 雜訊：棕色雜訊，低沉的隆隆聲。 |
| <a id="sound-crackle"></a>`crackle` | 雜訊：稀疏隨機的劈啪聲，像黑膠唱片上的灰塵。 |

### 鋼琴（CC BY 3.0）

| 名稱 | 說明 |
| --- | --- |
| <a id="sound-piano"></a>`piano` | 取樣的原聲鋼琴。 |

### VCSL（CC0 1.0）

| 名稱 | 說明 |
| --- | --- |
| <a id="sound-tom"></a>`tom` | 管弦樂通鼓（VCSL）。 |
| <a id="sound-tom_stick"></a>`tom_stick` | 用鼓棒敲的管弦樂通鼓（VCSL）。 |
| <a id="sound-tom2_stick"></a>`tom2_stick` | 另一個調音不同、用鼓棒敲的管弦樂通鼓（VCSL）。 |
| <a id="sound-sus_cymbal"></a>`sus_cymbal` | 懸吊鈸的漸強，用槌滾奏（VCSL）。 |
| <a id="sound-glockenspiel"></a>`glockenspiel` | 鐵琴：小而明亮的金屬音條（VCSL）。 |
| <a id="sound-vibraphone"></a>`vibraphone` | 顫音琴：溫暖的金屬音條，帶著柔和的閃爍（VCSL）。 |
| <a id="sound-vibraphone_bowed"></a>`vibraphone_bowed` | 用弓拉奏的顫音琴音條：悠長、如玻璃般的音色（VCSL）。 |
| <a id="sound-harp"></a>`harp` | 豎琴（VCSL）。 |
| <a id="sound-marktrees"></a>`marktrees` | 音樹（風鈴條）：閃閃發亮的一刷（VCSL）。 |
| <a id="sound-oceandrum"></a>`oceandrum` | 海浪鼓：滾動的珠子，聽起來像海浪（VCSL）。 |
| <a id="sound-strumstick"></a>`strumstick` | Strumstick：小型撥弦民俗弦樂器（VCSL）。 |
| <a id="sound-pipeorgan_quiet"></a>`pipeorgan_quiet` | 管風琴，輕柔的音栓（VCSL）。 |
| <a id="sound-bassdrum1"></a>`bassdrum1` | 大鼓，音樂會用（VCSL）。 |
| <a id="sound-bassdrum2"></a>`bassdrum2` | 另一個更低沉的音樂會大鼓（VCSL）。 |
| <a id="sound-hihat"></a>`hihat` | 腳踏鈸（VCSL）。 |
| <a id="sound-clap"></a>`clap` | 拍手（VCSL）。 |
| <a id="sound-woodblock"></a>`woodblock` | 木塊：乾脆的木頭叩聲（VCSL）。 |
| <a id="sound-timpani"></a>`timpani` | 定音鼓：可調音的管弦樂鍋形鼓（VCSL）。 |
| <a id="sound-timpani_roll"></a>`timpani_roll` | 定音鼓滾奏：隆隆的漸強（VCSL）。 |
| <a id="sound-gong"></a>`gong` | 鑼（VCSL）。 |
| <a id="sound-framedrum"></a>`framedrum` | 框鼓：寬大的手鼓，低沉柔和（VCSL）。 |
| <a id="sound-marimba"></a>`marimba` | 馬林巴木琴：溫暖的木質音條（VCSL）。 |
| <a id="sound-fmpiano"></a>`fmpiano` | FM 電鋼琴：像鐘聲的 Rhodes 風格鍵盤（VCSL）。 |
| <a id="sound-wineglass"></a>`wineglass` | 酒杯：摩擦杯緣發出一個純淨的音（VCSL）。 |
| <a id="sound-tubularbells"></a>`tubularbells` | 管鐘：像教堂鐘聲的鳴響（VCSL）。 |
| <a id="sound-triangles"></a>`triangles` | 管弦樂三角鐵（VCSL）。 |
| <a id="sound-tom_rim"></a>`tom_rim` | 敲在鼓框上的管弦樂通鼓：乾脆的喀聲（VCSL）。 |
| <a id="sound-tom_mallet"></a>`tom_mallet` | 用軟槌敲的管弦樂通鼓（VCSL）。 |
| <a id="sound-tambourine"></a>`tambourine` | 鈴鼓（VCSL）。 |
| <a id="sound-slapstick"></a>`slapstick` | 拍板：兩塊木板拍在一起，像鞭子的響聲（VCSL）。 |
| <a id="sound-sax"></a>`sax` | 薩克斯風（VCSL）。 |
| <a id="sound-darbuka"></a>`darbuka` | 達布卡鼓：高腳杯形的手鼓；doum 是低音，tek 和 ka 是高音（VCSL）。 |
| <a id="sound-dantranh"></a>`dantranh` | Đàn tranh：越南箏，撥奏（VCSL）。 |
| <a id="sound-dantranh_tremolo"></a>`dantranh_tremolo` | 以輪指奏法彈的 Đàn tranh，快速撥弦（VCSL）。 |
| <a id="sound-cajon"></a>`cajon` | 木箱鼓（Cajón）：坐在上面拍打的箱形鼓（VCSL）。 |
| <a id="sound-cabasa"></a>`cabasa` | 卡巴薩：在金屬表面上搖動珠子的搖鈴（VCSL）。 |
| <a id="sound-brakedrum"></a>`brakedrum` | 煞車鼓：像敲鐘一樣敲汽車煞車鼓，刺耳又有金屬感（VCSL）。 |
| <a id="sound-belltree"></a>`belltree` | 鈴樹：一串疊起的鈴，刷出閃亮的音串（VCSL）。 |
| <a id="sound-anvil"></a>`anvil` | 鐵砧：敲擊鋼鐵，堅硬的鳴響（VCSL）。 |

另外還有：<a id="sound-ballwhistle"></a>`ballwhistle`, <a id="sound-bongo"></a>`bongo`, <a id="sound-conga"></a>`conga`, <a id="sound-timpani2"></a>`timpani2`, <a id="sound-tom2_mallet"></a>`tom2_mallet`, <a id="sound-tom2_rim"></a>`tom2_rim`, <a id="sound-recorder_alto_stacc"></a>`recorder_alto_stacc`, <a id="sound-recorder_alto_vib"></a>`recorder_alto_vib`, <a id="sound-recorder_alto_sus"></a>`recorder_alto_sus`, <a id="sound-recorder_bass_stacc"></a>`recorder_bass_stacc`, <a id="sound-recorder_bass_vib"></a>`recorder_bass_vib`, <a id="sound-recorder_bass_sus"></a>`recorder_bass_sus`, <a id="sound-recorder_soprano_stacc"></a>`recorder_soprano_stacc`, <a id="sound-recorder_soprano_sus"></a>`recorder_soprano_sus`, <a id="sound-recorder_tenor_stacc"></a>`recorder_tenor_stacc`, <a id="sound-recorder_tenor_vib"></a>`recorder_tenor_vib`, <a id="sound-recorder_tenor_sus"></a>`recorder_tenor_sus`, <a id="sound-pipeorgan_loud_pedal"></a>`pipeorgan_loud_pedal`, <a id="sound-pipeorgan_loud"></a>`pipeorgan_loud`, <a id="sound-pipeorgan_quiet_pedal"></a>`pipeorgan_quiet_pedal`, <a id="sound-organ_4inch"></a>`organ_4inch`, <a id="sound-organ_8inch"></a>`organ_8inch`, <a id="sound-organ_full"></a>`organ_full`, <a id="sound-trainwhistle"></a>`trainwhistle`, <a id="sound-harmonica"></a>`harmonica`, <a id="sound-harmonica_soft"></a>`harmonica_soft`, <a id="sound-harmonica_vib"></a>`harmonica_vib`, <a id="sound-super64"></a>`super64`, <a id="sound-super64_acc"></a>`super64_acc`, <a id="sound-super64_vib"></a>`super64_vib`, <a id="sound-siren"></a>`siren`, <a id="sound-didgeridoo"></a>`didgeridoo`, <a id="sound-saxello"></a>`saxello`, <a id="sound-saxello_stacc"></a>`saxello_stacc`, <a id="sound-saxello_vib"></a>`saxello_vib`, <a id="sound-sax_stacc"></a>`sax_stacc`, <a id="sound-sax_vib"></a>`sax_vib`, <a id="sound-folkharp"></a>`folkharp`, <a id="sound-dantranh_vibrato"></a>`dantranh_vibrato`, <a id="sound-clavisynth"></a>`clavisynth`, <a id="sound-wineglass_slow"></a>`wineglass_slow`, <a id="sound-agogo"></a>`agogo`, <a id="sound-balafon_hard"></a>`balafon_hard`, <a id="sound-balafon_soft"></a>`balafon_soft`, <a id="sound-balafon"></a>`balafon`, <a id="sound-clash"></a>`clash`, <a id="sound-clash2"></a>`clash2`, <a id="sound-clave"></a>`clave`, <a id="sound-cowbell"></a>`cowbell`, <a id="sound-fingercymbal"></a>`fingercymbal`, <a id="sound-flexatone"></a>`flexatone`, <a id="sound-gong2"></a>`gong2`, <a id="sound-guiro"></a>`guiro`, <a id="sound-handbells"></a>`handbells`, <a id="sound-handchimes"></a>`handchimes`, <a id="sound-ratchet"></a>`ratchet`, <a id="sound-sleighbells"></a>`sleighbells`, <a id="sound-slitdrum"></a>`slitdrum`, <a id="sound-sus_cymbal2"></a>`sus_cymbal2`, <a id="sound-tambourine2"></a>`tambourine2`, <a id="sound-tubularbells2"></a>`tubularbells2`, <a id="sound-vibraphone_soft"></a>`vibraphone_soft`, <a id="sound-vibraslap"></a>`vibraslap`, <a id="sound-xylophone_hard_pp"></a>`xylophone_hard_pp`, <a id="sound-xylophone_hard_ff"></a>`xylophone_hard_ff`, <a id="sound-xylophone_medium_ff"></a>`xylophone_medium_ff`, <a id="sound-xylophone_medium_pp"></a>`xylophone_medium_pp`, <a id="sound-xylophone_soft_pp"></a>`xylophone_soft_pp`, <a id="sound-xylophone_soft_ff"></a>`xylophone_soft_ff`。

### 音色組，用於 `.bank("…")`

| 名稱 | 說明 |
| --- | --- |
| <a id="bank-808"></a>`808` | Cymal 內建的 808 鼓組（MIT）。 |

<a id="visual-globals"></a>

## 視覺：全域名稱

程式碼的視覺部分可以單獨使用的名稱，以及 `m`、`v` 和 `s0`…`s3` 上的欄位。

### 程式

- <a id="global-time"></a>**`time`**：視覺時間的秒數，以 `speed` 的速度前進。在視覺參數裡讀取，例如 () => time * 0.5。

- <a id="global-speed"></a>**`speed = number | () => number`**：`time` 前進的快慢（1 是真實時間）。函式每個影格都會讀一次，所以可以跟著音樂變。

  ```js
  speed = () => 0.7 + m.energy
  ```

- <a id="global-stitch"></a>**`stitch(scene(…), scene(…), …)`**：依序播放一個個視覺場景。在場景裡，v.progress、v.elapsed 和 v.duration 描述該場景。

  ```js
  stitch(scene(osc(10), 8), scene(osc(30).kaleid(4), 8))
  ```

- <a id="global-scene"></a>**`scene(visual, seconds, { fadeIn?, fadeOut? }?)`**：stitch() 的一個場景：一個視覺和它持續的秒數（4 * m.cycle：音樂的四個循環）。fadeIn 和 fadeOut 在這麼多秒內淡入／淡出，從黑色開始、到黑色結束，或用 [seconds, [r, g, b]] 淡到某個顏色。

  ```js
  stitch(scene(osc(10), 4 * m.cycle, { fadeIn: 2 }), scene(osc(30).kaleid(4), 4 * m.cycle))
  ```

### 圖片與影片

- <a id="global-s0"></a>**`s0.initImage(url)`**：腳本自帶的一張畫面（s0 到 s3），和 Hydra 一樣：用 s0.initImage(url) 給它圖片，或用 s0.initVideo(url) 給它影片，再用 src(s0) 畫出來。把圖片檔拖到編輯器上，就會變成這樣一行。

  ```js
  s0.initImage('https://…/cat.png')
  src(s0).ascii().out()
  ```

- <a id="global-s1"></a>**`s1.initImage(url)`**：腳本自帶的一張畫面；見 s0。

- <a id="global-s2"></a>**`s2.initImage(url)`**：腳本自帶的一張畫面；見 s0。

- <a id="global-s3"></a>**`s3.initImage(url)`**：腳本自帶的一張畫面；見 s0。

- <a id="global-s0.initImage"></a>**`s0.initImage(url)`**：給來源一張圖片：它的網址（'https://…'，必須在允許其他網站讀取的網站上），或圖片本身（'data:image/png;base64,…'，編輯器會把它摺疊顯示；把圖片檔拖到編輯器上就會寫出這種內容）。動態 GIF 會動，跟著腳本的時間。用 src(s0) 畫出來：它會保持原本比例，周圍的空間是空的。

  ```js
  s0.initImage('https://…/cat.png')
  src(s0).ascii().out()
  ```

- <a id="global-s0.initVideo"></a>**`s0.initVideo(url)`**：用網址給來源一段影片（'https://…/clip.mp4'，必須在允許其他網站讀取的網站上）。它會自己播放，沒有聲音、循環播放，不跟歌曲同步。和圖片一樣用 src(s0) 畫出來。

  ```js
  s0.initVideo('https://…/clip.mp4')
  src(s0, 'cover').out()
  ```

### 音樂特徵

- <a id="global-m"></a>**`m.kick, m.bass, …`**：這個影格音樂正在做什麼（等同 music.*）。在視覺參數裡讀取。

- <a id="global-music"></a>**`music.kick, music.bass, …`**：這個影格音樂正在做什麼（簡寫為 m.*）。在視覺參數裡讀取。

- <a id="global-m.energy"></a>**`m.energy`**：音樂的整體音量，0..1。

- <a id="global-m.bass"></a>**`m.bass`**：低頻的音量，0..1。

- <a id="global-m.kick"></a>**`m.kick`**：每次大鼓打下時跳高，然後漸弱。適合做脈動。

- <a id="global-m.snare"></a>**`m.snare`**：每次小鼓打下時跳高，然後漸弱。

- <a id="global-m.hat"></a>**`m.hat`**：每次腳踏鈸或碎音鈸響起時跳高，然後漸弱。

- <a id="global-m.melody"></a>**`m.melody`**：旋律的音量，0..1。

- <a id="global-m.bpm"></a>**`m.bpm`**：速度，單位是每分鐘拍數。

- <a id="global-m.cycle"></a>**`m.cycle`**：音樂已經播了幾個循環（小節），連續往上數。

- <a id="global-m.seconds"></a>**`m.seconds`**：歌曲開始後經過的秒數。

### 場景時間（在 `stitch` 裡）

- <a id="global-v"></a>**`v.progress, v.elapsed, v.duration`**：stitch() 裡正在播放的場景（等同 visual.*）。

- <a id="global-visual"></a>**`visual.progress, …`**：stitch() 裡正在播放的場景（簡寫為 v.*）。

- <a id="global-v.progress"></a>**`v.progress`**：目前場景進行到哪裡，從 0 到 1。

- <a id="global-v.elapsed"></a>**`v.elapsed`**：目前場景開始後經過的秒數。

- <a id="global-v.duration"></a>**`v.duration`**：目前場景的長度，單位是秒。

### 數學

- <a id="global-sin"></a>**`sin(x)`**：正弦：隨 x 增加在 -1 和 1 之間擺動。sin(time) 產生緩慢的波。

- <a id="global-cos"></a>**`cos(x)`**：餘弦：和 sin() 一樣，但領先四分之一圈。

- <a id="global-tan"></a>**`tan(x)`**：正切。

- <a id="global-abs"></a>**`abs(x)`**：去掉正負號的值。

- <a id="global-min"></a>**`min(a, b, …)`**：這些值中最小的：替數字設上限，例如 min(1, m.energy * 2)。

- <a id="global-max"></a>**`max(a, b, …)`**：這些值中最大的：讓數字不低於某個下限。

- <a id="global-pow"></a>**`pow(x, y)`**：x 的 y 次方。

- <a id="global-sqrt"></a>**`sqrt(x)`**：平方根。

- <a id="global-floor"></a>**`floor(x)`**：無條件捨去到整數。

- <a id="global-ceil"></a>**`ceil(x)`**：無條件進位到整數。

- <a id="global-round"></a>**`round(x)`**：四捨五入到最接近的整數。

- <a id="global-exp"></a>**`exp(x)`**：e 的 x 次方。

- <a id="global-clamp"></a>**`clamp(x, lo, hi)`**：把 x 限制在 lo 和 hi 之間。

- <a id="global-PI"></a>**`PI`**：圓周率 π（3.14159…）：以弧度計的半圈。

<a id="visual-sources"></a>

## 視覺：來源

單獨呼叫，用來開始一條視覺鏈，例如 `osc(10).kaleid(4).out()`。

### 顏色（`Color2D`）

- <a id="source-src"></a>**`src(source?, fit?)`**：目前為止的畫面：這一道處理的輸入，例如上一個影格，或效果底下的舞台。給它一個來源，src(s0)，就是該來源裝著的圖片或影片，完整置中；src(s0, 'cover') 填滿影格，src(s0, 'stretch') 不管原本的比例。

- <a id="source-osc"></a>**`osc(freq, sync, offset)`**：紅、綠、藍正弦波組成的條紋，在畫面上移動。經典的起手式。

- <a id="source-particles"></a>**`particles(density, size, speedX, speedY, streak, twinkle, seed)`**：在畫面上飄移的點：雪、雨、塵埃或火花。可設數量、大小、速度和方向。

- <a id="source-shape"></a>**`shape(sides, radius, smoothing)`**：畫面中央一個填滿的正多邊形：3 邊是三角形，邊數很多就是圓。

- <a id="source-solid"></a>**`solid(r, g, b, a)`**：填滿整個畫面的單一顏色。

- <a id="source-gradient"></a>**`gradient(speed)`**：隨時間緩緩飄移的平滑色彩漸層。

### 2D 雜訊（`SField2D`）

- <a id="source-vnoise"></a>**`vnoise(scale, speed)`**：值雜訊：柔和、一團團會飄移的隨機形狀。

- <a id="source-fbm"></a>**`fbm(octaves, gain, lacunarity, scale, speed, seed)`**：碎形雜訊：好幾層雜訊疊在一起，變成雲、煙或地形。

- <a id="source-ridgedFbm"></a>**`ridgedFbm(octaves, gain, lacunarity, scale, speed, seed)`**：有尖銳稜線的碎形雜訊：山脊。參數和 fbm() 相同；seed 換一座山脈。

- <a id="source-billowFbm"></a>**`billowFbm(octaves, gain, lacunarity, scale, speed, seed)`**：由圓潤隆起組成的碎形雜訊：沙丘和雲。參數和 fbm() 相同。

- <a id="source-erodedFbm"></a>**`erodedFbm(octaves, gain, lacunarity, scale, speed, seed)`**：被水侵蝕的碎形雜訊：高聳的山峰，中間是平滑的山谷。參數和 fbm() 相同。

### 2D 形狀（`Sdf2D`）

- <a id="source-circleSdf"></a>**`circleSdf(radius)`**：以距離場表示的 2D 圓形。用 .fill()、.stroke() 或 .shade() 上色。

- <a id="source-boxSdf"></a>**`boxSdf(w, h)`**：以距離場表示的 2D 矩形。

- <a id="source-roundedBoxSdf"></a>**`roundedBoxSdf(w, h, r)`**：以距離場表示的 2D 圓角矩形。

- <a id="source-polygonSdf"></a>**`polygonSdf(sides, radius)`**：以距離場表示的 2D 正多邊形。

- <a id="source-starSdf"></a>**`starSdf(points, outerR, innerR)`**：以距離場表示的 2D 星形。

- <a id="source-segmentSdf"></a>**`segmentSdf(x1, y1, x2, y2, width)`**：以距離場表示的 2D 線段，從 (x1, y1) 到 (x2, y2)，粗細為 `width`。

- <a id="source-arcSdf"></a>**`arcSdf(radius, sweep, width, angle)`**：2D 圓環的一部分：從 `angle` 開始，`sweep` 從 0 到 1 表示繞多少圈。

- <a id="source-triangleSdf"></a>**`triangleSdf(size)`**：以距離場表示的 2D 正三角形。

- <a id="source-ellipseSdf"></a>**`ellipseSdf(w, h)`**：以距離場表示的 2D 橢圓，寬 w、高 h。

- <a id="source-heartSdf"></a>**`heartSdf(size)`**：以距離場表示的 2D 愛心。

### 3D 形狀（`Sdf3D`） *(暫定)*

- <a id="source-sphereSdf"></a>**`sphereSdf(radius, matId)`**：3D 球體。用 .sphereMarch() 算繪。

- <a id="source-torusSdf"></a>**`torusSdf(majorR, minorR, matId)`**：3D 甜甜圈形狀。用 .sphereMarch() 算繪。

- <a id="source-boxFrameSdf"></a>**`boxFrameSdf(size, thickness, matId)`**：3D 線框立方體（只有邊）。用 .sphereMarch() 算繪。

- <a id="source-cuboidSdf"></a>**`cuboidSdf(w, h, d, matId)`**：3D 長方體，寬、高、深各自設定。

- <a id="source-octahedronSdf"></a>**`octahedronSdf(size, matId)`**：3D 八面體（兩個金字塔底對底）。用 .sphereMarch() 算繪。

- <a id="source-cylinderSdf"></a>**`cylinderSdf(radius, halfHeight, matId)`**：3D 圓柱。用 .sphereMarch() 算繪。

- <a id="source-planeSdf"></a>**`planeSdf(offsetY, matId)`**：平坦的 3D 地面。用 .sphereMarch() 算繪。

- <a id="source-capsuleSdf"></a>**`capsuleSdf(halfHeight, radius, matId)`**：3D 膠囊：兩端是圓的圓柱。

- <a id="source-coneSdf"></a>**`coneSdf(halfHeight, radius, topRadius, matId)`**：3D 圓錐；topRadius 大於 0 時是截頭圓錐。

- <a id="source-ellipsoidSdf"></a>**`ellipsoidSdf(rx, ry, rz, matId)`**：拉伸成半徑 x、y、z 的 3D 球體。

- <a id="source-linkSdf"></a>**`linkSdf(halfLength, radius, thickness, matId)`**：3D 鏈環。每隔一個轉四分之一圈，就能串成鏈條。

- <a id="source-hexPrismSdf"></a>**`hexPrismSdf(radius, halfHeight, matId)`**：3D 六角柱。

### 3D 雜訊（`SField3D`） *(暫定)*

- <a id="source-vnoise3"></a>**`vnoise3(scale, speed)`**：3D 值雜訊：柔和如雲的體積。用 .remap() 塑形，再用 .volumeMarch() 算繪。

- <a id="source-worley3"></a>**`worley3(scale, speed, jitter)`**：3D 細胞雜訊：泡泡與細胞。

- <a id="source-fbm3"></a>**`fbm3(octaves, gain, lacunarity, scale, speed, seed)`**：3D 碎形雜訊：翻騰的雲和煙。

### 流場 *(暫定)*

- <a id="source-curl2"></a>**`curl2(scale, speed)`**：旋轉的 2D 流場（旋度雜訊），讓 .warp() 沿著它扭曲座標。

- <a id="source-flow2"></a>**`flow2(scale, speed)`**：平滑的 2D 流場，讓 .warp() 沿著它扭曲座標。

- <a id="source-curl3"></a>**`curl3(scale, speed)`**：旋轉的 3D 流場（旋度雜訊），給 3D 場的 .warp() 用。

- <a id="source-flow3"></a>**`flow3(scale, speed)`**：平滑的 3D 流場，給 3D 場的 .warp() 用。

<a id="visual-methods"></a>

## 視覺：方法

在視覺上呼叫。一條鏈以 `.out()` 結尾。

### 輸出

- <a id="visual-out"></a>**`.out()`**：把這條視覺鏈送到舞台上。程式碼裡有它時，程式碼的視覺會取代 Visual 預設。

  ```js
  osc(10).kaleid(4).out()
  ```

### 2D 與共用變換

- <a id="visual-kaleid"></a>**`.kaleid(sides, strength, center)`**：萬花筒：把畫面以中心折成一片片鏡像。

- <a id="visual-tile"></a>**`.tile(cellSize)`**：把畫面（或 2D 形狀）以這個大小平鋪成格子。

- <a id="visual-scale"></a>**`.scale(amount, xMult, yMult, offsetX, offsetY)`**：縮放：大於 1 放大，小於 1 縮小。用在 3D 形狀上則改變它的大小。

- <a id="visual-rotate"></a>**`.rotate(angle, speed, center)  or  .rotate(rx, ry, rz)`**：旋轉畫面（角度以弧度計），並以 `speed` 持續旋轉。用在 3D 形狀上則繞 x、y、z 旋轉。

- <a id="visual-translate"></a>**`.translate(x, y)  or  .translate(x, y, z)`**：把畫面或形狀移動 x 和 y（3D 中還有 z）。

- <a id="visual-waveWarp"></a>**`.waveWarp(amount, freqX, freqY, speed)`**：用正弦波讓畫面晃動，像熱氣蒸騰或水面。

- <a id="visual-domainWarp"></a>**`.domainWarp(amount, scale, speed)`**：用飄移的雜訊把畫面暈開，像墨水滴進水裡。

### 3D 變換 *(暫定)*

- <a id="visual-scrollZ"></a>**`.scrollZ(speed)`**：以 `speed` 沿著 z 飛越 3D 場景。

- <a id="visual-repeat"></a>**`.repeat(cellSize)`**：把 3D 形狀在格子裡無限重複。

- <a id="visual-repeatZ"></a>**`.repeatZ(cellSize)`**：只沿 z 重複 3D 形狀：一排複本往遠方延伸。

- <a id="visual-polarRepeat"></a>**`.polarRepeat(count)`**：把 3D 形狀繞 y 軸複製 n 份，像輪輻。

- <a id="visual-mirrorX"></a>**`.mirrorX()`**：沿 x 鏡射 3D 形狀：做好一邊，兩邊都有。

- <a id="visual-mirrorY"></a>**`.mirrorY()`**：沿 y 鏡射 3D 形狀。

- <a id="visual-mirrorZ"></a>**`.mirrorZ()`**：沿 z 鏡射 3D 形狀。

- <a id="visual-twist"></a>**`.twist(amount, axis)`**：讓 3D 形狀繞一條軸扭轉，越往遠處扭得越多。

- <a id="visual-swirl"></a>**`.swirl(amount)`**：把 3D 形狀繞著視線軸捲成漩渦。

- <a id="visual-waveY"></a>**`.waveY(freq, amp, phase)`**：讓 3D 形狀像波浪一樣上下起伏。

- <a id="visual-bend"></a>**`.bend(amount)`**：把 3D 形狀彎成曲線。

- <a id="visual-scroll"></a>**`.scroll(x, y, z)`**：讓 3D 場以固定速度飄移，例如流動的霧。

### 顏色與後製效果

- <a id="visual-hue"></a>**`.hue(amount)`**：讓所有顏色沿色輪轉動色相（1 是轉一整圈）。

- <a id="visual-color"></a>**`.color(r, g, b, a)`**：把顏色乘上 r、g、b、a：替畫面染色或調暗。

- <a id="visual-palette"></a>**`.palette(a, b, c, d, amount)  or  .palette(a, b, c, d)`**：用餘弦調色盤（a、b、c、d）替畫面重新上色。

- <a id="visual-gradientMap"></a>**`.gradientMap(lo, mid, hi, amount)`**：把亮度對應到三個顏色：暗部、中間調、亮部。

- <a id="visual-scanlines"></a>**`.scanlines(amount, density, speed)`**：淡淡移動的水平掃描線，像老式 CRT 螢幕。

- <a id="visual-filmGrain"></a>**`.filmGrain(amount, speed)`**：畫面上會動的底片顆粒。

- <a id="visual-acesTonemap"></a>**`.acesTonemap(exposure)`**：電影感的色調映射：亮色柔和地收斂，而不是直接爆白。

- <a id="visual-chromaShift"></a>**`.chromaShift(amount, center)`**：把紅、綠、藍從中心向外錯開，像廉價鏡頭。

- <a id="visual-pixelOutline"></a>**`.pixelOutline(pixelSize, outlineColor)`**：把畫面變成像素方塊並加上描邊，呈現像素風。

- <a id="visual-celShade"></a>**`.celShade(bands, edge, edgeWidth, edgeColor)`**：卡通著色：平塗的明暗色階加上深色描邊。

- <a id="visual-ascii"></a>**`.ascii(cell, threshold, lineWidth, ink, paper, tone, aspect, stability, font)`**：把畫面重畫成線條 ASCII，日式 AA 風格：字元沿著輪廓排列，點填滿暗部。`cell` 是字元高度；`font: true` 用真正的字型打出來。

- <a id="visual-bloom"></a>**`.bloom(threshold, intensity, radius)`**：畫面明亮處周圍的光暈。

- <a id="visual-feedback"></a>**`.feedback(decay, zoom, hueShift)`**：混入上一個影格，稍微放大並偏移色相，做出殘影和隧道。

- <a id="visual-heartbeat"></a>**`.heartbeat(pulseAmp, rate, gain, lift)`**：以穩定的節奏讓亮度跳動，像心跳。

### 2D 場與法線著色

- <a id="visual-contour"></a>**`.contour(bands, width, ink, paper, offset)`**：把場畫成等高線，像地圖的等高線或版畫。

- <a id="visual-terrace"></a>**`.terrace(steps, smoothness)`**：把場切成一階階平台：梯田和桌狀山。

- <a id="visual-heightmapNormal"></a>**`.heightmapNormal(eps, strength)`**：把畫面當成高度圖，轉成表面方向（法線），用來打光。

- <a id="visual-normalColor"></a>**`.normalColor(swizzle)`**：用顏色顯示表面方向。

- <a id="visual-lambert"></a>**`.lambert(lightDir, tint)`**：從 `lightDir` 照亮表面，霧面而柔和。

### 2D 形狀算繪

- <a id="visual-shade"></a>**`.shade(fill, stroke, strokeWidth, glow, smoothing)`**：替 2D 距離場著色：填色、描邊和發光一次搞定。

- <a id="visual-fill"></a>**`.fill(color, smoothing)`**：用一個顏色填滿 2D 距離場的內部。

- <a id="visual-stroke"></a>**`.stroke(width, color, smoothing)`**：畫出 2D 距離場的輪廓線。

### 形狀修飾

- <a id="visual-onion"></a>**`.onion(thickness)`**：把形狀變成寬 `thickness` 的外殼：圓變成環，球變成殼。

- <a id="visual-round"></a>**`.round(radius)`**：把形狀的邊和角以 `radius` 磨圓。

### 3D 體積與場的修飾 *(暫定)*

- <a id="visual-remap"></a>**`.remap(lo, hi)`**：保留場中介於 lo 和 hi 之間的部分，拉伸到 0..1：讓雲變得銳利、有形狀。

- <a id="visual-colorize"></a>**`.colorize(lo, hi)`**：替 3D 場上色，從 `lo` 的顏色漸變到 `hi` 的顏色。

### 3D 算繪器 *(暫定)*

- <a id="visual-sphereMarch"></a>**`.sphereMarch(maxSteps, maxDist, eps, fog, acidFreq, skyColor, stepScale, paletteA, paletteB, paletteC, paletteD, paletteGain, lightPos, lightColor, material0, material1, material2, ambient, depthShade, translucency, emissive, shininess, texture)`**：把 3D 形狀算繪到畫面上（光線步進），附帶霧、顏色和一盞燈。

- <a id="visual-march"></a>**`.march(maxSteps, maxDist, eps, fog, acidFreq, skyColor, stepScale, paletteA, paletteB, paletteC, paletteD, paletteGain, lightPos, lightColor, material0, material1, material2, ambient, depthShade, translucency, emissive, shininess, texture)`**：.sphereMarch() 的簡寫。

- <a id="visual-heightMarch"></a>**`.heightMarch(maxSteps, maxDist, stepScale, speed, altitude, fog, heightScale, bobAmp, bobRate, skySpeed, paletteA, paletteB, paletteC, paletteD, paletteGain, groundColor, lightColor, rim, yaw, pitch, waterLevel, waterColor, snowLine, snowColor, rockSlope, rockColor, skyPalette, skyTop, skyHorizon, ambient, detailAmount, detailScale, sunElevation, sunAzimuth)`**：把 2D 雜訊場算繪成 3D 地形，並讓攝影機飛越其上。

- <a id="visual-volumeMarch"></a>**`.volumeMarch(steps, lightSteps, density, bounds, cameraDist, orbit, ambient, lightDir, albedo, skyColor)`**：把 3D 場算繪成如雲的體積，從 `lightDir` 打光。

### 混合

- <a id="visual-blend"></a>**`.blend(other, amount)`**：以 `amount` 把另一個視覺混合疊在這個上面（0 是這個，1 是另一個）。

- <a id="visual-add"></a>**`.add(other, amount)`**：把另一個視覺疊加上來，兩者都亮的地方更亮。

- <a id="visual-mask"></a>**`.mask(other)  or  .mask(shape, softness)`**：只在另一個視覺明亮處（3D 中則是形狀內部）顯示這個視覺。

- <a id="visual-tintedEcho"></a>**`.tintedEcho(echo, amount, tint)`**：把另一個視覺染色後的回聲疊在這個上面。

- <a id="visual-modulateRotate"></a>**`.modulateRotate(other, multiple, offset)`**：依另一個視覺的亮度旋轉這個畫面。

### 形狀布林運算

- <a id="visual-union"></a>**`.union(other)`**：把兩個形狀合為一個（聯集）。

- <a id="visual-subtract"></a>**`.subtract(other)`**：從這個形狀挖掉另一個形狀（差集）。

- <a id="visual-intersect"></a>**`.intersect(other)`**：只保留兩個形狀重疊的部分（交集）。

- <a id="visual-smoothUnion"></a>**`.smoothUnion(other, k)`**：以柔和、融化般的接縫合併兩個形狀（k 決定多柔和）。

- <a id="visual-smoothSubtract"></a>**`.smoothSubtract(other, k)`**：以柔和的接縫從這個形狀挖掉另一個形狀（k 決定多柔和）。

- <a id="visual-smoothIntersect"></a>**`.smoothIntersect(other, k)`**：保留兩個形狀重疊的部分，接縫柔和（k 決定多柔和）。

### 3D 表面扭曲 *(暫定)*

- <a id="visual-displace"></a>**`.displace(field, amount)`**：用另一個場讓 3D 形狀的表面凹凸起伏。

- <a id="visual-texture"></a>**`.texture(field, amount)`**：把場畫到 3D 形狀上：它會跟著形狀一起轉。亮處加上霜，暗處讓它更透明。

- <a id="visual-warp"></a>**`.warp(field, amount)`**：沿著流場（curl2()、flow2()…）扭曲座標。
