// =========================
// 全局变量
// =========================
let song, fft;
let playing = false;

// 进度条
let progressSlider;
let isScrubbing = false;
let isInteractingWithSlider = false; // 新增：标记是否正在与滑块交互

// 🎵 歌曲库
let currentSongIndex = 0;
let songs = [];
const songList = [
  { title: "The Robots", file: "robots.mp3" },
  { title: "Computer World", file: "computer-world.mp3" },
  { title: "Trans-Europe Express", file: "trans-europe-express.mp3" },
  { title: "The Model", file: "the-model.mp3" },
  { title: "Radioactivity", file: "radioactivity.mp3" }
];

// 歌曲选择器
let songSelector;

// 🔥 加载状态追踪
let songsLoaded = 0;
let allSongsReady = false;

// 显示的单词
let letters = "KRAFTWERK";

// 三个 weight 的图片（用对象按字母存）
let bassImgs = {};
let midImgs = {};
let trebleImgs = {};

// ✨ 新增：飘浮字母用的白色描边版本
let bassOutlineImgs = {};
let midOutlineImgs = {};
let trebleOutlineImgs = {};

// 色卡
const RED       = "#da3832";
const YELLOW    = "#f2ea4d";
const BEIGE     = "#a9a679";
const LIGHTGRAY = "#c8c8c8";
const DARKGRAY  = "#333333";
const BLACK     = "#010101";
const WHITE     = "#ffffff";

let bgColor   = RED;   // 默认背景
let fontColor = BLACK;    // 字体保持黑色（svg 本身是黑的）

// ✨ 新增：感性层粒子系统
let floatingLetters = [];

// =========================
// 资源加载
// =========================
function preload() {
  // 加载所有歌曲
  for (let i = 0; i < songList.length; i++) {
    songs[i] = loadSound(
      songList[i].file, 
      () => {
        songsLoaded++;
        console.log(`Loaded: ${songList[i].title} (${songsLoaded}/${songList.length})`);
        if (songsLoaded === songList.length) {
          allSongsReady = true;
          console.log("✅ All songs loaded!");
        }
      },
      (err) => {
        console.log(`❌ Failed to load: ${songList[i].title}`, err);
      }
    );
  }
  
  // 设置当前歌曲
  song = songs[0];

  // 只加载你用到的字母：K R A F T W E
  let needed = ["k","r","a","f","t","w","e"];

  needed.forEach(c => {
    // 主字体：黑色版本（原来的）
    bassImgs[c]   = loadImage(`bass/${c}.svg`);
    midImgs[c]    = loadImage(`mid/${c}.svg`);
    trebleImgs[c] = loadImage(`treble/${c}.svg`);
    
    // 飘浮字母：白色描边版本（新的）
    bassOutlineImgs[c]   = loadImage(`bass/${c}-outline.svg`);
    midOutlineImgs[c]    = loadImage(`mid/${c}-outline.svg`);
    trebleOutlineImgs[c] = loadImage(`treble/${c}-outline.svg`);
  });
}

// =========================
// 初始化
// =========================
function setup() {
  createCanvas(windowWidth, windowHeight);
  fft = new p5.FFT();
  
  // 🎵 创建歌曲选择器（居中显示）
  songSelector = createSelect();
  songSelector.style('font-family', 'monospace');
  songSelector.style('font-size', '14px');
  songSelector.style('padding', '5px 10px');
  songSelector.style('background', '#333333');
  songSelector.style('color', '#f2ea4d');
  songSelector.style('border', '1px solid #f2ea4d');
  songSelector.style('cursor', 'pointer');
  
  // 添加歌曲选项
  for (let i = 0; i < songList.length; i++) {
    songSelector.option(songList[i].title, i);
  }
  
  // 歌曲切换事件
  songSelector.changed(changeSong);
  
  // 🔥 居中定位（在进度条上方）
  // 先创建，后面在 setup 结束时设置位置
  
  // 创建进度条并设置初始位置
  progressSlider = createSlider(0, 1, 0, 0.001);
  progressSlider.style('width', '260px');
  
  // 🔥 统一居中定位
  centerUIElements();
  
  // 🔥 改进的进度条交互
  progressSlider.mouseOver(() => {
    isInteractingWithSlider = true;
  });
  
  progressSlider.mouseOut(() => {
    // 延迟重置，避免点击时误判
    setTimeout(() => {
      if (!isScrubbing) {
        isInteractingWithSlider = false;
      }
    }, 100);
  });
  
  progressSlider.mousePressed(() => {
    isScrubbing = true;
    isInteractingWithSlider = true;
  });
  
  // 拖动时实时跳转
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
    // 延迟重置，确保不会误触发暂停
    setTimeout(() => {
      isInteractingWithSlider = false;
    }, 100);
  });

  // 🔥 确保初始歌曲连接到 FFT 和 output
  if (song && song.isLoaded()) {
    song.disconnect(); // 先断开所有连接
    song.setVolume(1.0); // 🔥 设置音量为最大
    song.connect();    // 连接到 master output（扬声器）
    fft.setInput(song); // 连接到 FFT 分析器
    console.log("🔊 Audio setup complete - Volume: 1.0");
  } else {
    // 如果还没加载完，等待加载后连接
    setTimeout(() => {
      if (song) {
        song.disconnect();
        song.setVolume(1.0);
        song.connect();
        fft.setInput(song);
        console.log("🔊 Audio setup complete (delayed) - Volume: 1.0");
      }
    }, 500);
  }

  textFont("monospace");
  textAlign(CENTER, CENTER);
}

