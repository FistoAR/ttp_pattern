/********** AVAILABLE OPTIONS **********/
const options = {
  lid: ["White", "Transparency"],
  tub: ["White", "Transparency", "Black"],
};

/********** PART MATERIAL NAMES **********/
const PART_MATERIALS = {
  lid: ["Top"],
  tub: ["Bottom", "Bottom1"],
};

/********** CONFIG **********/
const BASE_URL = "https://terratechpacks.com/App_3D/Patterns/";
const MODEL_CATEGORIES = {
  Round: [
    { name: "120ml Round Container", path: "./assets/terra_tech_models/logo_120 ml round.glb" },
    { name: "500ml Round Container", path: "./assets/terra_tech_models/logo_500ml round container.glb" },
  ],
  Biryani: [
    { name: "500ml Rectangular Container", path: "./assets/terra_tech_models/logo_500ml rectangular container .glb" },
  ],
  Square: [
    { name: "500gms/450ml Container", path: "./assets/terra_tech_models/logo_500gms450ml container.glb" },
  ],
  "Sweet Boxes": [
    { name: "250gms Sweet Box", path: "./assets/terra_tech_models/logo_250 gms sweet.glb" },
  ],
  "TE Sweet Boxes": [
    { name: "250gms Sweet BoxTE", path: "./assets/terra_tech_models/logo_250_gms_te_sb.glb" },
  ],
};

const PATTERN_MATERIAL_NAME = "Bottom";
const LOGO_MATERIAL_NAME = "Logo";

/********** STATE **********/
const state = {
  selectedIndex: 0,
  thumbnails: [],
  modelViewers: [],
  patternUrl: null,
  logoDataUrl: null,
  patternCycleTimer: null,
};

/********** ELEMENTS **********/
const thumbGrid = document.getElementById("thumbGrid");
const mainViewer = document.getElementById("mainViewer");
const mainModelTitle = document.getElementById("mainModelTitle");
const logoInput = document.getElementById("logoUpload");
const partSelect = document.getElementById("partSelect");
const colorOptions = document.getElementById("colorOptions");

/********** UTILS **********/
function resolvePatternUrl(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (!s) return null;
  if (s.startsWith("http://") || s.startsWith("https://")) return s;
  if (s.startsWith("/")) return location.origin + s;
  return BASE_URL + encodeURIComponent(s);
}

function delay(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

/********** UPDATE MATERIAL COLOR **********/
function updateMaterialColor(part, color) {
  if (!mainViewer || !mainViewer.model) {
    if (mainViewer) {
      mainViewer.addEventListener("load", () => updateMaterialColor(part, color), { once: true });
    }
    return;
  }

  const materialNames = PART_MATERIALS[part] || [];
  const factors = {
    white: [1, 1, 1, 1],
    black: [0, 0, 0, 1],
    transparency: [1, 1, 1, 0.3],
  };

  const colorKey = String(color).toLowerCase();
  const factor = factors[colorKey];
  if (!factor) return console.warn(`Unknown color: ${color}`);

  materialNames.forEach((name) => {
    const mat = mainViewer.model.materials.find((m) => m.name === name);
    if (!mat) return console.warn(`Material '${name}' not found`);
    mat.alphaMode = colorKey === "transparency" ? "BLEND" : "OPAQUE";
    mat.doubleSided = true;
    try { mat.pbrMetallicRoughness.setBaseColorFactor(factor); } 
    catch (err) { console.error("Failed to set color on", name, err); }
  });
}

/********** RENDER OPTIONS **********/
function renderOptions(part) {
  colorOptions.innerHTML = "";
  if (!options[part]) return;
  options[part].forEach((color, idx) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "color";
    input.value = color.toLowerCase();
    if (idx === 0) input.checked = true;
    input.addEventListener("change", () => updateMaterialColor(part, input.value));
    label.append(input, " " + color);
    colorOptions.appendChild(label);
  });
  updateMaterialColor(part, options[part][0].toLowerCase());
}

function updatePart(part) { if (options[part]) renderOptions(part); }

