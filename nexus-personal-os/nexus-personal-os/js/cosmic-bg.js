/**
 * Nexus Personal OS — Cyber-Cosmic Starfield & Gravitational Lensing Engine
 * Renders twinkling drifting stars, subtle linear constellations, and gentle
 * gravitational deflection near the background black hole.
 */
(function (global) {
  'use strict';

  const Nexus = (global.Nexus = global.Nexus || {});

  function initCosmicBackground() {
    const canvas = document.getElementById('cosmic-starfield');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars = [];
    let constellations = [];
    let pointerX = 0;
    let pointerY = 0;
    let targetPointerX = 0;
    let targetPointerY = 0;
    let rafId = null;
    let time = 0;

    function getBlackHoleCenter() {
      // Positioned upper-right / center-right matching the CSS black hole layer
      const mobile = width < 768;
      return {
        x: width * (mobile ? 0.72 : 0.74),
        y: height * (mobile ? 0.24 : 0.34),
        lensRadius: Math.min(width, height) * (mobile ? 0.28 : 0.26)
      };
    }

    function createScene() {
      const area = width * height;
      const starCount = Math.max(90, Math.min(240, Math.floor(area / 7500)));

      stars = Array.from({ length: starCount }, () => {
        const tintRoll = Math.random();
        let color = '241, 245, 249'; // cool white
        if (tintRoll > 0.78) color = '255, 196, 120'; // warm amber
        else if (tintRoll > 0.58) color = '196, 181, 253'; // soft violet
        else if (tintRoll > 0.44) color = '125, 211, 252'; // cyan star

        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: Math.random() * 1.45 + 0.35,
          vx: (Math.random() - 0.5) * 0.08 - 0.03,
          vy: (Math.random() - 0.5) * 0.05 + 0.015,
          phase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.015 + Math.random() * 0.03,
          baseAlpha: 0.32 + Math.random() * 0.62,
          depth: 0.4 + Math.random() * 0.9,
          color
        };
      });

      // Subtle linear constellations (3 clusters)
      constellations = [
        {
          anchorX: 0.16,
          anchorY: 0.22,
          points: [
            [0, 0], [0.05, 0.03], [0.09, -0.02], [0.14, 0.04], [0.11, 0.09]
          ]
        },
        {
          anchorX: 0.28,
          anchorY: 0.74,
          points: [
            [0, 0], [0.04, -0.04], [0.09, -0.01], [0.07, 0.05], [0.13, 0.07]
          ]
        },
        {
          anchorX: 0.84,
          anchorY: 0.78,
          points: [
            [0, 0], [-0.05, 0.03], [-0.09, -0.03], [-0.14, 0.02]
          ]
        }
      ];
    }

    function resize() {
      dpr = Math.min(global.devicePixelRatio || 1, 1.5);
      width = global.innerWidth;
      height = global.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createScene();
    }

    function drawConstellations(px, py) {
      ctx.save();
      constellations.forEach((c) => {
        const pts = c.points.map(([ox, oy]) => ({
          x: (c.anchorX + ox) * width + px * 0.35,
          y: (c.anchorY + oy) * height + py * 0.35
        }));

        ctx.strokeStyle = 'rgba(167, 139, 250, 0.14)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        pts.forEach((p, idx) => {
          ctx.fillStyle = idx === 0 ? 'rgba(255, 179, 71, 0.45)' : 'rgba(226, 232, 240, 0.42)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, idx === 0 ? 2.1 : 1.5, 0, Math.PI * 2);
          ctx.fill();

          if (idx === 0) {
            ctx.strokeStyle = 'rgba(255, 179, 71, 0.22)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      });
      ctx.restore();
    }

    function renderFrame() {
      time += 1;
      pointerX += (targetPointerX - pointerX) * 0.04;
      pointerY += (targetPointerY - pointerY) * 0.04;

      ctx.clearRect(0, 0, width, height);

      // Faint cosmic nebula glow
      const bh = getBlackHoleCenter();
      const nebLeft = ctx.createRadialGradient(
        width * 0.2 + pointerX * 0.4,
        height * 0.35 + pointerY * 0.4,
        10,
        width * 0.2,
        height * 0.35,
        Math.max(width, height) * 0.48
      );
      nebLeft.addColorStop(0, 'rgba(138, 43, 226, 0.09)');
      nebLeft.addColorStop(0.5, 'rgba(56, 189, 248, 0.035)');
      nebLeft.addColorStop(1, 'rgba(7, 11, 20, 0)');
      ctx.fillStyle = nebLeft;
      ctx.fillRect(0, 0, width, height);

      const nebBH = ctx.createRadialGradient(
        bh.x + pointerX * 0.7,
        bh.y + pointerY * 0.7,
        bh.lensRadius * 0.15,
        bh.x + pointerX * 0.7,
        bh.y + pointerY * 0.7,
        bh.lensRadius * 1.9
      );
      nebBH.addColorStop(0, 'rgba(255, 140, 0, 0.14)');
      nebBH.addColorStop(0.42, 'rgba(138, 43, 226, 0.09)');
      nebBH.addColorStop(1, 'rgba(7, 11, 20, 0)');
      ctx.fillStyle = nebBH;
      ctx.fillRect(0, 0, width, height);

      drawConstellations(pointerX, pointerY);

      // Update & draw stars with subtle gravitational lensing near Black Hole
      const bhx = bh.x + pointerX * 0.7;
      const bhy = bh.y + pointerY * 0.7;

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];

        if (!prefersReducedMotion) {
          s.x += s.vx * s.depth;
          s.y += s.vy * s.depth;
          s.phase += s.twinkleSpeed;

          if (s.x < -10) s.x = width + 10;
          if (s.x > width + 10) s.x = -10;
          if (s.y < -10) s.y = height + 10;
          if (s.y > height + 10) s.y = -10;
        }

        let drawX = s.x + pointerX * s.depth * 0.5;
        let drawY = s.y + pointerY * s.depth * 0.5;
        let stretch = 1;
        let angle = 0;

        // Gravitational deflection around event horizon
        const dx = drawX - bhx;
        const dy = drawY - bhy;
        const dist = Math.hypot(dx, dy);

        if (dist < bh.lensRadius && dist > 18) {
          const pull = 1 - dist / bh.lensRadius;
          const deflect = pull * pull * 28;
          const nx = dx / dist;
          const ny = dy / dist;
          // Push star radially outward along Einstein ring + tangential swirl
          drawX += nx * deflect - ny * deflect * 0.35;
          drawY += ny * deflect + nx * deflect * 0.35;
          stretch = 1 + pull * 1.4;
          angle = Math.atan2(dy, dx) + Math.PI / 2;
        } else if (dist <= 18) {
          continue; // Inside event horizon shadow
        }

        const twinkle = 0.65 + 0.35 * Math.sin(s.phase);
        const alpha = Math.min(1, s.baseAlpha * twinkle);

        ctx.save();
        ctx.translate(drawX, drawY);
        if (stretch > 1.05) {
          ctx.rotate(angle);
          ctx.scale(stretch, 1 / Math.sqrt(stretch));
        }
        ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (!prefersReducedMotion) {
        rafId = global.requestAnimationFrame(renderFrame);
      }
    }

    global.addEventListener('pointermove', (e) => {
      const nx = (e.clientX / Math.max(1, width) - 0.5) * -22;
      const ny = (e.clientY / Math.max(1, height) - 0.5) * -22;
      targetPointerX = nx;
      targetPointerY = ny;

      const bhLayer = document.getElementById('cosmic-blackhole-layer');
      if (bhLayer) {
        bhLayer.style.setProperty('--bh-px', `${(nx * 0.65).toFixed(1)}px`);
        bhLayer.style.setProperty('--bh-py', `${(ny * 0.65).toFixed(1)}px`);
      }
    }, { passive: true });

    global.addEventListener('resize', resize);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (!prefersReducedMotion && !rafId) {
        rafId = global.requestAnimationFrame(renderFrame);
      }
    });

    resize();
    renderFrame();
  }

  Nexus.Cosmic = { init: initCosmicBackground };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCosmicBackground);
  } else {
    initCosmicBackground();
  }
})(window);
