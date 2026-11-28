"use client";

// TRACEFORGE UI SYSTEM: SHARED VISUAL EFFECTS
// Pointer smoothing, cursor halo, tilt cards, portal depth, and reduced-motion behavior.
import { useEffect, useRef, type ReactNode } from "react";

type PointerSnapshot = {
  x: number;
  y: number;
  active: boolean;
  reducedMotion: boolean;
  coarse: boolean;
};

type PointerSubscriber = (snapshot: PointerSnapshot) => void;

let pointerRuntime: {
  subscribers: Set<PointerSubscriber>;
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  active: boolean;
  frame: number | null;
  cleanup: (() => void) | null;
} | null = null;

function getPointerRuntime() {
  if (typeof window === "undefined") return null;
  if (pointerRuntime) return pointerRuntime;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarse = window.matchMedia("(pointer: coarse)");
  pointerRuntime = {
    subscribers: new Set(),
    targetX: window.innerWidth / 2,
    targetY: window.innerHeight / 2,
    currentX: window.innerWidth / 2,
    currentY: window.innerHeight / 2,
    active: false,
    frame: null,
    cleanup: null,
  };

  const emit = () => {
    if (!pointerRuntime) return;
    const state: PointerSnapshot = {
      x: pointerRuntime.currentX,
      y: pointerRuntime.currentY,
      active: pointerRuntime.active,
      reducedMotion: reducedMotion.matches,
      coarse: coarse.matches,
    };
    pointerRuntime.subscribers.forEach((subscriber) => subscriber(state));
  };

  const tick = () => {
    if (!pointerRuntime) return;
    const easing = reducedMotion.matches ? 1 : 0.16;
    pointerRuntime.currentX += (pointerRuntime.targetX - pointerRuntime.currentX) * easing;
    pointerRuntime.currentY += (pointerRuntime.targetY - pointerRuntime.currentY) * easing;
    emit();

    const settled = Math.abs(pointerRuntime.targetX - pointerRuntime.currentX) < 0.1
      && Math.abs(pointerRuntime.targetY - pointerRuntime.currentY) < 0.1;
    if (pointerRuntime.active || !settled) {
      pointerRuntime.frame = window.requestAnimationFrame(tick);
    } else {
      pointerRuntime.frame = null;
    }
  };

  const start = () => {
    if (!pointerRuntime || pointerRuntime.frame !== null) return;
    pointerRuntime.frame = window.requestAnimationFrame(tick);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pointerRuntime || event.pointerType === "touch" || coarse.matches) return;
    pointerRuntime.targetX = event.clientX;
    pointerRuntime.targetY = event.clientY;
    pointerRuntime.active = true;
    start();
  };
  const onPointerLeave = () => {
    if (!pointerRuntime) return;
    pointerRuntime.active = false;
    start();
  };
  const onVisibilityChange = () => {
    if (!pointerRuntime || document.visibilityState === "visible") return;
    pointerRuntime.active = false;
    if (pointerRuntime.frame !== null) {
      window.cancelAnimationFrame(pointerRuntime.frame);
      pointerRuntime.frame = null;
    }
  };

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerleave", onPointerLeave, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  pointerRuntime.cleanup = () => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerleave", onPointerLeave);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (pointerRuntime && pointerRuntime.frame !== null) window.cancelAnimationFrame(pointerRuntime.frame);
  };
  return pointerRuntime;
}

function subscribeToPointer(subscriber: PointerSubscriber) {
  const runtime = getPointerRuntime();
  if (!runtime) return () => undefined;
  runtime.subscribers.add(subscriber);
  subscriber({
    x: runtime.currentX,
    y: runtime.currentY,
    active: runtime.active,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    coarse: window.matchMedia("(pointer: coarse)").matches,
  });
  return () => {
    runtime.subscribers.delete(subscriber);
    if (runtime.subscribers.size === 0) {
      runtime.cleanup?.();
      pointerRuntime = null;
    }
  };
}

function setStyle(el: HTMLElement, name: string, value: string) {
  el.style.setProperty(name, value);
}

export function CursorGlow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeToPointer((state) => {
    const el = ref.current;
    if (!el) return;
    setStyle(el, "--cg-x", `${state.x}px`);
    setStyle(el, "--cg-y", `${state.y}px`);
    setStyle(el, "--cg-opacity", state.active && !state.coarse && !state.reducedMotion ? "1" : "0");
  }), []);

  return (
    <div ref={ref} className="cursor-glow" aria-hidden="true">
      <span className="cursor-glow-core" />
    </div>
  );
}

