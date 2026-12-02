const stage = document.querySelector("#stage");
const lampToggle = document.querySelector("#lamp-toggle");
const captionPanel = document.querySelector("#caption-panel");
const backButton = document.querySelector("#back-button");
const captionAccession = document.querySelector("#caption-accession");
const captionName = document.querySelector("#caption-name");
const captionLine = document.querySelector("#caption-line");
const captionTrivia = document.querySelector("#caption-trivia");

const shelfSource = "models/shelf-optimized.glb";
const litShelfSource = "models/shelf-lit.glb";
let panelCloseHandler;

function currentShelfSource() {
  return document.documentElement.dataset.theme === "night" ? litShelfSource : shelfSource;
}

const figurines = {
  "fig-01": {
    accession: "#fig-01",
    name: "Prili",
    identity: "A patient keeper of small promises.",
    trivia: [
      "She carries a maple leaf for luck.",
      "Her shelf is always the first one dusted."
    ],
    source: "models/fig-01-optimized.glb"
  },
  "fig-02": {
    accession: "#fig-02",
    name: "Ani",
    identity: "Character notes coming soon.",
    trivia: [],
    source: "models/fig-02-optimized.glb"
  },
  "fig-03": {
    accession: "#fig-03",
    name: "Sora",
    identity: "Character notes coming soon.",
    trivia: [],
    source: "models/fig-03-optimized.glb"
  },
  "fig-04": {
    accession: "#fig-04",
    name: "Yukari",
    identity: "Character notes coming soon.",
    trivia: [],
    source: "models/fig-04-optimized.glb"
  }
};

function showCaption(id) {
  const figurine = figurines[id];
  if (!figurine) {
    console.error(`No figurine data found for "${id}".`);
    return;
  }

  stage.src = figurine.source;
  stage.classList.add("is-inspecting");
  stage.cameraOrbit = "0deg 75deg 120%";
  captionAccession.textContent = figurine.accession;
  captionName.textContent = figurine.name;
  captionLine.textContent = figurine.identity;
  captionTrivia.replaceChildren(
    ...figurine.trivia.map((item) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = item;
      return paragraph;
    })
  );

  if (panelCloseHandler) {
    captionPanel.removeEventListener("transitionend", panelCloseHandler);
    panelCloseHandler = undefined;
  }
  captionPanel.hidden = false;
  requestAnimationFrame(() => captionPanel.classList.add("is-open"));
  document.querySelector(`[data-fig="${id}"]`)?.setAttribute("data-visited", "true");
}

function showShelf() {
  captionPanel.classList.remove("is-open");
  stage.src = currentShelfSource();
  stage.classList.remove("is-inspecting");
  stage.cameraOrbit = "0deg 75deg 120%";

  panelCloseHandler = (event) => {
    if (event.propertyName !== "transform") {
      return;
    }
    captionPanel.hidden = true;
    captionPanel.removeEventListener("transitionend", panelCloseHandler);
    panelCloseHandler = undefined;
  };

  if (getComputedStyle(captionPanel).transitionDuration === "0s") {
    captionPanel.hidden = true;
    panelCloseHandler = undefined;
  } else {
    captionPanel.addEventListener("transitionend", panelCloseHandler);
  }
}

function toggleLamp() {
  const isNight = document.documentElement.dataset.theme === "night";
  document.documentElement.dataset.theme = isNight ? "day" : "night";
  if (!stage.classList.contains("is-inspecting")) {
    stage.src = currentShelfSource();
  }
  updateEnvironment();
  fadeExposure(isNight ? 1 : 0.55);
  setParticles();
  lampToggle.setAttribute("aria-pressed", String(!isNight));
  lampToggle.title = isNight ? "Turn lamp on (night)" : "Turn lamp off (day)";
}

