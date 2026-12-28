import React, { useEffect, useRef } from 'react';
import arenaBg from '../assets/images/cinematic_gaming_arena_bg_1798455789487.jpg';

interface CinematicBackdropProps {
  /** Reduce motion & canvas activity during active fullscreen game play for peak FPS */
  paused?: boolean;
}

const SPRITE_SIZE = 40;

function createGlowSprite(rgb: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    const half = SPRITE_SIZE / 2;
    const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${rgb}, 1)`);
    grad.addColorStop(0.35, `rgba(${rgb}, 0.45)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  return sprite;
}

export const CinematicBackdrop: React.FC<CinematicBackdropProps> = React.memo(({ paused = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let resizeTimer = 0;

    const isMobile = window.innerWidth < 768;
    const count = isMobile ? 16 : 30;

    // Pre-render glow sprites once instead of allocating radial gradients every frame
    const sprites = [
      createGlowSprite('56, 189, 248'),   // Sky blue
      createGlowSprite('168, 85, 247'),   // Violet
      createGlowSprite('196, 181, 253'),  // Soft lavender
      createGlowSprite('125, 211, 252'),  // Ice cyan
    ];

    interface Mote {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      spriteIdx: number;
      phase: number;
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 150);
    };

    resize();

    const motes: Mote[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.2,
      vy: -0.12 - Math.random() * 0.28,
      size: 6 + Math.random() * 14,
      alpha: 0.22 + Math.random() * 0.45,
      spriteIdx: i % sprites.length,
      phase: Math.random() * Math.PI * 2,
    }));

    let lastTime = 0;
    const render = (time: number) => {
      // Smooth ~30fps cap for ambient background dust to preserve GPU for games & scrolling
      if (time - lastTime >= 32) {
        const dt = Math.min((time - lastTime) / 16.667, 3);
        lastTime = time;
        ctx.clearRect(0, 0, width, height);
        const t = time * 0.001;

        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          m.x += (m.vx + Math.sin(t + m.phase) * 0.06) * dt;
          m.y += m.vy * dt;

          if (m.y < -20) {
            m.y = height + 20;
            m.x = Math.random() * width;
          }
          if (m.x < -20) m.x = width + 20;
          if (m.x > width + 20) m.x = -20;

          const twinkle = 0.62 + 0.38 * Math.sin(t * 1.7 + m.phase);
          ctx.globalAlpha = m.alpha * twinkle;
          ctx.drawImage(sprites[m.spriteIdx], m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
        }
        ctx.globalAlpha = 1;
      }

      rafId = window.requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [paused]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#04060d] transition-opacity duration-500 ${
        paused ? 'opacity-15' : 'opacity-100'
      }`}
    >
      <img
        src={arenaBg}
        alt=""
        decoding="async"
        className="arena-drift h-[112%] w-[112%] max-w-none object-cover object-center opacity-50"
      />

      {/* Lightweight volumetric atmospheric glow */}
      <div className="arena-beam-blue absolute -top-[28%] start-[-10%] h-[82vh] w-[52vw] rounded-full bg-sky-500/16 blur-[96px]" />
      <div className="arena-beam-purple absolute -bottom-[24%] end-[-12%] h-[78vh] w-[54vw] rounded-full bg-purple-600/18 blur-[108px]" />
      <div className="arena-beam-sweep absolute inset-y-0 start-0 w-[42vw] bg-gradient-to-r from-transparent via-sky-400/6 to-transparent" />

      {!paused && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}

      {/* Contrast vignette ensuring crisp readability across all screens */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#04060d]/74 via-[#04060d]/56 to-[#04060d]/94" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_65%_at_50%_40%,transparent_0%,rgba(4,6,13,0.72)_100%)]" />
    </div>
  );
});

CinematicBackdrop.displayName = 'CinematicBackdrop';
