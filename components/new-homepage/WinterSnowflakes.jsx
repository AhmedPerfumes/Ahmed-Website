"use client";

import React, { useEffect, useRef } from "react";

const SPRITE_SIZE = 72;

/**
 * Draws a crisp 6-branch crystalline snowflake onto an offscreen canvas.
 * Includes a subtle icy-slate outer halo so flakes remain legible on both
 * dark midnight sections and bright frost-white surfaces.
 */
function createCrystalSprite(variant) {
  const canvas = document.createElement("canvas");
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const cx = SPRITE_SIZE / 2;
  const cy = SPRITE_SIZE / 2;
  const radius = variant === 0 ? 27 : 23;

  ctx.translate(cx, cy);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const drawBranches = (strokeStyle, lineWidth) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;

    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((Math.PI / 3) * i);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius);

      // Outer chevron
      const y1 = -radius * 0.64;
      const b1 = radius * 0.28;
      ctx.moveTo(-b1, y1 - b1 * 0.65);
      ctx.lineTo(0, y1);
      ctx.lineTo(b1, y1 - b1 * 0.65);

      // Inner chevron (variant 0) or crystalline diamond tips (variant 1)
      if (variant === 0) {
        const y2 = -radius * 0.35;
        const b2 = radius * 0.2;
        ctx.moveTo(-b2, y2 - b2 * 0.6);
        ctx.lineTo(0, y2);
        ctx.lineTo(b2, y2 - b2 * 0.6);
      } else {
        const y2 = -radius * 0.42;
        const b2 = radius * 0.14;
        ctx.moveTo(-b2, y2);
        ctx.lineTo(0, y2 - b2);
        ctx.lineTo(b2, y2);
      }

      ctx.stroke();
      ctx.restore();
    }
  };

  // Cool arctic outline for contrast on light frost backgrounds
  drawBranches("rgba(104, 150, 194, 0.44)", 3.4);
  // Crisp snow-white crystal core
  drawBranches("rgba(255, 255, 255, 0.97)", 1.65);

  // Subtle crystalline center glisten
  const centerGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 6);
  centerGlow.addColorStop(0, "rgba(255, 255, 255, 0.98)");
  centerGlow.addColorStop(1, "rgba(205, 228, 248, 0)");
  ctx.fillStyle = centerGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

/**
 * Draws a soft glowing snow-orb sprite for distant/bokeh snow depth.
 */
