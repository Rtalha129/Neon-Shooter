import React, { useEffect, useRef, useState, useCallback } from 'react';

// --- GAME CONFIGURATION ---
const PLAYER_SPEED = 5;
const BULLET_SPEED = 12;
const ENEMY_SPAWN_RATE = 1000; // ms
const FRICTION = 0.92;
const ACCELERATION = 0.8;

// --- UTILS ---
const checkCollision = (c1, c2) => {
  const dx = c1.x - c2.x;
  const dy = c1.y - c2.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  return distance < c1.radius + c2.radius;
};

// --- COMPONENT ---
export default function App() {
  const canvasRef = useRef(null);
  const [gameState, setGameState] = useState('MENU'); // MENU, PLAYING, GAMEOVER
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);

  // Game Ref State (Mutable data for the game loop to avoid re-renders)
  const gameRef = useRef({
    player: { x: 0, y: 0, vx: 0, vy: 0, radius: 15, angle: 0, dead: false },
    keys: { w: false, a: false, s: false, d: false, space: false },
    mouse: { x: 0, y: 0 },
    bullets: [],
    enemies: [],
    particles: [],
    stars: [],
    lastTime: 0,
    enemySpawnTimer: 0,
    score: 0,
    shake: 0,
  });

  // --- INITIALIZATION ---
  const initGame = useCallback(() => {
    const width = window.innerWidth;
    const height = window.innerHeight;

    // Reset Game State
    gameRef.current.player = {
      x: width / 2,
      y: height / 2,
      vx: 0,
      vy: 0,
      radius: 12,
      angle: 0,
      dead: false
    };
    gameRef.current.bullets = [];
    gameRef.current.enemies = [];
    gameRef.current.particles = [];
    gameRef.current.score = 0;
    gameRef.current.shake = 0;
    setScore(0);
    setGameState('PLAYING');

    // Generate Background Stars
    gameRef.current.stars = [];
    for (let i = 0; i < 100; i++) {
      gameRef.current.stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2,
        alpha: Math.random(),
      });
    }
  }, []);

  // --- INPUT HANDLERS ---
  useEffect(() => {
    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (gameRef.current.keys[key] !== undefined) gameRef.current.keys[key] = true;
      if (e.code === 'Space') gameRef.current.keys.space = true;
    };
    const handleKeyUp = (e) => {
      const key = e.key.toLowerCase();
      if (gameRef.current.keys[key] !== undefined) gameRef.current.keys[key] = false;
      if (e.code === 'Space') gameRef.current.keys.space = false;
    };
    const handleMouseMove = (e) => {
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      gameRef.current.mouse.x = e.clientX - rect.left;
      gameRef.current.mouse.y = e.clientY - rect.top;
    };
    const handleMouseDown = () => {
      if (gameState === 'PLAYING') fireBullet();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, [gameState]);


  // --- GAME LOGIC HELPER FUNCTIONS ---

  const fireBullet = () => {
    const { player, mouse } = gameRef.current;
    if (player.dead) return;

    const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    const vx = Math.cos(angle) * BULLET_SPEED;
    const vy = Math.sin(angle) * BULLET_SPEED;

    gameRef.current.bullets.push({
      x: player.x,
      y: player.y,
      vx,
      vy,
      radius: 4,
      life: 100 // Frames to live
    });

    // Screen shake recoil
    gameRef.current.shake = 2;
  };

  const createExplosion = (x, y, color, count = 15) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 1;
      gameRef.current.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0,
        decay: Math.random() * 0.03 + 0.01,
        color: color,
        size: Math.random() * 3 + 1
      });
    }
  };

  const spawnEnemy = (width, height) => {
    // Spawn at edges
    let x, y;
    if (Math.random() < 0.5) {
      x = Math.random() < 0.5 ? -30 : width + 30;
      y = Math.random() * height;
    } else {
      x = Math.random() * width;
      y = Math.random() < 0.5 ? -30 : height + 30;
    }

    const type = Math.random() > 0.8 ? 'TANK' : 'FAST';
    const radius = type === 'TANK' ? 25 : 15;
    const speed = type === 'TANK' ? 1.5 : 3;
    const hp = type === 'TANK' ? 3 : 1;
    const color = type === 'TANK' ? '#ff0055' : '#00ffff';

    gameRef.current.enemies.push({
      x,
      y,
      radius,
      speed,
      hp,
      type,
      color,
      angle: 0
    });
  };

  // --- MAIN GAME LOOP ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const loop = (timestamp) => {
      if (!gameRef.current.lastTime) gameRef.current.lastTime = timestamp;
      const deltaTime = timestamp - gameRef.current.lastTime;
      gameRef.current.lastTime = timestamp;

      const width = canvas.width;
      const height = canvas.height;
      const { player, keys, mouse, bullets, enemies, particles, stars } = gameRef.current;

      // 1. UPDATE STATE (Only if Playing)
      if (gameState === 'PLAYING') {
        // Player Movement
        if (keys.w) player.vy -= ACCELERATION;
        if (keys.s) player.vy += ACCELERATION;
        if (keys.a) player.vx -= ACCELERATION;
        if (keys.d) player.vx += ACCELERATION;

        // Friction
        player.vx *= FRICTION;
        player.vy *= FRICTION;
        player.x += player.vx;
        player.y += player.vy;

        // Boundaries
        if (player.x < 0) player.x = 0;
        if (player.x > width) player.x = width;
        if (player.y < 0) player.y = 0;
        if (player.y > height) player.y = height;

        // Player Rotation
        player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

        // Bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx;
          b.y += b.vy;
          b.life--;
          if (b.life <= 0 || b.x < 0 || b.x > width || b.y < 0 || b.y > height) {
            bullets.splice(i, 1);
          }
        }

        // Enemies
        gameRef.current.enemySpawnTimer += deltaTime;
        if (gameRef.current.enemySpawnTimer > ENEMY_SPAWN_RATE) {
          spawnEnemy(width, height);
          gameRef.current.enemySpawnTimer = 0;
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          // Move towards player
          const angle = Math.atan2(player.y - e.y, player.x - e.x);
          e.x += Math.cos(angle) * e.speed;
          e.y += Math.sin(angle) * e.speed;
          e.angle += 0.05;

          // Collision with Player
          if (checkCollision(player, e) && !player.dead) {
            player.dead = true;
            createExplosion(player.x, player.y, '#ffffff', 50);
            gameRef.current.shake = 20;
            setGameState('GAMEOVER');
            setHighScore(prev => Math.max(prev, gameRef.current.score));
          }

          // Collision with Bullets
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (checkCollision(b, e)) {
              bullets.splice(j, 1);
              e.hp--;
              createExplosion(e.x, e.y, e.color, 5); // Small hit effect
              if (e.hp <= 0) {
                createExplosion(e.x, e.y, e.color, 20); // Big explosion
                enemies.splice(i, 1);
                gameRef.current.score += (e.type === 'TANK' ? 50 : 10);
                gameRef.current.shake = 5;
                setScore(gameRef.current.score); // Sync score to UI
              }
              break;
            }
          }
        }

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.life -= p.decay;
          p.vx *= 0.95;
          p.vy *= 0.95;
          if (p.life <= 0) particles.splice(i, 1);
        }

        // Shake Decay
        if (gameRef.current.shake > 0) gameRef.current.shake *= 0.9;
        if (gameRef.current.shake < 0.5) gameRef.current.shake = 0;
      }

      // 2. RENDER

      // Clear Screen with trailing effect
      ctx.fillStyle = 'rgba(10, 10, 16, 0.4)'; // Dark blue-ish black, 0.4 alpha for trails
      ctx.fillRect(0, 0, width, height);

      // Apply Shake
      ctx.save();
      if (gameRef.current.shake > 0) {
        const dx = (Math.random() - 0.5) * gameRef.current.shake;
        const dy = (Math.random() - 0.5) * gameRef.current.shake;
        ctx.translate(dx, dy);
      }

      // Draw Stars
      ctx.fillStyle = '#ffffff';
      stars.forEach(star => {
        ctx.globalAlpha = star.alpha;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1.0;

      // Draw Grid (Optional retro effect)
      ctx.strokeStyle = 'rgba(0, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < width; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
      for (let y = 0; y < height; y += 50) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
      ctx.stroke();


      // Draw Particles
      particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      });

      // Draw Bullets (Glowing)
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#ffff00';
      ctx.fillStyle = '#ffff00';
      bullets.forEach(b => {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.shadowBlur = 0;

      // Draw Enemies
      enemies.forEach(e => {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);

        ctx.shadowBlur = 15;
        ctx.shadowColor = e.color;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2;

        ctx.beginPath();
        // Hexagon shape for enemies
        const sides = e.type === 'TANK' ? 6 : 3;
        for (let i = 0; i < sides; i++) {
          const angle = (i * 2 * Math.PI) / sides;
          const x = Math.cos(angle) * e.radius;
          const y = Math.sin(angle) * e.radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // Inner Glow
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 0.2;
        ctx.fill();
        ctx.globalAlpha = 1.0;

        ctx.restore();
      });

      // Draw Player
      if (!player.dead && gameState === 'PLAYING') {
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.angle);

        ctx.shadowBlur = 20;
        ctx.shadowColor = '#00ffcc';
        ctx.strokeStyle = '#00ffcc';
        ctx.lineWidth = 2;

        // Ship Shape
        ctx.beginPath();
        ctx.moveTo(20, 0); // Nose
        ctx.lineTo(-15, 15); // Back Right
        ctx.lineTo(-5, 0); // Engine
        ctx.lineTo(-15, -15); // Back Left
        ctx.closePath();
        ctx.stroke();

        // Engine Thruster (Flickering)
        if (Math.random() > 0.3) {
          ctx.beginPath();
          ctx.fillStyle = '#00aaff';
          ctx.moveTo(-5, 0);
          ctx.lineTo(-25 - Math.random() * 10, 0);
          ctx.lineTo(-5, 4);
          ctx.lineTo(-5, -4);
          ctx.fill();
        }

        ctx.restore();
      }

      ctx.restore(); // Restore shake transform
      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(animationFrameId);
  }, [gameState, spawnEnemy]);


  // --- RESIZE HANDLER ---
  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);


  // --- UI RENDER ---
  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none font-mono">
      {/* Game Canvas */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
      />

      {/* UI Overlay */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none flex flex-col justify-between p-6">
        <div className="flex justify-between items-start text-white mix-blend-difference">
          <div>
            <h1 className="text-xl font-bold text-cyan-400">NEON CORE</h1>
            <p className="text-sm opacity-70">WASD to Move - Mouse to Aim/Shoot</p>
          </div>
          <div className="text-right">
            <h2 className="text-4xl font-bold">{score}</h2>
            <p className="text-xs text-gray-400">HIGH SCORE: {highScore}</p>
          </div>
        </div>
      </div>

      {/* Main Menu Overlay */}
      {gameState === 'MENU' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm pointer-events-auto">
          <div className="text-center">
            <h1 className="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500 mb-6 drop-shadow-[0_0_10px_rgba(0,255,255,0.5)]">
              NEON CORE
            </h1>
            <button
              onClick={initGame}
              className="px-8 py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-bold rounded text-xl transition-all shadow-[0_0_20px_rgba(6,182,212,0.5)] hover:shadow-[0_0_40px_rgba(6,182,212,0.8)]"
            >
              START MISSION
            </button>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {gameState === 'GAMEOVER' && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-900/20 backdrop-blur-sm pointer-events-auto">
          <div className="text-center animate-bounce-short">
            <h2 className="text-5xl font-bold text-red-500 mb-2 drop-shadow-[0_0_15px_rgba(239,68,68,0.8)]">CRITICAL FAILURE</h2>
            <p className="text-white text-xl mb-6">FINAL SCORE: {score}</p>
            <button
              onClick={initGame}
              className="px-8 py-3 bg-white hover:bg-gray-200 text-black font-bold rounded text-lg transition-colors"
            >
              REBOOT SYSTEM
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
