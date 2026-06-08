import { useEffect } from "react";

interface Star {
  id: number;
  x: number;
  y: number;
  size: number;
  rotation: number;
  drift: number;
}

let nextId = 0;

export const CursorTrail = () => {
  useEffect(() => {
    const container = document.createElement("div");
    container.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;";
    document.body.appendChild(container);

    let lastSpawn = 0;
    const SPAWN_INTERVAL = 35; // ms between stars

    const spawn = (e: MouseEvent | Touch) => {
      const now = performance.now();
      if (now - lastSpawn < SPAWN_INTERVAL) return;
      lastSpawn = now;

      const star: Star = {
        id: nextId++,
        x: e.clientX,
        y: e.clientY,
        size: 8 + Math.random() * 10,
        rotation: Math.random() * 360,
        drift: (Math.random() - 0.5) * 40,
      };

      const el = document.createElement("div");
      el.className = "cursor-star";
      el.style.cssText = `
        position:absolute;
        left:${star.x}px;
        top:${star.y}px;
        width:${star.size}px;
        height:${star.size}px;
        transform:translate(-50%,-50%) rotate(${star.rotation}deg);
        background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><defs><radialGradient id='g' cx='0.5' cy='0.5' r='0.5'><stop offset='0' stop-color='%23FFF4C8'/><stop offset='0.5' stop-color='%23F2C75A'/><stop offset='1' stop-color='%238A5A1F' stop-opacity='0'/></radialGradient></defs><polygon points='12,1 14.5,9.5 23,12 14.5,14.5 12,23 9.5,14.5 1,12 9.5,9.5' fill='url(%23g)'/></svg>");
        background-size:contain;
        background-repeat:no-repeat;
        opacity:1;
        filter:drop-shadow(0 0 6px rgba(242,199,90,0.7));
        transition:transform 900ms cubic-bezier(0.2,0.7,0.2,1), opacity 900ms ease-out;
        will-change:transform,opacity;
      `;
      container.appendChild(el);

      // animate
      requestAnimationFrame(() => {
        el.style.transform = `translate(calc(-50% + ${star.drift}px), calc(-50% + 60px)) rotate(${star.rotation + 180}deg) scale(0.2)`;
        el.style.opacity = "0";
      });

      window.setTimeout(() => el.remove(), 950);
    };

    const onMove = (e: MouseEvent) => spawn(e);
    const onTouch = (e: TouchEvent) => {
      if (e.touches[0]) spawn(e.touches[0]);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onTouch);
      container.remove();
    };
  }, []);

  return null;
};