async function updateEnvironment() {
  const theme = document.documentElement.dataset.theme;
  const image = theme === "night" ? "img/hdri-night.hdr" : "img/hdri-day.hdr";
  try {
    const response = await fetch(image, { method: "HEAD" });
    if (document.documentElement.dataset.theme !== theme) return;
    if (!response.ok) {
      console.warn(`Could not load ${image} (${response.status}); using default lighting and background.`);
      stage.removeAttribute("environment-image");
      stage.removeAttribute("skybox-image");
      return;
    }
    stage.environmentImage = image;
    stage.skyboxImage = image;
  } catch (error) {
    console.error(`Could not check ${image}; using default lighting and background.`, error);
    if (document.documentElement.dataset.theme === theme) {
      stage.removeAttribute("environment-image");
      stage.removeAttribute("skybox-image");
    }
  }
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Ease exposure over the same 900ms as the theme variables; cut if reduced motion.
let exposureFrame;
function fadeExposure(target) {
  cancelAnimationFrame(exposureFrame);
  const start = Number(stage.exposure);
  const duration = reducedMotion.matches ? 0 : 900;
  const t0 = performance.now();
  const step = (now) => {
    const t = duration === 0 ? 1 : Math.min((now - t0) / duration, 1);
    stage.exposure = start + (target - start) * t;
    if (t < 1) exposureFrame = requestAnimationFrame(step);
  };
  exposureFrame = requestAnimationFrame(step);
}

const dustCanvas = document.querySelector("#dust");
const dustCtx = dustCanvas.getContext("2d");
const particleTokens = getComputedStyle(document.documentElement);
const particleNumber = (name) => parseFloat(particleTokens.getPropertyValue(name));
const particleSettings = {
  day: {
    count: Math.floor(particleNumber("--dust-count-min") + Math.random() *
      (particleNumber("--dust-count-max") - particleNumber("--dust-count-min") + 1)),
    radiusMin: particleNumber("--dust-radius-min"),
    radiusMax: particleNumber("--dust-radius-max"),
    opacityMin: particleNumber("--dust-opacity-min"),
    opacityMax: particleNumber("--dust-opacity-max")
  },
  night: {
    count: particleNumber("--orb-count"),
    radiusMin: particleNumber("--orb-radius-min"),
    radiusMax: particleNumber("--orb-radius-max"),
    opacityMin: particleNumber("--orb-opacity-min"),
    opacityMax: particleNumber("--orb-opacity-max"),
    haloScale: particleNumber("--orb-halo-scale")
  }
};
const cycleMin = particleNumber("--dust-cycle-min");
const cycleMax = particleNumber("--dust-cycle-max");
let particles = [];
let particleFrame;
let particleMode;
let particleColor;

function sizeParticles() {
  const ratio = window.devicePixelRatio || 1;
  dustCanvas.width = dustCanvas.clientWidth * ratio;
  dustCanvas.height = dustCanvas.clientHeight * ratio;
  dustCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function makeParticles(settings) {
  return Array.from({ length: settings.count }, () => {
    const cycle = cycleMin + Math.random() * (cycleMax - cycleMin);
    return {
      x: Math.random(),
      y: Math.random(),
      radius: settings.radiusMin + Math.random() * (settings.radiusMax - settings.radiusMin),
      opacity: settings.opacityMin + Math.random() * (settings.opacityMax - settings.opacityMin),
      driftX: (Math.random() - 0.5) * 0.7,
      driftY: -0.15 - Math.random() * 0.25,
      sway: 4 + Math.random() * 6,
      cycle,
      phase: Math.random() * cycle
    };
  });
}

function drawParticles(now) {
  const w = dustCanvas.clientWidth;
  const h = dustCanvas.clientHeight;
  dustCtx.clearRect(0, 0, w, h);
  if (w === 0 || h === 0) {
    particleFrame = requestAnimationFrame(drawParticles);
    return;
  }
  const seconds = now / 1000;
  for (const particle of particles) {
    const age = (seconds + particle.phase) % particle.cycle;
    const sway = Math.sin(age / particle.cycle * Math.PI * 2) * particle.sway;
    const x = ((particle.x * w + particle.driftX * seconds + sway) % w + w) % w;
    const y = ((particle.y * h + particle.driftY * seconds) % h + h) % h;
    const fade = Math.sin(age / particle.cycle * Math.PI);
    dustCtx.globalAlpha = particle.opacity * fade;
    if (particleMode === "night") {
      const halo = dustCtx.createRadialGradient(x, y, 0, x, y,
        particle.radius * particleSettings.night.haloScale);
      halo.addColorStop(0, particleColor);
      halo.addColorStop(1, "transparent");
      dustCtx.fillStyle = halo;
      dustCtx.beginPath();
      dustCtx.arc(x, y, particle.radius * particleSettings.night.haloScale, 0, Math.PI * 2);
      dustCtx.fill();
    }
    dustCtx.fillStyle = particleColor;
    dustCtx.beginPath();
    dustCtx.arc(x, y, particle.radius, 0, Math.PI * 2);
    dustCtx.fill();
  }
  particleFrame = requestAnimationFrame(drawParticles);
}

function setParticles() {
  cancelAnimationFrame(particleFrame);
  dustCtx.clearRect(0, 0, dustCanvas.clientWidth, dustCanvas.clientHeight);
  if (reducedMotion.matches || document.hidden) {
    return;
  }
  particleMode = document.documentElement.dataset.theme === "night" ? "night" : "day";
  particleColor = getComputedStyle(document.documentElement)
    .getPropertyValue(particleMode === "night" ? "--light-hot" : "--light-warm").trim();
  particles = makeParticles(particleSettings[particleMode]);
  particleFrame = requestAnimationFrame(drawParticles);
}

sizeParticles();
setParticles();
window.addEventListener("resize", sizeParticles);
document.addEventListener("visibilitychange", setParticles);
reducedMotion.addEventListener("change", setParticles);

document.querySelectorAll(".hotspot").forEach((hotspot) => {
  hotspot.addEventListener("click", () => showCaption(hotspot.dataset.fig));
});

backButton.addEventListener("click", showShelf);
lampToggle.addEventListener("click", toggleLamp);

let pointerStart;
stage.addEventListener("pointerdown", (event) => {
  pointerStart = { x: event.clientX, y: event.clientY };
});
stage.addEventListener("click", (event) => {
  if (stage.src !== currentShelfSource() || !stage.loaded ||
      event.composedPath().some((element) => element instanceof HTMLButtonElement)) {
    return;
  }
  if (!pointerStart || Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6) {
    return;
  }
  const materialName = stage.materialFromPoint(event.clientX, event.clientY)?.name;
  if (materialName === "shelf-lamp" || materialName === "shelf-lamp-shade") {
    toggleLamp();
  }
});

stage.addEventListener("error", (event) => {
  console.error("Could not load the 3D model or lighting.", event.detail);
});
updateEnvironment();
