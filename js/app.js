(() => {
  const STORAGE_KEY = "moscow_guide_route_v1";
  const IMG_CACHE_KEY = "moscow_guide_wiki_imgs_v2";

  const state = {
    search: "",
    category: "Все",
    freeOnly: false,
    routeIds: loadRoute(),
    openModalPlaceId: null
  };

  // DOM Elements
  const placesGrid = document.getElementById("placesGrid");
  const categoryFilters = document.getElementById("categoryFilters");
  const searchInput = document.getElementById("searchInput");
  const freeOnlyToggle = document.getElementById("freeOnlyToggle");
  const resultsMeta = document.getElementById("resultsMeta");
  const freeCountStat = document.getElementById("freeCountStat");
  const routeCount = document.getElementById("routeCount");
  const curatedRoutesGrid = document.getElementById("curatedRoutesGrid");

  // Modal & Drawer
  const placeModal = document.getElementById("placeModal");
  const modalBody = document.getElementById("modalBody");
  const closeModalBtn = document.getElementById("closeModal");
  const routeDrawer = document.getElementById("routeDrawer");
  const openRouteDrawerBtn = document.getElementById("openRouteDrawer");
  const closeDrawerBtn = document.getElementById("closeDrawer");
  const routeList = document.getElementById("routeList");
  const clearRouteBtn = document.getElementById("clearRouteBtn");
  const showOnMapBtn = document.getElementById("showOnMapBtn");

  // Mobile Nav
  const navToggle = document.getElementById("navToggle");
  const mainNav = document.getElementById("mainNav");

  // Map variables
  let map = null;
  let markersLayer = null;
  let routeLine = null;

  function loadRoute() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!Array.isArray(saved)) return [];
      const validIds = new Set(PLACES.map((p) => p.id));
      return saved.filter((id) => Number.isInteger(id) && validIds.has(id));
    } catch {
      return [];
    }
  }

  function saveRoute() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.routeIds));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getFilteredPlaces() {
    const q = state.search.trim().toLowerCase();
    return PLACES.filter((place) => {
      const matchesCat = state.category === "Все" || place.category === state.category;
      const matchesFree = !state.freeOnly || place.isFree;
      const matchesQuery =
        !q ||
        place.name.toLowerCase().includes(q) ||
        place.shortDesc.toLowerCase().includes(q) ||
        place.metro.toLowerCase().includes(q) ||
        place.category.toLowerCase().includes(q);
      return matchesCat && matchesFree && matchesQuery;
    });
  }

  function renderCategories() {
    const categories = ["Все", ...new Set(PLACES.map((p) => p.category))];
    categoryFilters.innerHTML = categories
      .map(
        (cat) => `
        <button
          type="button"
          class="chip ${state.category === cat ? "active" : ""}"
          role="tab"
          aria-selected="${state.category === cat}"
          data-category="${cat}">
          ${cat}
        </button>`
      )
      .join("");
  }

  function renderPlaces() {
    const filtered = getFilteredPlaces();
    resultsMeta.textContent = `Показано ${filtered.length} из ${PLACES.length} мест`;

    if (filtered.length === 0) {
      placesGrid.innerHTML = `
        <div class="empty-state">
          <p>По вашему запросу ничего не найдено. Попробуйте изменить фильтры или очистить поиск.</p>
        </div>`;
      return;
    }

    placesGrid.innerHTML = filtered
      .map((place) => {
        const inRoute = state.routeIds.includes(place.id);
        return `
        <article class="place-card">
          <div class="place-media">
            ${place.image ? `<img src="${place.image}" alt="${place.alt}" loading="lazy" onerror="this.style.display='none'">` : ""}
            <span class="place-cat">${place.category}</span>
            <span class="place-price-tag ${place.isFree ? "free" : ""}">${place.price}</span>
          </div>
          <div class="place-body">
            <h3>${place.name}</h3>
            <p class="place-desc">${place.shortDesc}</p>
            <div class="place-meta">
              <span><strong>Метро:</strong> ${place.metro}</span>
              <span><strong>Время:</strong> ${place.hours}</span>
            </div>
            <div class="place-actions">
              <button type="button" class="btn btn-outline btn-sm" data-action="details" data-id="${place.id}">Подробнее</button>
              <button type="button" class="btn ${inRoute ? "btn-primary" : "btn-outline"} btn-sm" data-action="toggle-route" data-id="${place.id}">
                ${inRoute ? "✓ В маршруте" : "+ В маршрут"}
              </button>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  function renderCuratedRoutes() {
    curatedRoutesGrid.innerHTML = CURATED_ROUTES.map((route) => {
      const stops = route.placeIds
        .map((id) => PLACES.find((p) => p.id === id)?.name)
        .filter(Boolean);
      return `
        <article class="route-card">
          <span class="route-card-meta">${route.duration}</span>
          <h3>${route.title}</h3>
          <p>${route.description}</p>
          <ol class="route-stops">
            ${stops.map((name) => `<li>${name}</li>`).join("")}
          </ol>
          <button type="button" class="btn btn-primary btn-sm" data-apply-route="${route.id}">
            Загрузить этот маршрут
          </button>
        </article>`;
    }).join("");
  }

  function renderRouteDrawer() {
    routeCount.textContent = state.routeIds.length;
    if (state.routeIds.length === 0) {
      routeList.innerHTML = `<p style="color: var(--text-muted);">Вы пока не добавили ни одного места. Нажмите «+ В маршрут» на карточке или выберите готовый маршрут.</p>`;
      return;
    }

    routeList.innerHTML = state.routeIds
      .map((id, idx) => {
        const place = PLACES.find((p) => p.id === id);
        if (!place) return "";
        return `
          <div class="drawer-item">
            <span><strong>${idx + 1}.</strong> ${place.name}</span>
            <button type="button" data-remove-route="${place.id}" aria-label="Удалить ${place.name} из маршрута">✕</button>
          </div>`;
      })
      .join("");
  }

  function openPlaceModal(id) {
    const place = PLACES.find((p) => p.id === id);
    if (!place) return;
    state.openModalPlaceId = id;
    const inRoute = state.routeIds.includes(place.id);

    modalBody.innerHTML = `
      ${place.image ? `<img class="modal-hero" src="${place.image}" alt="${place.alt}" onerror="this.style.display='none'">` : ""}
      <div class="modal-content">
        <p class="eyebrow">${place.category}</p>
        <h2 id="modalTitle">${place.name}</h2>
        <p>${place.fullDesc}</p>
        <div class="modal-info-grid">
          <div><strong>Метро:</strong><br>${place.metro}</div>
          <div><strong>Режим работы:</strong><br>${place.hours}</div>
          <div><strong>Стоимость:</strong><br>${place.price}</div>
        </div>
        <div class="modal-tip"><strong>Совет:</strong> ${place.tip}</div>
        <button type="button" class="btn ${inRoute ? "btn-outline" : "btn-primary"}" data-modal-toggle="${place.id}">
          ${inRoute ? "Убрать из маршрута" : "Добавить в мой маршрут"}
        </button>
      </div>`;

    placeModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeOverlays() {
    placeModal.hidden = true;
    routeDrawer.hidden = true;
    state.openModalPlaceId = null;
    document.body.style.overflow = "";
  }

  function toggleRouteItem(id) {
    if (state.routeIds.includes(id)) {
      state.routeIds = state.routeIds.filter((item) => item !== id);
    } else {
      state.routeIds.push(id);
    }
    saveRoute();
    renderPlaces();
    renderRouteDrawer();
    updateMap();
  }

  function initMap() {
    if (typeof L === "undefined") return;
    map = L.map("map", { scrollWheelZoom: false }).setView([55.7512, 37.6184], 12);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(map);
    markersLayer = L.layerGroup().addTo(map);
    updateMap();
  }

  function updateMap() {
    if (!map || !markersLayer) return;
    markersLayer.clearLayers();
    if (routeLine) {
      map.removeLayer(routeLine);
      routeLine = null;
    }

    PLACES.forEach((place) => {
      const inRoute = state.routeIds.includes(place.id);
      const marker = L.circleMarker(place.coords, {
        radius: inRoute ? 10 : 7,
        fillColor: inRoute ? "#9E2A2B" : "#2D5A88",
        color: "#ffffff",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92
      }).addTo(markersLayer);

      marker.bindPopup(`
        <strong>${place.name}</strong><br>
        <small>${place.metro} • ${place.price}</small>
      `);
    });

    const routeCoords = state.routeIds
      .map((id) => PLACES.find((p) => p.id === id)?.coords)
      .filter(Boolean);

    if (routeCoords.length > 1) {
      routeLine = L.polyline(routeCoords, {
        color: "#9E2A2B",
        weight: 4,
        dashArray: "8, 8"
      }).addTo(map);
    }
  }

  function focusRouteOnMap() {
    if (!map) return;
    const routeCoords = state.routeIds
      .map((id) => PLACES.find((p) => p.id === id)?.coords)
      .filter(Boolean);

    if (routeCoords.length > 1) {
      map.fitBounds(L.latLngBounds(routeCoords), { padding: [45, 45] });
    } else if (routeCoords.length === 1) {
      map.setView(routeCoords[0], 14);
    } else {
      map.setView([55.7512, 37.6184], 12);
    }
  }

  function applyPlaceImages(imgMap) {
    PLACES.forEach((place) => {
      if (imgMap[place.id]) {
        place.image = imgMap[place.id];
      }
    });
    const heroImg = document.getElementById("heroImage");
    if (heroImg && imgMap[1]) {
      const revealHero = () => heroImg.classList.add("loaded");
      heroImg.addEventListener("load", revealHero, { once: true });
      heroImg.src = imgMap[1];
      if (heroImg.complete && heroImg.naturalWidth > 0) {
        revealHero();
      }
    }
    renderPlaces();
    if (state.openModalPlaceId !== null && !placeModal.hidden) {
      openPlaceModal(state.openModalPlaceId);
    }
  }

  async function loadWikipediaImages() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(IMG_CACHE_KEY));
      if (cached && Object.keys(cached).length > 0) {
        applyPlaceImages(cached);
        return;
      }
    } catch {
      // Ignore cache errors
    }

    const imgMap = {};
    const titleToIds = new Map();
    PLACES.forEach((place) => {
      if (!place.wikiTitle) return;
      const key = place.wikiTitle.trim();
      if (!titleToIds.has(key)) titleToIds.set(key, []);
      titleToIds.get(key).push(place.id);
    });

    const titles = Array.from(titleToIds.keys());
    const batchSize = 25;

    for (let i = 0; i < titles.length; i += batchSize) {
      const chunk = titles.slice(i, i + batchSize);
      try {
        const url =
          "https://ru.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&pithumbsize=500&titles=" +
          encodeURIComponent(chunk.join("|"));
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const query = data?.query;
        if (!query?.pages) continue;

        const normMap = new Map();
        (query.normalized || []).forEach((n) => normMap.set(n.to, n.from));
        const redirMap = new Map();
        (query.redirects || []).forEach((r) => redirMap.set(r.to, r.from));

        Object.values(query.pages).forEach((page) => {
          const src = page?.thumbnail?.source;
          if (!src || !page.title) return;
          if (src.toLowerCase().endsWith(".svg.png") || src.toLowerCase().endsWith(".svg")) return;

          let originalTitle = page.title;
          if (redirMap.has(originalTitle)) originalTitle = redirMap.get(originalTitle);
          if (normMap.has(originalTitle)) originalTitle = normMap.get(originalTitle);

          const matchedIds = titleToIds.get(originalTitle) || titleToIds.get(page.title) || [];
          matchedIds.forEach((id) => {
            imgMap[id] = src;
          });
        });
      } catch {
        // Fallback gradient remains visible if offline
      }
    }

    if (Object.keys(imgMap).length > 0) {
      try {
        sessionStorage.setItem(IMG_CACHE_KEY, JSON.stringify(imgMap));
      } catch {
        // Ignore storage quota errors
      }
      applyPlaceImages(imgMap);
    }
  }

  // Event Listeners
  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderPlaces();
  });

  freeOnlyToggle.addEventListener("change", (e) => {
    state.freeOnly = e.target.checked;
    renderPlaces();
  });

  categoryFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-category]");
    if (!btn) return;
    state.category = btn.dataset.category;
    renderCategories();
    renderPlaces();
  });

  placesGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === "details") openPlaceModal(id);
    if (btn.dataset.action === "toggle-route") toggleRouteItem(id);
  });

  modalBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-modal-toggle]");
    if (!btn) return;
    const id = Number(btn.dataset.modalToggle);
    toggleRouteItem(id);
    openPlaceModal(id);
  });

  curatedRoutesGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-apply-route]");
    if (!btn) return;
    const route = CURATED_ROUTES.find((r) => r.id === btn.dataset.applyRoute);
    if (!route) return;
    state.routeIds = [...route.placeIds];
    saveRoute();
    renderPlaces();
    renderRouteDrawer();
    updateMap();
    routeDrawer.hidden = false;
    document.body.style.overflow = "hidden";
  });

  routeList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-route]");
    if (!btn) return;
    toggleRouteItem(Number(btn.dataset.removeRoute));
  });

  openRouteDrawerBtn.addEventListener("click", () => {
    routeDrawer.hidden = false;
    document.body.style.overflow = "hidden";
  });

  clearRouteBtn.addEventListener("click", () => {
    state.routeIds = [];
    saveRoute();
    renderPlaces();
    renderRouteDrawer();
    updateMap();
  });

  showOnMapBtn.addEventListener("click", () => {
    closeOverlays();
    focusRouteOnMap();
  });

  closeModalBtn.addEventListener("click", closeOverlays);
  closeDrawerBtn.addEventListener("click", closeOverlays);

  placeModal.addEventListener("click", (e) => {
    if (e.target === placeModal) closeOverlays();
  });
  routeDrawer.addEventListener("click", (e) => {
    if (e.target === routeDrawer) closeOverlays();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOverlays();
  });

  navToggle.addEventListener("click", () => {
    const expanded = navToggle.getAttribute("aria-expanded") === "true";
    navToggle.setAttribute("aria-expanded", String(!expanded));
    mainNav.classList.toggle("open");
  });

  // Init
  const totalCountStat = document.getElementById("totalCountStat");
  const routesCountStat = document.getElementById("routesCountStat");
  if (totalCountStat) totalCountStat.textContent = PLACES.length;
  if (routesCountStat) routesCountStat.textContent = CURATED_ROUTES.length;
  freeCountStat.textContent = PLACES.filter((p) => p.isFree).length;
  renderCategories();
  renderPlaces();
  renderCuratedRoutes();
  renderRouteDrawer();
  initMap();
  loadWikipediaImages();
})();