// =========================
// 歌曲切换函数
// =========================
function changeSong() {
  let wasPlaying = playing;
  
  // 停止当前歌曲并断开连接
  if (song && song.isPlaying()) {
    song.stop();
  }
  if (song) {
    song.disconnect();
  }
  
  // 切换到新歌曲
  currentSongIndex = parseInt(songSelector.value());
  song = songs[currentSongIndex];
  
  // 🔥 检查新歌是否加载完成
  if (!song.isLoaded()) {
    console.log(`⏳ ${songList[currentSongIndex].title} is still loading...`);
    playing = false;
    return;
  }
  
  // 🔥 重要：同时连接到 output 和 FFT
  song.setVolume(1.0);  // 🔥 设置音量
  song.connect();       // 连接到 master output（扬声器）
  fft.setInput(song);   // 连接到 FFT 分析器
  
  console.log(`🔊 Switched to: ${songList[currentSongIndex].title} - Volume: 1.0`);
  
  // 如果之前在播放，自动播放新歌
  if (wasPlaying) {
    // 等待一小段时间确保连接完成
    setTimeout(() => {
      if (song.isLoaded()) {
        song.loop();
        playing = true;
      }
    }, 100);
  }
  
  // 重置进度条
  progressSlider.value(0);
  
  // 清空飘浮字母
  floatingLetters = [];
}

