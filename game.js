(function() {
  // ----- DOM refs -----
  const lobbyScreen = document.getElementById('lobbyScreen');
  const gameScreen = document.getElementById('gameScreen');
  const startBtn = document.getElementById('startGameBtn');
  const menuBtn = document.getElementById('menuButton');
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const healthSpan = document.getElementById('healthIndicator');
  const healthText = document.getElementById('healthText');
  const levelDisplay = document.getElementById('levelDisplay');

  // ----- Lobby / Menu functions -----
  function showLobby() {
    lobbyScreen.style.display = 'flex';
    gameScreen.style.display = 'none';
    gameRunning = false;
  }

  function showGame() {
    lobbyScreen.style.display = 'none';
    gameScreen.style.display = 'block';
    gameRunning = true;
    // Reset game when starting from lobby
    resetGame();
  }

  // ----- constants -----
  const GRAVITY = 0.5;
  const GROUND_Y = 430;
  const PLAYER_WIDTH = 38;
  const PLAYER_HEIGHT = 48;

  // ----- game state -----
  let player = {
    x: 120, y: GROUND_Y - PLAYER_HEIGHT,
    w: PLAYER_WIDTH, h: PLAYER_HEIGHT,
    vx: 0, vy: 0,
    onGround: false,
    facing: 1,
    hp: 100,
    maxHp: 100,
    attackCooldown: 0,
    specialCooldown: 0,
    invincible: 0,
    shootCooldown: 0
  };

  let enemies = [];
  let projectiles = [];
  let bullets = [];
  let floatingTexts = [];
  let particles = [];
  let gameOver = false;
  let frame = 0;
  let level = 1;
  let enemiesDefeated = 0;
  let enemiesPerLevel = 4;
  let bossActive = false;
  let bossDefeated = false;
  let levelTransition = false;
  let enemiesSpawned = 0;
  let maxEnemies = 0;
  let gameRunning = false;

  // ----- input -----
  const keys = { a: false, d: false, w: false, f: false, g: false, space: false };

  // ----- helpers -----
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function randomBetween(min, max) {
    return Math.random() * (max - min) + min;
  }

  // ----- particle system -----
  function createParticles(x, y, color, count = 20, speed = 5) {
    for (let i = 0; i < count; i++) {
      const angle = randomBetween(0, Math.PI * 2);
      const speed2 = randomBetween(1, speed);
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed2,
        vy: Math.sin(angle) * speed2 - 1,
        life: randomBetween(20, 50),
        maxLife: 50,
        size: randomBetween(3, 8),
        color: color,
        gravity: 0.1
      });
    }
  }

  // ----- spawn enemy -----
  function spawnEnemy() {
    const types = [
      { name: '🍔', label: 'Junk', speed: 1.4, hp: 20, damage: 12, w: 38, h: 40, color: '#8B4513' },
      { name: '🍟', label: 'Fast', speed: 1.9, hp: 15, damage: 9, w: 34, h: 42, color: '#DAA520' },
      { name: '🧁', label: 'Cupcake', speed: 1.0, hp: 25, damage: 15, w: 32, h: 38, color: '#FF69B4' },
      { name: '🌭', label: 'Hotdog', speed: 1.7, hp: 18, damage: 10, w: 40, h: 36, color: '#CD853F' },
      { name: '🍩', label: 'Donut', speed: 1.6, hp: 22, damage: 13, w: 36, h: 36, color: '#D2691E' },
      { name: '🥤', label: 'Soda', speed: 1.3, hp: 28, damage: 16, w: 34, h: 44, color: '#8B0000' },
    ];
    
    // Scale enemy stats with level
    const scaledTypes = types.map(t => ({
      ...t,
      hp: Math.floor(t.hp * (1 + (level - 1) * 0.3)),
      damage: Math.floor(t.damage * (1 + (level - 1) * 0.2)),
      speed: t.speed * (1 + (level - 1) * 0.05)
    }));

    let type = scaledTypes[Math.floor(Math.random() * scaledTypes.length)];
    if (enemies.length > 2 && Math.random() < 0.5) {
      const filtered = scaledTypes.filter(t => !enemies.some(e => e.label === t.label));
      if (filtered.length) type = filtered[Math.floor(Math.random() * filtered.length)];
    }
    
    const x = 700 + Math.random() * 100;
    const y = GROUND_Y - type.h;
    enemies.push({
      ...type,
      x, y,
      vx: -type.speed * (0.8 + Math.random() * 0.5),
      vy: 0,
      w: type.w, h: type.h,
      hp: type.hp,
      maxHp: type.hp,
      damage: type.damage,
      hitCooldown: 0,
      label: type.label,
      name: type.name,
      speed: type.speed,
      isBoss: false,
      color: type.color
    });
    enemiesSpawned++;
  }

  // ----- spawn boss -----
  function spawnBoss() {
    const bossHealth = 60 + (level - 1) * 20;
    const bossSpeed = 1.2 + (level - 1) * 0.1;
    enemies.push({
      name: '👹',
      label: 'Boss',
      speed: bossSpeed,
      hp: bossHealth,
      maxHp: bossHealth,
      damage: 20 + (level - 1) * 3,
      w: 60,
      h: 60,
      x: 700,
      y: GROUND_Y - 60,
      vx: -bossSpeed,
      vy: 0,
      hitCooldown: 0,
      isBoss: true,
      color: '#8B0000',
      attackTimer: 0
    });
    bossActive = true;
    bossDefeated = false;
    floatingTexts.push({
      x: 400, y: 150,
      text: '👹 BOSS FIGHT! 👹',
      life: 80,
      color: '#ff4444',
      size: 40
    });
  }

  // ----- start new level -----
  function startNewLevel() {
    levelTransition = false;
    enemies = [];
    projectiles = [];
    bullets = [];
    bossActive = false;
    bossDefeated = false;
    enemiesDefeated = 0;
    enemiesSpawned = 0;
    enemiesPerLevel = 4 + (level - 1) * 2;
    maxEnemies = enemiesPerLevel;
    
    // Heal player a bit at level start
    player.hp = Math.min(player.maxHp, player.hp + 20);
    updateHealthDisplay();
    
    levelDisplay.textContent = level;
    
    // Spawn initial enemies for the level
    const initialEnemies = Math.min(3 + Math.floor(level / 2), 5);
    for (let i = 0; i < initialEnemies; i++) {
      setTimeout(() => {
        if (!gameOver && !bossActive && enemiesSpawned < maxEnemies && gameRunning) {
          spawnEnemy();
        }
      }, i * 400);
    }
    
    floatingTexts.push({
      x: 400, y: 100,
      text: `⚔️ LEVEL ${level} ⚔️`,
      life: 60,
      color: '#88ff88',
      size: 36
    });
  }

  // ----- reset -----
  function resetGame() {
    player = {
      x: 120, y: GROUND_Y - PLAYER_HEIGHT,
      w: PLAYER_WIDTH, h: PLAYER_HEIGHT,
      vx: 0, vy: 0,
      onGround: false,
      facing: 1,
      hp: 100,
      maxHp: 100,
      attackCooldown: 0,
      specialCooldown: 0,
      invincible: 0,
      shootCooldown: 0
    };
    enemies = [];
    projectiles = [];
    bullets = [];
    floatingTexts = [];
    particles = [];
    gameOver = false;
    frame = 0;
    level = 1;
    enemiesDefeated = 0;
    bossActive = false;
    bossDefeated = false;
    levelTransition = false;
    enemiesSpawned = 0;
    maxEnemies = 0;
    gameRunning = true;
    levelDisplay.textContent = '1';
    updateHealthDisplay();
    startNewLevel();
  }

  // ----- UI update -----
  function updateHealthDisplay() {
    const percent = Math.max(0, (player.hp / player.maxHp) * 100);
    healthSpan.style.width = percent + '%';
    healthText.innerText = Math.round(percent) + '%';
    if (percent < 25) healthSpan.style.background = '#d94f4f';
    else if (percent < 50) healthSpan.style.background = '#e6b84c';
    else healthSpan.style.background = '#86d486';
  }

  // ----- damage -----
  function damagePlayer(amount) {
    if (player.invincible > 0 || gameOver || !gameRunning) return;
    player.hp = Math.max(0, player.hp - amount);
    player.invincible = 20;
    updateHealthDisplay();
    createParticles(player.x + player.w/2, player.y + player.h/2, '#ff0000', 15);
    floatingTexts.push({
      x: player.x + player.w/2,
      y: player.y - 10,
      text: '-' + amount + ' ❤️',
      life: 40,
      color: '#ff4d4d',
      size: 20
    });
    if (player.hp <= 0) {
      player.hp = 0;
      gameOver = true;
      floatingTexts.push({
        x: 300, y: 180,
        text: '💀 GAME OVER 💀',
        life: 999,
        color: '#ff2222',
        size: 48
      });
    }
  }

  function damageEnemy(enemy, amount, knockX = 0) {
    enemy.hp -= amount;
    enemy.hitCooldown = 12;
    if (knockX) enemy.x += knockX * 6;
    createParticles(enemy.x + enemy.w/2, enemy.y + enemy.h/2, enemy.color || '#ffcc44', 10);
    floatingTexts.push({
      x: enemy.x + enemy.w/2,
      y: enemy.y - 8,
      text: '-' + amount + ' 💥',
      life: 30,
      color: '#ffcc44',
      size: 18
    });
    if (enemy.hp <= 0) {
      const index = enemies.indexOf(enemy);
      if (index !== -1) {
        createParticles(enemy.x + enemy.w/2, enemy.y + enemy.h/2, '#ff8800', 30);
        enemiesDefeated++;
        
        if (enemy.isBoss) {
          bossDefeated = true;
          bossActive = false;
          floatingTexts.push({
            x: 400, y: 150,
            text: '👑 BOSS DEFEATED! 👑',
            life: 80,
            color: '#ffdd00',
            size: 40
          });
          // Advance to next level after boss
          level++;
          levelTransition = true;
          setTimeout(() => {
            if (!gameOver && gameRunning) startNewLevel();
          }, 2000);
        } else {
          floatingTexts.push({
            x: enemy.x + enemy.w/2,
            y: enemy.y - 20,
            text: '✨ +10 health!',
            life: 40,
            color: '#88ff88',
            size: 20
          });
          player.hp = Math.min(player.maxHp, player.hp + 10);
          updateHealthDisplay();
        }
        enemies.splice(index, 1);
        
        // Check if we should spawn boss
        if (!bossActive && !bossDefeated && enemiesDefeated >= enemiesPerLevel) {
          spawnBoss();
        }
      }
    }
  }

  // ----- attacks -----
  function performAttack() {
    if (gameOver || player.attackCooldown > 0 || !gameRunning) return;
    player.attackCooldown = 16;
    const range = 80;
    const cx = player.x + player.w/2;
    const cy = player.y + player.h/2;
    const dir = player.facing;
    floatingTexts.push({
      x: cx + dir * 40,
      y: cy - 10,
      text: '⚔️ SLASH',
      life: 18,
      color: '#b3ffb3',
      size: 22
    });
    createParticles(cx + dir * 40, cy, '#88ff88', 10, 3);
    for (let i = enemies.length-1; i >= 0; i--) {
      const e = enemies[i];
      const dx = (e.x + e.w/2) - cx;
      const dy = (e.y + e.h/2) - cy;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist < range && Math.abs(dx) < range * 0.9) {
        damageEnemy(e, 18 + Math.floor(level * 0.5), dir);
      }
    }
  }

  function performSpecial() {
    if (gameOver || player.specialCooldown > 0 || !gameRunning) return;
    player.specialCooldown = 60;
    const cx = player.x + player.w/2;
    const cy = player.y + player.h/3;
    for (let i = 0; i < 5; i++) {
      const angleOffset = (i - 2) * 0.2;
      const angle = player.facing > 0 ? -0.25 + angleOffset : Math.PI + 0.25 - angleOffset;
      const speed = 6.5;
      projectiles.push({
        x: cx, y: cy - 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.5,
        radius: 10,
        life: 60,
        damage: 14 + Math.floor(level * 0.5),
        color: '#f0ff80',
        glow: '#ffffb0',
        isSpecial: true
      });
    }
    createParticles(cx, cy, '#ffff00', 30, 8);
    floatingTexts.push({
      x: cx - 30,
      y: player.y - 20,
      text: '🌟 NUTRITION BLAST!',
      life: 40,
      color: '#f5ffb0',
      size: 26
    });
  }

  function shootBullet() {
    if (gameOver || player.shootCooldown > 0 || !gameRunning) return;
    player.shootCooldown = 10;
    const cx = player.x + player.w/2;
    const cy = player.y + player.h/3;
    const dir = player.facing;
    bullets.push({
      x: cx + dir * 20,
      y: cy,
      vx: dir * 10,
      vy: 0,
      radius: 5,
      damage: 10 + Math.floor(level * 0.3),
      life: 80,
      color: '#ff6633'
    });
    createParticles(cx + dir * 20, cy, '#ff6633', 5, 2);
  }

  // ----- update -----
  function update() {
    if (!gameRunning) return;
    
    if (gameOver) {
      updateParticlesAndTexts();
      return;
    }
    
    if (levelTransition) {
      updateParticlesAndTexts();
      return;
    }
    
    frame++;

    // cooldowns
    if (player.attackCooldown > 0) player.attackCooldown--;
    if (player.specialCooldown > 0) player.specialCooldown--;
    if (player.invincible > 0) player.invincible--;
    if (player.shootCooldown > 0) player.shootCooldown--;

    // movement
    let moveX = 0;
    if (keys.a) moveX = -1;
    if (keys.d) moveX = 1;
    if (moveX !== 0) player.facing = moveX;
    player.vx = moveX * 4.2;
    if (!keys.a && !keys.d) player.vx *= 0.85;

    if (keys.w && player.onGround) {
      player.vy = -9.5;
      player.onGround = false;
    }

    player.vy += GRAVITY;
    if (player.vy > 10) player.vy = 10;
    player.x += player.vx;
    player.x = clamp(player.x, 10, canvas.width - player.w - 10);
    player.y += player.vy;
    if (player.y + player.h >= GROUND_Y) {
      player.y = GROUND_Y - player.h;
      player.vy = 0;
      player.onGround = true;
    } else {
      player.onGround = false;
    }

    // Shooting with space
    if (keys.space) shootBullet();

    // Attacks
    if (keys.f) performAttack();
    if (keys.g) performSpecial();

    // Update bullets (player gun)
    for (let i = bullets.length-1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx;
      b.y += b.vy;
      b.life--;
      if (b.life <= 0 || b.x < -20 || b.x > 820 || b.y < -20 || b.y > 500) {
        bullets.splice(i, 1);
        continue;
      }
      let hit = false;
      for (let j = enemies.length-1; j >= 0; j--) {
        const e = enemies[j];
        const dx = b.x - (e.x + e.w/2);
        const dy = b.y - (e.y + e.h/2);
        if (Math.abs(dx) < e.w/2 + b.radius && Math.abs(dy) < e.h/2 + b.radius) {
          damageEnemy(e, b.damage, b.vx > 0 ? 1 : -1);
          createParticles(b.x, b.y, '#ff8800', 10);
          hit = true;
          break;
        }
      }
      if (hit) bullets.splice(i, 1);
    }

    // Update projectiles (special attack)
    for (let i = projectiles.length-1; i >= 0; i--) {
      const p = projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
      if (p.life <= 0 || p.x < -20 || p.x > 820 || p.y < -20) {
        projectiles.splice(i, 1);
        continue;
      }
      let hit = false;
      for (let j = enemies.length-1; j >= 0; j--) {
        const e = enemies[j];
        const dx = p.x - (e.x + e.w/2);
        const dy = p.y - (e.y + e.h/2);
        if (Math.abs(dx) < e.w/2 + p.radius && Math.abs(dy) < e.h/2 + p.radius) {
          damageEnemy(e, p.damage, (p.vx > 0 ? 1 : -1));
          createParticles(p.x, p.y, '#ffff00', 15);
          hit = true;
          break;
        }
      }
      if (hit) projectiles.splice(i, 1);
    }

    // Update enemies
    for (let i = enemies.length-1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hitCooldown > 0) e.hitCooldown--;
      
      // Boss AI
      if (e.isBoss) {
        e.attackTimer++;
        // Boss shoots projectiles
        if (e.attackTimer % 60 === 0 && e.x > 100 && e.x < 700) {
          const angle = Math.atan2(
            (player.y + player.h/2) - (e.y + e.h/2),
            (player.x + player.w/2) - (e.x + e.w/2)
          );
          for (let j = 0; j < 3; j++) {
            const spread = (j - 1) * 0.3;
            const speed = 4 + Math.random() * 2;
            projectiles.push({
              x: e.x + e.w/2,
              y: e.y + e.h/2,
              vx: Math.cos(angle + spread) * speed,
              vy: Math.sin(angle + spread) * speed,
              radius: 8,
              life: 90,
              damage: 10 + Math.floor(level * 1.5),
              color: '#ff3333',
              glow: '#ff0000',
              isEnemy: true
            });
          }
        }
        // Boss moves up and down
        e.y += Math.sin(e.attackTimer * 0.02) * 0.5;
        e.y = clamp(e.y, 50, GROUND_Y - e.h);
      }
      
      const dx = player.x - e.x;
      const dy = (player.y + player.h/2) - (e.y + e.h/2);
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist > 30) {
        const step = e.speed * 0.8;
        e.x += Math.sign(dx) * step;
      }
      e.x = clamp(e.x, 10, canvas.width - e.w - 10);
      
      if (e.hitCooldown <= 0 && player.invincible <= 0) {
        const overlapX = (player.x + player.w > e.x && player.x < e.x + e.w);
        const overlapY = (player.y + player.h > e.y && player.y < e.y + e.h);
        if (overlapX && overlapY) {
          damagePlayer(e.damage);
          e.hitCooldown = 30;
          const push = (player.x < e.x) ? -1 : 1;
          player.x += push * 16;
        }
      }
    }

    // Spawn more enemies if needed (but not during boss)
    if (!bossActive && !gameOver && enemiesSpawned < maxEnemies && enemies.length < 5) {
      if (frame % 120 === 0) {
        spawnEnemy();
      }
    }

    updateParticlesAndTexts();
    updateHealthDisplay();
  }

  function updateParticlesAndTexts() {
    // Update particles
    for (let i = particles.length-1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity || 0;
      p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = floatingTexts.length-1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life--;
      ft.y -= 0.5;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  // ----- draw -----
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // ground
    ctx.fillStyle = '#5e8c5e';
    ctx.fillRect(0, GROUND_Y, canvas.width, 10);
    ctx.fillStyle = '#4f7a4f';
    ctx.fillRect(0, GROUND_Y+6, canvas.width, 20);
    for (let i=0; i<20; i++) {
      ctx.fillStyle = (i%2===0) ? '#6f9f6f' : '#588058';
      ctx.fillRect(i*45, GROUND_Y-2, 22, 6);
    }

    // particles
    for (const p of particles) {
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // enemies
    for (const e of enemies) {
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#2f1f1f';
      ctx.beginPath();
      ctx.ellipse(e.x + e.w/2, GROUND_Y+4, e.w/2.5, 6, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.shadowBlur = 18;
      ctx.fillStyle = e.color || '#3f2a2a';
      ctx.shadowColor = '#1a0f0f';
      ctx.beginPath();
      ctx.roundRect(e.x, e.y, e.w, e.h, e.isBoss ? 20 : 10);
      ctx.fill();
      
      if (e.isBoss) {
        ctx.shadowColor = '#ff0000';
        ctx.shadowBlur = 30;
        ctx.strokeStyle = '#ff4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(e.x-4, e.y-4, e.w+8, e.h+8, 22);
        ctx.stroke();
        ctx.shadowBlur = 18;
      }
      
      ctx.font = e.isBoss ? '44px sans-serif' : '28px "Segoe UI", sans-serif';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#fff';
      ctx.fillText(e.name, e.x + (e.isBoss ? 8 : 4), e.y + (e.isBoss ? 48 : 32));
      
      const hpPercent = e.hp / e.maxHp;
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#3d1f1f';
      ctx.fillRect(e.x, e.y-12, e.w, 6);
      ctx.fillStyle = e.isBoss ? '#ff4444' : (hpPercent > 0.5 ? '#6fcf6f' : '#e67e22');
      ctx.fillRect(e.x, e.y-12, e.w * hpPercent, 6);
      
      if (e.isBoss) {
        ctx.fillStyle = '#ff6666';
        ctx.font = 'bold 12px monospace';
        ctx.shadowBlur = 8;
        ctx.fillText('👹 BOSS', e.x + e.w/2 - 25, e.y - 18);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(Math.ceil(e.hp) + '/' + e.maxHp, e.x + e.w/2 - 20, e.y - 30);
      }
      ctx.shadowBlur = 0;
    }

    // bullets (player gun)
    for (const b of bullets) {
      ctx.shadowColor = '#ff6633';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#ff6633';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffaa66';
      ctx.beginPath();
      ctx.arc(b.x-2, b.y-2, b.radius*0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // projectiles (special and enemy)
    for (const p of projectiles) {
      ctx.shadowColor = p.glow || '#ffff80';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2);
      ctx.fillStyle = p.color || '#f5ff80';
      ctx.fill();
      if (p.isEnemy) {
        ctx.fillStyle = '#ff0000';
        ctx.beginPath();
        ctx.arc(p.x-3, p.y-3, p.radius*0.3, 0, Math.PI*2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffffff70';
        ctx.beginPath();
        ctx.arc(p.x-3, p.y-4, p.radius*0.3, 0, Math.PI*2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    // player
    const p = player;
    ctx.shadowColor = '#1f3f1f';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#4d7a4d';
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 12);
    ctx.fill();
    ctx.fillStyle = '#2d5a2d';
    ctx.beginPath();
    ctx.roundRect(p.x+4, p.y+6, 6, 8, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(p.x+p.w-10, p.y+6, 6, 8, 4);
    ctx.fill();
    ctx.font = '30px sans-serif';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#fff';
    ctx.fillText('🥦', p.x+4, p.y+34);

    // Gun indicator
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ff6633';
    const gunX = p.facing > 0 ? p.x + p.w : p.x - 8;
    ctx.fillRect(gunX, p.y + 12, 12, 4);
    ctx.fillStyle = '#ffaa66';
    ctx.fillRect(gunX + (p.facing > 0 ? 8 : -4), p.y + 10, 4, 8);
    ctx.shadowBlur = 0;

    if (player.invincible > 0 && Math.floor(Date.now()/100) % 2 === 0) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#c8ffc8';
      ctx.beginPath();
      ctx.roundRect(p.x-4, p.y-4, p.w+8, p.h+8, 14);
      ctx.fill();
      ctx.globalAlpha = 1.0;
    }

    // floating texts
    ctx.shadowBlur = 14;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of floatingTexts) {
      ctx.font = `bold ${ft.size || 20}px "Segoe UI", system-ui`;
      ctx.shadowColor = '#0a1a0a';
      ctx.fillStyle = ft.color || '#ffffff';
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    // UI info
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#e6f7e6';
    ctx.fillText('🎯 Enemies: ' + enemies.length + ' | Defeated: ' + enemiesDefeated + '/' + enemiesPerLevel, 10, 10);
    
    if (player.specialCooldown > 0) {
      ctx.fillStyle = '#ffdd99';
      ctx.fillText('⏳ Special: ' + Math.ceil(player.specialCooldown/10)*10 + 'f', 10, 28);
    } else {
      ctx.fillStyle = '#b3ffb3';
      ctx.fillText('✨ G ready', 10, 28);
    }

    if (bossActive) {
      ctx.fillStyle = '#ff4444';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('👹 BOSS ACTIVE!', canvas.width - 150, 10);
    }

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  // ----- roundRect polyfill for canvas -----
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
    if (r > w/2) r = w/2;
    if (r > h/2) r = h/2;
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r);
    this.lineTo(x + w, y + h - r);
    this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    this.lineTo(x + r, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r);
    this.lineTo(x, y + r);
    this.quadraticCurveTo(x, y, x + r, y);
    this.closePath();
    return this;
  };

  // ----- loop -----
  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  // ----- event listeners -----
  document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'a' || key === 'd' || key === 'w' || key === 'f' || key === 'g' || key === ' ') {
      e.preventDefault();
      if (key === ' ') {
        keys.space = true;
      } else {
        keys[key] = true;
      }
    }
  });

  document.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'a' || key === 'd' || key === 'w' || key === 'f' || key === 'g' || key === ' ') {
      e.preventDefault();
      if (key === ' ') {
        keys.space = false;
      } else {
        keys[key] = false;
      }
    }
  });

  // ----- Lobby & Menu Buttons -----
  startBtn.addEventListener('click', showGame);
  menuBtn.addEventListener('click', showLobby);

  // Reset button
  document.getElementById('resetButton').addEventListener('click', function() {
    if (gameRunning) resetGame();
  });

  // ----- start with lobby -----
  showLobby();
  loop();
})();