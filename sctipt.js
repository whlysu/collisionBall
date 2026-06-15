const canvas = document.getElementById("neon-canvas");
const ctx = canvas.getContext("2d");

const ballCountEl = document.getElementById("ball-count");
const fpsEl = document.getElementById("fps");
const collisionCountEl = document.getElementById("collision-count");
const mousePositionEl = document.getElementById("mouse-position");
const toggleBtn = document.getElementById("toggle-btn");
const resetBtn = document.getElementById("reset-btn");
const explodeBtn = document.getElementById("explode-btn");

const INITIAL_BALLS = 50;
const ADD_ON_CLICK = 10;
const LINK_DISTANCE = 155;
const MOUSE_INFLUENCE = 210;
const MAX_SPEED = 8.5;
const COLORS = ["#23f7ff", "#ff3df2", "#77ff96", "#fff06a", "#8d6bff"];

const state = {
  balls: [],
  mouse: { x: 0, y: 0, active: false },
  width: 0,
  height: 0,
  dpr: 1,
  paused: false,
  collisionCount: 0,
  fps: 0,
  lastFrameTime: performance.now(),
  fpsLastUpdate: performance.now(),
  framesSinceUpdate: 0,
  shockwaves: [],
  sparks: []
};

function random(min, max) {
  return Math.random() * (max - min) + min;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function resizeCanvas() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  canvas.width = Math.floor(state.width * state.dpr);
  canvas.height = Math.floor(state.height * state.dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
}

function createBall(x = random(40, state.width - 40), y = random(40, state.height - 40)) {
  const radius = random(5, 10);
  const angle = random(0, Math.PI * 2);
  const speed = random(1.2, 3.8);

  return {
    x: clamp(x + random(-16, 16), radius, state.width - radius),
    y: clamp(y + random(-16, 16), radius, state.height - radius),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    mass: radius * radius,
    hue: COLORS[Math.floor(random(0, COLORS.length))],
    pulse: random(0, Math.PI * 2),
    impact: 0
  };
}

function resetLab() {
  state.balls = [];
  state.collisionCount = 0;
  state.shockwaves = [];
  state.sparks = [];

  for (let i = 0; i < INITIAL_BALLS; i += 1) {
    state.balls.push(createBall());
  }

  updateTelemetry();
}

function updateTelemetry() {
  ballCountEl.textContent = state.balls.length;
  fpsEl.textContent = state.fps;
  collisionCountEl.textContent = state.collisionCount;
  mousePositionEl.textContent = state.mouse.active
    ? `${Math.round(state.mouse.x)}, ${Math.round(state.mouse.y)}`
    : "--, --";
}

function drawBackground() {
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(2, 4, 14, 0.22)";
  ctx.fillRect(0, 0, state.width, state.height);
}

function drawLinks() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < state.balls.length; i += 1) {
    for (let j = i + 1; j < state.balls.length; j += 1) {
      const a = state.balls[i];
      const b = state.balls[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);

      if (distance < LINK_DISTANCE) {
        const alpha = (1 - distance / LINK_DISTANCE) * 0.52;
        const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        gradient.addColorStop(0, `${a.hue}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`);
        gradient.addColorStop(1, `${b.hue}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`);

        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.2;
        ctx.shadowBlur = 16;
        ctx.shadowColor = a.hue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function drawBall(ball) {
  const glowRadius = ball.radius * 4.5 + ball.impact * 12;
  const pulse = 0.65 + Math.sin(ball.pulse) * 0.18;
  const gradient = ctx.createRadialGradient(ball.x, ball.y, 0, ball.x, ball.y, glowRadius);

  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.12, ball.hue);
  gradient.addColorStop(0.34, `${ball.hue}a8`);
  gradient.addColorStop(1, `${ball.hue}00`);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.shadowBlur = 24 + ball.impact * 28;
  ctx.shadowColor = ball.hue;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, glowRadius * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius * 0.42, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ball.hue;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius * 1.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawShockwaves(delta) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  state.shockwaves = state.shockwaves.filter((wave) => {
    wave.radius += wave.speed * delta;
    wave.life -= delta;
    const alpha = clamp(wave.life / wave.maxLife, 0, 1);

    ctx.strokeStyle = `rgba(255, 240, 106, ${alpha * 0.8})`;
    ctx.lineWidth = 4 + alpha * 16;
    ctx.shadowBlur = 34;
    ctx.shadowColor = "#fff06a";
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(35, 247, 255, ${alpha * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    return wave.life > 0;
  });

  ctx.restore();
}

function drawSparks(delta) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  state.sparks = state.sparks.filter((spark) => {
    spark.x += spark.vx * delta;
    spark.y += spark.vy * delta;
    spark.life -= delta;
    const alpha = clamp(spark.life / spark.maxLife, 0, 1);

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.shadowBlur = 16;
    ctx.shadowColor = spark.color;
    ctx.lineWidth = spark.size * alpha;
    ctx.beginPath();
    ctx.moveTo(spark.x, spark.y);
    ctx.lineTo(spark.x - spark.vx * 0.045, spark.y - spark.vy * 0.045);
    ctx.stroke();

    return spark.life > 0;
  });

  ctx.restore();
}

function updateBall(ball, delta) {
  if (state.mouse.active) {
    const dx = state.mouse.x - ball.x;
    const dy = state.mouse.y - ball.y;
    const distance = Math.hypot(dx, dy);

    if (distance > 1 && distance < MOUSE_INFLUENCE) {
      const force = (1 - distance / MOUSE_INFLUENCE) * 0.038 * delta;
      ball.vx += (dx / distance) * force;
      ball.vy += (dy / distance) * force;
    }
  }

  ball.x += ball.vx * delta;
  ball.y += ball.vy * delta;
  ball.pulse += 0.05 * delta;
  ball.impact *= Math.pow(0.82, delta);

  if (ball.x - ball.radius < 0) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx);
    ball.impact = 1;
  } else if (ball.x + ball.radius > state.width) {
    ball.x = state.width - ball.radius;
    ball.vx = -Math.abs(ball.vx);
    ball.impact = 1;
  }

  if (ball.y - ball.radius < 0) {
    ball.y = ball.radius;
    ball.vy = Math.abs(ball.vy);
    ball.impact = 1;
  } else if (ball.y + ball.radius > state.height) {
    ball.y = state.height - ball.radius;
    ball.vy = -Math.abs(ball.vy);
    ball.impact = 1;
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > MAX_SPEED) {
    ball.vx = (ball.vx / speed) * MAX_SPEED;
    ball.vy = (ball.vy / speed) * MAX_SPEED;
  }
}

function resolveBallCollisions() {
  for (let i = 0; i < state.balls.length; i += 1) {
    for (let j = i + 1; j < state.balls.length; j += 1) {
      const a = state.balls[i];
      const b = state.balls[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 0.001;
      const minDistance = a.radius + b.radius;

      if (distance < minDistance) {
        const nx = dx / distance;
        const ny = dy / distance;
        const overlap = (minDistance - distance) / 2;

        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const tx = -ny;
        const ty = nx;
        const tangentA = a.vx * tx + a.vy * ty;
        const tangentB = b.vx * tx + b.vy * ty;
        const normalA = a.vx * nx + a.vy * ny;
        const normalB = b.vx * nx + b.vy * ny;
        const newNormalA = (normalA * (a.mass - b.mass) + 2 * b.mass * normalB) / (a.mass + b.mass);
        const newNormalB = (normalB * (b.mass - a.mass) + 2 * a.mass * normalA) / (a.mass + b.mass);

        a.vx = tx * tangentA + nx * newNormalA;
        a.vy = ty * tangentA + ny * newNormalA;
        b.vx = tx * tangentB + nx * newNormalB;
        b.vy = ty * tangentB + ny * newNormalB;

        a.impact = 1;
        b.impact = 1;
        state.collisionCount += 1;
      }
    }
  }
}

function updateScene(delta) {
  for (const ball of state.balls) {
    updateBall(ball, delta);
  }

  resolveBallCollisions();
}

function renderScene(delta) {
  drawBackground();
  drawLinks();

  for (const ball of state.balls) {
    drawBall(ball);
  }

  drawShockwaves(delta);
  drawSparks(delta);
}

function updateFps(now) {
  state.framesSinceUpdate += 1;
  const elapsed = now - state.fpsLastUpdate;

  if (elapsed >= 400) {
    state.fps = Math.round((state.framesSinceUpdate * 1000) / elapsed);
    state.framesSinceUpdate = 0;
    state.fpsLastUpdate = now;
  }
}

function animate(now) {
  const rawDelta = (now - state.lastFrameTime) / 16.67;
  const delta = clamp(rawDelta, 0.35, 2.4);
  state.lastFrameTime = now;

  updateFps(now);

  if (!state.paused) {
    updateScene(delta);
    renderScene(delta);
  } else {
    drawShockwaves(delta);
    drawSparks(delta);
  }

  updateTelemetry();
  requestAnimationFrame(animate);
}

function addBallsAt(x, y, amount = ADD_ON_CLICK) {
  for (let i = 0; i < amount; i += 1) {
    const ball = createBall(x, y);
    const angle = random(0, Math.PI * 2);
    const speed = random(2.2, 5.8);
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.impact = 1;
    state.balls.push(ball);
  }
}

function explode() {
  const centerX = state.width / 2;
  const centerY = state.height / 2;

  for (const ball of state.balls) {
    const dx = ball.x - centerX;
    const dy = ball.y - centerY;
    const distance = Math.hypot(dx, dy) || 1;
    const force = random(8, 14) + Math.max(0, 1 - distance / Math.max(state.width, state.height)) * 8;

    ball.vx = (dx / distance) * force + random(-1.2, 1.2);
    ball.vy = (dy / distance) * force + random(-1.2, 1.2);
    ball.impact = 1.6;
  }

  state.shockwaves.push({
    x: centerX,
    y: centerY,
    radius: 24,
    speed: 18,
    life: 42,
    maxLife: 42
  });

  for (let i = 0; i < 80; i += 1) {
    const angle = random(0, Math.PI * 2);
    const speed = random(8, 22);
    state.sparks.push({
      x: centerX,
      y: centerY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: random(18, 38),
      maxLife: 38,
      size: random(1, 3.4),
      color: COLORS[Math.floor(random(0, COLORS.length))]
    });
  }
}

window.addEventListener("resize", () => {
  resizeCanvas();
  for (const ball of state.balls) {
    ball.x = clamp(ball.x, ball.radius, state.width - ball.radius);
    ball.y = clamp(ball.y, ball.radius, state.height - ball.radius);
  }
});

window.addEventListener("pointermove", (event) => {
  state.mouse.x = event.clientX;
  state.mouse.y = event.clientY;
  state.mouse.active = true;
});

window.addEventListener("pointerleave", () => {
  state.mouse.active = false;
});

canvas.addEventListener("click", (event) => {
  addBallsAt(event.clientX, event.clientY);
});

toggleBtn.addEventListener("click", () => {
  state.paused = !state.paused;
  toggleBtn.textContent = state.paused ? "继续" : "暂停";
});

resetBtn.addEventListener("click", () => {
  resetLab();
  state.paused = false;
  toggleBtn.textContent = "暂停";
});

explodeBtn.addEventListener("click", explode);

resizeCanvas();
resetLab();
ctx.fillStyle = "#02040e";
ctx.fillRect(0, 0, state.width, state.height);
requestAnimationFrame(animate);
