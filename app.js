"use strict";
const $ = id => document.getElementById(id);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const sum = values => values.reduce((a,b) => a + b, 0);
const fixed = n => n.toFixed(3);
const signed = n => (n > 0 ? "+" : "") + fixed(n);
function selectButton(group, index) {
  [...$(group).children].forEach((button,i) => button.setAttribute("aria-pressed", i === index));
}
function bindButtons(group, callback) {
  [...$(group).children].forEach((button,i) => button.onclick = () => callback(i));
}
function attention(x, lambda) {
  const mu = sum(x) / x.length;
  const d = x.map(value => (value - mu) ** 2);
  const variance = sum(d) / (x.length - 1);
  const a = d.map(delta => 1 / (1 + Math.exp(-.5 - delta / (4 * (variance + lambda)))));
  return { x, mu, d, variance, a, y: x.map((value,i) => value * a[i]) };
}

// The first two maps demonstrate broadcasting. The third uses SimAM per channel.
function initTensor() {
  const canvas = $("art");
  const ctx = canvas.getContext("2d");
  const palette = ["#484781","#6760c0","#927df1","#b39ae5","#df93bf","#fc997f","#ffc18b","#fff3c4"];
  const glow = ctx.createRadialGradient(600,440,15,600,440,470);
  glow.addColorStop(0,"#684bb944");
  glow.addColorStop(1,"#684bb900");
  const points = [];
  for (let layer = -1; layer <= 1; layer++) {
    const raw = [];
    for (let i = -15; i <= 15; i++) {
      for (let j = -15; j <= 15; j++) {
        const u = i - 7 * layer;
        const v = j - 6 * Math.cos(3 * layer);
        raw.push(Math.exp(-.019 * (u*u + 1.25*v*v)) + .21 * Math.sin(i*.38 + layer) * Math.cos(j*.27 + layer));
      }
    }
    attention(raw,.001).a.forEach((gate,index) => {
      const i = Math.floor(index/31) - 15;
      const j = index%31 - 15;
      const spatial = .63 + .36 * Math.exp(-.015 * (i*i + j*j));
      points.push({i,j,layer,weights:[.66 + (layer+1)*.132,spatial,gate],current:gate});
    });
  }
  let yaw = .66, pitch = .54, spinning = !motion.matches, drag;
  let mode = 2, visible = true, frame = 0, previousTime = 0, transition;
  function draw() {
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    ctx.clearRect(0,0,1200,880);
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,1200,880);
    for (const p of points) {
      const z = 18 * (p.i*sy + p.j*cy);
      p.x = 600 + 18 * (p.i*cy - p.j*sy);
      p.y = 440 + z*sp + p.layer*189*cp;
      p.depth = z*cp - p.layer*189*sp;
    }
    points.sort((a,b) => a.depth - b.depth);
    for (const p of points) {
      const u = Math.min(1, (p.current - .62)/.38);
      ctx.globalAlpha = .8 + .2*u;
      ctx.fillStyle = palette[Math.round(u*7)];
      ctx.beginPath();
      ctx.arc(p.x,p.y,3.6 + 4.5*u,0,2*Math.PI);
      ctx.fill();
      if (u > .8) {
        ctx.globalAlpha = .1;
        ctx.beginPath();
        ctx.arc(p.x,p.y,15,0,2*Math.PI);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  function schedule() {
    if (!frame && visible && (spinning || transition)) frame = requestAnimationFrame(tick);
  }
  function tick(time) {
    frame = 0;
    if (!visible) return;
    if (transition) {
      const progress = Math.min(1, Math.max(0,(time-transition.start)/520));
      const ease = progress*progress*(3-2*progress);
      for (const point of points) point.current = point.from + (point.weights[mode]-point.from)*ease;
      if (progress === 1) transition = null;
    } else if (spinning) yaw += Math.min(40,time-previousTime)*.000105;
    previousTime = time;
    draw();
    schedule();
  }
  function rotate(enabled) {
    spinning = enabled;
    $("pause").textContent = spinning ? "Ⅱ 暂停旋转" : "▷ 自动旋转";
    if (spinning) selectButton("views",-1);
    schedule();
  }
  function choose(index) {
    mode = index;
    selectButton("kinds",mode);
    const text = ["每个通道共享一个权重","各通道共享同一张图","每层、每个位置独立计算"];
    const dims = ["C × 1 × 1","1 × H × W","C × H × W"];
    $("shared").innerHTML = text[mode] + "<strong>" + dims[mode] + "</strong>";
    for (const p of points) {
      p.from = p.current;
      if (motion.matches) p.current = p.weights[mode];
    }
    transition = motion.matches ? null : {start:performance.now()};
    draw();
    schedule();
  }
  bindButtons("kinds",i => { rotate(false); choose(i); });
  bindButtons("views",i => {
    rotate(false);
    selectButton("views",i);
    yaw = [.66,0,.14][i];
    pitch = [.54,Math.PI/2,.04][i];
    draw();
  });
  $("pause").onclick = () => rotate(!spinning);
  canvas.onpointerdown = event => {
    rotate(false);
    selectButton("views",-1);
    canvas.setPointerCapture(event.pointerId);
    drag = {x:event.clientX,y:event.clientY,yaw,pitch};
  };
  canvas.onpointermove = event => {
    if (!drag) return;
    yaw = drag.yaw + (event.clientX-drag.x)*.009;
    pitch = Math.max(-1.57,Math.min(1.57,drag.pitch + (event.clientY-drag.y)*.009));
    draw();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(canvas);
  motion.addEventListener("change",() => { if (motion.matches) rotate(false); });
  choose(2);
  rotate(spinning);
}

const areas = [1,5,13,29,49,69];
const lambdas = [.001,.01,.1,1];
const cells = Array.from({length:81},(_,i) => i);
const distance = i => (i%9 - 4)**2 + (Math.floor(i/9) - 4)**2;
const order = cells.slice().sort((a,b) => distance(a) - distance(b));
function experiment(n,lambda) {
  const x = cells.map(i => .4 + .17*Math.sin(i*1.7) + .12*Math.cos(i*.43) + (order.indexOf(i)<n ? 1.2 : 0));
  const result = attention(x,lambda);
  const fg = sum(result.a.filter((_,i) => x[i]>1))/n;
  const bg = sum(result.a.filter((_,i) => x[i]<1))/(81-n);
  return {...result,fg,bg,gap:fg-bg};
}
const fields = {
  x:["输入 X",0,2], d:["平方偏差 d",0,2], a:["权重 A",.62,1], y:["输出 Y",0,2]
};
const palette = [[48,42,82],[132,101,202],[244,127,126],[255,222,151]];
function heatColor(value,low,high) {
  const normalized = Math.max(0,Math.min(1,(value-low)/(high-low))) * 3;
  const k = Math.min(2, Math.floor(normalized));
  const rgb = palette[k].map((channel,i) => channel+(palette[k+1][i]-channel)*(normalized-k));
  return "rgb(" + rgb.join(",") + ")";
}
let selected = 40, step = 0, playing = !motion.matches, current;
const grids = [];
function makeGrid(parent,key) {
  const [name,low,high] = fields[key];
  const figure = document.createElement("figure");
  figure.innerHTML = '<div class="grid"></div><figcaption>' + name + '<br>' + low + ' – ' + high + '</figcaption>';
  const grid = figure.firstChild;
  for (const i of cells) {
    const button = document.createElement("button");
    button.onclick = () => {
      selected = i;
      if (parent === "flow") showStep(Object.keys(fields).indexOf(key),false);
      updateTrace();
    };
    button.onkeydown = event => {
      const offset = {ArrowUp:-9,ArrowDown:9,ArrowLeft:-1,ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      const next = grid.children[i+offset];
      if (next) { next.click(); next.focus({preventScroll:true}); }
    };
    grid.append(button);
  }
  $(parent).append(figure);
  grids.push({grid,key});
}
function coordinate(i) {
  return "第 " + (Math.floor(i/9)+1) + " 行 · 第 " + (i%9+1) + " 列";
}
function updateTrace() {
  const {x,d,a,y,mu,variance} = current;
  const i = selected;
  for (const {grid} of grids) {
    const old = grid.querySelector(".picked");
    if (old) { old.classList.remove("picked"); old.tabIndex = -1; }
    grid.children[i].classList.add("picked");
    grid.children[i].tabIndex = 0;
  }
  const position = "<b>" + coordinate(i) + "</b>";
  const values = ["x = "+fixed(x[i]),"μ = "+fixed(mu),"d = "+fixed(d[i]),"v = "+fixed(variance),
    "λ = "+lambdas[$("reg").value],"A = "+fixed(a[i]),"Y = "+fixed(y[i])];
  $("trace").innerHTML = position + values.map(v => "<span>"+v+"</span>").join("");
  $("equation").innerHTML = position + "<span>X × A ≈ Y</span><span>" + fixed(x[i]) + " × " + fixed(a[i]) + " ≈ " + fixed(y[i]) + "</span>";
}
function showStep(index,auto) {
  step = index;
  playing = auto;
  $("play").textContent = playing ? "Ⅱ 暂停" : "▷ 播放";
  selectButton("steps",step);
  [...$("flow").children].forEach((fig,i) => fig.classList.toggle("active",step===i));
  $("eq").textContent = ["X ∈ ℝ^(C × H × W)","d = (x − μ)²","A = σ(½ + d / [4(v + λ)])","Y = X ⊙ A"][step];
  $("desc").textContent = [
    "每个方格代表一个神经元。选中一格，看看它与通道均值 μ 相差多少。",
    "对偏差取平方。只要离均值足够远，高响应和低响应都可能突出。",
    "用通道方差 v 和正则强度 λ 缩放差异，再经 Sigmoid 得到权重 A。",
    "权重在约 0.622 到 1 之间。逐元素相乘后，偏离均值越远的位置保留的原信号比例越大。"
  ][step];
}
function chartAxes(plot,ys,xs) {
  plot.replaceChildren();
  ys.forEach((label,i) => {
    const tick = document.createElement("div");
    tick.className = "tick" + (Number(label)===0 ? " zero" : "");
    tick.style.top = (100*i/(ys.length-1))+"%";
    tick.innerHTML = "<span>"+label+"</span>";
    plot.append(tick);
  });
  xs.forEach(([x,label]) => {
    const tick = document.createElement("span");
    tick.className = "xTick";
    tick.style.left = x+"%";
    tick.textContent = label;
    plot.append(tick);
  });
}
function plotButton(x,y,title,onClick) {
  const point = document.createElement("button");
  point.className = "point";
  point.style.left = x+"%";
  point.style.top = y+"%";
  point.setAttribute("aria-label",title);
  point.title = title;
  point.onclick = onClick;
  return point;
}
function drawCurve() {
  const plot = $("plot");
  const lambda = lambdas[$("reg").value];
  const gaps = areas.map(n => experiment(n,lambda).gap);
  const xs = areas.map(n => (n-1)/68*100);
  const ys = gaps.map(gap => (.4-gap)/.7*100);
  const focused = plot.contains(document.activeElement);
  chartAxes(plot,["0.4","0.3","0.2","0.1","0.0","−0.1","−0.2","−0.3"],[]);
  areas.forEach((n,i) => {
    if (i) {
      const dx = (xs[i]-xs[i-1])*plot.clientWidth/100;
      const dy = (ys[i]-ys[i-1])*plot.clientHeight/100;
      const line = document.createElement("div");
      line.className = "segment";
      line.style.left = xs[i-1]+"%";
      line.style.top = ys[i-1]+"%";
      line.style.width = Math.hypot(dx,dy)+"px";
      line.style.transform = "rotate("+ Math.atan2(dy,dx)+"rad)";
      plot.append(line);
    }
    const point = plotButton(xs[i],ys[i],n+" 格，权重差 "+signed(gaps[i]),() => setArea(i));
    point.setAttribute("aria-pressed", i===Number($("size").value));
    point.innerHTML = "<span>"+n+"</span>";
    if (i===1) point.classList.add("below");
    plot.append(point);
  });
  if (focused) plot.querySelector('[aria-pressed=true]').focus({preventScroll:true});
}
function updateLab() {
  const n = areas[$("size").value], lambda = lambdas[$("reg").value];
  current = experiment(n,lambda);
  $("area").value = n+" / 81";
  $("lv").value = lambda;
  $("size").setAttribute("aria-valuetext",n+" 格");
  $("reg").setAttribute("aria-valuetext",lambda);
  selectButton("presets",n===1 ? 0 : n===69 ? 1 : -1);
  for (const {grid,key} of grids) {
    const [label,lo,hi] = fields[key];
    current[key].forEach((value,i) => {
      const cell = grid.children[i];
      cell.style.backgroundColor = heatColor(value,lo,hi);
      cell.title = coordinate(i)+" · "+label+" = "+fixed(value);
      cell.setAttribute("aria-label",cell.title);
      cell.tabIndex = -1;
    });
  }
  updateTrace();
  $("fg").textContent = fixed(current.fg);
  $("bg").textContent = fixed(current.bg);
  $("gap").textContent = signed(current.gap);
  $("gap").classList.toggle("negative",current.gap<0);
  $("why").textContent = current.gap>0 ? "亮区离通道均值更远，平均保留比例更大。" : "背景权重反超。亮区占多数，背景离均值更远。";
  drawCurve();
}
function setArea(index) {
  $("size").value = index;
  updateLab();
}
function initLab() {
  Object.keys(fields).forEach(key => makeGrid("flow",key));
  ["x","a","y"].forEach(key => makeGrid("maps",key));
  bindButtons("steps", i => showStep(i,false));
  $("play").onclick = () => showStep(step,!playing);
  $("next").onclick = () => showStep((step+1)%4,false);
  showStep(0,playing);
  let inView = false;
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe($("flow"));
  setInterval(() => {
    if (playing && inView && !document.hidden) showStep((step+1)%4,true);
  },3500);
  bindButtons("presets", i => setArea(i ? 5 : 0));
  $("size").oninput = $("reg").oninput = updateLab;
  $("reset").onclick = () => { selected = 40; $("reg").value = 2; setArea(2); };
  updateLab();
  new ResizeObserver(drawCurve).observe($("plot"));
}

function initPhoto() {
  const measures = [[.63906084,.0220625],[.63391173,.014675],[.63405364,.01395417],
    [.65739551,.02311667],[.64942693,.02239583],[.64974122,.01817917]];
  const directions = ["合并两个方向，观察轮廓和纹理。","沿水平方向求变化，垂直边缘更明显。","沿垂直方向求变化，水平边缘更明显。"];
  let scene = 0, feature = 0;
  function reveal() {
    const percent = Number($("divider").value);
    $("split").style.setProperty("--pos",percent+"%");
    const labels = $("split").querySelectorAll("span");
    labels[0].hidden = percent < 20;
    labels[1].hidden = percent > 68;
  }
  function zoom(i) {
    selectButton("zoom",i);
    const positions = ["50% 50%","33% 40%","40% 49%"];
    for (const img of [$("natural"),$("thermalImage")]) {
      img.style.transformOrigin = positions[i];
      img.style.transform = i ? "scale(2.8)" : "scale(1)";
    }
  }
  function refresh() {
    const name = scene ? "china" : "flower";
    $("natural").src = "media/"+name+".jpg";
    $("natural").alt = scene ? "建筑原图" : "花朵原图";
    $("thermalImage").src = "media/"+name+feature+".png";
    $("zoom").hidden = !scene;
    const [mean,fraction] = measures[scene*3+feature];
    $("freq").textContent = (fraction*100).toFixed(2)+"%";
    $("mean").textContent = mean.toFixed(4);
    $("direction").textContent = directions[feature];
    selectButton("images",scene);
    selectButton("channels",feature);
  }
  bindButtons("images",i => { scene = i; zoom(0); refresh(); });
  bindButtons("channels",i => { feature = i; refresh(); });
  bindButtons("zoom",zoom);
  $("divider").oninput = reveal;
  reveal();
  refresh();
}
function initFilm() {
  const video = $("spot");
  const button = $("watch");
  const caption = () => {
    const fraction = video.duration ? video.currentTime/video.duration : 0;
    const i = Math.min(5,Math.floor(6*fraction));
    const gap = experiment(areas[i],.1).gap;
    $("subtitle").textContent = (i<4 ? "亮点扩大" : "背景权重反超")+" · "+areas[i]+" 格 · 权重差 "+signed(gap);
  };
  video.ontimeupdate = video.onloadedmetadata = caption;
  video.onplay = () => { button.textContent = "暂停实验短片"; };
  video.onpause = () => { button.textContent = "播放实验短片"; };
  button.onclick = () => {
    if (video.paused) video.play().catch(() => { button.textContent = "点击视频播放"; });
    else video.pause();
  };
  caption();
}
// Paper Table 3. Each row stores Top-1 (%), single-image FPS, extra parameters.
const methods = ["Baseline","SE","CBAM","ECA","SRM","SimAM"];
const benchmarks = [
  [[70.33,215,0],[71.19,144,87000],[71.24,78,90000],[70.71,148,36],[71.09,115,4000],[71.31,147,0]],
  [[73.75,119,0],[74.32,81,157000],[74.41,38,163000],[74.03,82,74],[74.49,59,8000],[74.46,78,0]]
];
let method = 5;
function highlight(index) {
  method = index;
  const rows = benchmarks[$("model").selectedIndex];
  const [acc,fps,params] = rows[index];
  const [base,speed] = rows[0];
  selectButton("bars",index);
  $("speed").querySelectorAll("button").forEach((dot,i) => dot.setAttribute("aria-pressed",i===index));
  const metrics = [
    ["新增参数",params.toLocaleString("en-US")],
    ["Top-1（百分点）","+"+(acc-base).toFixed(2)],
    ["吞吐量 FPS",fps]
  ];
  $("comparison").innerHTML = "<b>"+$("model").value+" · "+methods[index]+'</b><div class="metrics">'+
    metrics.map(([label,value]) => "<div>"+label+"<b>"+value+"</b></div>").join("")+"</div>";
  let note = "基线的 Top-1 为 "+base+"%，吞吐量为 "+speed+" FPS。";
  if (index) note = "Top-1 从 "+base+"% 升至 "+acc+"%，吞吐量从 "+speed+" 降至 "+fps+" FPS。";
  if (index===5) note += $("model").selectedIndex ? "SRM 的 Top-1 略高 0.03 个百分点。" : "本组中 SimAM 的 Top-1 最高。";
  $("cost").textContent = note;
}
function results() {
  const model = $("model").selectedIndex;
  const rows = benchmarks[model];
  const bars = $("bars"), plot = $("speed");
  bars.replaceChildren();
  const lower = model ? 73.6 : 70;
  const start = model ? 20 : 50;
  const range = model ? 120 : 200;
  const height = model ? 1.1 : 1.6;
  const ticks = [0,1,2,3,4];
  chartAxes(plot,ticks.map(i => (lower+height*(1-i/4)).toFixed(2)),ticks.map(i => [25*i,start+range*i/4]));
  rows.forEach(([acc,fps],i) => {
    const delta = acc-rows[0][0];
    const button = document.createElement("button");
    button.className = "bar";
    button.innerHTML = methods[i]+'<i><em style="width:'+delta*100+'%"></em></i><span>'+acc.toFixed(2)+'%</span><b>+'+delta.toFixed(2)+'</b>';
    button.onclick = () => highlight(i);
    bars.append(button);
    const dot = plotButton(100*(fps-start)/range,100*(1-(acc-lower)/height),
      methods[i]+" · "+acc+"% · "+fps+" FPS",() => highlight(i));
    dot.innerHTML = "<span>"+(i ? methods[i] : "Base")+"</span>";
    if (i===1 || i===3 || (model && i===2)) dot.classList.add("below");
    plot.append(dot);
  });
  highlight(method);
}
function initNav() {
  const links = [...document.querySelectorAll(".links a")];
  function track() {
    const active = links.filter(a => document.querySelector(a.hash).getBoundingClientRect().top < innerHeight*.33).pop();
    links.forEach(link => {
      if (link === active) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll",track,{passive:true});
  track();
}
initTensor();
initLab();
initPhoto();
initFilm();
$("model").onchange = results;
results();
initNav();
