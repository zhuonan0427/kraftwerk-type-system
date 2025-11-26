// =========================
// 全局变量
// =========================
let song, fft;
let playing = false;

// 进度条
let progressSlider;
let isScrubbing = false;

// 显示的单词
let letters = "KRAFTWERK";

// 三个 weight 的图片（用对象按字母存）
let bassImgs = {};
let midImgs = {};
let trebleImgs = {};

// 色卡
const RED       = "#da3832";
const YELLOW    = "#f2ea4d";
const BEIGE     = "#a9a679";
const LIGHTGRAY = "#c8c8c8";
const DARKGRAY  = "#333333";
const BLACK     = "#010101";
const WHITE     = "#ffffff";

let bgColor   = RED;   // 默认黄底
let fontColor = BLACK;    // 字体保持黑色（svg 本身是黑的）

// =========================
// 资源加载
// =========================
function preload() {
  song = loadSound("robots.mp3");

  // 只加载你用到的字母：K R A F T W E
  let needed = ["k","r","a","f","t","w","e"];

  needed.forEach(c => {
    bassImgs[c]   = loadImage(`bass/${c}.svg`);
    midImgs[c]    = loadImage(`mid/${c}.svg`);
    trebleImgs[c] = loadImage(`treble/${c}.svg`);
  });
}

// =========================
// 初始化
// =========================
function setup() {
  createCanvas(windowWidth, windowHeight);
  fft = new p5.FFT();
  
  // ✅ 修复：创建进度条并设置初始位置
  progressSlider = createSlider(0, 1, 0, 0.001);
  progressSlider.style('width', '260px');
  progressSlider.position((windowWidth - 260) / 2, windowHeight - 40);
  
  progressSlider.mousePressed(() => {
    isScrubbing = true;
  });
  
  // ✅ 修复：拖动时实时跳转
  progressSlider.input(() => {
    if (song && song.isLoaded()) {
      const ratio = progressSlider.value();
      const d = song.duration();
      if (d && d > 0) {
        const t = ratio * d;
        song.jump(t);
      }
    }
  });
  
  progressSlider.mouseReleased(() => {
    isScrubbing = false;
  });

  song.connect(fft);   // 把音乐接进 FFT

  textFont("monospace");
  textAlign(CENTER, CENTER);
}

// =========================
// 点击播放 / 暂停
// =========================
function mousePressed() {
  // ✅ 修复：如果点击的是 slider，不要触发播放/暂停
  if (progressSlider && 
      mouseX >= progressSlider.x && 
      mouseX <= progressSlider.x + progressSlider.width &&
      mouseY >= progressSlider.y && 
      mouseY <= progressSlider.y + progressSlider.height) {
    return;
  }
  
  userStartAudio();
  if (!song.isPlaying()) {
    song.loop();
    playing = true;
  } else {
    song.pause();
    playing = false;
  }
}

// =========================
// 主循环
// =========================
function draw() {
  background(bgColor);

  if (!playing) {
    resetMatrix();
    noTint()

    fill(BLACK);
    textSize(18);
    textAlign(CENTER,CENTER);
    text("click to play · KRAFTWERK type system by Jona Xu", width / 2, height / 2);
    return;
  }

  if (song && song.isPlaying() && !isScrubbing) {
    const d = song.duration();
    if (d && d > 0) {
      const ratio = song.currentTime() / d;
      progressSlider.value(ratio);
    }
  }
  let spectrum = fft.analyze();
  let bass   = fft.getEnergy("bass");
  let mid    = fft.getEnergy("mid");
  let treble = fft.getEnergy("treble");

  // ---------- 背景颜色，由频段控制 ----------
  if (treble > 115) {
    bgColor = YELLOW;      // 高频
  } else if (mid > 130) {
    bgColor = RED;   // 中频
  } else if (bass > 130) {
    bgColor = BEIGE;    // 低频：土黄
  } else {
    bgColor = DARKGRAY; // 其他：深灰
  }

  // ---------- 字体 weight 选择：让 treble 多出现 ----------
  let state;
  if (treble > 100) {          
    state = "treble";
  } else if (mid > 80) {      // 中频其次
    state = "mid";
  } else {
    state = "bass";
  }

  drawWord(state, bass, mid);

  // Debug
  fill(YELLOW);
  textSize(14);
  textAlign(LEFT, TOP);
  text(
    `bass:   ${bass.toFixed(0)}
mid:    ${mid.toFixed(0)}
treble: ${treble.toFixed(0)}
state:  ${state}`,
    20, 20
  );
}

// =========================
// 绘制单词（自适应宽度 + mid>200 时黄闪）
// =========================
function drawWord(state, bass, mid, treble) {
  let mapObj;
  if (state === "bass")      mapObj = bassImgs;
  else if (state === "mid")  mapObj = midImgs;
  else                       mapObj = trebleImgs;

  let letterCount = letters.length;

  // --- 字体大小 & 间距：保证任何窗口宽度都能完整显示 ---
  const spacingRatio = 0.25;   // 字与字之间占字宽的比例
  const targetRatio  = 0.9;    // 整行占屏幕宽度的 90%，左右留一点边

  let baseLetterW = (width * targetRatio) /
    (letterCount + (letterCount - 1) * spacingRatio);
  baseLetterW = min(baseLetterW, 220);

  let baseLetterH   = baseLetterW * 1.6;
  let baseSpacing   = baseLetterW * spacingRatio;  // ✅ 用 baseSpacing 这个名字

  // 如果太高了，按高度再缩一次
  let maxH = height * 0.55;
  if (baseLetterH > maxH) {
    let s = maxH / baseLetterH;
    baseLetterH *= s;
    baseLetterW *= s;
    baseSpacing *= s;         // ✅ 同样缩放 baseSpacing
  }

  let totalW = letterCount * baseLetterW + (letterCount - 1) * baseSpacing;
  let leftX  = (width  - totalW) / 2;
  let y      = height / 2 - baseLetterH / 2;

  // 随 bass 轻微缩放
  let pulse = map(bass, 0, 255, 0.9, 1.15);

  imageMode(CENTER);

  // ====== mid > 113 时，字闪成黄色 ======
  if (mid > 113) {
    // #f2ea4d
    tint(242, 234, 77);
  } else {
    noTint();  // 恢复原始黑色
  }
  // ===================================

  for (let i = 0; i < letterCount; i++) {
    let ch  = letters[i].toLowerCase();
    let img = mapObj[ch];
    if (!img) continue;

    let cx = leftX + i * (baseLetterW + baseSpacing) + baseLetterW / 2;
    let cy = y + baseLetterH / 2;

    let widthFactor;
    if (state === "bass") {
      widthFactor = 1.0;
    } else if (state === "mid") {
      widthFactor = 0.75;
    } else {
      widthFactor = 0.45;
    }

    let drawW = baseLetterW * widthFactor;
    let heightFactor;
    if (state === "bass"){
      heightFactor = 0.8;
    } else if (state === "mid"){
      heightFactor = 1.0;
    } else {
      heightFactor = 1.2;
    }
    let drawH = baseLetterH * heightFactor;

    let glitchX = 0;
    let glitchY = 0;
    if (treble > 115) {
      glitchX = random(-5,5);
      glitchY = randon(-3,3);
    }

    push();
    translate(cx, cy);
    scale(pulse);
    image(img, 0, 0, drawW, drawH);
    pop();
  }

  noTint();  // 避免影响上面的 debug 文本
}


function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (progressSlider) {
    progressSlider.position((windowWidth - 260) / 2, windowHeight - 40);
  }
}