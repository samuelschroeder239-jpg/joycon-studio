const canvas = document.getElementById('gameCanvas'), ctx = canvas.getContext('2d');
const hud = document.getElementById('gameHud'), resBox = document.getElementById('resultBox');
let curGame = 0, running = false, startTime = 0, score = 0, drift = [], reach = 0;
let gems = [], rocks = [], paddleX = 180, ball = {}, bricks = [], snake = [], food = {}, dir = {x:1,y:0}, lastStep = 0;

window.selectGame = (g) => {
  curGame = g; running = false; resBox.style.display = 'none';
  [0,1,2].forEach(i => document.getElementById('tab'+i).classList.toggle('active', i===g));
  hud.textContent = ['🚀 Gem Rush + Drift Test', '🧱 Brick Breaker', '🐍 Cyber Snake'][g] + ' — Press Start!';
};

document.getElementById('startBtn').onclick = () => {
  calib = null; running = true; startTime = performance.now(); score = 0; drift = []; reach = 0; resBox.style.display = 'none';
  if (curGame === 0) {
    gems = Array.from({length:4}, () => ({x:(Math.random()-0.5)*1.5, y:(Math.random()-0.5)*1.5}));
    rocks = Array.from({length:4}, (_,i) => ({x:Math.cos(i*1.5)*0.8, y:Math.sin(i*1.5)*0.8, vx:(Math.random()-0.5)*0.02, vy:(Math.random()-0.5)*0.02}));
  } else if (curGame === 1) {
    paddleX = 180; ball = {x:180, y:260, vx:3.2, vy:-3.5};
    bricks = [];
    for (let r=0; r<4; r++) for (let c=0; c<6; c++) bricks.push({x:20+c*55, y:35+r*24, alive:true, col:['#f43f5e','#f59e0b','#10b981','#38bdf8'][r]});
  } else {
    snake = [{x:9,y:9},{x:8,y:9},{x:7,y:9}]; dir = {x:1,y:0};
    food = {x:14, y:9};
  }
};

function endGame(extraHtml='') {
  running = false; resBox.style.display = 'block';
  resBox.innerHTML = `<strong style="color:#38bdf8;font-size:16px;">Final Score: ${score}</strong><br>${extraHtml}`;
}

function tick(now) {
  ctx.clearRect(0, 0, 360, 360);
  if (!running) { requestAnimationFrame(tick); return; }

  if (curGame === 0) {
    const sec = (now - startTime) / 1000, d = Math.hypot(stickX, stickY);
    if (sec < 3) { drift.push(d); hud.textContent = `Hands off stick! Drift check (${(3-sec).toFixed(1)}s)`; }
    else {
      if (d > reach) reach = d;
      hud.textContent = `Score: ${score} | Time: ${Math.max(0, 20-sec).toFixed(1)}s`;
      rocks.forEach(rk => {
        rk.x += rk.vx; rk.y += rk.vy;
        if (Math.hypot(rk.x, rk.y) > 0.9) { rk.vx *= -1; rk.vy *= -1; }
        if (Math.hypot(stickX-rk.x, stickY-rk.y) < 0.16) { score = Math.max(0, score-100); rk.x*=-0.8; rk.y*=-0.8; }
      });
      gems.forEach(g => {
        if (Math.hypot(stickX-g.x, stickY-g.y) < 0.16) { score += 150; g.x=(Math.random()-0.5)*1.5; g.y=(Math.random()-0.5)*1.5; }
      });
      if (sec >= 20) {
        const avgD = (drift.reduce((a,b)=>a+b,0)/Math.max(1,drift.length))*100;
        const grade = avgD > 10 ? 'C (Drifting)' : avgD > 4 ? 'B (Good)' : 'S (Zero Drift!)';
        endGame(`Joystick Rating: <b>${grade}</b><br>Resting Drift: <b>${avgD.toFixed(1)}%</b> | Edge Reach: <b>${Math.min(100,Math.round(reach*100))}%</b>`);
      }
    }
    gems.forEach(g => { ctx.fillStyle='#facc15'; ctx.beginPath(); ctx.arc(180+g.x*150, 180+g.y*150, 9, 0, 7); ctx.fill(); });
    rocks.forEach(rk => { ctx.fillStyle='#ef4444'; ctx.beginPath(); ctx.arc(180+rk.x*150, 180+rk.y*150, 14, 0, 7); ctx.fill(); });
    ctx.fillStyle='#38bdf8'; ctx.beginPath(); ctx.arc(180+stickX*150, 180+stickY*150, 11, 0, 7); ctx.fill();
  } else if (curGame === 1) {
    paddleX = Math.max(45, Math.min(315, paddleX + stickX * 7));
    ball.x += ball.vx; ball.y += ball.vy;
    if (ball.x < 8 || ball.x > 352) ball.vx *= -1;
    if (ball.y < 8) ball.vy *= -1;
    if (ball.y > 325 && Math.abs(ball.x - paddleX) < 48) { ball.vy = -Math.abs(ball.vy); ball.vx += stickX * 2; }
    bricks.forEach(b => {
      if (b.alive && ball.x > b.x && ball.x < b.x+48 && ball.y > b.y && ball.y < b.y+18) { b.alive = false; ball.vy *= -1; score += 100; }
      if (b.alive) { ctx.fillStyle = b.col; ctx.fillRect(b.x, b.y, 48, 18); }
    });
    ctx.fillStyle='#38bdf8'; ctx.fillRect(paddleX-45, 332, 90, 12);
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, 8, 0, 7); ctx.fill();
    hud.textContent = `Brick Breaker Score: ${score}`;
    if (ball.y > 360 || bricks.every(b=>!b.alive)) endGame(bricks.every(b=>!b.alive) ? 'You cleared all bricks!' : 'Ball dropped!');
  } else {
    if (Math.abs(stickX) > Math.abs(stickY)) {
      if (stickX > 0.35 && dir.x !== -1) dir = {x:1,y:0};
      else if (stickX < -0.35 && dir.x !== 1) dir = {x:-1,y:0};
    } else {
      if (stickY > 0.35 && dir.y !== -1) dir = {x:0,y:1};
      else if (stickY < -0.35 && dir.y !== 1) dir = {x:0,y:-1};
    }
    if (now - lastStep > 130) {
      lastStep = now;
      const head = {x: snake[0].x + dir.x, y: snake[0].y + dir.y};
      if (head.x<0 || head.x>=18 || head.y<0 || head.y>=18 || snake.some(s=>s.x===head.x && s.y===head.y)) { endGame('Crashed!'); return; }
      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) { score += 100; food = {x:Math.floor(Math.random()*18), y:Math.floor(Math.random()*18)}; }
      else snake.pop();
    }
    ctx.fillStyle='#f43f5e'; ctx.fillRect(food.x*20+2, food.y*20+2, 16, 16);
    snake.forEach((s,i) => { ctx.fillStyle = i===0 ? '#38bdf8' : '#10b981'; ctx.fillRect(s.x*20+1, s.y*20+1, 18, 18); });
    hud.textContent = `Cyber Snake Score: ${score}`;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