function createOrbSprite(withRim) {
  const canvas = document.createElement("canvas");
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const half = SPRITE_SIZE / 2;
  const grad = ctx.createRadialGradient(half, half, 1.5, half, half, half - 6);
  if (withRim) {
    grad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    grad.addColorStop(0.45, "rgba(225, 240, 255, 0.74)");
    grad.addColorStop(0.75, "rgba(125, 170, 212, 0.30)");
    grad.addColorStop(1, "rgba(125, 170, 212, 0)");
  } else {
    grad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    grad.addColorStop(0.55, "rgba(210, 232, 252, 0.46)");
    grad.addColorStop(1, "rgba(210, 232, 252, 0)");
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, half - 6, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

export default function WinterSnowflakes() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sprites = [
      createCrystalSprite(0),
      createCrystalSprite(1),
      createOrbSprite(true),
      createOrbSprite(false),
    ];

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const makeFlake = (randomY = true) => {
      const isCrystal = Math.random() < 0.48;
      const depth = Math.random(); // 0 = far, 1 = near
      const spriteIdx = isCrystal
        ? Math.random() < 0.55
          ? 0
          : 1
        : Math.random() < 0.5
        ? 2
        : 3;

      // Larger, graceful snowflakes visible on desktop & mobile
      const size = isCrystal
        ? 18 + depth * 24
        : 9 + depth * 15;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -size - Math.random() * 48,
        size,
        spriteIdx,
        isCrystal,
        vy: 24 + depth * 44, // px/sec
        vxBase: (Math.random() - 0.5) * 10,
        swayAmp: 12 + depth * 18,
        swayFreq: 0.45 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: isCrystal ? (Math.random() - 0.5) * 0.75 : 0,
        alpha: 0.48 + depth * 0.46,
        impulseVx: 0,
        impulseVy: 0,
        rotImpulse: 0,
        sparkleBoost: 0,
      };
    };

    const getTargetCount = () => (window.innerWidth < 768 ? 42 : 76);
    let flakes = Array.from({ length: getTargetCount() }, () => makeFlake(true));

    // Subtle click/touch splash bursts (flash + expanding frost ring + radial droplets)
    const bursts = [];

    const spawnBurst = (x, y, flakeSize = 24) => {
      const maxRadius = Math.max(32, flakeSize * 1.55);
      const glints = Array.from({ length: 12 }, (_, idx) => {
        const angle = (Math.PI * 2 * idx) / 12 + (Math.random() - 0.5) * 0.38;
        const speed = 55 + Math.random() * 75;
        return {
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          r: 1.5 + Math.random() * 2.2,
        };
      });
      bursts.push({
        x,
        y,
        age: 0,
        duration: 0.52,
        maxRadius,
        glints,
      });
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const boostScale = 1 + f.sparkleBoost * 0.24;
        const drawSize = f.size * boostScale;

        ctx.save();
        ctx.globalAlpha = Math.min(1, f.alpha + f.sparkleBoost * 0.32);
        ctx.translate(f.x, f.y);
        if (f.rot !== 0) ctx.rotate(f.rot);
        ctx.drawImage(
          sprites[f.spriteIdx],
          -drawSize / 2,
          -drawSize / 2,
          drawSize,
          drawSize
        );
        ctx.restore();
      }

      // Draw subtle frost splash bursts & radial droplets
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i];
        const p = Math.min(1, b.age / b.duration);
        const easeOut = 1 - Math.pow(1 - p, 3);
        const fade = 1 - p;

        // Soft center pop flash at impact
        if (p < 0.35) {
          const flashAlpha = (1 - p / 0.35) * 0.5;
          const flashR = 8 + easeOut * (b.maxRadius * 0.4);
          const flashGrad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, flashR);
          flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
          flashGrad.addColorStop(0.5, `rgba(185, 224, 255, ${flashAlpha * 0.45})`);
          flashGrad.addColorStop(1, "rgba(185, 224, 255, 0)");
          ctx.fillStyle = flashGrad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, flashR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Radial snow splash droplets (no outer circle ring)
        ctx.save();
        for (let j = 0; j < b.glints.length; j++) {
          const g = b.glints[j];
          const dr = g.r * (0.35 + 0.65 * fade);
          ctx.globalAlpha = fade * 0.45;
          ctx.fillStyle = "rgba(116, 162, 206, 0.85)";
          ctx.beginPath();
          ctx.arc(g.x, g.y, dr + 0.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = fade * 0.92;
          ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
          ctx.beginPath();
          ctx.arc(g.x, g.y, dr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let rafId = null;
    let lastTime = performance.now();

    const handlePointerDown = (e) => {
      if (reducedMotion) return;
      const cx = e.clientX;
      const cy = e.clientY;
      if (typeof cx !== "number" || typeof cy !== "number") return;

      let poppedCount = 0;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        const dx = f.x - cx;
        const dy = f.y - cy;
        const hitRadius = Math.max(f.size * 1.35, 42);

        if (dx * dx + dy * dy <= hitRadius * hitRadius) {
          spawnBurst(f.x, f.y, f.size);
          // Remove the touched snowflake and queue a replacement from above
          flakes.splice(i, 1);
          poppedCount++;
        }
      }

      if (poppedCount > 0) {
        const target = getTargetCount();
        while (flakes.length < target) {
          flakes.push(makeFlake(false));
        }
        if (bursts.length > 18) {
          bursts.splice(0, bursts.length - 18);
        }
      }
    };

    const tick = (now) => {
      if (reducedMotion || document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const tSec = now * 0.001;
      const wind = Math.sin(tSec * 0.18) * 9;
      const damping = Math.exp(-3.2 * dt);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += (f.vy + f.impulseVy) * dt;
        f.x +=
          (f.vxBase +
            wind +
            Math.sin(tSec * f.swayFreq + f.phase) * f.swayAmp +
            f.impulseVx) *
          dt;
        f.rot += (f.rotSpeed + f.rotImpulse) * dt;

        if (f.impulseVx !== 0 || f.impulseVy !== 0 || f.rotImpulse !== 0) {
          f.impulseVx *= damping;
          f.impulseVy *= damping;
          f.rotImpulse *= damping;
          if (Math.abs(f.impulseVx) < 0.2) f.impulseVx = 0;
          if (Math.abs(f.impulseVy) < 0.2) f.impulseVy = 0;
          if (Math.abs(f.rotImpulse) < 0.02) f.rotImpulse = 0;
        }

        if (f.sparkleBoost > 0) {
          f.sparkleBoost = Math.max(0, f.sparkleBoost - dt * 1.65);
        }

        if (f.y > height + f.size) {
          flakes[i] = makeFlake(false);
        } else if (f.x > width + f.size) {
          f.x = -f.size;
        } else if (f.x < -f.size) {
          f.x = width + f.size;
        }
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        if (b.age >= b.duration) {
          bursts.splice(i, 1);
          continue;
        }
        const gDamp = Math.exp(-3.4 * dt);
        for (let j = 0; j < b.glints.length; j++) {
          const g = b.glints[j];
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          g.vy += 95 * dt; // subtle gravity arc on splash droplets
          g.vx *= gDamp;
          g.vy *= gDamp;
        }
      }

      drawFrame();
      rafId = requestAnimationFrame(tick);
    };

    const startOrStatic = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (reducedMotion) {
        drawFrame();
      } else if (!document.hidden) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startOrStatic();
      }
    };

    const handleResize = () => {
      resize();
      const target = getTargetCount();
      if (flakes.length > target) {
        flakes = flakes.slice(0, target);
      } else {
        while (flakes.length < target) {
          flakes.push(makeFlake(true));
        }
      }
      if (reducedMotion) drawFrame();
    };

    const handleMotionChange = (e) => {
      reducedMotion = e.matches;
      startOrStatic();
    };

    startOrStatic();
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener("change", handleMotionChange);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (motionQuery.removeEventListener) {
        motionQuery.removeEventListener("change", handleMotionChange);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="winter-snowflakes-canvas"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 950,
      }}
    />
  );
}