/********** THUMBNAILS **********/
function initThumbnails() {
  if (!thumbGrid) return;
  thumbGrid.innerHTML = "";
  let modelIndex = 0;

  Object.entries(MODEL_CATEGORIES).forEach(([category, models]) => {
    const categoryDiv = document.createElement("div");
    categoryDiv.className = "category-section";
    const categoryTitle = document.createElement("h4");
    categoryTitle.textContent = category;
    categoryDiv.appendChild(categoryTitle);

    const categoryGrid = document.createElement("div");
    categoryGrid.className = "category-grid";

    models.forEach((model) => {
      const card = document.createElement("div");
      card.className = "thumb-card";
      card.dataset.index = modelIndex;

      const mv = document.createElement("model-viewer");
      mv.src = model.path;
      mv.alt = model.name;
      mv.disableZoom = true;
      mv.cameraControls = true;
      mv.reveal = "auto";
      mv.interactionPrompt = "none";
      mv.style.pointerEvents = "none";

      const label = document.createElement("div");
      label.className = "thumb-label";
      label.textContent = model.name;

      card.appendChild(mv);
      card.appendChild(label);
      categoryGrid.appendChild(card);

      state.thumbnails.push({ card, name: model.name, path: model.path });
      state.modelViewers.push(mv);

      card.addEventListener("click", () => selectModel(Number(card.dataset.index)));
      modelIndex++;
    });

    categoryDiv.appendChild(categoryGrid);
    thumbGrid.appendChild(categoryDiv);
  });

  markSelectedThumbnail(0);
}

function markSelectedThumbnail(index) {
  state.thumbnails.forEach((t, i) => t.card.classList.toggle("selected", i === index));
}

/********** MODEL SELECTION **********/
function selectModel(index) {
  if (index < 0 || index >= state.thumbnails.length) return;
  state.selectedIndex = index;
  const { name, path } = state.thumbnails[index];
  if (!mainViewer) return;

  const encoded = encodeURI(path) + (path.includes("?") ? "&" : "?") + "t=" + Date.now();
  mainViewer.src = encoded;
  mainViewer.alt = name;
  mainModelTitle.textContent = name;

  markSelectedThumbnail(index);

  mainViewer.addEventListener("load", async () => {
    if (state.patternUrl) await applyPatternToAll(state.patternUrl);
    if (state.logoDataUrl) await tryApplyMaterialTexture(mainViewer, LOGO_MATERIAL_NAME, state.logoDataUrl);
    updatePart(partSelect.value);
  }, { once: true });
}

/********** FETCH CATEGORIES & PATTERNS **********/
async function fetchCategories() {
  try {
    const res = await fetch("https://terratechpacks.com/App_3D/category_fetch.php");
    const json = await res.json();
    return (json.status === "success" && Array.isArray(json.data)) ? json.data : [];
  } catch (err) {
    console.error("Failed to fetch categories:", err);
    return [];
  }
}

// Fetch Patterns by Category with categoryName as a parameter
async function fetchPatternsByCategory(categoryName) {
  if (!categoryName) return [];

  try {
    const formData = new FormData();
    formData.append("category_name", categoryName);
    const res = await fetch("https://terratechpacks.com/App_3D/pattern_url.php", { method: "POST", body: formData });
    const json = await res.json();
    // Check if data is valid and return the patterns that match the selected category
    if (json.status === "success" && Array.isArray(json.data)) {
      return json.data.filter(p => p.category_name.toLowerCase() === categoryName.toLowerCase());
    }
    return [];
  } catch (err) {
    console.error(`Failed to fetch patterns for category: ${categoryName}`, err);
    return [];
  }
}

