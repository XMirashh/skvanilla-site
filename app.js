(function () {
  const cfg = window.SERVER_CONFIG;
  if (!cfg) return;

  // Привязка текстовых полей и ссылок из config.js
  document.title = `${cfg.serverName} — Minecraft Сервер`;

  document.querySelectorAll("[data-bind]").forEach((el) => {
    const key = el.getAttribute("data-bind");
    if (cfg[key] !== undefined) {
      el.textContent = cfg[key];
    }
  });

  document.querySelectorAll("[data-bind-href]").forEach((el) => {
    const key = el.getAttribute("data-bind-href");
    if (cfg[key]) {
      el.setAttribute("href", cfg[key]);
    }
  });

  // Toast-уведомления
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  // Копирование IP
  const copyIpBtn = document.getElementById("copy-ip-btn");
  if (copyIpBtn) {
    copyIpBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(cfg.serverIp);
        showToast(`IP скопирован: ${cfg.serverIp}`);
      } catch {
        showToast(`IP сервера: ${cfg.serverIp}`);
      }
    });
  }

  // Живой онлайн Minecraft-сервера (online / max)
  const onlinePillEl = document.getElementById("server-online-pill");
  const onlineTextEl = document.getElementById("server-online-text");

  async function fetchServerOnline() {
    const statusTarget = cfg.serverStatusAddress || cfg.serverIp;
    if (!onlineTextEl || !statusTarget) return;
    const ip = encodeURIComponent(statusTarget);

    const sources = [
      async () => {
        const res = await fetch(`https://api.mcsrvstat.us/3/${ip}`);
        if (!res.ok) throw new Error("mcsrvstat failed");
        const data = await res.json();
        return {
          online: Boolean(data.online),
          players: data.players?.online ?? 0,
          max: data.players?.max ?? 0
        };
      },
      async () => {
        const res = await fetch(`https://api.mcstatus.io/v2/status/java/${ip}`);
        if (!res.ok) throw new Error("mcstatus failed");
        const data = await res.json();
        return {
          online: Boolean(data.online),
          players: data.players?.online ?? 0,
          max: data.players?.max ?? 0
        };
      }
    ];

    for (const load of sources) {
      try {
        const status = await load();
        if (status.online) {
          onlinePillEl?.classList.remove("is-offline");
          onlineTextEl.textContent = `${status.players}/${status.max}`;
        } else {
          onlinePillEl?.classList.add("is-offline");
          onlineTextEl.textContent = "Отключен";
        }
        return;
      } catch {
        // пробуем следующий источник
      }
    }

    onlinePillEl?.classList.add("is-offline");
    onlineTextEl.textContent = "Отключен";
  }

  fetchServerOnline();
  setInterval(fetchServerOnline, 60000);

  // ===== НАВИГАЦИЯ ПО СТРАНИЦАМ (SPA-переключение разделов) =====
  const validPages = new Set(["home", "info", "rules", "donate", "discord"]);
  const pageViews = document.querySelectorAll(".page-view[data-page]");
  const navLinks = document.querySelectorAll(".nav-link[data-nav]");

  function navigateTo(page, updateHash = true) {
    const target = validPages.has(page) ? page : "home";
    document.body.setAttribute("data-active-page", target);

    pageViews.forEach((section) => {
      section.classList.toggle("active", section.getAttribute("data-page") === target);
    });

    navLinks.forEach((link) => {
      link.classList.toggle("active", link.getAttribute("data-nav") === target);
    });

    if (updateHash && window.location.hash !== `#${target}`) {
      history.pushState(null, "", `#${target}`);
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  document.querySelectorAll("[data-go-page]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const target = el.getAttribute("data-go-page");
      navigateTo(target, true);
    });
  });

  window.addEventListener("hashchange", () => {
    const hashPage = window.location.hash.replace(/^#/, "");
    navigateTo(hashPage || "home", false);
  });

  const initialHash = window.location.hash.replace(/^#/, "");
  navigateTo(initialHash || "home", false);

  // Мобильное меню
  const burgerBtn = document.getElementById("burger-btn");
  const mainNav = document.getElementById("main-nav");
  if (burgerBtn && mainNav) {
    burgerBtn.addEventListener("click", () => {
      const open = mainNav.classList.toggle("open");
      burgerBtn.setAttribute("aria-expanded", String(open));
    });
    mainNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mainNav.classList.remove("open");
        burgerBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  // ===== ПРАВИЛА =====
  const rulesTabsEl = document.getElementById("rules-tabs");
  const rulesListEl = document.getElementById("rules-list");
  const rulesSearchEl = document.getElementById("rules-search");

  let activeRuleCat = "all";
  let ruleQuery = "";

  function renderRuleTabs() {
    const tabs = [{ id: "all", title: "Все правила" }, ...cfg.rules];
    rulesTabsEl.innerHTML = tabs
      .map(
        (cat) => `
          <button
            type="button"
            class="tab-btn ${cat.id === activeRuleCat ? "active" : ""}"
            role="tab"
            aria-selected="${cat.id === activeRuleCat}"
            data-rule-cat="${cat.id}"
          >${cat.title}</button>
        `
      )
      .join("");

    rulesTabsEl.querySelectorAll("[data-rule-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeRuleCat = btn.getAttribute("data-rule-cat");
        renderRuleTabs();
        renderRules();
      });
    });
  }

  function renderRules() {
    const q = ruleQuery.trim().toLowerCase();
    const cards = [];

    cfg.rules.forEach((cat) => {
      if (activeRuleCat !== "all" && cat.id !== activeRuleCat) return;
      cat.items.forEach((item) => {
        const haystack = `${item.code} ${item.title} ${item.text} ${item.punishment}`.toLowerCase();
        if (q && !haystack.includes(q)) return;
        cards.push({ ...item, categoryTitle: cat.title });
      });
    });

    if (!cards.length) {
      rulesListEl.innerHTML = `<div class="empty-state">По запросу «${escapeHtml(ruleQuery)}» ничего не найдено.</div>`;
      return;
    }

    rulesListEl.innerHTML = cards
      .map(
        (item) => `
          <article class="rule-card">
            <div class="rule-top">
              <span class="rule-code">§ ${escapeHtml(item.code)}</span>
              <span class="rule-cat-tag">${escapeHtml(item.categoryTitle)}</span>
            </div>
            <h3 class="rule-title">${escapeHtml(item.title)}</h3>
            <p class="rule-text">${escapeHtml(item.text)}</p>
            <div class="rule-punishment">Наказание: <strong>${escapeHtml(item.punishment)}</strong></div>
          </article>
        `
      )
      .join("");
  }

  if (rulesSearchEl) {
    rulesSearchEl.addEventListener("input", (e) => {
      ruleQuery = e.target.value;
      renderRules();
    });
  }

  renderRuleTabs();
  renderRules();

  // ===== ДОНАТ И КОРЗИНА =====
  const donateTabsEl = document.getElementById("donate-tabs");
  const donateListEl = document.getElementById("donate-list");
  const openCartBtn = document.getElementById("open-cart-btn");
  const cartCountEl = document.getElementById("cart-count");
  const cartTotalMiniEl = document.getElementById("cart-total-mini");

  let activeDonateCat = cfg.donateCategories[0]?.id || "ranks";
  const CART_STORAGE_KEY = "skvanilla_cart_v1";

  function loadCart() {
    try {
      const raw = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      // Оставляем только актуальные товары из config.js
      return raw.filter((entry) => cfg.donateItems.some((item) => item.id === entry.id));
    } catch {
      return [];
    }
  }

  let cart = loadCart();

  function saveCart() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }

  function getItemById(id) {
    return cfg.donateItems.find((item) => item.id === id);
  }

  function getCartTotals() {
    let totalSum = 0;
    let uniqueCount = cart.length;
    for (const entry of cart) {
      const item = getItemById(entry.id);
      if (item) totalSum += item.price * entry.qty;
    }
    return { uniqueCount, totalSum };
  }

  function updateCartBadge() {
    const { uniqueCount, totalSum } = getCartTotals();
    if (cartCountEl) cartCountEl.textContent = String(uniqueCount);
    if (cartTotalMiniEl) cartTotalMiniEl.textContent = `${totalSum.toFixed(2)} ₽`;
  }

  function addToCart(itemId, addQty = 1) {
    const item = getItemById(itemId);
    if (!item) return;

    const existing = cart.find((e) => e.id === itemId);

    if (item.stackable) {
      const maxQ = item.maxQuantity || 1000;
      const cleanAdd = Math.max(1, Math.min(maxQ, Math.floor(Number(addQty) || 1)));
      if (existing) {
        const nextQty = Math.min(maxQ, existing.qty + cleanAdd);
        if (nextQty === existing.qty) {
          showToast(`Максимум для «${item.name}» — ${maxQ} шт.`);
        } else {
          existing.qty = nextQty;
          showToast(`${item.name} — ${existing.qty} (${existing.qty * item.price} ${item.currency})`);
        }
      } else {
        cart.push({ id: item.id, qty: cleanAdd });
        showToast(`Добавлено: ${item.name} — ${cleanAdd} (${cleanAdd * item.price} ${item.currency})`);
      }
    } else {
      if (existing) {
        showToast(`«${item.name}» уже в корзине`);
        openCartModal();
        return;
      }
      cart.push({ id: item.id, qty: 1 });
      showToast(`«${item.name}» добавлено в корзину`);
    }

    saveCart();
    updateCartBadge();
    renderDonateItems();
  }

  function setStackQty(itemId, newQty) {
    const item = getItemById(itemId);
    const existing = cart.find((e) => e.id === itemId);
    if (!item || !existing) return;

    const maxQ = item.maxQuantity || 1000;
    const clamped = Math.max(1, Math.min(maxQ, Math.floor(Number(newQty) || 1)));
    existing.qty = clamped;
    saveCart();
    updateCartBadge();
    renderCartModalItems();
  }

  function removeFromCart(itemId) {
    cart = cart.filter((e) => e.id !== itemId);
    saveCart();
    updateCartBadge();
    renderDonateItems();
    renderCartModalItems();
  }

  function renderDonateTabs() {
    donateTabsEl.innerHTML = cfg.donateCategories
      .map(
        (cat) => `
          <button
            type="button"
            class="tab-btn ${cat.id === activeDonateCat ? "active" : ""}"
            role="tab"
            aria-selected="${cat.id === activeDonateCat}"
            data-donate-cat="${cat.id}"
          >${escapeHtml(cat.label)}</button>
        `
      )
      .join("");

    donateTabsEl.querySelectorAll("[data-donate-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeDonateCat = btn.getAttribute("data-donate-cat");
        renderDonateTabs();
        renderDonateItems();
      });
    });
  }

  function renderDonateItems() {
    const items = cfg.donateItems.filter((item) => item.category === activeDonateCat);
    donateListEl.innerHTML = items
      .map((item) => {
        const inCart = cart.find((e) => e.id === item.id);
        const maxQ = item.maxQuantity || 1000;

        const stackPickerHtml = item.stackable
          ? `
            <div class="stack-picker" data-stack-box="${escapeHtml(item.id)}">
              <div class="stack-row">
                <button type="button" class="qty-btn" data-card-dec="${escapeHtml(item.id)}" aria-label="Уменьшить">−</button>
                <input
                  type="number"
                  class="qty-input"
                  min="1"
                  max="${maxQ}"
                  value="10"
                  data-card-qty="${escapeHtml(item.id)}"
                />
                <button type="button" class="qty-btn" data-card-inc="${escapeHtml(item.id)}" aria-label="Увеличить">+</button>
              </div>
              <div class="quick-qty-row">
                <button type="button" class="quick-qty-chip" data-quick-set="${escapeHtml(item.id)}" data-val="10">10 ₽</button>
                <button type="button" class="quick-qty-chip" data-quick-set="${escapeHtml(item.id)}" data-val="50">50 ₽</button>
                <button type="button" class="quick-qty-chip" data-quick-set="${escapeHtml(item.id)}" data-val="100">100 ₽</button>
                <button type="button" class="quick-qty-chip" data-quick-set="${escapeHtml(item.id)}" data-val="${maxQ}">${maxQ} ₽</button>
              </div>
            </div>
          `
          : "";

        const pricePrefix = item.pricePrefix ? escapeHtml(item.pricePrefix) : "";
        const oldPriceHtml = item.oldPrice
          ? `<span class="donate-old-price">${pricePrefix}${item.oldPrice}${escapeHtml(item.currency)}</span>`
          : "";

        const bagIconSvg = inCart && !item.stackable
          ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`
          : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7z"></path><path d="M9 7V5a3 3 0 0 1 6 0v2"></path></svg>`;

        const bagBadgeHtml = inCart && item.stackable
          ? `<span class="bag-count-pill">${inCart.qty}</span>`
          : "";

        const bagTitle = item.stackable
          ? inCart
            ? `Добавить в корзину (уже ${inCart.qty} шт.)`
            : "Добавить в корзину"
          : inCart
            ? "Уже в корзине — нажмите, чтобы открыть"
            : "Добавить в корзину";

        return `
          <article class="donate-card ${item.featured ? "featured" : ""}" data-accent="${escapeHtml(item.accent || "teal")}">
            <div class="donate-main-row">
              <div class="donate-main-info">
                <h3 class="donate-name">${escapeHtml(item.name)}</h3>
                ${oldPriceHtml}
                <div class="donate-price-row">
                  <span class="donate-price">${pricePrefix}${item.price}${escapeHtml(item.currency)}</span>
                  <span class="donate-period">/ ${escapeHtml(item.period)}</span>
                </div>
              </div>
              <button
                type="button"
                class="donate-bag-btn ${inCart ? "in-cart" : ""}"
                data-add-id="${escapeHtml(item.id)}"
                title="${bagTitle}"
                aria-label="${bagTitle}"
              >
                ${bagIconSvg}
                ${bagBadgeHtml}
              </button>
            </div>
            <div class="donate-details">
              <p class="donate-desc">${escapeHtml(item.shortDesc)}</p>
              <ul class="donate-perks">
                ${item.perks.map((perk) => `<li>${escapeHtml(perk)}</li>`).join("")}
              </ul>
              ${stackPickerHtml}
            </div>
          </article>
        `;
      })
      .join("");

    // Обработчики для стакабельных карточек
    donateListEl.querySelectorAll("[data-card-dec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-card-dec");
        const input = donateListEl.querySelector(`[data-card-qty="${id}"]`);
        if (input) input.value = String(Math.max(1, (parseInt(input.value, 10) || 1) - 1));
      });
    });

    donateListEl.querySelectorAll("[data-card-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-card-inc");
        const item = getItemById(id);
        const maxQ = item?.maxQuantity || 1000;
        const input = donateListEl.querySelector(`[data-card-qty="${id}"]`);
        if (input) input.value = String(Math.min(maxQ, (parseInt(input.value, 10) || 1) + 1));
      });
    });

    donateListEl.querySelectorAll("[data-quick-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-quick-set");
        const val = btn.getAttribute("data-val");
        const input = donateListEl.querySelector(`[data-card-qty="${id}"]`);
        if (input) input.value = val;
      });
    });

    donateListEl.querySelectorAll("[data-add-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-add-id");
        const item = getItemById(id);
        if (!item) return;
        if (item.stackable) {
          const input = donateListEl.querySelector(`[data-card-qty="${id}"]`);
          const qty = input ? parseInt(input.value, 10) || 1 : 1;
          addToCart(id, qty);
        } else {
          addToCart(id, 1);
        }
      });
    });
  }

  renderDonateTabs();
  renderDonateItems();
  updateCartBadge();

  // ===== МОДАЛКА КОРЗИНЫ И ОФОРМЛЕНИЯ =====
  const modalBackdrop = document.getElementById("donate-modal");
  const modalCloseBtn = document.getElementById("modal-close");
  const modalCancelBtn = document.getElementById("modal-cancel-btn");
  const termsRulesLink = document.getElementById("terms-rules-link");
  const cartItemsListEl = document.getElementById("cart-items-list");
  const cartTotalPriceEl = document.getElementById("cart-total-price");
  const pluginNotice = document.getElementById("plugin-notice");
  const donateForm = document.getElementById("donate-form");
  const nicknameInput = document.getElementById("mc-nickname");
  const emailInput = document.getElementById("buyer-email");
  const promoInput = document.getElementById("promo-code");
  const promoStatusLine = document.getElementById("promo-status-line");
  const submitBtn = document.getElementById("modal-submit-btn");

  const trashSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>`;

  function resolvePromoDiscount(codeRaw) {
    const clean = String(codeRaw || "").trim().toUpperCase();
    if (!clean) return { valid: false, code: "", percent: 0, expired: false };
    const map = cfg.promoCodes || {};
    const entry = map[clean];
    if (!entry) return { valid: false, code: clean, percent: 0, expired: false };
    if (entry.expiresAt && Date.now() > Date.parse(entry.expiresAt)) {
      return { valid: false, code: clean, percent: 0, expired: true };
    }
    return { valid: true, code: clean, percent: Number(entry.discountPercent) || 0, expired: false };
  }

  function updateCartTotalWithPromo() {
    const { totalSum } = getCartTotals();
    const promoRes = resolvePromoDiscount(promoInput ? promoInput.value : "");

    if (promoStatusLine) {
      if (!promoInput || !promoInput.value.trim()) {
        promoStatusLine.textContent = "";
        promoStatusLine.className = "promo-status-line";
      } else if (promoRes.valid) {
        promoStatusLine.textContent = `Промокод ${promoRes.code} применён (−${promoRes.percent}%)`;
        promoStatusLine.className = "promo-status-line ok";
      } else if (promoRes.expired) {
        promoStatusLine.textContent = `Срок действия промокода ${promoRes.code} истёк`;
        promoStatusLine.className = "promo-status-line err";
      } else {
        promoStatusLine.textContent = "Промокод не найден";
        promoStatusLine.className = "promo-status-line err";
      }
    }

    if (promoRes.valid && totalSum > 0) {
      const discounted = Math.max(1, Math.round(totalSum * (1 - promoRes.percent / 100) * 100) / 100);
      cartTotalPriceEl.innerHTML = `<span class="cart-total-strike">${totalSum.toFixed(2)} ₽</span>${discounted.toFixed(2)} ₽`;
    } else {
      cartTotalPriceEl.textContent = `${totalSum.toFixed(2)} ₽`;
    }
  }

  if (promoInput) {
    promoInput.addEventListener("input", updateCartTotalWithPromo);
  }

  function renderCartModalItems() {
    updateCartTotalWithPromo();

    if (!cart.length) {
      cartItemsListEl.innerHTML = `<div class="cart-empty">Корзина пока пуста. Добавьте привилегию, услугу или пожертвование.</div>`;
      submitBtn.disabled = true;
      return;
    }

    submitBtn.disabled = false;
    cartItemsListEl.innerHTML = cart
      .map((entry) => {
        const item = getItemById(entry.id);
        if (!item) return "";
        const linePrice = item.price * entry.qty;
        const maxQ = item.maxQuantity || 1000;

        const titleText = item.stackable
          ? `${escapeHtml(item.name)} — ${entry.qty}`
          : escapeHtml(item.name);

        const stackControls = item.stackable
          ? `
            <button type="button" class="qty-btn" data-cart-dec="${escapeHtml(item.id)}" aria-label="Уменьшить">−</button>
            <input
              type="number"
              class="cart-qty-input"
              min="1"
              max="${maxQ}"
              value="${entry.qty}"
              data-cart-input="${escapeHtml(item.id)}"
            />
            <button type="button" class="qty-btn" data-cart-inc="${escapeHtml(item.id)}" aria-label="Увеличить">+</button>
          `
          : "";

        return `
          <div class="cart-item-row">
            <div class="cart-item-thumb">
              <img src="assets/favicon.png" alt="" />
            </div>
            <div class="cart-item-body">
              <span class="cart-item-name">${titleText}</span>
              <span class="cart-item-meta">${(item.price * entry.qty).toFixed(2)} ${escapeHtml(item.currency)} / ${entry.qty} шт.</span>
              <div class="cart-item-controls">
                <button type="button" class="cart-remove-btn" data-cart-remove="${escapeHtml(item.id)}" title="Удалить">${trashSvg}</button>
                ${stackControls}
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    cartItemsListEl.querySelectorAll("[data-cart-dec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-cart-dec");
        const entry = cart.find((e) => e.id === id);
        if (entry) setStackQty(id, entry.qty - 1);
      });
    });

    cartItemsListEl.querySelectorAll("[data-cart-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-cart-inc");
        const entry = cart.find((e) => e.id === id);
        if (entry) setStackQty(id, entry.qty + 1);
      });
    });

    cartItemsListEl.querySelectorAll("[data-cart-input]").forEach((input) => {
      input.addEventListener("change", () => {
        const id = input.getAttribute("data-cart-input");
        setStackQty(id, input.value);
      });
    });

    cartItemsListEl.querySelectorAll("[data-cart-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeFromCart(btn.getAttribute("data-cart-remove"));
      });
    });
  }

  function openCartModal() {
    pluginNotice.textContent = cfg.donateIntegration.notice;
    submitBtn.textContent = "Купить";
    renderCartModalItems();
    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    setTimeout(() => nicknameInput.focus(), 80);
  }

  function closeCartModal() {
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
  }

  if (openCartBtn) openCartBtn.addEventListener("click", openCartModal);
  modalCloseBtn.addEventListener("click", closeCartModal);
  if (modalCancelBtn) modalCancelBtn.addEventListener("click", closeCartModal);
  if (termsRulesLink) {
    termsRulesLink.addEventListener("click", (e) => {
      e.preventDefault();
      closeCartModal();
      navigateTo("rules", true);
    });
  }
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeCartModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalBackdrop.classList.contains("open")) {
      closeCartModal();
    }
  });

  donateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!cart.length) {
      showToast("Сначала добавьте товары в корзину");
      return;
    }

    const nickname = nicknameInput.value.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) {
      showToast("Введите корректный Minecraft-ник (3–16 символов)");
      return;
    }

    const { totalSum } = getCartTotals();
    const orderItems = cart.map((entry) => {
      const item = getItemById(entry.id);
      return {
        id: entry.id,
        name: item.name,
        qty: entry.qty,
        price: item.price * entry.qty
      };
    });

    // Отправка заказа на бэкенд оплаты (ЮKassa / тестовый режим)
    if (cfg.donateIntegration.enabled && cfg.donateIntegration.checkoutEndpoint) {
      const prevBtnText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "Переход к оплате...";
      try {
        const emailVal = emailInput ? emailInput.value.trim() : "";
        const promoVal = promoInput ? promoInput.value.trim() : "";
        const res = await fetch(cfg.donateIntegration.checkoutEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname,
            email: emailVal,
            promo: promoVal,
            items: orderItems
          })
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "Не удалось создать платёж");
          submitBtn.disabled = false;
          submitBtn.textContent = prevBtnText;
          return;
        }
        if (data.checkoutUrl) {
          cart = [];
          saveCart();
          updateCartBadge();
          window.location.href = data.checkoutUrl;
          return;
        }
      } catch {
        showToast("Нет связи с сервером оплаты. Попробуйте позже.");
        submitBtn.disabled = false;
        submitBtn.textContent = prevBtnText;
        return;
      }
    }

    // Пока плагин не подключён — копируем заявку из корзины и открываем Discord
    const summaryLines = orderItems
      .map((i) => (i.qty > 1 ? `${i.name} — ${i.qty} (${i.price} ₽)` : `${i.name} (${i.price} ₽)`))
      .join(", ");
    const email = emailInput ? emailInput.value.trim() : "";
    const promo = promoInput ? promoInput.value.trim() : "";
    const extraInfo = [email ? `Email: ${email}` : "", promo ? `Промокод: ${promo}` : ""]
      .filter(Boolean)
      .join(" | ");
    const orderText = `Заказ SkVanilla | Ник: ${nickname} | Товары: ${summaryLines} | Итого: ${totalSum.toFixed(2)} ₽${extraInfo ? " | " + extraInfo : ""}`;
    try {
      await navigator.clipboard.writeText(orderText);
      showToast("Заказ скопирован! Отправьте его в Discord.");
    } catch {
      showToast("Переходим в Discord для оформления...");
    }

    window.open(cfg.discordUrl, "_blank", "noopener,noreferrer");
    closeCartModal();
  });

  // ===== НОВОГОДНИЙ ИВЕНТ (шапка Деда Мороза + подарок на 3 клика) =====
  const ny = cfg.newYearEvent;
  const nyActive = Boolean(
    ny && ny.enabled && (!ny.expiresAt || Date.now() <= Date.parse(ny.expiresAt))
  );

  if (nyActive) {
    document.body.classList.add("ny-active");

    const giftBtn = document.getElementById("ny-gift-btn");
    const giftBox = document.getElementById("ny-gift-box");
    const giftHint = document.getElementById("ny-gift-hint");
    const giftDots = document.querySelectorAll("#ny-gift-dots span");
    const nyModal = document.getElementById("ny-gift-modal");
    const nyModalClose = document.getElementById("ny-modal-close");
    const nyPromoText = document.getElementById("ny-promo-code-text");
    const nyDiscountLabel = document.getElementById("ny-discount-label");
    const nyExpireText = document.getElementById("ny-expire-text");
    const nyCopyBtn = document.getElementById("ny-copy-promo-btn");
    const nyApplyBtn = document.getElementById("ny-apply-promo-btn");

    if (nyPromoText) nyPromoText.textContent = ny.promoCode;
    if (nyDiscountLabel) nyDiscountLabel.textContent = `−${ny.discountPercent}%`;
    if (nyExpireText) nyExpireText.textContent = `Активен ${ny.expiresLabel} • Многоразовый`;
    if (nyApplyBtn) nyApplyBtn.textContent = `Применить ${ny.promoCode} и перейти в донат`;

    let giftClicks = 0;

    function openNyModal() {
      if (!nyModal) return;
      nyModal.classList.add("open");
      nyModal.setAttribute("aria-hidden", "false");
    }

    function closeNyModal() {
      if (!nyModal) return;
      nyModal.classList.remove("open");
      nyModal.setAttribute("aria-hidden", "true");
    }

    if (giftBtn && giftBox) {
      giftBtn.addEventListener("click", () => {
        if (giftClicks >= 3) {
          openNyModal();
          return;
        }
        giftClicks += 1;
        giftDots.forEach((dot, idx) => dot.classList.toggle("lit", idx < giftClicks));

        giftBox.classList.remove("shake-1", "shake-2");
        void giftBox.offsetWidth;

        if (giftClicks === 1) {
          giftBox.classList.add("shake-1");
          if (giftHint) giftHint.textContent = "Ещё 2 раза!";
        } else if (giftClicks === 2) {
          giftBox.classList.add("shake-2");
          if (giftHint) giftHint.textContent = "Ещё 1 раз!";
        } else {
          giftBox.classList.add("opened");
          if (giftHint) giftHint.textContent = `Промо: ${ny.promoCode}`;
          openNyModal();
        }
      });
    }

    if (nyModalClose) nyModalClose.addEventListener("click", closeNyModal);
    if (nyModal) {
      nyModal.addEventListener("click", (e) => {
        if (e.target === nyModal) closeNyModal();
      });
    }

    if (nyCopyBtn) {
      nyCopyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(ny.promoCode);
          showToast(`Промокод ${ny.promoCode} скопирован!`);
        } catch {
          showToast(`Промокод: ${ny.promoCode}`);
        }
      });
    }

    if (nyApplyBtn) {
      nyApplyBtn.addEventListener("click", () => {
        if (promoInput) {
          promoInput.value = ny.promoCode;
          updateCartTotalWithPromo();
        }
        closeNyModal();
        navigateTo("donate", true);
        showToast(`Промокод ${ny.promoCode} (−${ny.discountPercent}%) подставлен в корзину!`);
      });
    }
  }

  // ===== АНИМАЦИЯ СПОР СКАЛКА НА CANVAS =====
  const canvas = document.getElementById("sculk-canvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    let width = 0;
    let height = 0;
    const particles = [];
    const PARTICLE_COUNT = 52;

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }

    function createParticle() {
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 2.2 + 0.8,
        vy: -(Math.random() * 0.35 + 0.12),
        vx: (Math.random() - 0.5) * 0.25,
        phase: Math.random() * Math.PI * 2,
        isBone: Math.random() < 0.16
      };
    }

    resize();
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(createParticle());
    }
    window.addEventListener("resize", resize);

    function animate(time) {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.002 + p.phase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.isBone
          ? `rgba(232, 224, 200, ${alpha * 0.75})`
          : `rgba(0, 232, 208, ${alpha})`;
        ctx.shadowBlur = p.isBone ? 6 : 12;
        ctx.shadowColor = p.isBone ? "rgba(232, 224, 200, 0.5)" : "rgba(0, 232, 208, 0.9)";
        ctx.fill();
      }

      ctx.shadowBlur = 0;
      requestAnimationFrame(animate);
    }

    requestAnimationFrame(animate);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
