"use client";

import { useEffect, useRef, useState } from "react";

const ROUND_DURATION = 60;
const PRINCIPLES = ["Color"];
const RELATIONSHIPS = [
  { name: "Complementary", targets: [180], maxPoints: 50 },
  { name: "Triadic", targets: [120, 240], maxPoints: 35 },
  { name: "Analogous", targets: [30, 330], maxPoints: 20 }
];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function padHex(value) {
  return value.toString(16).padStart(2, "0");
}

function randomColor() {
  return `#${padHex(randInt(40, 220))}${padHex(randInt(40, 220))}${padHex(randInt(40, 220))}`;
}

function hexToRgb(hex) {
  const normalized = hex.replace("#", "");
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}

function rgbToHsl({ r, g, b }) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    switch (max) {
      case red:
        hue = ((green - blue) / delta) % 6;
        break;
      case green:
        hue = (blue - red) / delta + 2;
        break;
      default:
        hue = (red - green) / delta + 4;
        break;
    }
    hue *= 60;
    if (hue < 0) {
      hue += 360;
    }
  }

  return {
    h: Math.round(hue),
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100)
  };
}

function hexToHsl(hex) {
  return rgbToHsl(hexToRgb(hex));
}

function hueDistance(hueA, hueB) {
  const diff = Math.abs(hueA - hueB);
  return Math.min(diff, 360 - diff);
}

function circularTargetDistance(actual, target) {
  const diff = Math.abs(actual - target);
  return Math.min(diff, 360 - diff);
}

function scoreColor(primaryHex, selectedHex) {
  if (!selectedHex) {
    return {
      points: 0,
      distance: null,
      relationship: "Unchosen",
      targetDistance: null,
      hue: null
    };
  }

  const primaryHue = hexToHsl(primaryHex).h;
  const selectedHue = hexToHsl(selectedHex).h;
  const actualDistance = hueDistance(primaryHue, selectedHue);

  let best = {
    relationship: "No match",
    points: 5,
    targetDistance: Infinity
  };

  for (const relationship of RELATIONSHIPS) {
    for (const target of relationship.targets) {
      const distanceToTarget = circularTargetDistance(actualDistance, target);
      if (distanceToTarget <= 2) {
        const closeness = 1 - distanceToTarget / 2;
        const points = Math.max(5, Math.round(relationship.maxPoints * closeness));
        if (
          distanceToTarget < best.targetDistance ||
          (distanceToTarget === best.targetDistance && points > best.points)
        ) {
          best = {
            relationship: relationship.name,
            points,
            targetDistance: distanceToTarget
          };
        }
      }
    }
  }

  return {
    points: best.points,
    distance: actualDistance,
    relationship: best.relationship,
    targetDistance: Number.isFinite(best.targetDistance) ? best.targetDistance : null,
    hue: selectedHue
  };
}

function buildFeedback({ secondary, tertiary }) {
  const entries = [secondary, tertiary].map((entry) => {
    if (!entry.hue) {
      return `${entry.label} was left unfilled, so it scored 0.`;
    }

    if (entry.relationship === "No match") {
      return `${entry.label} landed ${entry.distance} degrees from the primary hue, so it missed the complementary, triadic, and analogous windows and received the base score.`;
    }

    const targetPhrase =
      entry.targetDistance === 0
        ? "an exact target"
        : `${entry.targetDistance.toFixed(1)} degrees away from the ideal target`;

    return `${entry.label} read as ${entry.relationship.toLowerCase()}, landing ${entry.distance} degrees from the primary hue and ${targetPhrase}, which earned ${entry.points} out of 50.`;
  });

  const tip =
    secondary.relationship === "Complementary" || tertiary.relationship === "Complementary"
      ? "Try using the third color to support contrast without overpowering the strongest pairing."
      : "Next round, aim for a clear relationship first, then refine the exact hue for a stronger score.";

  return `${entries.join(" ")} ${tip}`;
}

function createRound() {
  return {
    principle: PRINCIPLES[randInt(0, PRINCIPLES.length - 1)],
    primary: randomColor(),
    secondary: "",
    tertiary: ""
  };
}

