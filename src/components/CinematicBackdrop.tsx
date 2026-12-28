import React, { useEffect, useRef } from 'react';
import arenaBg from '../assets/images/cinematic_gaming_arena_bg_1798455789487.jpg';

interface CinematicBackdropProps {
  /** Reduce motion & canvas activity during active fullscreen game play for peak FPS */
  paused?: boolean;
}

export const CinematicBackdrop: React.FC<CinematicBackdropProps> = ({ paused = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const isMobile = window.innerWidth < 768;
    const count = isMobile ? 26 : 54;

    interface Mote {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      alpha: number;
      hue: string;
      phase: number;
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const palette = [
      'rgba(56, 189, 248,',  // Electric sky blue
      'rgba(168, 85, 247,',  // Royal neon violet
      'rgba(196, 181, 253,', // Soft lavender spark
      'rgba(125, 211, 252,', // Crisp ice cyan
    ];

    const motes: Mote[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.14 - Math.random() * 0.34,
      r: 0.9 + Math.random() * 2.1,
      alpha: 0.22 + Math.random() * 0.52,
      hue: palette[i % palette.length],
      phase: Math.random() * Math.PI * 2,
    }));

    const render = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const t = time * 0.0012;

      for (const m of motes) {
        m.x += m.vx + Math.sin(t + m.phase) * 0.08;
        m.y += m.vy;

        if (m.y < -10) {
          m.y = height + 10;
          m.x = Math.random() * width;
        }
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;

        const twinkle = 0.65 + 0.35 * Math.sin(t * 1.9 + m.phase);
        const opacity = m.alpha * twinkle;

        // Soft glowing core
        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3.4);
        grad.addColorStop(0, `${m.hue} ${opacity.toFixed(3)})`);
        grad.addColorStop(1, `${m.hue} 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else {
        rafId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [paused]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#04060d] transition-opacity duration-500 ${
        paused ? 'opacity-20' : 'opacity-100'
      }`}
    >
      {/* Realistic photorealistic gaming arena photography with slow cinematic camera drift */}
      <img
        src={arenaBg}
        alt=""
        className="arena-drift h-[112%] w-[112%] max-w-none object-cover object-center opacity-55"
      />

      {/* Sweeping volumetric blue & violet atmospheric light rays */}
      <div className="arena-beam-blue absolute -top-[28%] start-[-10%] h-[90vh] w-[55vw] rounded-full bg-sky-500/18 blur-[120px]" />
      <div className="arena-beam-purple absolute -bottom-[24%] end-[-12%] h-[85vh] w-[58vw] rounded-full bg-purple-600/20 blur-[135px]" />
      <div className="arena-beam-sweep absolute inset-y-0 start-0 w-[45vw] bg-gradient-to-r from-transparent via-sky-400/7 to-transparent" />

      {/* Subtle floating luminous dust particles */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Measured cinematic vignette ensuring crisp WCAG AA readability */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#04060d]/72 via-[#04060d]/55 to-[#04060d]/92" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_65%_at_50%_40%,transparent_0%,rgba(4,6,13,0.68)_100%)]" />
    </div>
  );
};