// =========================
// 点击播放 / 暂停
// =========================
function mousePressed() {
  // 🔥 改进：检查是否点击在 UI 元素上
  // 如果正在与滑块交互，不触发播放/暂停
  if (isInteractingWithSlider) {
    return;
  }
  
  // 检查是否点击在歌曲选择器上
  if (songSelector && 
      mouseX >= songSelector.x && 
      mouseX <= songSelector.x + songSelector.width &&
      mouseY >= songSelector.y && 
      mouseY <= songSelector.y + songSelector.height) {
    return;
  }
  
  // 🔥 检查歌曲是否加载完成
  if (!allSongsReady) {
    console.log("⏳ Songs still loading... please wait");
    return;
  }
  
  if (!song.isLoaded()) {
    console.log("⏳ Current song not ready yet");
    return;
  }
  
  userStartAudio();
  if (!song.isPlaying()) {
    song.loop();
    playing = true;
    console.log("▶️ Playing:", songList[currentSongIndex].title);
    console.log("🔊 Volume:", song.getVolume());
    console.log("🎵 Duration:", song.duration());
  } else {
    song.pause();
    playing = false;
    console.log("⏸️ Paused");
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
    
    // 🔥 显示加载状态
    if (!allSongsReady) {
      text(`loading songs... ${songsLoaded}/${songList.length}`, width / 2, height / 2);
    } else {
      text("click to play · KRAFTWERK type system by Jona Xu", width / 2, height / 2);
      
      // 显示当前歌曲
      textSize(14);
      text(`Now: ${songList[currentSongIndex].title}`, width / 2, height / 2 + 30);
    }
    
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
  
  // 🔥 NaN 保护
  if (isNaN(bass)) bass = 0;
  if (isNaN(mid)) mid = 0;
  if (isNaN(treble)) treble = 0;

  // ---------- 背景颜色，由频段控制 ----------
  if (treble > 100) {      // 从 115 改成 100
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

  // ✨ 新增：更新和绘制感性层（在主字体之前和之后）
  updateFloatingLetters(bass, mid, treble);
  drawFloatingLetters(true);  // 绘制背景层（z-index 低）

  // 绘制主字体
  drawWord(state, bass, mid, treble);

  drawFloatingLetters(false); // 绘制前景层（z-index 高）

  // Debug
  fill(YELLOW);
  textSize(14);
  textAlign(LEFT, TOP);
  text(
    `bass:   ${bass.toFixed(0)}
mid:    ${mid.toFixed(0)}
treble: ${treble.toFixed(0)}
state:  ${state}
floating: ${floatingLetters.length}`,
    20, 20
  );
}

// =========================
// ✨ 新增：感性层粒子系统
// =========================

class FloatingLetter {
  constructor() {
    // 随机字母（从 KRAFTWERK）
    const letterOptions = ['k', 'r', 'a', 'f', 't', 'w', 'e'];
    this.letter = random(letterOptions);
    
    // 随机 weight
    const weights = ['bass', 'mid', 'treble'];
    this.weight = random(weights);
    
    // 随机尺寸（缩小范围，避免太大）
    this.size = random(50, 200);  // 从 60-300 改为 50-200
    
    // 运动类型：80% 静止，20% 下落（减少下落）
    this.isFalling = random() > 0.8;
    
    if (this.isFalling) {
      // 下落型：从屏幕上方开始
      this.x = random(width);
      this.y = random(-200, -50);  // 从上方开始
      this.fallSpeed = random(0.8, 3); // 稍微减慢下落速度
      // 大字母下落更快
      if (this.size > 150) {
        this.fallSpeed *= 1.3;  // 减小加速倍数
      }
    } else {
      // 静止型：随机位置
      this.x = random(width);
      this.y = random(height);
      this.fallSpeed = 0;
    }
    
    // 随机颜色（五色系统，优化比例）
    const colorRoll = random();
    let selectedColor;
    
    if (colorRoll < 0.25) {
      // 25% 白色（在红背景上很明显）
      selectedColor = { name: 'white', r: 255, g: 255, b: 255 };
    } else if (colorRoll < 0.5) {
      // 25% 黄色（很明显）
      selectedColor = { name: 'yellow', r: 242, g: 234, b: 77 };
    } else if (colorRoll < 0.7) {
      // 20% 红色
      selectedColor = { name: 'red', r: 218, g: 56, b: 50 };
    } else if (colorRoll < 0.85) {
      // 15% 米黄
      selectedColor = { name: 'beige', r: 169, g: 166, b: 121 };
    } else {
      // 15% 深灰（不用纯黑，用深灰）
      selectedColor = { name: 'darkgray', r: 80, g: 80, b: 80 };
    }
    
    this.color = selectedColor;
    
    // Z轴层次（70% 在背景，30% 在前景 - 让更多字母在背后）
    this.isBehind = random() > 0.3;
    
    // 生命周期
    this.life = 0;  // 0 到 1
    this.lifeSpeed = random(0.004, 0.01); // 生命增长速度
    
    // 🔥 大字母消失更快
    if (this.size > 150) {
      this.lifeSpeed *= 1.8;  // 大字母消失快 80%
    } else if (this.size > 120) {
      this.lifeSpeed *= 1.4;  // 中等字母消失快 40%
    }
    
    this.maxLife = random(0.7, 1.0); // 最大生命值
    
    // 透明度计算
    this.opacity = 0;
  }
  
  update() {
    // 更新生命周期
    this.life += this.lifeSpeed;
    
    // 计算透明度（渐变出现和消失）- 提高基础透明度
    let baseOpacity;
    if (this.isBehind) {
      baseOpacity = 0.8;  // 背景层：0.5 → 0.8（更明显）
    } else {
      baseOpacity = 1.0;  // 前景层：0.7 → 1.0（完全不透明）
    }
    
    if (this.life < 0.2) {
      // Fade in (0-0.2)
      this.opacity = map(this.life, 0, 0.2, 0, baseOpacity);
    } else if (this.life > 0.8) {
      // Fade out (0.8-1.0)
      this.opacity = map(this.life, 0.8, 1.0, baseOpacity, 0);
    } else {
      // 稳定期
      this.opacity = baseOpacity;
    }
    
    // 运动逻辑
    if (this.isFalling) {
      // 下落
      this.y += this.fallSpeed;
      // 轻微水平漂移
      this.x += random(-0.5, 0.5);
      
      // 如果掉出屏幕底部，标记为死亡
      if (this.y > height + 100) {
        this.life = 1.0;
      }
    } else {
      // 静止型：轻微漂移
      this.x += random(-0.3, 0.3);
      this.y += random(-0.3, 0.3);
    }
  }
  
  isDead() {
    return this.life >= 1.0;
  }
  
  display() {
    push();
    translate(this.x, this.y);
    
    // 获取对应的图片（使用白色描边版本）
    let imgMap;
    if (this.weight === 'bass') imgMap = bassOutlineImgs;
    else if (this.weight === 'mid') imgMap = midOutlineImgs;
    else imgMap = trebleOutlineImgs;
    
    let img = imgMap[this.letter];
    if (!img) {
      pop();
      return;
    }
    
    imageMode(CENTER);
    
    // 🎯 使用 SVG 原始比例，避免变形
    let drawW = this.size;
    let drawH;
    
    if (img.width && img.height && img.width > 0) {
      // 使用图片的真实宽高比
      let aspectRatio = img.height / img.width;
      drawH = this.size * aspectRatio;
    } else {
      // 如果无法获取比例，使用默认 1.6
      drawH = this.size * 1.6;
    }
    
    // 直接绘制，不加粗（因为 SVG 已经是粗描边了）
    tint(this.color.r, this.color.g, this.color.b, this.opacity * 255);
    image(img, 0, 0, drawW, drawH);
    
    noTint();
    pop();
  }
}

function updateFloatingLetters(bass, mid, treble) {
  // 计算总能量
  let totalEnergy = bass + mid + treble;
  
  // 动态密度：根据能量决定目标数量（减少整体数量）
  let targetCount;
  if (totalEnergy < 250) {
    targetCount = 2;  // 安静：2-3 个（减少）
  } else if (totalEnergy < 400) {
    targetCount = 5;  // 中等：5-6 个（减少）
  } else {
    targetCount = 8;  // 高潮：8-10 个（减少）
  }
  
  // 根据 treble 增加爆发（减少增量）
  if (treble > 130) {  // 提高阈值
    targetCount += floor(map(treble, 130, 255, 0, 4));  // 减少额外数量
  }
  
  // 生成新字母（降低生成概率）
  let spawnChance = 0.15;  // 降低基础概率
  if (treble > 130) {
    spawnChance = 0.35;  // 高频时也更保守
  }
  
  if (floatingLetters.length < targetCount && random() < spawnChance) {
    floatingLetters.push(new FloatingLetter());
  }
  
  // 更新所有字母
  for (let i = floatingLetters.length - 1; i >= 0; i--) {
    floatingLetters[i].update();
    
    // 移除死亡的字母
    if (floatingLetters[i].isDead()) {
      floatingLetters.splice(i, 1);
    }
  }
}

function drawFloatingLetters(drawBehind) {
  // 根据 z-index 绘制对应层的字母
  for (let letter of floatingLetters) {
    if (letter.isBehind === drawBehind) {
      letter.display();
    }
  }
}

// =========================
// 绘制主字体（保持不变）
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
  let baseSpacing   = baseLetterW * spacingRatio;

  // 如果太高了，按高度再缩一次
  let maxH = height * 0.55;
  if (baseLetterH > maxH) {
    let s = maxH / baseLetterH;
    baseLetterH *= s;
    baseLetterW *= s;
    baseSpacing *= s;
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
      glitchX = random(-2, 2);  // 从 ±5 改成 ±2
      glitchY = random(-1, 1);  // 从 ±3 改成 ±1
    }

    push();
    translate(cx + glitchX, cy + glitchY);
    scale(pulse);
    image(img, 0, 0, drawW, drawH);
    pop();
  }

  noTint();  // 避免影响上面的 debug 文本
}


function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  centerUIElements();
}

// 🔥 居中 UI 元素
function centerUIElements() {
  if (progressSlider) {
    progressSlider.position((windowWidth - 260) / 2, windowHeight - 40);
  }
  if (songSelector) {
    // 计算选择器宽度（大约 200px）
    let selectorWidth = 200;
    songSelector.position((windowWidth - selectorWidth) / 2, windowHeight - 80);
  }
}