// Initialize Category Accordion with lazy loading
async function initCategoryAccordion() {
  const accordion = document.querySelector(".accordion");
  if (!accordion) return;

  const categories = await fetchCategories();
  let allPatterns = [];  // Array to store all patterns from all categories

  // Loop through each category to fetch patterns and collect them
  for (const cat of categories) {
    const patterns = await fetchPatternsByCategory(cat.category);
    patterns.forEach((p) => {
      const patternUrl = resolvePatternUrl(p.pattern_url);
      allPatterns.push(patternUrl);  // Collect all patterns
    });

    // Create accordion items for each category
    const li = document.createElement("li");

    const header = document.createElement("div");
    header.className = "accordion-header";
    header.innerHTML = `<span><i class="fa-solid fa-image"></i> ${cat.category}</span><i class="fa-solid fa-angle-down drop"></i>`;

    const content = document.createElement("div");
    content.className = "accordion-content patternContainer";
    content.style.maxHeight = "0px";
    content.style.overflow = "hidden";
    content.style.transition = "max-height 0.3s ease";

    li.appendChild(header);
    li.appendChild(content);
    accordion.appendChild(li);

    header.addEventListener("click", async () => {
      const isOpen = header.classList.contains("active");

      document.querySelectorAll(".accordion-header").forEach((h) => {
        if (h !== header) {
          h.classList.remove("active");
          const c = h.nextElementSibling;
          if (c) c.style.maxHeight = "0px";
          const drop = h.querySelector(".drop");
          if (drop) drop.className = "fa-solid fa-angle-down drop";
        }
      });

      if (isOpen) {
        header.classList.remove("active");
        content.style.maxHeight = "0px";
        header.querySelector(".drop").className = "fa-solid fa-angle-down drop";
      } else {
        header.classList.add("active");

        if (!content.dataset.loaded) {
          content.innerHTML = "";

          if (patterns.length) {
            // If patterns are available, display them
            patterns.forEach((p) => {
              const patternUrl = resolvePatternUrl(p.pattern_url);
              const sw = document.createElement("div");
              sw.className = "pattern-swatch";
              sw.style.backgroundImage = `url('${patternUrl}')`;
              sw.title = `${p.category_name} - ${p.id}`;
              sw.addEventListener("click", () => {
                stopPatternCycle();
                applyPatternToAll(p.pattern_url);
              });
              content.appendChild(sw);
            });

            content.dataset.loaded = "true";
            content.style.maxHeight = content.scrollHeight + "px";
            header.querySelector(".drop").className = "fa-solid fa-angle-up drop";
          } else {
            // If no patterns are available for this category, display a message
            const noPattern = document.createElement("div");
            noPattern.textContent = "No patterns available for this category";
            noPattern.style.padding = "10px";
            content.appendChild(noPattern);
            content.dataset.loaded = "true";  // Mark this content as loaded
            content.style.maxHeight = content.scrollHeight + "px";
            header.querySelector(".drop").className = "fa-solid fa-angle-up drop";
          }
        } else {
          content.style.maxHeight = content.scrollHeight + "px";
          header.querySelector(".drop").className = "fa-solid fa-angle-up drop";
        }
      }
    });
  }

  // After collecting all patterns, start the pattern cycle for all of them
  if (allPatterns.length > 0) {
    startPatternCycle(allPatterns, 4000);  // Start the cycle with a 3000ms interval
  } else {
    console.warn("No patterns found to start the cycle.");
  }
}

// ================== EXPORT ==================
 
const exportBtn = document.getElementById("exportBtn");
const exportFormat = document.getElementById("exportFormat");
 
exportBtn.addEventListener("click", async () => {
  const format = exportFormat.value;
  const modelName = mainModelTitle.textContent.replace(/\s+/g, "_");
 
  if (!mainViewer) return;
 
  try {
    const dataUrl = await mainViewer.toDataURL();
    if (format === "pdf") {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "landscape" });
      const imgProps = pdf.getImageProperties(dataUrl);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      pdf.addImage(dataUrl, "PNG", 0, 0, pdfWidth, pdfHeight);
      pdf.save(`${modelName}.pdf`);
    } else {
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `${modelName}.${format}`;
      link.click();
    }
  } catch (err) {
    console.error("Export failed:", err);
  }
});


