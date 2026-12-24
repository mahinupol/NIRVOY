(() => {
  const screen = document.getElementById('astra-startup');
  const canvas = document.getElementById('startup-heart');
  if (!screen || !canvas) return;

  const retry = screen.querySelector('.startup-retry');
  retry.addEventListener('click', () => location.reload());
  const slowStartup = window.setTimeout(() => {
    if (!screen.isConnected || screen.classList.contains('is-leaving')) return;
    screen.querySelector('.startup-status').textContent = 'ASTRA is taking longer than expected.';
    retry.hidden = false;
  }, 12000);

  const context = canvas.getContext('2d');
  if (!context) return;

  const parts = [
    [94, 170, 248],
    [186, 229, 252],
    [156, 239, 205],
  ];
  const colors = parts.flatMap(([red, green, blue]) =>
    Array.from({ length: 8 }, (_, level) =>
      `rgba(${red}, ${green}, ${blue}, ${0.19 + level * 0.11})`
    )
  );
  const paintGroups = colors.map(() => []);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const controller = new AbortController();
  let points;
  let frame;
  let lastFrame = 0;
  let width;
  let height;
  let scale;
  let stopped = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    clearTimeout(slowStartup);
    observer.disconnect();
    resize.disconnect();
    controller.abort();
  }

  const observer = new MutationObserver(() => {
    if (screen.classList.contains('is-leaving') || !screen.isConnected) stop();
  });
  observer.observe(screen, { attributes: true, attributeFilter: ['class'] });
  observer.observe(screen.parentElement, { childList: true });

  const resize = new ResizeObserver(() => {
    const bounds = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 1.75);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(height * .344, width * .39);
    if (reduced && points) render(0);
  });
  resize.observe(canvas);

  function drawOrbit(radius, tilts, time, color) {
    const orbitScale = scale * .83;
    const tiltX = tilts[0];
    const tiltY = tilts[1] + time * .13;
    const cosX = Math.cos(tiltX), sinX = Math.sin(tiltX);
    const cosY = Math.cos(tiltY), sinY = Math.sin(tiltY);
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = .85;

    for (let step = 0; step <= 96; step++) {
      const angle = step * Math.PI / 48;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const depth = y * sinX * cosY - x * sinY;
      const perspective = 5 / (5 - depth);
      const pixelX = width / 2 + (x * cosY + y * sinX * sinY) * orbitScale * perspective;
      const pixelY = height / 2 - y * cosX * orbitScale * perspective;
      if (step === 0) context.moveTo(pixelX, pixelY);
      else context.lineTo(pixelX, pixelY);
    }
    context.stroke();
  }

  function render(time) {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    drawOrbit(1.47, [1.06, -.35], time, '#89bec82f');
    drawOrbit(1.55, [.58, 1.02], -time, '#98c7f549');

    const angle = -.72 + time * .67;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const beat = (time * 1.27) % 1;
    const contraction = Math.exp(-(((beat - .24) / .115) ** 2)) * .044;
    const scanY = Math.sin(time * 1.6) * .98;
    for (const group of paintGroups) group.length = 0;

    for (let i = 0; i < points.length; i += 7) {
      const part = points[i + 6];
      const pump = part === 1 ? 1 : 1 - contraction;
      const x = points[i] / 100 * pump;
      const y = points[i + 1] / 100 * pump;
      const z = points[i + 2] / 100 * pump;
      const rx = x * cos + z * sin;
      const depth = z * cos - x * sin;
      const perspective = 4.5 / (4.5 - depth);
      const pixelX = width / 2 + (rx + y * .15) * scale * perspective;
      const pixelY = height / 2 - (y - rx * .15) * scale * perspective;

      const normalX = (points[i + 3] * cos + points[i + 5] * sin) / 127;
      const normalY = points[i + 4] / 127;
      const normalZ = (points[i + 5] * cos - points[i + 3] * sin) / 127;
      const light = Math.max(0, -.45 * normalX + .38 * normalY + .79 * normalZ);
      const scan = Math.max(0, 1 - Math.abs(y - scanY) * 8);
      const level = Math.floor(Math.min(7, 1.2 + light * 4 + depth * 1.5 + scan * 2.3));
      const radius = Math.max(.42, Math.min(1.45, scale * .0085)) * perspective * (1 + .32 * scan);
      paintGroups[part * 8 + Math.max(0, level)].push(pixelX, pixelY, radius);
    }

    for (let color = 0; color < colors.length; color++) {
      const group = paintGroups[color];
      if (!group.length) continue;
      context.fillStyle = colors[color];
      context.beginPath();
      for (let i = 0; i < group.length; i += 3) {
        const x = group[i], y = group[i + 1], radius = group[i + 2];
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, Math.PI * 2);
      }
      context.fill();
    }

    drawOrbit(1.31, [1.31, -.46], time, '#a9f3db65');
  }

  const asset = new URL('heart-points.bin', document.currentScript.src);
  fetch(asset, { signal: controller.signal })
    .then(response => {
      if (!response.ok) throw new Error('Heart model unavailable');
      return response.arrayBuffer();
    })
    .then(data => {
      if (stopped || data.byteLength % 7 !== 0) return;
      points = new Int8Array(data);
      render(0);
      if (reduced) return;

      const started = performance.now();
      function tick(now) {
        if (now - lastFrame >= 1000 / 30 - 1) {
          render((now - started) / 1000);
          lastFrame = now;
        }
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    })
    // The CSS orbit covers the loading state if the point data is unavailable.
    .catch(() => {});
})();
