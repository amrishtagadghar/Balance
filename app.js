(function () {
  "use strict";

  const stage = document.getElementById("stage");
  const scoreOutput = document.getElementById("scoreOutput");
  const randomizeBtn = document.getElementById("randomizeBtn");

  const WEIGHTS = {
    balance: 0.4,
    alignment: 0.25,
    whiteSpace: 0.2,
    emphasis: 0.15
  };

  const SHAPES_MIN = 6;
  const SHAPES_MAX = 8;
  const SIZE_MIN = 60;
  const SIZE_MAX = 130;
  const SAFE_PADDING = 20;

  const SHAPE_PALETTE = [
    "hsl(202 70% 64%)",
    "hsl(173 53% 61%)",
    "hsl(34 82% 67%)",
    "hsl(10 78% 68%)",
    "hsl(258 61% 69%)",
    "hsl(132 44% 63%)"
  ];

  let shapes = [];
  let pointerState = null;

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function centerOf(shape) {
    return {
      x: shape.x + shape.w / 2,
      y: shape.y + shape.h / 2
    };
  }

  function overlapArea(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);
    const w = x2 - x1;
    const h = y2 - y1;
    if (w <= 0 || h <= 0) {
      return 0;
    }
    return w * h;
  }

  function createShapeEl(shape, idx) {
    const el = document.createElement("div");
    el.className = "shape";
    el.dataset.id = String(shape.id);
    el.style.width = `${shape.w}px`;
    el.style.height = `${shape.h}px`;
    el.style.left = `${shape.x}px`;
    el.style.top = `${shape.y}px`;
    el.style.background = SHAPE_PALETTE[idx % SHAPE_PALETTE.length];
    el.style.borderRadius = shape.type === "circle" ? "50%" : `${randInt(14, 24)}px`;
    el.style.zIndex = String(idx + 1);
    el.style.transform = `scale(${shape.scale})`;
    el.addEventListener("pointerdown", onPointerDown);
    stage.appendChild(el);
    shape.el = el;
  }

  function refreshShapeEl(shape) {
    if (!shape.el) {
      return;
    }
    shape.el.style.left = `${shape.x}px`;
    shape.el.style.top = `${shape.y}px`;
    shape.el.style.transform = `scale(${shape.scale})`;
  }

  function clearStage() {
    while (stage.firstChild) {
      stage.removeChild(stage.firstChild);
    }
  }

  function nonOverlapping(shape, placed) {
    for (const other of placed) {
      if (overlapArea(shape, other) > 0) {
        return false;
      }
    }
    return true;
  }

  function buildRandomShapes() {
    const rect = stage.getBoundingClientRect();
    const stageW = rect.width;
    const stageH = rect.height;
    const count = randInt(SHAPES_MIN, SHAPES_MAX);
    const next = [];

    for (let i = 0; i < count; i += 1) {
      const type = Math.random() < 0.5 ? "circle" : "rounded-rect";
      const size = randInt(SIZE_MIN, SIZE_MAX);
      const w = type === "circle" ? size : randInt(SIZE_MIN, SIZE_MAX);
      const h = type === "circle" ? size : randInt(SIZE_MIN, SIZE_MAX);
      const maxX = Math.max(SAFE_PADDING, stageW - SAFE_PADDING - w);
      const maxY = Math.max(SAFE_PADDING, stageH - SAFE_PADDING - h);

      let candidate = null;
      for (let attempt = 0; attempt < 180; attempt += 1) {
        candidate = {
          id: i,
          type,
          w,
          h,
          x: randInt(SAFE_PADDING, maxX),
          y: randInt(SAFE_PADDING, maxY),
          scale: 1
        };
        if (nonOverlapping(candidate, next)) {
          break;
        }
        if (attempt === 179) {
          let nudged = { ...candidate };
          for (let move = 0; move < 140; move += 1) {
            nudged.x = clamp(nudged.x + randInt(-20, 20), SAFE_PADDING, maxX);
            nudged.y = clamp(nudged.y + randInt(-20, 20), SAFE_PADDING, maxY);
            if (nonOverlapping(nudged, next)) {
              candidate = nudged;
              break;
            }
          }
        }
      }
      next.push(candidate);
    }
    return next;
  }

  function onPointerDown(ev) {
    const id = Number(ev.currentTarget.dataset.id);
    const shape = shapes.find((s) => s.id === id);
    if (!shape) {
      return;
    }
    ev.currentTarget.setPointerCapture(ev.pointerId);
    ev.currentTarget.classList.add("dragging");

    pointerState = {
      id,
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      originX: shape.x,
      originY: shape.y
    };
  }

  function applyAlignmentAssist(shape, rawX, rawY, others, stageW, stageH) {
    const snapThreshold = 12;
    const resistThreshold = 36;
    const selfCx = rawX + shape.w / 2;
    const selfCy = rawY + shape.h / 2;
    const candidatesX = [stageW / 2];
    const candidatesY = [stageH / 2];

    for (const other of others) {
      const c = centerOf(other);
      candidatesX.push(c.x, other.x, other.x + other.w);
      candidatesY.push(c.y, other.y, other.y + other.h);
    }

    let bestDx = Infinity;
    let targetX = selfCx;
    for (const cx of candidatesX) {
      const d = Math.abs(selfCx - cx);
      if (d < bestDx) {
        bestDx = d;
        targetX = cx;
      }
    }

    let bestDy = Infinity;
    let targetY = selfCy;
    for (const cy of candidatesY) {
      const d = Math.abs(selfCy - cy);
      if (d < bestDy) {
        bestDy = d;
        targetY = cy;
      }
    }

    let adjustedX = rawX;
    let adjustedY = rawY;

    if (bestDx < snapThreshold) {
      adjustedX = targetX - shape.w / 2;
    } else if (bestDx < resistThreshold) {
      adjustedX += (targetX - selfCx) * 0.25;
    }

    if (bestDy < snapThreshold) {
      adjustedY = targetY - shape.h / 2;
    } else if (bestDy < resistThreshold) {
      adjustedY += (targetY - selfCy) * 0.25;
    }

    return { x: adjustedX, y: adjustedY };
  }

  function onPointerMove(ev) {
    if (!pointerState || ev.pointerId !== pointerState.pointerId) {
      return;
    }
    const shape = shapes.find((s) => s.id === pointerState.id);
    if (!shape) {
      return;
    }

    const stageRect = stage.getBoundingClientRect();
    const stageW = stageRect.width;
    const stageH = stageRect.height;
    const dx = ev.clientX - pointerState.startX;
    const dy = ev.clientY - pointerState.startY;
    const rawX = pointerState.originX + dx;
    const rawY = pointerState.originY + dy;
    const others = shapes.filter((s) => s.id !== shape.id);
    const aligned = applyAlignmentAssist(shape, rawX, rawY, others, stageW, stageH);

    shape.x = clamp(aligned.x, SAFE_PADDING, Math.max(SAFE_PADDING, stageW - SAFE_PADDING - shape.w));
    shape.y = clamp(aligned.y, SAFE_PADDING, Math.max(SAFE_PADDING, stageH - SAFE_PADDING - shape.h));

    refreshShapeEl(shape);
    updateExperience();
  }

  function onPointerUp(ev) {
    if (!pointerState || ev.pointerId !== pointerState.pointerId) {
      return;
    }
    const active = stage.querySelector(`.shape[data-id="${pointerState.id}"]`);
    if (active) {
      active.classList.remove("dragging");
      try {
        active.releasePointerCapture(ev.pointerId);
      } catch (_) {
      }
    }
    pointerState = null;
  }

  function computeBalance(stageW, stageH) {
    let totalMass = 0;
    let weightedX = 0;
    let weightedY = 0;

    for (const s of shapes) {
      const mass = s.w * s.h;
      const c = centerOf(s);
      totalMass += mass;
      weightedX += c.x * mass;
      weightedY += c.y * mass;
    }

    if (totalMass === 0) {
      return 0;
    }

    const cx = weightedX / totalMass;
    const cy = weightedY / totalMass;
    const dxNorm = Math.abs(cx - stageW / 2) / (stageW / 2);
    const dyNorm = Math.abs(cy - stageH / 2) / (stageH / 2);
    const offsetPenalty = clamp((dxNorm + dyNorm) * 0.5, 0, 1);

    let quadrantMass = [0, 0, 0, 0];
    for (const s of shapes) {
      const c = centerOf(s);
      const mass = s.w * s.h;
      const left = c.x < stageW / 2;
      const top = c.y < stageH / 2;
      const q = top ? (left ? 0 : 1) : left ? 2 : 3;
      quadrantMass[q] += mass;
    }
    const avg = totalMass / 4;
    const spread = quadrantMass.reduce((acc, m) => acc + Math.abs(m - avg), 0) / (totalMass * 1.2);
    const imbalance = clamp(offsetPenalty * 0.6 + spread * 0.4, 0, 1);
    return (1 - imbalance) * 100;
  }

  function computeAlignment(stageW, stageH) {
    const threshold = 14;
    let checks = 0;
    let hits = 0;

    for (let i = 0; i < shapes.length; i += 1) {
      const a = shapes[i];
      const ac = centerOf(a);
      checks += 2;
      if (Math.abs(ac.x - stageW / 2) < threshold) {
        hits += 1;
      }
      if (Math.abs(ac.y - stageH / 2) < threshold) {
        hits += 1;
      }

      for (let j = i + 1; j < shapes.length; j += 1) {
        const b = shapes[j];
        const bc = centerOf(b);
        checks += 6;
        if (Math.abs(a.x - b.x) < threshold) {
          hits += 1;
        }
        if (Math.abs(a.y - b.y) < threshold) {
          hits += 1;
        }
        if (Math.abs(a.x + a.w - (b.x + b.w)) < threshold) {
          hits += 1;
        }
        if (Math.abs(a.y + a.h - (b.y + b.h)) < threshold) {
          hits += 1;
        }
        if (Math.abs(ac.x - bc.x) < threshold) {
          hits += 1;
        }
        if (Math.abs(ac.y - bc.y) < threshold) {
          hits += 1;
        }
      }
    }

    if (checks === 0) {
      return 0;
    }
    return clamp((hits / checks) * 140, 0, 100);
  }

  function computeWhiteSpace(stageW, stageH) {
    const stageArea = stageW * stageH;
    const shapeArea = shapes.reduce((sum, s) => sum + s.w * s.h, 0);
    const fillRatio = shapeArea / Math.max(stageArea, 1);
    let spacingScore = 100 - Math.abs(fillRatio - 0.23) * 420;

    let proximityPenalty = 0;
    let overlapPenalty = 0;
    let centerStackPenalty = 0;

    for (let i = 0; i < shapes.length; i += 1) {
      const a = shapes[i];
      const ac = centerOf(a);
      const distCenter = Math.hypot(ac.x - stageW / 2, ac.y - stageH / 2);
      const centerNorm = distCenter / Math.hypot(stageW / 2, stageH / 2);
      if (centerNorm < 0.16) {
        centerStackPenalty += (0.16 - centerNorm) * 70;
      }

      for (let j = i + 1; j < shapes.length; j += 1) {
        const b = shapes[j];
        const bc = centerOf(b);
        const dist = Math.hypot(ac.x - bc.x, ac.y - bc.y);
        const minComfort = (Math.max(a.w, a.h) + Math.max(b.w, b.h)) * 0.55;
        if (dist < minComfort) {
          proximityPenalty += (minComfort - dist) * 0.22;
        }

        const ov = overlapArea(a, b);
        if (ov > 0) {
          overlapPenalty += ov / Math.min(a.w * a.h, b.w * b.h);
        }
      }
    }

    spacingScore -= proximityPenalty;
    spacingScore -= overlapPenalty * 48;
    spacingScore -= centerStackPenalty;
    return clamp(spacingScore, 0, 100);
  }

  function computeEmphasis() {
    const areas = shapes.map((s) => s.w * s.h).sort((a, b) => b - a);
    if (areas.length < 2) {
      return 0;
    }
    const dominant = areas[0];
    const second = areas[1];
    const ratio = dominant / Math.max(second, 1);
    const focal = clamp((ratio - 1) / 0.85, 0, 1);

    const areaSum = areas.reduce((a, b) => a + b, 0);
    const dominanceShare = dominant / Math.max(areaSum, 1);
    const shareScore = clamp((dominanceShare - 0.24) / 0.16, 0, 1);
    return clamp((focal * 0.65 + shareScore * 0.35) * 100, 0, 100);
  }

  function computeOverlapPenalty() {
    let penalty = 0;
    for (let i = 0; i < shapes.length; i += 1) {
      for (let j = i + 1; j < shapes.length; j += 1) {
        const a = shapes[i];
        const b = shapes[j];
        const ov = overlapArea(a, b);
        if (ov > 0) {
          penalty += ov / Math.min(a.w * a.h, b.w * b.h);
        }
      }
    }
    return penalty;
  }

  function updateFeedback(principles, finalScore, stageW, stageH) {
    const calm = finalScore / 100;
    const bal = principles.balance / 100;
    const white = principles.whiteSpace / 100;
    const emph = principles.emphasis / 100;

    const hue = 195 + Math.round(calm * 14);
    const sat = 40 - Math.round(calm * 17);
    const light = 95 - Math.round((1 - calm) * 6);
    document.documentElement.style.setProperty("--bg-h", String(hue));
    document.documentElement.style.setProperty("--bg-s", `${sat}%`);
    document.documentElement.style.setProperty("--bg-l", `${light}%`);

    const centroid = shapes.reduce(
      (acc, s) => {
        const c = centerOf(s);
        acc.x += c.x;
        acc.y += c.y;
        return acc;
      },
      { x: 0, y: 0 }
    );
    const count = Math.max(shapes.length, 1);
    const avgX = centroid.x / count;
    const avgY = centroid.y / count;
    const normX = (avgX - stageW / 2) / Math.max(stageW / 2, 1);
    const normY = (avgY - stageH / 2) / Math.max(stageH / 2, 1);
    const tiltX = clamp(-normY * (1 - bal) * 5, -5, 5);
    const tiltY = clamp(normX * (1 - bal) * 5, -5, 5);
    document.documentElement.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
    document.documentElement.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);

    const shadowStrength = clamp(0.14 + (1 - white) * 0.45, 0.14, 0.62);
    document.documentElement.style.setProperty("--shadow-strength", shadowStrength.toFixed(3));

    const areas = shapes.map((s) => s.w * s.h);
    const maxArea = Math.max(...areas, 1);
    const minScale = 1 - emph * 0.03;
    const maxScale = 1 + emph * 0.08;
    for (const s of shapes) {
      const area = s.w * s.h;
      const dominance = area / maxArea;
      s.scale = minScale + (1 - dominance) * 0.01;
      if (area === maxArea) {
        s.scale = maxScale;
      }
      refreshShapeEl(s);
    }
  }

  function computeScore(stageW, stageH) {
    const principles = {
      balance: computeBalance(stageW, stageH),
      alignment: computeAlignment(stageW, stageH),
      whiteSpace: computeWhiteSpace(stageW, stageH),
      emphasis: computeEmphasis()
    };

    const overlapPenalty = computeOverlapPenalty();
    const centerBias = shapes.reduce((acc, s) => {
      const c = centerOf(s);
      const d = Math.hypot(c.x - stageW / 2, c.y - stageH / 2);
      const norm = d / Math.hypot(stageW / 2, stageH / 2);
      return acc + Math.max(0, 0.2 - norm);
    }, 0);

    let score =
      principles.balance * WEIGHTS.balance +
      principles.alignment * WEIGHTS.alignment +
      principles.whiteSpace * WEIGHTS.whiteSpace +
      principles.emphasis * WEIGHTS.emphasis;

    score -= overlapPenalty * 28;
    score -= centerBias * 30;

    if (principles.emphasis < 52) {
      score -= (52 - principles.emphasis) * 0.25;
    }

    if (principles.balance > 86 && principles.emphasis < 40) {
      score = Math.min(score, 95);
    }

    if (overlapPenalty > 0.2) {
      score = Math.min(score, 45);
    }

    score = clamp(score, 0, 100);
    return { principles, final: score };
  }

  function updateExperience() {
    const rect = stage.getBoundingClientRect();
    const { principles, final } = computeScore(rect.width, rect.height);
    scoreOutput.textContent = `${Math.round(final)}%`;
    updateFeedback(principles, final, rect.width, rect.height);
  }

  function randomize() {
    clearStage();
    shapes = buildRandomShapes();
    shapes.forEach(createShapeEl);
    updateExperience();
  }

  function adjustShapesToBounds() {
    const rect = stage.getBoundingClientRect();
    const maxW = rect.width;
    const maxH = rect.height;
    for (const s of shapes) {
      s.x = clamp(s.x, SAFE_PADDING, Math.max(SAFE_PADDING, maxW - SAFE_PADDING - s.w));
      s.y = clamp(s.y, SAFE_PADDING, Math.max(SAFE_PADDING, maxH - SAFE_PADDING - s.h));
      refreshShapeEl(s);
    }
    updateExperience();
  }

  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", onPointerUp);
  stage.addEventListener("pointercancel", onPointerUp);
  stage.addEventListener("pointerleave", onPointerUp);
  randomizeBtn.addEventListener("click", randomize);
  window.addEventListener("resize", adjustShapesToBounds);

  randomize();
})();
