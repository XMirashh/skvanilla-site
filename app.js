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

  // ===== НАВИГАЦИЯ ПО СТРАНИЦАМ (SPA-переключение разделов) =====
  const validPages = new Set(["home", "rules", "donate", "discord"]);
  const pageViews = document.querySelectorAll(".page-view[data-page]");
  const navLinks = document.querySelectorAll(".nav-link[data-nav]");

  function navigateTo(page, updateHash = true) {
    const target = validPages.has(page) ? page : "home";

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

  // ===== ДОНАТ =====
  const donateTabsEl = document.getElementById("donate-tabs");
  const donateListEl = document.getElementById("donate-list");
  let activeDonateCat = cfg.donateCategories[0]?.id || "ranks";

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
      .map(
        (item) => `
          <article class="donate-card ${item.featured ? "featured" : ""}" data-accent="${escapeHtml(item.accent || "teal")}">
            <div class="donate-head">
              <h3 class="donate-name">${escapeHtml(item.name)}</h3>
              ${item.badge ? `<span class="donate-badge">${escapeHtml(item.badge)}</span>` : ""}
            </div>
            <div class="donate-price-row">
              <span class="donate-price">${item.price} ${escapeHtml(item.currency)}</span>
              <span class="donate-period">/ ${escapeHtml(item.period)}</span>
            </div>
            <p class="donate-desc">${escapeHtml(item.shortDesc)}</p>
            <ul class="donate-perks">
              ${item.perks.map((perk) => `<li>${escapeHtml(perk)}</li>`).join("")}
            </ul>
            <button
              type="button"
              class="btn ${item.featured ? "btn-primary" : "btn-outline"} btn-full"
              data-buy-id="${escapeHtml(item.id)}"
            >
              Купить
            </button>
          </article>
        `
      )
      .join("");

    donateListEl.querySelectorAll("[data-buy-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = cfg.donateItems.find((i) => i.id === btn.getAttribute("data-buy-id"));
        if (item) openDonateModal(item);
      });
    });
  }

  renderDonateTabs();
  renderDonateItems();

  // ===== МОДАЛКА ПОКУПКИ =====
  const modalBackdrop = document.getElementById("donate-modal");
  const modalCloseBtn = document.getElementById("modal-close");
  const modalTitle = document.getElementById("modal-title");
  const modalPrice = document.getElementById("modal-price");
  const modalDesc = document.getElementById("modal-desc");
  const pluginNotice = document.getElementById("plugin-notice");
  const donateForm = document.getElementById("donate-form");
  const nicknameInput = document.getElementById("mc-nickname");
  const submitBtn = document.getElementById("modal-submit-btn");

  let selectedItem = null;

  function openDonateModal(item) {
    selectedItem = item;
    modalTitle.textContent = item.name;
    modalPrice.textContent = `${item.price} ${item.currency} • ${item.period}`;
    modalDesc.textContent = item.shortDesc;
    pluginNotice.textContent = cfg.donateIntegration.notice;
    submitBtn.textContent = cfg.donateIntegration.enabled
      ? "Перейти к оплате"
      : "Оформить через Discord";

    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    setTimeout(() => nicknameInput.focus(), 80);
  }

  function closeDonateModal() {
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    selectedItem = null;
  }

  modalCloseBtn.addEventListener("click", closeDonateModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeDonateModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalBackdrop.classList.contains("open")) {
      closeDonateModal();
    }
  });

  donateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedItem) return;

    const nickname = nicknameInput.value.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) {
      showToast("Введите корректный Minecraft-ник (3–16 символов)");
      return;
    }

    // Точка расширения для будущего плагина и бэкенда синхронизации
    if (cfg.donateIntegration.enabled && cfg.donateIntegration.checkoutEndpoint) {
      try {
        const res = await fetch(cfg.donateIntegration.checkoutEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname,
            itemId: selectedItem.id,
            amount: selectedItem.price
          })
        });
        const data = await res.json();
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl;
          return;
        }
      } catch {
        showToast("Ошибка соединения с платёжным сервером");
        return;
      }
    }

    // Пока плагин не подключён — копируем заявку и открываем Discord
    const orderText = `Покупка: ${selectedItem.name} (${selectedItem.price} ${selectedItem.currency}) | Ник: ${nickname}`;
    try {
      await navigator.clipboard.writeText(orderText);
      showToast("Заявка скопирована! Отправьте её в Discord.");
    } catch {
      showToast("Переходим в Discord для оформления...");
    }

    window.open(cfg.discordUrl, "_blank", "noopener,noreferrer");
    closeDonateModal();
  });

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