/********** PATTERN CYCLE **********/
function startPatternCycle(patternUrls = [], interval = 4000) {
  stopPatternCycle();  // Stop any ongoing cycle first

  if (!patternUrls.length) {
    console.warn("No patterns provided for the cycle");
    return;
  }

  let idx = 0;
  state.patternCycleTimer = setInterval(() => {
    const patternUrl = `${patternUrls[idx % patternUrls.length]}?t=${Date.now()}`;
    applyPatternToAll(patternUrl);

    // Highlight the current pattern swatch during the cycle
    const currentBaseUrl = resolvePatternUrl(patternUrls[idx % patternUrls.length]);

    // Update the selected swatch (blue border)
    document.querySelectorAll(".pattern-swatch").forEach((sw) => {
      const bg = sw.style.backgroundImage.replace(/^url\(["']?|["']?\)$/g, "");
      sw.classList.toggle("selected", bg === currentBaseUrl);
    });

    idx++;
  }, interval);
}


function stopPatternCycle() {
  if (state.patternCycleTimer) {
    console.log("Stopping pattern cycle");
    clearInterval(state.patternCycleTimer);
    state.patternCycleTimer = null;
  }
}

/********** APPLY PATTERN TO ALL VIEWERS **********/
async function applyPatternToAll(patternUrl) {
  if (!patternUrl) return;

  // Prepare base and cache-busted URLs
  const baseUrl = /^https?:\/\//i.test(patternUrl) ? patternUrl : `${BASE_URL}${patternUrl}`;
  const separator = baseUrl.includes('?') ? '&' : '?';
  const fullUrl = `${baseUrl}${separator}t=${Date.now()}`;

  state.patternUrl = baseUrl; // Save base URL for accurate future comparison

  console.log("Applying pattern:", fullUrl);

  // Update pattern swatch selection
  document.querySelectorAll(".pattern-swatch").forEach((sw) => {
    const bg = sw.style.backgroundImage.replace(/^url\(["']?|["']?\)$/g, ""); // remove url() wrapper
    sw.classList.toggle("selected", bg === baseUrl);
  });

  const viewers = Array.from(new Set([...(state.modelViewers || []), mainViewer].filter(Boolean)));
  await Promise.all(viewers.map((viewer) => tryApplyMaterialTexture(viewer, PATTERN_MATERIAL_NAME, fullUrl)));
}





/********** TRY APPLY MATERIAL TEXTURE **********/
async function tryApplyMaterialTexture(viewer, materialName, textureUrl) {
  if (!viewer || !textureUrl) return;
  if (!viewer.model) await new Promise((res) => viewer.addEventListener("load", res, { once: true }));

  const mat = viewer.model.materials?.find((m) => m.name === materialName);
  if (!mat) return console.warn(`Material "${materialName}" not found`);

  const tex = await viewer.createTexture(encodeURI(textureUrl));
  mat.pbrMetallicRoughness.baseColorTexture.setTexture(tex);
  try { mat.pbrMetallicRoughness.baseColorTexture.texture.sampler.setWrapMode("REPEAT"); } catch (_) {}
}


/********** LOGO UPLOAD **********/
if (logoInput) {
  logoInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      state.logoDataUrl = e.target.result;
      const viewers = Array.from(new Set([...(state.modelViewers || []), mainViewer].filter(Boolean)));
      await Promise.all(viewers.map((v) => tryApplyMaterialTexture(v, LOGO_MATERIAL_NAME, state.logoDataUrl)));
    };
    reader.readAsDataURL(file);
  });
}

/********** INIT **********/
document.addEventListener("DOMContentLoaded", () => {
  initThumbnails();
  initCategoryAccordion();

  if (mainViewer && !state.modelViewers.includes(mainViewer)) state.modelViewers.push(mainViewer);

  if (partSelect) {
    partSelect.value = "tub";
    updatePart("tub");
    partSelect.addEventListener("change", () => updatePart(partSelect.value));
  }

  state.modelViewers.forEach((viewer) => {
    if (!viewer.model) viewer.addEventListener("load", () => updateMaterialColor("tub", "white"), { once: true });
    else updateMaterialColor("tub", "white");
  });
});