export function TiltCard({ children, className = "", intensity = 8 }: { children: ReactNode; className?: string; intensity?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeToPointer((state) => {
    const el = ref.current;
    if (!el || !state.active || state.coarse || state.reducedMotion) {
      if (el) {
        setStyle(el, "--tilt-x", "0deg");
        setStyle(el, "--tilt-y", "0deg");
        setStyle(el, "--tilt-scale", "1");
        setStyle(el, "--tilt-active", "0");
      }
      return;
    }
    const rect = el.getBoundingClientRect();
    if (state.x < rect.left || state.x > rect.right || state.y < rect.top || state.y > rect.bottom) {
      setStyle(el, "--tilt-x", "0deg");
      setStyle(el, "--tilt-y", "0deg");
      setStyle(el, "--tilt-scale", "1");
      setStyle(el, "--tilt-active", "0");
      return;
    }
    const x = (state.x - rect.left) / Math.max(rect.width, 1);
    const y = (state.y - rect.top) / Math.max(rect.height, 1);
    setStyle(el, "--tilt-x", `${((0.5 - y) * intensity).toFixed(2)}deg`);
    setStyle(el, "--tilt-y", `${((x - 0.5) * intensity).toFixed(2)}deg`);
    setStyle(el, "--tilt-scale", "1.01");
    setStyle(el, "--tilt-active", "1");
    setStyle(el, "--shine-x", `${Math.round(x * 100)}%`);
    setStyle(el, "--shine-y", `${Math.round(y * 100)}%`);
  }), [intensity]);

  return <div ref={ref} className={`tilt-card ${className}`}><div className="tilt-shine" aria-hidden="true" />{children}</div>;
}

export function MagneticButton({ children, className = "", strength = 12 }: { children: ReactNode; className?: string; strength?: number }) {
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => subscribeToPointer((state) => {
    const el = ref.current;
    if (!el || !state.active || state.coarse || state.reducedMotion) {
      if (el) setStyle(el, "--mag-x", "0px");
      if (el) setStyle(el, "--mag-y", "0px");
      return;
    }
    const rect = el.getBoundingClientRect();
    const distanceX = state.x - (rect.left + rect.width / 2);
    const distanceY = state.y - (rect.top + rect.height / 2);
    if (Math.abs(distanceX) > rect.width || Math.abs(distanceY) > rect.height) {
      setStyle(el, "--mag-x", "0px");
      setStyle(el, "--mag-y", "0px");
      return;
    }
    setStyle(el, "--mag-x", `${(distanceX / strength).toFixed(2)}px`);
    setStyle(el, "--mag-y", `${(distanceY / strength).toFixed(2)}px`);
  }), [strength]);

  return <button ref={ref} className={`magnetic-button ${className}`}>{children}</button>;
}

export function AnimatedBackground() {
  return (
    <div className="animated-background" aria-hidden="true">
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />
    </div>
  );
}

export function PortalSurface({ children, view }: { children: ReactNode; view: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeToPointer((state) => {
    const el = ref.current;
    if (!el || state.coarse || state.reducedMotion || !state.active) {
      if (el) {
        setStyle(el, "--portal-x", "50%");
        setStyle(el, "--portal-y", "28%");
        setStyle(el, "--portal-rx", "0deg");
        setStyle(el, "--portal-ry", "0deg");
      }
      return;
    }
    const rect = el.getBoundingClientRect();
    const x = (state.x - rect.left) / Math.max(rect.width, 1);
    const y = (state.y - rect.top) / Math.max(rect.height, 1);
    setStyle(el, "--portal-x", `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`);
    setStyle(el, "--portal-y", `${Math.round(Math.max(0, Math.min(1, y)) * 100)}%`);
    setStyle(el, "--portal-rx", `${((0.5 - y) * 0.55).toFixed(2)}deg`);
    setStyle(el, "--portal-ry", `${((x - 0.5) * 0.55).toFixed(2)}deg`);
  }), []);

  return (
    <div ref={ref} className={`portal-surface portal-${view}`}>
      <div className="portal-depth-grid" aria-hidden="true" />
      <div className="portal-beacon portal-beacon-one" aria-hidden="true" />
      <div className="portal-beacon portal-beacon-two" aria-hidden="true" />
      <div className="portal-content">{children}</div>
    </div>
  );
}