export default function BalanceExperience() {
  const [round, setRound] = useState(() => createRound());
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [result, setResult] = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [cumulativeScore, setCumulativeScore] = useState(0);
  const [aboutOpen, setAboutOpen] = useState(false);

  const submittedRef = useRef(false);
  const scoredRef = useRef(false);
  const secondaryInputRef = useRef(null);
  const tertiaryInputRef = useRef(null);

  function startRound(nextRound = createRound()) {
    submittedRef.current = false;
    scoredRef.current = false;
    setRound(nextRound);
    setTimeLeft(ROUND_DURATION);
    setIsSubmitted(false);
    setResult(null);
    setShowFeedback(false);
  }

  function finalizeRound(reason) {
    if (submittedRef.current) {
      return;
    }

    submittedRef.current = true;
    const secondary = { ...scoreColor(round.primary, round.secondary), label: "Secondary" };
    const tertiary = { ...scoreColor(round.primary, round.tertiary), label: "Tertiary" };
    const total = secondary.points + tertiary.points;
    const nextResult = {
      reason,
      total,
      secondary,
      tertiary
    };

    setResult({
      ...nextResult,
      feedback: buildFeedback(nextResult)
    });
    setIsSubmitted(true);

    if (!scoredRef.current) {
      scoredRef.current = true;
      setCumulativeScore((current) => current + total);
    }
  }

  useEffect(() => {
    if (isSubmitted) {
      return undefined;
    }

    const timerId = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(timerId);
          finalizeRound("timeout");
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [isSubmitted, round]);

  function updateColor(slot, value) {
    if (isSubmitted) {
      return;
    }

    setRound((current) => ({
      ...current,
      [slot]: value
    }));
  }

  function openPicker(slot) {
    if (isSubmitted) {
      return;
    }

    if (slot === "secondary") {
      secondaryInputRef.current?.click();
      return;
    }

    tertiaryInputRef.current?.click();
  }

  function resetGame() {
    setCumulativeScore(0);
    startRound();
  }

  return (
    <main className="game-shell">
      <header className="topbar">
        <div className="topbar-block">
          <span className="eyebrow">Principle</span>
          <strong>{round.principle}</strong>
        </div>
        <div className="topbar-block topbar-timer">
          <span className="eyebrow">Timer</span>
          <strong className={timeLeft <= 10 ? "timer urgent" : "timer"}>{timeLeft}s</strong>
        </div>
        <button className="text-button" type="button" onClick={() => startRound()}>
          Next random principle
        </button>
      </header>

      <section className="canvas-card" aria-label="Color challenge game">
        <div className="shape-grid">
          <div className="shape-card">
            <span className="shape-label">Primary</span>
            <div className="shape-button shape-circle primary-shape" style={{ backgroundColor: round.primary }} />
            <p className="shape-meta">Randomly assigned color</p>
          </div>

          <div className="shape-card">
            <span className="shape-label">Secondary</span>
            <button
              className="shape-button shape-square"
              type="button"
              onClick={() => openPicker("secondary")}
              style={{ backgroundColor: round.secondary || "hsl(0 0% 100%)" }}
            />
            <input
              ref={secondaryInputRef}
              className="native-picker"
              type="color"
              value={round.secondary || "#000000"}
              onChange={(event) => updateColor("secondary", event.target.value)}
              aria-label="Choose secondary color"
              tabIndex={-1}
            />
            <p className="shape-meta">{round.secondary ? round.secondary.toUpperCase() : "Click to choose color"}</p>
          </div>

          <div className="shape-card">
            <span className="shape-label">Tertiary</span>
            <button className="shape-button shape-triangle" type="button" onClick={() => openPicker("tertiary")}>
              <span className="triangle-fill" style={{ "--triangle-color": round.tertiary || "hsl(40 34% 84%)" }} />
            </button>
            <input
              ref={tertiaryInputRef}
              className="native-picker"
              type="color"
              value={round.tertiary || "#000000"}
              onChange={(event) => updateColor("tertiary", event.target.value)}
              aria-label="Choose tertiary color"
              tabIndex={-1}
            />
            <p className="shape-meta">{round.tertiary ? round.tertiary.toUpperCase() : "Click to choose color"}</p>
          </div>
        </div>

        <div className="round-actions">
          {!isSubmitted ? (
            <button className="primary-button" type="button" onClick={() => finalizeRound("submit")}>
              Submit
            </button>
          ) : (
            <>
              <div className="score-panel" aria-live="polite">
                <span className="eyebrow">Round Score</span>
                <strong>{result?.total ?? 0}/100</strong>
                <span className="score-note">
                  {result?.reason === "timeout" ? "Auto-submitted on timeout" : "Submitted"}
                </span>
              </div>
              <div className="post-actions">
                <button className="secondary-button" type="button" onClick={() => setShowFeedback((value) => !value)}>
                  {showFeedback ? "Hide Feedback" : "View Feedback"}
                </button>
                <button className="primary-button" type="button" onClick={() => startRound()}>
                  Next Principle
                </button>
              </div>
            </>
          )}
        </div>

        {isSubmitted && showFeedback ? (
          <section className="feedback-card" aria-live="polite">
            <p>{result?.feedback}</p>
          </section>
        ) : null}
      </section>

      <footer className="bottombar">
        <button className="text-button" type="button" onClick={() => setAboutOpen((value) => !value)}>
          About
        </button>
        <div className="running-score">
          <span className="eyebrow">Your Score</span>
          <strong>{cumulativeScore}</strong>
        </div>
        <button className="text-button" type="button" onClick={resetGame}>
          Reset
        </button>
      </footer>

      {aboutOpen ? (
        <aside className="about-card" aria-live="polite">
          <p>
            Choose supporting colors using your own design intuition. Scoring is based on hue distance from the
            primary color in HSL space, with complementary, triadic, and analogous relationships rewarded.
          </p>
        </aside>
      ) : null}
    </main>
  );
}
