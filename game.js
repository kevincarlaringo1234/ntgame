(function() {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const lobbyScreen = document.getElementById('lobbyScreen');
  const gameScreen = document.getElementById('gameScreen');
  const healthIndicator = document.getElementById('healthIndicator');
  const healthText = document.getElementById('healthText');
  const levelDisplay = document.getElementById('levelDisplay');

  // Button references
  const startBtn = document.getElementById('startGameBtn');
  const resetBtn = document.getElementById('resetButton');
  const menuBtn = document.getElementById('menuButton');

  // ----- GAME STATE -----
  let game = {};
  let gameLoopId = null;
  let isGameRunning = false;
  
  // Mouse position for crosshair
  let mouseX = 400;
  let mouseY = 250;

  function initGameState() {
    game = {
      level: 1,
      score: 0,
      player: {
        x: 120, y: 380,
        w: 32, h: 48,
        vx: 0, vy: 0,
        health: 100,
        maxHealth: 100,
        onGround: false,
        facing: 1,
        attackCooldown: 0,
        specialCooldown: 0,
        shootCooldown: 0,
        meleeActive: false,
        meleeTimer: 0,
        invincible: 0,
        isShooting: false
      },
      enemies: [],
      bullets: [],
      particles: [],
      meleeHit: false,
      keys: { a: false, d: false, w: false, space: false, f: false, g: false },
      gameOver: false,
      victory: false,
      frame: 0
    };
  }

  // Initialize game state
  initGameState();

  // ----- ENEMY FACTORY (non-vegetable - enemies move DOWN) -----
  function spawnEnemy(level) {
    const baseSpeed = 0.8 + level * 0.2;
    const health = 20 + level * 8;
    const size = 28 + Math.min(level * 2, 18);
    const isBoss = (level % 3 === 0 && game.enemies.length < 1 && level > 1) || (level === 3);
    const junkFoods = [
      { label: '🍔', color: '#c17a3a' },
      { label: '🍟', color: '#dba14b' },
      { label: '🌭', color: '#b3533c' },
      { label: '🍕', color: '#bf6f3a' },
      { label: '🧁', color: '#e6a8c4' },
      { label: '🍩', color: '#d6915c' },
      { label: '🥓', color: '#a8462a' },
      { label: '🍗', color: '#af5f3a' },
      { label: '🍖', color: '#9d4d2b' },
      { label: '🌮', color: '#c48a4a' },
      { label: '🥩', color: '#a1462b' },
      { label: '🧃', color: '#c96b4a' }
    ];
    const choice = junkFoods[Math.floor(Math.random() * junkFoods.length)];
    const emoji = isBoss ? '👾' : choice.label;
    const col = isBoss ? '#8844aa' : choice.color;

    let enemy = {
      x: 100 + Math.random() * 600,
      y: 20 + Math.random() * 50,
      w: size, h: size,
      health: isBoss ? health * 2.5 : health,
      maxHealth: isBoss ? health * 2.5 : health,
      speed: isBoss ? baseSpeed * 0.6 : baseSpeed,
      damage: isBoss ? 18 : 8 + level * 2,
      type: isBoss ? 'boss' : 'junk',
      emoji: emoji,
      color: col,
      attackTimer: 0,
      hitCooldown: 0,
      phase: 0,
      baseY: 20,
      bobOffset: Math.random() * 6,
      isBoss: isBoss,
      specialTimer: 0,
      moveDirection: Math.random() > 0.5 ? 1 : -1,
      wobbleTimer: Math.random() * 100
    };
    return enemy;
  }

  function rectCollide(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
      a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  // ----- PARTICLES -----
  function addParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 6.28;
      const speed = 1.5 + Math.random() * 4;
      game.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        life: 30 + Math.random() * 30,
        maxLife: 60,
        size: 3 + Math.random() * 6,
        color: color
      });
    }
  }

  function addHitParticles(x, y) {
    addParticles(x, y, '#f5d742', 10);
    addParticles(x, y, '#ff8c5a', 8);
  }

  // ----- SHOOT: Bullets shoot toward mouse position -----
  function shootBullet() {
    const p = game.player;
    if (p.shootCooldown > 0) return;
    p.shootCooldown = 10;
    p.isShooting = true;
    
    // Calculate direction from player to mouse
    const startX = p.x + p.w / 2;
    const startY = p.y + 20;
    const dx = mouseX - startX;
    const dy = mouseY - startY;
    const distance = Math.hypot(dx, dy);
    
    // If mouse is too close, shoot in facing direction
    let angle;
    if (distance < 10) {
      angle = p.facing > 0 ? 0 : Math.PI;
    } else {
      angle = Math.atan2(dy, dx);
    }
    
    // Update facing direction based on mouse position
    if (dx > 0) p.facing = 1;
    else if (dx < 0) p.facing = -1;
    
    const speed = 10;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    
    // Muzzle flash particles at gun position
    const gunX = p.x + (p.facing > 0 ? p.w + 4 : -8);
    const gunY = p.y + 18;
    addParticles(gunX, gunY, '#ffdd44', 8);
    addParticles(gunX, gunY, '#ff8800', 5);
    
    const veggies = ['🥦', '🥕', '🍅', '🥬', '🌽'];
    const veg = veggies[Math.floor(Math.random() * veggies.length)];
    
    game.bullets.push({
      x: startX, y: startY,
      w: 12, h: 12,
      vx: vx,
      vy: vy,
      life: 80,
      damage: 15 + game.level * 3,
      emoji: veg,
      trail: []
    });
  }

  // ----- MELEE ATTACK -----
  function meleeAttack() {
    const p = game.player;
    if (p.attackCooldown > 0) return;
    p.attackCooldown = 20;
    p.meleeActive = true;
    p.meleeTimer = 12;
    game.meleeHit = false;
    const range = 55;
    const ax = p.x + (p.facing > 0 ? p.w : -range);
    const ay = p.y - 6;
    const box = { x: ax, y: ay, w: range, h: p.h + 12 };
    game.enemies.forEach(e => {
      if (e.hitCooldown > 0) return;
      if (rectCollide(box, e)) {
        e.health -= 20 + game.level * 4;
        e.hitCooldown = 12;
        addHitParticles(e.x + e.w / 2, e.y + e.h / 2);
        if (e.health <= 0) {
          addParticles(e.x + e.w / 2, e.y + e.h / 2, '#ffaa44', 25);
        }
      }
    });
  }

  // ----- SPECIAL POWER -----
  function specialPower() {
    const p = game.player;
    if (p.specialCooldown > 0) return;
    p.specialCooldown = 120;
    p.health = Math.min(p.maxHealth, p.health + 25);
    addParticles(p.x + p.w / 2, p.y, '#7bed9f', 30);
    game.enemies.forEach(e => {
      if (dist(p.x + p.w / 2, p.y + p.h / 2, e.x + e.w / 2, e.y + e.h / 2) < 120) {
        e.health -= 15 + game.level * 3;
        e.hitCooldown = 10;
        addHitParticles(e.x + e.w / 2, e.y + e.h / 2);
      }
    });
  }

  // ----- SPAWN WAVE -----
  function spawnWave() {
    const count = Math.min(4 + game.level, 8);
    for (let i = 0; i < count; i++) {
      if (game.enemies.length < 10) {
        game.enemies.push(spawnEnemy(game.level));
      }
    }
    if (game.level % 2 === 0 && game.enemies.length < 7) {
      const boss = spawnEnemy(game.level);
      boss.isBoss = true;
      boss.health *= 2.2;
      boss.maxHealth = boss.health;
      boss.w = 50;
      boss.h = 50;
      boss.emoji = '👹';
      boss.color = '#b33a5a';
      boss.y = 30;
      game.enemies.push(boss);
    }
  }

  // ----- START / RESET / MENU -----
  function startGame() {
    console.log('START GAME button clicked!');
    
    // Hide lobby, show game
    lobbyScreen.style.display = 'none';
    gameScreen.style.display = 'block';
    
    // Initialize game
    initGameState();
    game.level = 1;
    game.player.health = 100;
    game.player.maxHealth = 100;
    game.enemies = [];
    game.bullets = [];
    game.particles = [];
    game.gameOver = false;
    game.victory = false;
    spawnWave();
    updateUI();
    
    // Start game loop if not already running
    if (!isGameRunning) {
      isGameRunning = true;
      gameLoop();
    }
  }

  function resetGame() {
    initGameState();
    game.level = 1;
    game.player.health = 100;
    game.player.maxHealth = 100;
    game.enemies = [];
    game.bullets = [];
    game.particles = [];
    game.gameOver = false;
    game.victory = false;
    spawnWave();
    updateUI();
  }

  function goToMenu() {
    gameScreen.style.display = 'none';
    lobbyScreen.style.display = 'block';
    isGameRunning = false;
    if (gameLoopId) {
      cancelAnimationFrame(gameLoopId);
      gameLoopId = null;
    }
  }

  function updateUI() {
    const p = game.player;
    const hp = Math.max(0, Math.min(100, (p.health / p.maxHealth) * 100));
    healthIndicator.style.width = hp + '%';
    healthText.textContent = Math.floor(hp) + '%';
    levelDisplay.textContent = game.level;
  }

  // ----- UPDATE -----
  function update() {
    if (game.gameOver || game.victory) return;
    const p = game.player;
    const keys = game.keys;

    if (p.attackCooldown > 0) p.attackCooldown--;
    if (p.specialCooldown > 0) p.specialCooldown--;
    if (p.shootCooldown > 0) p.shootCooldown--;
    if (p.invincible > 0) p.invincible--;
    if (p.meleeTimer > 0) p.meleeTimer--;
    else p.meleeActive = false;
    if (p.shootCooldown === 0) p.isShooting = false;
    game.enemies.forEach(e => { if (e.hitCooldown > 0) e.hitCooldown--; });

    // Player movement
    let move = 0;
    if (keys.a) move = -1;
    if (keys.d) move = 1;
    p.vx = move * 4.2;
    if (keys.w && p.onGround) {
      p.vy = -9.5;
      p.onGround = false;
    }
    p.vy += 0.5;
    if (p.vy > 12) p.vy = 12;
    p.x += p.vx;
    p.y += p.vy;
    if (p.y + p.h > 440) { p.y = 440 - p.h;
      p.vy = 0;
      p.onGround = true; }
    if (p.x < 10) p.x = 10;
    if (p.x + p.w > 780) p.x = 780 - p.w;
    if (p.facing !== 0 && move !== 0) p.facing = move;

    // Shooting (Space key or click)
    if (keys.space && p.shootCooldown === 0) {
      shootBullet();
    }
    if (keys.f && p.attackCooldown === 0) {
      meleeAttack();
    }
    if (keys.g && p.specialCooldown === 0) {
      specialPower();
    }

    // Bullets update
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const b = game.bullets[i];
      b.x += b.vx;
      b.y += b.vy;
      b.life--;
      if (b.x > 820 || b.x < -20 || b.y > 520 || b.y < -20 || b.life <= 0) {
        game.bullets.splice(i, 1);
        continue;
      }
      let removed = false;
      for (let j = game.enemies.length - 1; j >= 0; j--) {
        const e = game.enemies[j];
        if (e.hitCooldown > 0) continue;
        if (rectCollide(b, e)) {
          e.health -= b.damage;
          e.hitCooldown = 8;
          addHitParticles(e.x + e.w / 2, e.y + e.h / 2);
          game.bullets.splice(i, 1);
          removed = true;
          if (e.health <= 0) {
            addParticles(e.x + e.w / 2, e.y + e.h / 2, e.color, 20);
            game.enemies.splice(j, 1);
            game.score += 10;
          }
          break;
        }
      }
      if (removed) continue;
    }

    // Enemy AI - enemies move DOWN toward player
    game.enemies.forEach(e => {
      const dx = p.x - e.x;
      const dy = (p.y + 20) - e.y;
      const distance = Math.hypot(dx, dy);
      
      if (distance > 10) {
        const step = Math.min(e.speed, distance * 0.04);
        e.x += (dx / distance) * step * 1.2;
        if (e.y < p.y - 20) {
          e.y += step * 0.8;
        } else {
          e.y += (dy / distance) * step * 0.3;
        }
      }
      
      e.y = Math.min(430 - e.h, Math.max(5, e.y));
      e.x = Math.min(780 - e.w, Math.max(10, e.x));

      if (e.isBoss) {
        e.specialTimer = (e.specialTimer || 0) + 1;
        if (e.specialTimer > 80 && e.y < 350) {
          e.y += 4;
          e.x += (dx / distance) * 2;
          if (e.specialTimer > 100) e.specialTimer = 0;
        }
      }

      if (e.hitCooldown <= 0 && rectCollide(p, e)) {
        p.health -= e.damage * 0.7;
        e.hitCooldown = 20;
        p.invincible = 12;
        addHitParticles(p.x + p.w / 2, p.y + p.h / 2);
        if (p.health <= 0) {
          p.health = 0;
          game.gameOver = true;
          addParticles(p.x + p.w / 2, p.y, '#ff5555', 30);
        }
      }
    });

    // Particles
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const pt = game.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.06;
      pt.life--;
      if (pt.life <= 0) { game.particles.splice(i, 1); }
    }

    // Wave clear
    if (game.enemies.length === 0 && !game.gameOver && !game.victory) {
      game.level++;
      if (game.level > 8) {
        game.victory = true;
        addParticles(400, 200, '#ffd966', 60);
      } else {
        spawnWave();
        p.health = Math.min(p.maxHealth, p.health + 15);
      }
    }

    if (game.level > 8 && game.enemies.length === 0) {
      game.victory = true;
    }

    updateUI();
    game.frame++;
  }

  // ----- DRAW -----
  function draw() {
    ctx.clearRect(0, 0, 800, 500);

    // Ground
    ctx.fillStyle = '#619b7a';
    ctx.fillRect(0, 440, 800, 60);
    ctx.fillStyle = '#4d805f';
    ctx.fillRect(0, 440, 800, 8);

    // Particles
    game.particles.forEach(pt => {
      const alpha = Math.min(1, pt.life / 20);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (pt.life / pt.maxLife), 0, 6.28);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // ----- PLAYER: Human with realistic gun -----
    const p = game.player;
    if (p.invincible % 6 < 3 || p.invincible === 0) {
      ctx.save();
      
      // Body (torso)
      ctx.fillStyle = '#2d5a4a';
      ctx.shadowColor = '#b3d9c0';
      ctx.shadowBlur = 8;
      ctx.fillRect(p.x + 4, p.y + 16, 24, 24);
      ctx.shadowBlur = 0;
      
      // Head
      ctx.fillStyle = '#f5dbb1';
      ctx.beginPath();
      ctx.arc(p.x + 16, p.y + 10, 12, 0, 6.28);
      ctx.fill();
      
      // Hair
      ctx.fillStyle = '#4a2c1a';
      ctx.beginPath();
      ctx.arc(p.x + 16, p.y + 4, 12, 0, 6.28);
      ctx.fill();
      
      // Eyes
      ctx.fillStyle = '#1f2e2a';
      ctx.beginPath();
      ctx.arc(p.x + 10 + (p.facing > 0 ? 4 : -2), p.y + 8, 2.5, 0, 6.28);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x + 22 + (p.facing > 0 ? 2 : -6), p.y + 8, 2.5, 0, 6.28);
      ctx.fill();
      
      // Smile
      ctx.strokeStyle = '#1f2e2a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x + 16, p.y + 12, 4, 0.1, Math.PI - 0.1);
      ctx.stroke();
      
      // Legs
      ctx.fillStyle = '#1a3a30';
      ctx.fillRect(p.x + 4, p.y + 40, 8, 8);
      ctx.fillRect(p.x + 20, p.y + 40, 8, 8);
      
      // Arms
      ctx.fillStyle = '#f5dbb1';
      ctx.fillRect(p.x - 2, p.y + 18, 6, 14);
      ctx.fillRect(p.x + 28, p.y + 18, 6, 14);
      
      // ----- REALISTIC GUN (aims at mouse) -----
      const gunX = p.x + (p.facing > 0 ? 30 : -16);
      const gunY = p.y + 18;
      
      // Calculate gun angle toward mouse
      const angleToMouse = Math.atan2(mouseY - (p.y + 20), mouseX - (p.x + 16));
      
      // Gun body
      ctx.save();
      ctx.translate(gunX + (p.facing > 0 ? 10 : -10), gunY + 2);
      ctx.rotate(angleToMouse * 0.3); // Limit rotation for realism
      
      ctx.fillStyle = '#2a2a2a';
      ctx.shadowColor = '#00000044';
      ctx.shadowBlur = 4;
      
      // Gun barrel
      ctx.fillRect(0, -3, 22, 6);
      
      // Gun handle
      ctx.fillRect(6, 3, 8, 12);
      
      // Gun trigger guard
      ctx.fillStyle = '#333';
      ctx.fillRect(6, 10, 2, 4);
      
      // Gun slide
      ctx.fillStyle = '#444';
      ctx.fillRect(4, -5, 16, 4);
      
      ctx.restore();
      
      // Muzzle flash
      if (p.isShooting) {
        ctx.fillStyle = '#ffdd44';
        ctx.shadowColor = '#ff8800';
        ctx.shadowBlur = 20;
        ctx.beginPath();
        const flashX = gunX + (p.facing > 0 ? 22 : -24);
        ctx.arc(flashX, gunY + 1, 8, 0, 6.28);
        ctx.fill();
        ctx.fillStyle = '#ff8800';
        ctx.shadowBlur = 30;
        ctx.beginPath();
        ctx.arc(flashX + (p.facing > 0 ? 4 : -4), gunY + 1, 4, 0, 6.28);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      
      ctx.shadowBlur = 0;
      
      // Melee attack visual (fist)
      if (p.meleeActive) {
        ctx.fillStyle = '#f5dbb1';
        ctx.shadowColor = '#ffdd44';
        ctx.shadowBlur = 15;
        const fx = p.x + (p.facing > 0 ? 34 : -12);
        ctx.beginPath();
        ctx.arc(fx, p.y + 24, 8, 0, 6.28);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ffdd44';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const angle = (i / 6) * 6.28;
          const startX = fx + Math.cos(angle) * 10;
          const startY = p.y + 24 + Math.sin(angle) * 10;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(startX + Math.cos(angle) * 8, startY + Math.sin(angle) * 8);
          ctx.stroke();
        }
      }
      
      ctx.restore();
    }

    // Enemies (non-vegetable - raining down)
    game.enemies.forEach(e => {
      ctx.shadowColor = '#bb5544';
      ctx.shadowBlur = 6;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.roundRect(e.x, e.y, e.w, e.h, 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.font = `${e.w * 0.7}px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'white';
      ctx.fillText(e.emoji, e.x + e.w / 2, e.y + e.h / 2 - 2);
      if (e.health < e.maxHealth) {
        ctx.fillStyle = '#2f1e1e';
        ctx.fillRect(e.x, e.y - 8, e.w, 6);
        ctx.fillStyle = '#c9f0b0';
        ctx.fillRect(e.x, e.y - 8, e.w * (e.health / e.maxHealth), 6);
      }
      if (e.isBoss) {
        ctx.fillStyle = '#ffccaa';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText('👑', e.x - 10, e.y - 10);
        ctx.shadowColor = '#ff4444';
        ctx.shadowBlur = 20;
        ctx.strokeStyle = '#ff444466';
        ctx.lineWidth = 2;
        ctx.strokeRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8);
        ctx.shadowBlur = 0;
      }
      
      if (!e.isBoss) {
        ctx.fillStyle = '#ff666644';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⬇', e.x + e.w/2, e.y + e.h + 12);
      }
    });

    // Bullets: vegetable emoji that fly toward crosshair
    game.bullets.forEach(b => {
      ctx.font = '20px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#7bed9f';
      ctx.fillText(b.emoji || '🥦', b.x + 6, b.y + 6);
      ctx.shadowBlur = 0;
      
      // Trail effect
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#7bed9f';
      ctx.beginPath();
      ctx.arc(b.x - b.vx * 0.5, b.y - b.vy * 0.5, 4, 0, 6.28);
      ctx.fill();
      ctx.globalAlpha = 0.15;
      ctx.beginPath();
      ctx.arc(b.x - b.vx, b.y - b.vy, 3, 0, 6.28);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // ----- CROSSHAIR (mouse position) -----
    ctx.save();
    ctx.strokeStyle = '#ff4444';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ff000066';
    ctx.shadowBlur = 10;
    
    // Crosshair lines
    const crossSize = 12;
    const gap = 4;
    ctx.beginPath();
    // Top
    ctx.moveTo(mouseX, mouseY - crossSize);
    ctx.lineTo(mouseX, mouseY - gap);
    // Bottom
    ctx.moveTo(mouseX, mouseY + crossSize);
    ctx.lineTo(mouseX, mouseY + gap);
    // Left
    ctx.moveTo(mouseX - crossSize, mouseY);
    ctx.lineTo(mouseX - gap, mouseY);
    // Right
    ctx.moveTo(mouseX + crossSize, mouseY);
    ctx.lineTo(mouseX + gap, mouseY);
    ctx.stroke();
    
    // Center dot
    ctx.fillStyle = '#ff000088';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(mouseX, mouseY, 2, 0, 6.28);
    ctx.fill();
    
    // Outer ring
    ctx.strokeStyle = '#ff444466';
    ctx.lineWidth = 1.5;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(mouseX, mouseY, 16, 0, 6.28);
    ctx.stroke();
    
    ctx.restore();

    // Game over / Victory
    if (game.gameOver) {
      ctx.fillStyle = '#290000cc';
      ctx.fillRect(0, 0, 800, 500);
      ctx.fillStyle = '#ffbaba';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💀 GAME OVER', 400, 220);
      ctx.font = '24px sans-serif';
      ctx.fillText('press "fresh fight"', 400, 300);
    }
    if (game.victory) {
      ctx.fillStyle = '#1a3f2acc';
      ctx.fillRect(0, 0, 800, 500);
      ctx.fillStyle = '#f9f3b0';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏆 VICTORY!', 400, 200);
      ctx.font = '24px sans-serif';
      ctx.fillText('balanced nutrition wins!', 400, 280);
    }
  }

  // roundRect polyfill
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
      if (r > w / 2) r = w / 2;
      if (r > h / 2) r = h / 2;
      this.moveTo(x + r, y);
      this.lineTo(x + w - r, y);
      this.quadraticCurveTo(x + w, y, x + w, y + r);
      this.lineTo(x + w, y + h - r);
      this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.lineTo(x + r, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - r);
      this.lineTo(x, y + r);
      this.quadraticCurveTo(x, y, x + r, y);
      return this;
    };
  }

  // ----- GAME LOOP -----
  function gameLoop() {
    if (!isGameRunning) return;
    update();
    draw();
    gameLoopId = requestAnimationFrame(gameLoop);
  }

  // ----- MOUSE CONTROLS -----
  canvas.addEventListener('mousemove', function(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    mouseX = (e.clientX - rect.left) * scaleX;
    mouseY = (e.clientY - rect.top) * scaleY;
    // Clamp mouse position
    mouseX = Math.max(0, Math.min(800, mouseX));
    mouseY = Math.max(0, Math.min(500, mouseY));
  });

  canvas.addEventListener('click', function(e) {
    if (game.gameOver || game.victory) return;
    // Shoot on click
    shootBullet();
  });

  // ----- SETUP EVENT LISTENERS -----
  // Start button
  startBtn.addEventListener('click', startGame);
  startBtn.addEventListener('touchend', function(e) {
    e.preventDefault();
    startGame();
  });

  // Reset button
  resetBtn.addEventListener('click', resetGame);

  // Menu button
  menuBtn.addEventListener('click', goToMenu);

  // ----- KEYBOARD CONTROLS -----
  document.addEventListener('keydown', function(e) {
    const key = e.key.toLowerCase();
    if (key === 'a' || key === 'd' || key === 'w' || key === 'f' || key === 'g') {
      e.preventDefault();
      game.keys[key] = true;
    }
    if (e.key === ' ') {
      e.preventDefault();
      game.keys.space = true;
    }
  });

  document.addEventListener('keyup', function(e) {
    const key = e.key.toLowerCase();
    if (key === 'a' || key === 'd' || key === 'w' || key === 'f' || key === 'g') {
      game.keys[key] = false;
    }
    if (e.key === ' ') {
      e.preventDefault();
      game.keys.space = false;
    }
  });

  // Prevent space from scrolling
  window.addEventListener('keydown', function(e) {
    if (e.key === ' ' || e.key === 'Space') {
      e.preventDefault();
    }
  }, false);

  console.log('Game loaded! Move mouse to aim crosshair, click or press SPACE to shoot!');
})();