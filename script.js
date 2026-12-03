document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // SUPABASE CONFIGURATION
  // ==========================================

  const SUPABASE_URL = "https://tfrzzhswlnmtjsnyomqk.supabase.co";
  const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRmcnp6aHN3bG5tdGpzbnlvbXFrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzgzNjAsImV4cCI6MjExMTQ1NDM2MH0.r3cX_TihWqW-A3Y5ZfWE4MfLkVAETBtsKzIYV-6WE1U";

  const SKIN_BUCKET = "player-skins";
  const MAX_SKIN_SIZE = 5 * 1024 * 1024;
  const NEW_PLAYER_DAYS = 3;

  const ADMIN_UIDS = [
    "b3a0e864-75bb-46c3-bc1b-e2f289be977c",
    "dfef1a97-7910-4d92-825f-f1432d8a05da"
  ];

  const ADMIN_EMAILS = ["karim190511@gmail.com"];

  const supabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  const $ = id => document.getElementById(id);

  let players = [];
  let elements = [];
  let submissions = [];
  let currentUser = null;
  let selectedList = "back_to_back";
  let authMode = "signin";
  let currentProfilePlayer = null;
  let submissionRefreshInterval = null;

  // ==========================================
  // LISTS
  // ==========================================

  const listNames = {
    gradusy: "GRADUSY",
    back_to_back: "BACK TO BACK",
    front_to_front: "FRONT TO FRONT",
    future_list: "FUTURE",
    kumquat: "KUMQUAT",
    eger: "EGER",
    korbut: "KORBUT",
    ginger: "GINGER",
    perelyoty: "PERELYOTY"
  };

  const listOrder = [
    "gradusy",
    "back_to_back",
    "front_to_front",
    "future_list",
    "kumquat",
    "eger",
    "korbut",
    "ginger",
    "perelyoty"
  ];

  // ==========================================
  // HELPERS
  // ==========================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function show(id) {
    $(id)?.classList.remove("hidden");
  }

  function hide(id) {
    $(id)?.classList.add("hidden");
  }

  function openModal(id) {
    show(id);
  }

  function closeModal(id) {
    hide(id);
  }

  document.addEventListener("click", event => {
    const closeButton = event.target.closest("[data-close]");

    if (!closeButton) return;

    const modalId = closeButton.dataset.close;
    const modal = $(modalId);

    if (!modal) return;

    closeModal(modalId);

    if (modalId === "adminModal") {
      stopSubmissionRefresh();
    }
  });

  function message(id, text) {
    if ($(id)) $(id).textContent = text;
  }

  function isAdmin() {
    if (!currentUser) return false;

    return ADMIN_UIDS.includes(currentUser.id) ||
      ADMIN_EMAILS.includes(
        String(currentUser.email || "").toLowerCase()
      );
  }

  function getUsername(user = currentUser) {
    if (!user) return "Unknown";

    return String(
      user.user_metadata?.username ||
      user.user_metadata?.name ||
      user.email?.split("@")[0] ||
      "Unknown"
    ).trim();
  }

  function safeVideoUrl(value) {
    if (!value) return null;

    try {
      const url = new URL(String(value).trim());

      if (!["https:", "http:"].includes(url.protocol)) {
        return null;
      }

      return url.href;
    } catch {
      return null;
    }
  }

  function safeTikTokProfileUrl(value) {
    if (!value) return null;

    try {
      let input = String(value).trim();

      if (!/^https?:\/\//i.test(input)) {
        input = "https://" + input;
      }

      const url = new URL(input);

      if (!["https:", "http:"].includes(url.protocol)) {
        return null;
      }

      const host = url.hostname.toLowerCase();

      if (
        host !== "tiktok.com" &&
        host !== "www.tiktok.com" &&
        host !== "m.tiktok.com"
      ) {
        return null;
      }

      if (!/^\/@[\w.-]+\/?$/.test(url.pathname)) {
        return null;
      }

      return `https://www.tiktok.com${url.pathname.replace(/\/$/, "")}`;
    } catch {
      return null;
    }
  }

  function normalizeName(value) {
    return String(value || "").trim().toLowerCase();
  }

  function belongsToPlayer(submission, player) {
    if (!submission || !player) return false;

    if (player.user_id && submission.user_id) {
      if (String(submission.user_id) === String(player.user_id)) return true;
    }

    if (submission.player_id && player.id) {
      if (String(submission.player_id) === String(player.id)) return true;
    }

    if (submission.username && player.name) {
      if (normalizeName(submission.username) === normalizeName(player.name)) {
        return true;
      }
    }

    return false;
  }

  function getPlayerSubmissionsCount(player) {
    if (!player || !Array.isArray(submissions)) return 0;

    return submissions.filter(sub => belongsToPlayer(sub, player)).length;
  }

  function isNewPlayer(player) {
    if (!player || !player.created_at) return false;

    const createdMs = new Date(player.created_at).getTime();
    if (!Number.isFinite(createdMs)) return false;

    const ageMs = Date.now() - createdMs;
    const threeDaysMs = NEW_PLAYER_DAYS * 24 * 60 * 60 * 1000;

    return ageMs >= 0 && ageMs <= threeDaysMs;
  }

  function renderPlayerBadgesHTML(player) {
    const submissionsCount = getPlayerSubmissionsCount(player);
    const showNew = isNewPlayer(player);

    const badges = [];

    if (showNew) {
      badges.push(
        `<span class="badge-new">NEW</span>`
      );
    }

    if (submissionsCount > 0) {
      badges.push(
        `<span class="badge-submissions">SUBMISSIONS · ${submissionsCount}</span>`
      );
    }

    if (!badges.length) return "";

    return `<span class="player-badges">${badges.join("")}</span>`;
  }

  function renderPlayerBadgesHTML(player) {
    const pendingCount = getPlayerPendingSubmissionsCount(player);
    const showNew = isNewPlayer(player);

    const badges = [];

    if (pendingCount > 0) {
      badges.push(
        `<span class="badge-submissions">SUBMISSIONS · ${pendingCount}</span>`
      );
    }

    if (showNew) {
      badges.push(
        `<span class="badge-new">NEW</span>`
      );
    }

    if (!badges.length) return "";

    return `<span class="player-badges">${badges.join("")}</span>`;
  }

  async function ensurePlayerProfile(user) {
    if (!user) return null;

    const { data: existing, error: findError } = await supabase
      .from("noomi_players")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (findError) {
      console.error("Player profile lookup error:", findError);
      throw findError;
    }

    if (existing) return existing;

    const username = String(
      user.user_metadata?.username ||
      user.email?.split("@")[0] ||
      "Player"
    ).trim();

    const tiktokUrl = safeTikTokProfileUrl(
      user.user_metadata?.tiktok_url
    );

    const { data: lastPlayer, error: rankError } = await supabase
      .from("noomi_players")
      .select("rank_position")
      .order("rank_position", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (rankError) {
      console.error("Player rank lookup error:", rankError);
      throw rankError;
    }

    const nextRank = Number(lastPlayer?.rank_position || 0) + 1;

    const { data: newPlayer, error: insertError } = await supabase
      .from("noomi_players")
      .insert({
        user_id: user.id,
        name: username,
        tiktok_url: tiktokUrl,
        points: 0,
        first: 0,
        hardest: "",
        rank_position: nextRank
      })
      .select()
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        const { data: duplicate } = await supabase
          .from("noomi_players")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle();

        if (duplicate) return duplicate;
      }

      console.error("Automatic player creation error:", insertError);
      throw insertError;
    }

    return newPlayer;
  }

  function timeAgo(date) {
    if (!date) return "Unknown time";

    const timestamp = new Date(date).getTime();

    if (!Number.isFinite(timestamp)) return "Unknown time";

    const seconds = Math.max(
      0,
      Math.floor((Date.now() - timestamp) / 1000)
    );

    if (seconds < 60) return "Just now";

    const minutes = Math.floor(seconds / 60);

    if (minutes < 60) {
      return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
      return `${hours} hour${hours === 1 ? "" : "s"} ago`;
    }

    const days = Math.floor(hours / 24);

    if (days < 30) {
      return `${days} day${days === 1 ? "" : "s"} ago`;
    }

    const months = Math.floor(days / 30);

    if (months < 12) {
      return `${months} month${months === 1 ? "" : "s"} ago`;
    }

    const years = Math.floor(months / 12);

    return `${years} year${years === 1 ? "" : "s"} ago`;
  }

  // ==========================================
  // SKINS
  // ==========================================

  function validateSkin(file) {
    if (!file) return "Choose an image first.";

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      return "Only PNG, JPG and WEBP images are supported.";
    }

    if (file.size > MAX_SKIN_SIZE) {
      return "Image must be smaller than 5 MB.";
    }

    return null;
  }

  async function uploadPlayerSkin(playerId, file) {
    if (!isAdmin()) throw new Error("Admin access required.");

    const validationError = validateSkin(file);
    if (validationError) throw new Error(validationError);

    const extensions = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp"
    };

    const filePath = `${playerId}/${Date.now()}-${Math.random()
      .toString(36).slice(2)}.${extensions[file.type]}`;

    const { error } = await supabase.storage
      .from(SKIN_BUCKET)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type
      });

    if (error) throw error;

    const { data } = supabase.storage
      .from(SKIN_BUCKET)
      .getPublicUrl(filePath);

    if (!data?.publicUrl) {
      throw new Error("Could not get the image URL.");
    }

    return data.publicUrl;
  }

  function setupSkinPreview(inputId, previewId) {
    const input = $(inputId);
    const preview = $(previewId);

    if (!input || !preview) return;

    input.addEventListener("change", () => {
      const file = input.files?.[0];

      if (!file) {
        preview.removeAttribute("src");
        hide(previewId);
        return;
      }

      const error = validateSkin(file);

      if (error) {
        alert(error);
        input.value = "";
        preview.removeAttribute("src");
        hide(previewId);
        return;
      }

      if (preview.dataset.objectUrl) {
        URL.revokeObjectURL(preview.dataset.objectUrl);
      }

      const objectUrl = URL.createObjectURL(file);
      preview.dataset.objectUrl = objectUrl;
      preview.src = objectUrl;

      show(previewId);
    });
  }

  function clearSkinPreview(inputId, previewId) {
    const input = $(inputId);
    const preview = $(previewId);

    if (input) input.value = "";

    if (preview) {
      if (preview.dataset.objectUrl) {
        URL.revokeObjectURL(preview.dataset.objectUrl);
      }

      delete preview.dataset.objectUrl;
      preview.removeAttribute("src");
      hide(previewId);
    }
  }

  setupSkinPreview("adminPlayerSkin", "adminPlayerSkinPreview");
  setupSkinPreview("editPlayerSkin", "editPlayerSkinPreview");

  // ==========================================
  // PLAYER RANKING
  // ==========================================

  function sortedPlayers() {
    return [...players].sort((a, b) => {
      const pointsA = Number(a.points || 0);
      const pointsB = Number(b.points || 0);

      if (pointsA > 0 && pointsB <= 0) return -1;
      if (pointsB > 0 && pointsA <= 0) return 1;

      if (pointsA !== pointsB) return pointsB - pointsA;

      const firstA = Number(a.first || 0);
      const firstB = Number(b.first || 0);

      if (firstA !== firstB) return firstB - firstA;

      const rankA = Number(a.rank_position);
      const rankB = Number(b.rank_position);

      const validA = Number.isFinite(rankA) && rankA > 0;
      const validB = Number.isFinite(rankB) && rankB > 0;

      if (validA && validB && rankA !== rankB) return rankA - rankB;
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;

      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }

  function playerRank(player) {
    return sortedPlayers().findIndex(
      p => String(p.id) === String(player.id)
    ) + 1;
  }

  function rankClass(rank) {
    if (rank === 1) return "rank-1";
    if (rank === 2) return "rank-2";
    if (rank === 3) return "rank-3";
    return "rank-4plus";
  }

  function rankLabel(rank) {
    return `#${rank}`;
  }

  // ==========================================
  // SWAP PLAYER RANKS
  // ==========================================

  function renderSwapPlayerOptions() {
    const selectA = $("swapPlayerA");
    const selectB = $("swapPlayerB");

    if (!selectA || !selectB) return;

    const ordered = sortedPlayers();
    const previousA = selectA.value;
    const previousB = selectB.value;

    const options = ordered.map(player => `
      <option value="${escapeHTML(player.id)}">
        #${playerRank(player)} — ${escapeHTML(player.name)}
      </option>
    `).join("");

    selectA.innerHTML = '<option value="">Select first player</option>' + options;
    selectB.innerHTML = '<option value="">Select second player</option>' + options;

    if (ordered.some(p => String(p.id) === previousA)) selectA.value = previousA;
    if (ordered.some(p => String(p.id) === previousB)) selectB.value = previousB;
  }

  if ($("swapRanksForm")) {
    $("swapRanksForm").addEventListener("submit", async event => {
      event.preventDefault();
      if (!isAdmin()) return;

      const playerA = $("swapPlayerA").value;
      const playerB = $("swapPlayerB").value;

      if (!playerA || !playerB) {
        message("swapRanksMessage", "Select two players.");
        return;
      }

      if (playerA === playerB) {
        message("swapRanksMessage", "Choose two different players.");
        return;
      }

      const button = $("swapRanksForm").querySelector('button[type="submit"]');
      button.disabled = true;
      message("swapRanksMessage", "Swapping positions...");

      try {
        const { error } = await supabase.rpc("swap_noomi_player_ranks", {
          p_player_a: playerA,
          p_player_b: playerB
        });

        if (error) throw error;

        await loadData();
        message("swapRanksMessage", "Ranks successfully swapped!");
      } catch (error) {
        message("swapRanksMessage", "Error: " + error.message);
      } finally {
        button.disabled = false;
      }
    });
  }

  // ==========================================
  // ELEMENT POSITION SWAP
  // ==========================================

  function getListElements(type) {
    return elements
      .filter(element => element.list_type === type)
      .sort((a, b) => {
        const rankA = Number(a.rank_position);
        const rankB = Number(b.rank_position);

        if (Number.isFinite(rankA) && Number.isFinite(rankB) && rankA !== rankB) {
          return rankA - rankB;
        }

        if (Number.isFinite(rankA) && !Number.isFinite(rankB)) return -1;
        if (!Number.isFinite(rankA) && Number.isFinite(rankB)) return 1;

        return String(a.name || "").localeCompare(String(b.name || ""));
      });
  }

  async function syncElementRankByPoints(type) {
    if (!isAdmin()) throw new Error("Admin access required.");

    const ordered = elements
      .filter(element => element.list_type === type)
      .sort((a, b) => {
        const pointsA = Number(a.points || 0);
        const pointsB = Number(b.points || 0);

        if (pointsA !== pointsB) return pointsB - pointsA;

        const rankA = Number(a.rank_position);
        const rankB = Number(b.rank_position);

        const validA = Number.isFinite(rankA) && rankA > 0;
        const validB = Number.isFinite(rankB) && rankB > 0;

        if (validA && validB && rankA !== rankB) return rankA - rankB;
        if (validA && !validB) return -1;
        if (!validA && validB) return 1;

        return String(a.name || "").localeCompare(String(b.name || ""));
      });

    for (let i = 0; i < ordered.length; i++) {
      const element = ordered[i];
      const position = i + 1;

      if (Number(element.rank_position) === position) continue;

      const { error } = await supabase
        .from("noomi_elements")
        .update({ rank_position: position })
        .eq("id", element.id);

      if (error) throw error;
    }
  }

  function renderSwapElementOptions() {
    const selectA = $("swapElementA");
    const selectB = $("swapElementB");
    const listSelect = $("swapElementList");

    if (!selectA || !selectB || !listSelect) return;

    const ordered = getListElements(listSelect.value);
    const previousA = selectA.value;
    const previousB = selectB.value;

    const options = ordered.map((element, index) => `
      <option value="${escapeHTML(element.id)}">
        #${index + 1} — ${escapeHTML(element.name)}
      </option>
    `).join("");

    selectA.innerHTML = '<option value="">Select element</option>' + options;
    selectB.innerHTML = '<option value="">Select element</option>' + options;

    if (ordered.some(e => String(e.id) === previousA)) selectA.value = previousA;
    if (ordered.some(e => String(e.id) === previousB)) selectB.value = previousB;
  }

  if ($("swapElementList")) {
    $("swapElementList").addEventListener("change", () => {
      renderSwapElementOptions();
      message("swapElementsMessage", "");
    });
  }

  if ($("swapElementsForm")) {
    $("swapElementsForm").addEventListener("submit", async event => {
      event.preventDefault();
      if (!isAdmin()) return;

      const type = $("swapElementList").value;
      const elementAId = $("swapElementA").value;
      const elementBId = $("swapElementB").value;

      if (!elementAId || !elementBId) {
        message("swapElementsMessage", "Select two elements.");
        return;
      }

      if (elementAId === elementBId) {
        message("swapElementsMessage", "Choose two different elements.");
        return;
      }

      const ordered = getListElements(type);
      const elementA = ordered.find(e => String(e.id) === String(elementAId));
      const elementB = ordered.find(e => String(e.id) === String(elementBId));

      if (!elementA || !elementB) {
        message("swapElementsMessage", "Elements could not be found.");
        return;
      }

      const button = $("swapElementsForm").querySelector('button[type="submit"]');
      button.disabled = true;
      message("swapElementsMessage", "Swapping positions...");

      try {
        const positionA = ordered.findIndex(
          e => String(e.id) === String(elementAId)
        ) + 1;

        const positionB = ordered.findIndex(
          e => String(e.id) === String(elementBId)
        ) + 1;

        const { error: tempErrorA } = await supabase
          .from("noomi_elements")
          .update({ rank_position: -1 })
          .eq("id", elementAId);

        if (tempErrorA) throw tempErrorA;

        const { error: tempErrorB } = await supabase
          .from("noomi_elements")
          .update({ rank_position: -2 })
          .eq("id", elementBId);

        if (tempErrorB) throw tempErrorB;

        for (let i = 0; i < ordered.length; i++) {
          const item = ordered[i];

          if (
            String(item.id) === String(elementAId) ||
            String(item.id) === String(elementBId)
          ) continue;

          const { error } = await supabase
            .from("noomi_elements")
            .update({ rank_position: i + 1 })
            .eq("id", item.id);

          if (error) throw error;
        }

        const { error: finalErrorA } = await supabase
          .from("noomi_elements")
          .update({ rank_position: positionB })
          .eq("id", elementAId);

        if (finalErrorA) throw finalErrorA;

        const { error: finalErrorB } = await supabase
          .from("noomi_elements")
          .update({ rank_position: positionA })
          .eq("id", elementBId);

        if (finalErrorB) throw finalErrorB;

        await loadData();
        renderSwapElementOptions();

        message("swapElementsMessage", "Element positions successfully swapped!");
      } catch (error) {
        message("swapElementsMessage", "Error: " + error.message);
        await loadData();
      } finally {
        button.disabled = false;
      }
    });
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  function openHome() {
    show("homePage");
    hide("listPage");
    closeMenu();
  }

  function openLists() {
    hide("homePage");
    show("listPage");
    show("playersSection");
    hide("elementsSection");
    closeMenu();
    renderPlayers();
  }

  function openPlayers() {
    openLists();
    $("playerTab").click();
  }

  function openElements() {
    openLists();
    $("elementsTab").click();
  }

  function closeMenu() {
    $("sideMenu").classList.remove("open");
    $("overlay").classList.remove("open");
  }

  function toggleMenu() {
    $("sideMenu").classList.toggle("open");
    $("overlay").classList.toggle("open");
  }

  $("menuBtn").addEventListener("click", toggleMenu);
  $("closeMenuBtn").addEventListener("click", closeMenu);
  $("overlay").addEventListener("click", closeMenu);
  $("logo").addEventListener("click", openHome);
  $("homeMenuBtn").addEventListener("click", openHome);
  $("backHomeBtn").addEventListener("click", openHome);
  $("exploreBtn").addEventListener("click", openPlayers);
  $("playersMenuBtn").addEventListener("click", openPlayers);
  $("elementsMenuBtn").addEventListener("click", openElements);

  $("listsMenuBtn").addEventListener("click", () => {
    $("listsSubmenu").classList.toggle("hidden");
  });

  $("languageMenuBtn").addEventListener("click", () => {
    $("languageSubmenu").classList.toggle("hidden");
  });

  document.querySelectorAll("[data-lang]").forEach(button => {
    button.addEventListener("click", () => {
      message("authMessage", "Language selection is not available yet.");
      $("languageSubmenu").classList.add("hidden");
    });
  });

  // ==========================================
  // TABS
  // ==========================================

  $("playerTab").addEventListener("click", () => {
    $("playerTab").classList.add("active");
    $("elementsTab").classList.remove("active");
    show("playersSection");
    hide("elementsSection");
    $("listTitle").textContent = "PLAYER RANKING";
    renderPlayers();
  });

  $("elementsTab").addEventListener("click", () => {
    $("elementsTab").classList.add("active");
    $("playerTab").classList.remove("active");
    hide("playersSection");
    show("elementsSection");
    $("listTitle").textContent = "ELEMENTS";
    renderElements();
  });

  // ==========================================
  // ELEMENT LIST BUTTONS
  // ==========================================

  const elementListButtons = {
    back_to_back: "backToBackBtn",
    front_to_front: "frontToFrontBtn",
    gradusy: "gradusyBtn",
    future_list: "futureListBtn",
    kumquat: "kumquatBtn",
    eger: "egerBtn",
    korbut: "korbutBtn",
    ginger: "gingerBtn",
    perelyoty: "perelyotyBtn"
  };

  Object.entries(elementListButtons).forEach(([type, buttonId]) => {
    const button = $(buttonId);

    if (button) {
      button.addEventListener("click", () => selectElementList(type));
    }
  });

  function selectElementList(type) {
    if (!listNames[type]) return;

    selectedList = type;

    document.querySelectorAll(".element-list-btn").forEach(btn => {
      btn.classList.remove("active");
    });

    const activeButton = $(elementListButtons[type]);
    if (activeButton) activeButton.classList.add("active");

    $("elementListTitle").textContent = listNames[type];
    renderElements();
  }

  // ==========================================
  // AUTH
  // ==========================================

  function setupTikTokSignupField() {
    if ($("authTiktok")) return;

    const usernameInput = $("authUsername");
    if (!usernameInput) return;

    const wrapper = document.createElement("div");
    wrapper.id = "authTiktokWrapper";
    wrapper.style.marginTop = "12px";

    const label = document.createElement("label");
    label.htmlFor = "authTiktok";
    label.textContent = "TikTok profile URL";
    label.style.display = "block";
    label.style.marginBottom = "6px";

    const input = document.createElement("input");
    input.id = "authTiktok";
    input.type = "url";
    input.placeholder = "https://www.tiktok.com/@username";
    input.autocomplete = "url";
    input.style.width = "100%";
    input.required = true;

    wrapper.appendChild(label);
    wrapper.appendChild(input);

    usernameInput.insertAdjacentElement("afterend", wrapper);
  }

  setupTikTokSignupField();

  function updateAccountUI() {
    $("adminPanelBtn").classList.toggle("hidden", !isAdmin());

    if (currentUser) {
      $("accountBtn").textContent = "ACCOUNT";
      $("signInMenuBtn").textContent = "MY SUBMISSIONS";
      $("signUpMenuBtn").textContent = "LOG OUT";
    } else {
      $("accountBtn").textContent = "ACCOUNT";
      $("signInMenuBtn").textContent = "SIGN IN";
      $("signUpMenuBtn").textContent = "SIGN UP";
    }
  }

  function openAuthForm(type) {
    authMode = type;

    setupTikTokSignupField();

    $("authTitle").textContent = type === "signup" ? "CREATE ACCOUNT" : "SIGN IN";
    $("authSubmitBtn").textContent = type === "signup" ? "CREATE ACCOUNT" : "SIGN IN";

    $("authPassword").autocomplete =
      type === "signup" ? "new-password" : "current-password";

    $("authUsername").classList.toggle("hidden", type !== "signup");
    $("authUsername").required = type === "signup";

    $("authTiktokWrapper").classList.toggle("hidden", type !== "signup");
    $("authTiktok").required = type === "signup";

    $("authSwitchText").textContent = type === "signup"
      ? "Already have an account?"
      : "Don't have an account?";

    $("authSwitchBtn").textContent = type === "signup"
      ? "SIGN IN"
      : "CREATE ACCOUNT";

    message("authMessage", "");
    openModal("authModal");
  }

  // ==========================================
  // SUBMIT A RECORD
  // ==========================================

  function populateSubmissionElements(category) {
    const select = $("submissionElementSelect");
    const otherWrapper = $("submissionOtherWrapper");
    const otherInput = $("submissionOtherElement");

    if (!select) return;

    if (!category) {
      select.innerHTML = `<option value="">Select category first</option>`;
      select.disabled = true;
      otherWrapper?.classList.add("hidden");
      if (otherInput) {
        otherInput.required = false;
        otherInput.value = "";
      }
      return;
    }

    const listItems = getListElements(category);

    const options = listItems.map(el => `
      <option value="${escapeHTML(el.id)}">
        ${escapeHTML(el.name)}${el.points !== undefined && el.points !== null ? ` (${Number(el.points)} pts)` : ""}
      </option>
    `).join("");

    select.innerHTML =
      `<option value="">Select element</option>` +
      options +
      `<option value="__other__">Другое:</option>`;

    select.disabled = false;
    handleSubmissionElementChange();
  }

  function handleSubmissionElementChange() {
    const select = $("submissionElementSelect");
    const otherWrapper = $("submissionOtherWrapper");
    const otherInput = $("submissionOtherElement");

    if (!select || !otherWrapper || !otherInput) return;

    const isOther = select.value === "__other__";
    otherWrapper.classList.toggle("hidden", !isOther);
    otherInput.required = isOther;
    if (!isOther) {
      otherInput.value = "";
    }
  }

  $("submissionCategory")?.addEventListener("change", () => {
    populateSubmissionElements($("submissionCategory").value);
  });

  $("submissionElementSelect")?.addEventListener("change", handleSubmissionElementChange);

  $("submitRecordBtn").addEventListener("click", () => {
    if (!currentUser) {
      openAuthForm("signin");
      message("authMessage", "Sign in before submitting a record.");
      return;
    }

    $("submitRecordForm").reset();
    populateSubmissionElements("");
    message("submissionMessage", "");
    openModal("submitModal");
  });

  $("submitRecordForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser) {
      closeModal("submitModal");
      openAuthForm("signin");
      message("authMessage", "Please sign in before submitting a record.");
      return;
    }

    const category = $("submissionCategory").value;
    const selectedValue = $("submissionElementSelect").value;
    const isOther = selectedValue === "__other__";
    const otherElementName = $("submissionOtherElement").value.trim();
    const rawVideoUrl = $("submissionVideo").value.trim();
    const notes = $("submissionNotes").value.trim();
    const rulesAccepted = Boolean($("submissionRulesAgree").checked);

    if (!category || !listNames[category]) {
      message("submissionMessage", "Please select a category.");
      return;
    }

    if (!selectedValue) {
      message("submissionMessage", "Please select an element or choose Другое:.");
      return;
    }

    let elementName = "";
    let matchedElement = null;

    if (isOther) {
      if (!otherElementName) {
        message("submissionMessage", "Enter the element name in Другое:.");
        return;
      }
      elementName = otherElementName;
      matchedElement = elements.find(
        el => el.list_type === category &&
          normalizeName(el.name) === normalizeName(otherElementName)
      ) || null;
    } else {
      matchedElement = elements.find(
        el => String(el.id) === String(selectedValue)
      ) || null;

      if (!matchedElement) {
        message("submissionMessage", "Selected element was not found.");
        return;
      }
      elementName = matchedElement.name;
    }

    if (!rulesAccepted) {
      message("submissionMessage", "You must accept the submission rules.");
      return;
    }

    const videoUrl = safeVideoUrl(rawVideoUrl);

    if (!videoUrl) {
      message("submissionMessage", "Enter a valid video URL.");
      return;
    }

    const videoHost = new URL(videoUrl).hostname.toLowerCase();

    if (
      videoHost !== "tiktok.com" &&
      !videoHost.endsWith(".tiktok.com")
    ) {
      message("submissionMessage", "Please enter a TikTok video link.");
      return;
    }

    const submitButton = $("submitRecordForm")
      .querySelector('button[type="submit"]');

    submitButton.disabled = true;
    message("submissionMessage", "Submitting...");

    try {
      const submission = {
        user_id: currentUser.id,
        username: getUsername(currentUser),
        element: elementName,
        element_name: elementName,
        list_type: category,
        element_id: matchedElement ? matchedElement.id : null,
        is_other: isOther,
        tiktok: videoUrl,
        video_url: videoUrl,
        notes: notes || null,
        status: "pending"
      };

      const { error } = await supabase
        .from("noomi_submissions")
        .insert([submission]);

      if (error) {
        const fallbackSubmission = {
          user_id: currentUser.id,
          username: getUsername(currentUser),
          element: elementName,
          element_name: elementName,
          tiktok: videoUrl,
          video_url: videoUrl,
          notes: notes
            ? `[${listNames[category]}${isOther ? " / Другое" : ""}] ${notes}`
            : `[${listNames[category]}${isOther ? " / Другое" : ""}]`,
          status: "pending"
        };

        const { error: fallbackError } = await supabase
          .from("noomi_submissions")
          .insert([fallbackSubmission]);

        if (fallbackError) throw fallbackError;
      }

      $("submitRecordForm").reset();
      populateSubmissionElements("");

      message(
        "submissionMessage",
        "Submitted successfully! Awaiting moderation."
      );

      await loadData();
    } catch (error) {
      console.error("Submission error:", error);

      message(
        "submissionMessage",
        "Submission failed: " + error.message
      );
    } finally {
      submitButton.disabled = false;
    }
  });

  $("authSwitchBtn").addEventListener("click", () => {
    openAuthForm(authMode === "signup" ? "signin" : "signup");
  });

  $("accountBtn").addEventListener("click", async () => {
    if (!currentUser) openAuthForm("signin");
    else await openAccount();
  });

  $("signInMenuBtn").addEventListener("click", async () => {
    closeMenu();
    if (currentUser) await openAccount();
    else openAuthForm("signin");
  });

  $("signUpMenuBtn").addEventListener("click", async () => {
    closeMenu();
    if (currentUser) await logout();
    else openAuthForm("signup");
  });

  $("authForm").addEventListener("submit", async event => {
    event.preventDefault();

    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;
    const username = $("authUsername").value.trim();

    message("authMessage", "Processing...");

    try {
      if (authMode === "signup") {
        const rawTikTokUrl = $("authTiktok").value.trim();
        const tiktokUrl = safeTikTokProfileUrl(rawTikTokUrl);

        if (!username) {
          message("authMessage", "Please enter a username.");
          return;
        }

        if (!rawTikTokUrl || !tiktokUrl) {
          message(
            "authMessage",
            "Please enter a valid TikTok profile URL, for example: https://www.tiktok.com/@username"
          );
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username,
              tiktok_url: tiktokUrl
            }
          }
        });

        if (error) throw error;

        if (data?.session?.user) {
          currentUser = data.session.user;
          await ensurePlayerProfile(currentUser);
          await loadData();
          updateAccountUI();
          closeModal("authModal");

          alert("Account created! Your player profile has been added to Player Rankings.");
        } else {
          message(
            "authMessage",
            "Account created! Verify your email, then sign in. Your player profile will be added automatically."
          );
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        currentUser = data.user;

        await ensurePlayerProfile(currentUser);
        await loadData();
        updateAccountUI();

        closeModal("authModal");
      }
    } catch (error) {
      console.error("Authentication error:", error);
      message("authMessage", error.message);
    }
  });

  async function logout() {
    stopSubmissionRefresh();

    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    currentUser = null;
    updateAccountUI();

    closeModal("mySubmissionsModal");
    closeModal("adminModal");
    closeModal("profileModal");
    closeModal("editPlayerModal");

    await loadData();
  }

  $("logoutBtn").addEventListener("click", logout);

  async function openAccount() {
    if (!currentUser) return;
    openModal("mySubmissionsModal");
    await loadMySubmissions();
  }

  async function loadMySubmissions() {
    const container = $("mySubmissionsList");
    container.innerHTML = "<p class='empty-state'>Loading...</p>";

    const { data, error } = await supabase
      .from("noomi_submissions")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.innerHTML = `<p class="empty-state">${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data?.length) {
      container.innerHTML = "<p class='empty-state'>You have no submissions.</p>";
      return;
    }

    container.innerHTML = data.map(item => {
      const videoUrl = safeVideoUrl(item.video_url || item.tiktok);

      return `
        <div class="admin-submission">
          <strong>${escapeHTML(item.element_name || item.element || "Unknown element")}</strong>
          <p>Status: ${escapeHTML(item.status || "pending")}</p>
          <p>Submitted: ${escapeHTML(timeAgo(item.created_at))}</p>
          <p>${escapeHTML(item.notes || "")}</p>
          ${videoUrl
            ? `<a href="${escapeHTML(videoUrl)}" target="_blank" rel="noopener">OPEN VIDEO</a>`
            : ""}
        </div>
      `;
    }).join("");
  }

  // ==========================================
  // LOAD DATA
  // ==========================================

  async function loadData() {
    const [playerResult, elementResult, submissionResult] = await Promise.all([
      supabase.from("noomi_players").select("*"),
      supabase.from("noomi_elements").select("*"),
      supabase.from("noomi_submissions").select("*").order("created_at", { ascending: false })
    ]);

    if (playerResult.error) {
      console.error(playerResult.error);
      alert("Players loading error: " + playerResult.error.message);
      return;
    }

    if (elementResult.error) {
      console.error(elementResult.error);
      alert("Elements loading error: " + elementResult.error.message);
      return;
    }

    if (submissionResult.error) {
      console.warn("Submissions loading warning:", submissionResult.error.message);
      submissions = [];
    } else {
      submissions = submissionResult.data || [];
    }

    players = playerResult.data || [];
    elements = elementResult.data || [];

    renderSwapPlayerOptions();
    renderSwapElementOptions();
    renderPlayers();
    renderElements();

    const categorySelect = $("submissionCategory");
    if (categorySelect && categorySelect.value) {
      const prevEl = $("submissionElementSelect")?.value;
      populateSubmissionElements(categorySelect.value);
      if (prevEl && $("submissionElementSelect")) {
        $("submissionElementSelect").value = prevEl;
        handleSubmissionElementChange();
      }
    }
  }

  // ==========================================
  // PLAYERS
  // ==========================================

  function renderPlayers() {
    const query = $("search").value.trim().toLowerCase();
    const sort = $("sort").value;

    let data = sortedPlayers().filter(player =>
      String(player.name || "").toLowerCase().includes(query)
    );

    if (sort === "pointsLow") {
      data.sort((a, b) => Number(a.points || 0) - Number(b.points || 0));
    }

    if (sort === "name") {
      data.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""))
      );
    }

    const top10 = data
      .filter(player => playerRank(player) <= 10)
      .sort((a, b) => playerRank(a) - playerRank(b));

    const remaining = data
      .filter(player => playerRank(player) > 10)
      .sort((a, b) => playerRank(a) - playerRank(b));

    renderPodium();
    renderPlayerCards(top10);
    renderPlayerTable(remaining);
  }

  function renderPodium() {
    const top = sortedPlayers().slice(0, 3);

    $("podium").innerHTML = top.map((player, index) => {
      const rank = index + 1;

      return `
        <div class="podium-card podium-${rank}">
          <div class="podium-rank">TOP ${rank}</div>
          <div class="podium-name">${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</div>
          <div class="podium-points">${Number(player.points || 0)} POINTS</div>
        </div>
      `;
    }).join("");
  }

  function renderPlayerCards(data) {
    const container = $("playerCards");

    if (!data.length) {
      container.innerHTML = "";
      return;
    }

    container.innerHTML = data.map(player => {
      const rank = playerRank(player);
      const cls = rankClass(rank);

      const skinMarkup = player.skin_url
        ? `<img class="player-skin-image"
             src="${escapeHTML(player.skin_url)}"
             alt="${escapeHTML(player.name)} skin"
             loading="lazy">`
        : `<div class="skin-placeholder"></div>`;

      return `
        <article class="player-card ${cls}"
          data-player-id="${escapeHTML(player.id)}">
          <div class="player-visual">${skinMarkup}</div>
          <div class="player-details">
            <div class="player-rank">GLOBAL RANK ${rankLabel(rank)}</div>
            <div class="player-nickname">${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</div>
            <div class="player-stats">
              <div class="player-stat">
                <label>POINTS</label>
                <strong>${Number(player.points || 0)}</strong>
              </div>
              <div class="player-stat">
                <label>FIRST</label>
                <strong>${Number(player.first || 0)}</strong>
              </div>
              <div class="player-stat">
                <label>HARDEST</label>
                <strong>${escapeHTML(player.hardest || "-")}</strong>
              </div>
            </div>
            <div class="admin-hint">${isAdmin() ? "CLICK TO OPEN PROFILE" : "CLICK TO VIEW PROFILE"}</div>
          </div>
        </article>
      `;
    }).join("");

    container.querySelectorAll(".player-card").forEach(card => {
      card.addEventListener("click", () => {
        const player = players.find(p => String(p.id) === card.dataset.playerId);
        if (player) openPlayerProfile(player);
      });
    });
  }

  function renderPlayerTable(data) {
    const table = $("playerTable");

    if (!data.length) {
      table.innerHTML = "";
      return;
    }

    table.innerHTML = data.map(player => {
      const rank = playerRank(player);

      return `
        <tr>
          <td class="rank-cell">${rank}</td>
          <td class="name-cell">
            <span class="table-player-link"
              data-player-id="${escapeHTML(player.id)}">
              ${escapeHTML(player.name)}
            </span>
            ${renderPlayerBadgesHTML(player)}
          </td>
          <td>${Number(player.points || 0)}</td>
          <td>${Number(player.first || 0)}</td>
          <td>${escapeHTML(player.hardest || "-")}</td>
        </tr>
      `;
    }).join("");

    table.querySelectorAll(".table-player-link").forEach(link => {
      link.addEventListener("click", () => {
        const player = players.find(p => String(p.id) === link.dataset.playerId);
        if (player) openPlayerProfile(player);
      });
    });
  }

  // ==========================================
  // PLAYER PROFILE / SUBMISSIONS / COMPLETIONS / TIKTOK
  // ==========================================

  function resolvePlayerVideoUrl(completion, element, playerSubmissions) {
    const directCompletionVideo = safeVideoUrl(completion?.video_url);
    if (directCompletionVideo) return directCompletionVideo;

    const targetElementName = normalizeName(element?.name);
    const targetElementId = completion?.element_id ? String(completion.element_id) : "";

    const matchedSub = (playerSubmissions || []).find(sub => {
      const status = String(sub.status || "").toLowerCase();
      if (status !== "accepted") return false;

      if (targetElementId && sub.element_id && String(sub.element_id) === targetElementId) {
        return true;
      }

      const subName = normalizeName(sub.element_name || sub.element);
      return Boolean(targetElementName && subName && subName === targetElementName);
    });

    if (matchedSub) {
      return safeVideoUrl(matchedSub.video_url || matchedSub.tiktok);
    }

    return null;
  }

  async function applyAcceptedSubmission({ submission, player, matchedElement, customCategory }) {
    const videoUrl = safeVideoUrl(submission.video_url || submission.tiktok);
    const elementName = String(
      submission.element_name ||
      submission.element ||
      matchedElement?.name ||
      "Unknown element"
    ).trim();

    let resolvedElement = matchedElement || null;

    if (!resolvedElement && elementName) {
      resolvedElement = elements.find(el => {
        const sameName = normalizeName(el.name) === normalizeName(elementName);
        if (!sameName) return false;
        if (customCategory) return el.list_type === customCategory;
        return true;
      }) || null;
    }

    const pointsToAdd = resolvedElement && resolvedElement.points !== undefined && resolvedElement.points !== null
      ? Number(resolvedElement.points || 0)
      : 0;

    if (resolvedElement) {
      const { data: existingCompletions, error: existingErr } = await supabase
        .from("noomi_player_completions")
        .select("*")
        .eq("player_id", player.id)
        .eq("element_id", resolvedElement.id);

      if (existingErr) throw existingErr;

      if (!existingCompletions?.length) {
        const { error: insertCompErr } = await supabase
          .from("noomi_player_completions")
          .insert({
            player_id: player.id,
            element_id: resolvedElement.id,
            video_url: videoUrl || null
          });

        if (insertCompErr) throw insertCompErr;
      } else if (videoUrl) {
        const existingRow = existingCompletions[0];
        if (!safeVideoUrl(existingRow.video_url)) {
          await supabase
            .from("noomi_player_completions")
            .update({ video_url: videoUrl })
            .eq("id", existingRow.id);
        }
      }
    } else {
      const { data: allPlayerComps, error: compsErr } = await supabase
        .from("noomi_player_completions")
        .select("*")
        .eq("player_id", player.id);

      if (compsErr) throw compsErr;

      const existingIds = (allPlayerComps || []).map(c => c.element_id).filter(Boolean);
      let matchedExistingElement = null;

      if (existingIds.length) {
        const { data: compElems } = await supabase
          .from("noomi_elements")
          .select("*")
          .in("id", existingIds);

        matchedExistingElement = (compElems || []).find(
          el => normalizeName(el.name) === normalizeName(elementName)
        ) || null;
      }

      if (matchedExistingElement) {
        const compRow = (allPlayerComps || []).find(
          c => String(c.element_id) === String(matchedExistingElement.id)
        );
        if (compRow && videoUrl && !safeVideoUrl(compRow.video_url)) {
          await supabase
            .from("noomi_player_completions")
            .update({ video_url: videoUrl })
            .eq("id", compRow.id);
        }
      } else if (customCategory && listNames[customCategory]) {
        const listItems = getListElements(customCategory);
        const nextRank = listItems.length
          ? Math.max(...listItems.map(e => Number(e.rank_position || 0))) + 1
          : 1;

        const { data: createdCustomElem, error: createElemErr } = await supabase
          .from("noomi_elements")
          .insert({
            name: elementName,
            list_type: customCategory,
            creator: player.name || "Player",
            points: 0,
            tier: "CUSTOM",
            rank_position: nextRank,
            video_url: videoUrl || null
          })
          .select()
          .single();

        if (!createElemErr && createdCustomElem) {
          resolvedElement = createdCustomElem;
          await supabase
            .from("noomi_player_completions")
            .insert({
              player_id: player.id,
              element_id: createdCustomElem.id,
              video_url: videoUrl || null
            });
        }
      }
    }

    const updatedPoints = Number(player.points || 0) + pointsToAdd;
    const currentFirst = Number(player.first || 0);
    const updatedFirst = currentFirst + 1;

    const currentHardestElem = elements.find(
      el => normalizeName(el.name) === normalizeName(player.hardest)
    );
    const currentHardestPoints = Number(currentHardestElem?.points || 0);
    const newElemPoints = Number(resolvedElement?.points || 0);

    let updatedHardest = player.hardest || "";
    if (!updatedHardest || newElemPoints >= currentHardestPoints) {
      updatedHardest = elementName;
    }

    const { error: updatePlayerErr } = await supabase
      .from("noomi_players")
      .update({
        points: updatedPoints,
        first: updatedFirst,
        hardest: updatedHardest
      })
      .eq("id", player.id);

    if (updatePlayerErr) throw updatePlayerErr;
  }

  async function openPlayerProfile(player) {
    currentProfilePlayer = player;
    openModal("profileModal");

    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</h2>
        <p>GLOBAL RANK #${playerRank(player)}</p>
      </div>
      <p class="empty-state">Loading profile data...</p>
    `;

    const [completionsRes, submissionsRes] = await Promise.all([
      supabase
        .from("noomi_player_completions")
        .select("*")
        .eq("player_id", player.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("noomi_submissions")
        .select("*")
        .order("created_at", { ascending: false })
    ]);

    if (completionsRes.error) {
      $("profileContent").innerHTML = `
        <h2>${escapeHTML(player.name)}</h2>
        <p class="empty-state">Could not load completions: ${escapeHTML(completionsRes.error.message)}</p>
      `;
      return;
    }

    const completionData = completionsRes.data || [];
    const allSubs = submissionsRes.error ? submissions : (submissionsRes.data || []);
    const playerSubmissions = allSubs.filter(sub => belongsToPlayer(sub, player));

    const completedElementIds = new Set(
      completionData.map(c => String(c.element_id))
    );

    const elementIds = completionData.map(c => c.element_id).filter(Boolean);
    let completedElements = [];

    if (elementIds.length) {
      const { data: matchedElements, error: elementError } = await supabase
        .from("noomi_elements")
        .select("*")
        .in("id", elementIds);

      if (elementError) {
        $("profileContent").innerHTML = `
          <h2>${escapeHTML(player.name)}</h2>
          <p class="empty-state">Could not load element details: ${escapeHTML(elementError.message)}</p>
        `;
        return;
      }

      completedElements = matchedElements || [];
    }

    const elementMap = new Map(
      completedElements.map(element => [String(element.id), element])
    );

    const rank = playerRank(player);

    const completionGroups = listOrder.map(type => {
      const groupElements = completionData.map(completion => {
        const element = elementMap.get(String(completion.element_id));

        if (!element || element.list_type !== type) return null;

        const videoUrl = resolvePlayerVideoUrl(completion, element, playerSubmissions);

        return { completion, element, videoUrl };
      }).filter(Boolean);

      return {
        type,
        title: listNames[type],
        elements: groupElements
      };
    }).filter(group => group.elements.length > 0);

    const completionHTML = completionGroups.map(group => `
      <div class="completed-group">
        <h4>${escapeHTML(group.title)}</h4>
        <div class="completed-elements">
          ${group.elements.map(item => `
            <span class="completed-element-item">
              ${item.videoUrl
                ? `<a href="${escapeHTML(item.videoUrl)}"
                     target="_blank" rel="noopener noreferrer">
                     ${escapeHTML(item.element.name)}
                   </a>`
                : `<span>${escapeHTML(item.element.name)}</span>`}
              ${isAdmin() ? `
                <button type="button"
                  class="profile-delete-completion"
                  data-completion-id="${escapeHTML(item.completion.id)}"
                  title="Delete completion">×</button>
              ` : ""}
            </span>
          `).join("")}
        </div>
      </div>
    `).join("");

    const submissionsHTML = `
      <div class="profile-elements-section" id="profileSubmissionsSection">
        <h3>SUBMISSIONS · ${playerSubmissions.length}</h3>
        <p style="font-size:12px;opacity:0.75;margin:4px 0 10px;">
          Total submissions: <strong>${playerSubmissions.length}</strong>
        </p>
        ${playerSubmissions.length ? playerSubmissions.map(sub => {
          const status = String(sub.status || "pending").toLowerCase();
          const statusLabel = {
            pending: "PENDING",
            accepted: "ACCEPTED",
            rejected: "REJECTED"
          }[status] || status.toUpperCase();

          const elName = sub.element_name || sub.element || "Unknown element";
          const videoUrl = safeVideoUrl(sub.video_url || sub.tiktok);

          return `
            <div class="profile-submission-card" data-submission-id="${escapeHTML(sub.id)}">
              <div class="profile-submission-top">
                <strong>${escapeHTML(elName)}</strong>
                <span class="submission-status-badge submission-status-${escapeHTML(status)}">
                  ${escapeHTML(statusLabel)}
                </span>
              </div>
              <p style="font-size:12px;opacity:0.75;margin:4px 0;">
                Submitted: ${escapeHTML(timeAgo(sub.created_at))}
              </p>
              ${sub.notes ? `<p style="font-size:12px;margin:4px 0;">${escapeHTML(sub.notes)}</p>` : ""}
              ${videoUrl
                ? `<p style="margin:6px 0 0;">
                     <a href="${escapeHTML(videoUrl)}" target="_blank" rel="noopener noreferrer">OPEN VIDEO</a>
                   </p>`
                : ""}
              ${isAdmin() && status === "pending" ? `
                <div class="profile-submission-actions">
                  <button
                    type="button"
                    class="primary-btn profile-accept-sub-btn"
                    data-submission-id="${escapeHTML(sub.id)}"
                  >ACCEPT</button>
                  <button
                    type="button"
                    class="danger-btn profile-reject-sub-btn"
                    data-submission-id="${escapeHTML(sub.id)}"
                  >REJECT</button>
                </div>
              ` : ""}
            </div>
          `;
        }).join("") : `<p class="empty-state">No submissions from this player yet.</p>`}
      </div>
    `;

    const canEditTikTok = Boolean(
      isAdmin() ||
      (currentUser && player.user_id &&
        String(player.user_id) === String(currentUser.id))
    );

    const tiktokUrl = safeTikTokProfileUrl(player.tiktok_url);

    const tiktokHTML = `
      <div class="profile-elements-section">
        <h3>TIKTOK PROFILE</h3>

        ${tiktokUrl
          ? `<p>
               <a href="${escapeHTML(tiktokUrl)}"
                  target="_blank"
                  rel="noopener noreferrer">
                  OPEN TIKTOK PROFILE
               </a>
             </p>`
          : `<p class="empty-state">TikTok profile has not been added.</p>`}

        ${canEditTikTok ? `
          <form id="profileTikTokForm" style="margin-top:12px;">
            <label for="profileTikTokInput">
              ${tiktokUrl ? "CHANGE TIKTOK PROFILE URL" : "ADD TIKTOK PROFILE URL"}
            </label>

            <input
              type="url"
              id="profileTikTokInput"
              value="${escapeHTML(tiktokUrl || "")}"
              placeholder="https://www.tiktok.com/@username"
              style="width:100%;"
            >

            <button class="primary-btn" type="submit" style="margin-top:10px;">
              SAVE TIKTOK LINK
            </button>

            <p id="profileTikTokMessage"></p>
          </form>
        ` : ""}
      </div>
    `;

    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</h2>
        <p>GLOBAL RANK #${rank}</p>
      </div>

      <div class="profile-stats">
        <div class="profile-stat-box">
          <label>POINTS</label>
          <strong>${Number(player.points || 0)}</strong>
        </div>
        <div class="profile-stat-box">
          <label>FIRST</label>
          <strong>${Number(player.first || 0)}</strong>
        </div>
        <div class="profile-stat-box">
          <label>HARDEST</label>
          <strong>${escapeHTML(player.hardest || "-")}</strong>
        </div>
        <div class="profile-stat-box">
          <label>COMPLETED</label>
          <strong>${completionData.length}</strong>
        </div>
      </div>

      ${tiktokHTML}

      <div class="profile-elements-section">
        <h3>COMPLETED ELEMENTS</h3>
        ${completionGroups.length
          ? completionHTML
          : `<p class="empty-state">This player has no recorded completions yet.</p>`}
      </div>

      ${submissionsHTML}

      ${isAdmin() ? `
        <div class="profile-admin-actions">
          <button class="primary-btn" id="profileAddCompletionBtn">
            ADD COMPLETIONS
          </button>
          <button class="secondary-btn" id="profileEditPlayerBtn">
            EDIT PLAYER
          </button>
        </div>

        <div id="profileAddCompletionArea" class="hidden">
          <form id="profileAddCompletionForm">
            <label for="profileElementSelect">
              SELECT ELEMENTS (MULTIPLE)
            </label>

            <select
              id="profileElementSelect"
              multiple
              size="12"
              required
              style="width:100%;min-height:260px;"
            >
              ${listOrder.map(type => {
                const groupElements = elements
                  .filter(element => element.list_type === type)
                  .sort((a, b) => {
                    const rankA = Number(a.rank_position);
                    const rankB = Number(b.rank_position);

                    if (
                      Number.isFinite(rankA) &&
                      Number.isFinite(rankB) &&
                      rankA !== rankB
                    ) {
                      return rankA - rankB;
                    }

                    if (Number.isFinite(rankA) && !Number.isFinite(rankB)) return -1;
                    if (!Number.isFinite(rankA) && Number.isFinite(rankB)) return 1;

                    return String(a.name || "").localeCompare(String(b.name || ""));
                  });

                if (!groupElements.length) return "";

                return `
                  <optgroup label="${escapeHTML(listNames[type])}">
                    ${groupElements.map(element => {
                      const alreadyAdded = completedElementIds.has(
                        String(element.id)
                      );

                      return `
                        <option
                          value="${escapeHTML(element.id)}"
                          ${alreadyAdded ? "disabled" : ""}
                        >
                          ${alreadyAdded ? "✓ ADDED" : "+ NOT COMPLETED"}
                          — ${escapeHTML(element.name)}
                          — ${escapeHTML(element.tier || "-")}
                          — ${Number(element.points || 0)} pts
                        </option>
                      `;
                    }).join("")}
                  </optgroup>
                `;
              }).join("")}
            </select>

            <p style="font-size:12px;opacity:0.7;margin-top:8px;">
              ✓ ADDED = already recorded. + NOT COMPLETED = available to add.
            </p>

            <label for="profileCompletionVideo">
              VIDEO URL (OPTIONAL — SAME FOR ALL)
            </label>

            <input
              type="url"
              id="profileCompletionVideo"
              placeholder="https://..."
            >

            <button class="primary-btn" type="submit">
              ADD SELECTED COMPLETIONS
            </button>

            <p id="profileCompletionMessage"></p>
          </form>
        </div>
      ` : ""}
    `;

    if (isAdmin()) {
      document.querySelectorAll(".profile-accept-sub-btn, .profile-reject-sub-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          if (!isAdmin()) return;

          const submissionId = btn.dataset.submissionId;
          const isAccept = btn.classList.contains("profile-accept-sub-btn");
          const targetSub = playerSubmissions.find(s => String(s.id) === String(submissionId));

          if (!targetSub) return;

          if (!isAccept && !confirm("Reject this submission?")) {
            return;
          }

          const card = btn.closest(".profile-submission-card");
          card?.querySelectorAll("button").forEach(b => (b.disabled = true));
          btn.textContent = "SAVING...";

          try {
            if (isAccept) {
              const matchedElement = targetSub.element_id
                ? elements.find(e => String(e.id) === String(targetSub.element_id)) || null
                : null;

              let customCategory = targetSub.list_type || null;

              if (!matchedElement && (!customCategory || !listNames[customCategory])) {
                const notesStr = String(targetSub.notes || "");
                const foundKey = Object.entries(listNames).find(([, label]) =>
                  notesStr.toUpperCase().includes(label)
                );
                if (foundKey) {
                  customCategory = foundKey[0];
                }
              }

              await applyAcceptedSubmission({
                submission: targetSub,
                player,
                matchedElement,
                customCategory
              });

              const { error: statusErr } = await supabase
                .from("noomi_submissions")
                .update({ status: "accepted" })
                .eq("id", submissionId);

              if (statusErr) throw statusErr;
            } else {
              const { error: rejectErr } = await supabase
                .from("noomi_submissions")
                .update({ status: "rejected" })
                .eq("id", submissionId);

              if (rejectErr) throw rejectErr;
            }

            await loadData();

            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );

            if (refreshedPlayer) {
              await openPlayerProfile(refreshedPlayer);
            }
          } catch (err) {
            console.error("Profile submission moderation error:", err);
            alert("Error updating submission: " + err.message);
            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );
            if (refreshedPlayer) {
              await openPlayerProfile(refreshedPlayer);
            }
          }
        });
      });
    }

    if (canEditTikTok) {
      $("profileTikTokForm").addEventListener("submit", async event => {
        event.preventDefault();

        const rawUrl = $("profileTikTokInput").value.trim();
        const newUrl = rawUrl ? safeTikTokProfileUrl(rawUrl) : null;

        if (rawUrl && !newUrl) {
          message(
            "profileTikTokMessage",
            "Enter a valid TikTok profile URL, for example: https://www.tiktok.com/@username"
          );
          return;
        }

        message("profileTikTokMessage", "Saving...");

        try {
          let updateQuery = supabase
            .from("noomi_players")
            .update({ tiktok_url: newUrl })
            .eq("id", player.id);

          if (!isAdmin()) {
            updateQuery = updateQuery.eq("user_id", currentUser.id);
          }

          const { error: updateError } = await updateQuery;

          if (updateError) throw updateError;

          player.tiktok_url = newUrl;

          await loadData();

          const updatedPlayer = players.find(
            p => String(p.id) === String(player.id)
          );

          if (updatedPlayer) {
            await openPlayerProfile(updatedPlayer);
          }
        } catch (error) {
          message("profileTikTokMessage", "Error: " + error.message);
        }
      });
    }

    if (isAdmin()) {
      $("profileAddCompletionBtn").addEventListener("click", () => {
        $("profileAddCompletionArea").classList.toggle("hidden");
      });

      $("profileEditPlayerBtn").addEventListener("click", () => {
        openEditPlayer(currentProfilePlayer);
      });

      $("profileAddCompletionForm").addEventListener("submit", async event => {
        event.preventDefault();
        if (!isAdmin()) return;

        const selectedIds = Array.from(
          $("profileElementSelect").selectedOptions
        ).map(option => option.value);

        const videoUrl = $("profileCompletionVideo").value.trim();

        if (!selectedIds.length) {
          message("profileCompletionMessage", "Select at least one element.");
          return;
        }

        if (videoUrl && !safeVideoUrl(videoUrl)) {
          message(
            "profileCompletionMessage",
            "Please enter a valid HTTP or HTTPS URL."
          );
          return;
        }

        const uniqueSelectedIds = [...new Set(selectedIds.map(String))];

        const alreadyCompletedIds = new Set(
          completionData.map(c => String(c.element_id))
        );

        const newIds = uniqueSelectedIds.filter(id =>
          !alreadyCompletedIds.has(id)
        );

        if (!newIds.length) {
          message(
            "profileCompletionMessage",
            "All selected elements are already recorded."
          );
          return;
        }

        const selectedElements = elements.filter(element =>
          newIds.includes(String(element.id))
        );

        if (selectedElements.length !== newIds.length) {
          message(
            "profileCompletionMessage",
            "Some selected elements could not be found."
          );
          return;
        }

        const earnedPoints = selectedElements.reduce(
          (sum, element) => sum + Number(element.points || 0),
          0
        );

        const newPoints = Number(player.points || 0) + earnedPoints;

        const completionRecords = selectedElements.map(element => ({
          player_id: player.id,
          element_id: element.id,
          video_url: videoUrl || null
        }));

        const submitButton = $("profileAddCompletionForm")
          .querySelector('button[type="submit"]');

        submitButton.disabled = true;

        message(
          "profileCompletionMessage",
          `Saving ${completionRecords.length} completions...`
        );

        try {
          const { data: insertedCompletions, error: insertError } =
            await supabase
              .from("noomi_player_completions")
              .insert(completionRecords)
              .select();

          if (insertError) throw insertError;

          const { error: pointsError } = await supabase
            .from("noomi_players")
            .update({ points: newPoints })
            .eq("id", player.id);

          if (pointsError) {
            if (insertedCompletions?.length) {
              const insertedIds = insertedCompletions.map(c => c.id);

              await supabase
                .from("noomi_player_completions")
                .delete()
                .in("id", insertedIds);
            }

            throw pointsError;
          }

          message(
            "profileCompletionMessage",
            `Successfully added ${selectedElements.length} completions! +${earnedPoints} points.`
          );

          await loadData();

          const refreshedPlayer = players.find(
            p => String(p.id) === String(player.id)
          );

          if (refreshedPlayer) {
            await openPlayerProfile(refreshedPlayer);
          }
        } catch (error) {
          message("profileCompletionMessage", "Error: " + error.message);
        } finally {
          if (submitButton.isConnected) submitButton.disabled = false;
        }
      });

      document.querySelectorAll(".profile-delete-completion").forEach(button => {
        button.addEventListener("click", async () => {
          if (!isAdmin()) return;

          const completionId = button.dataset.completionId;

          const completion = completionData.find(c =>
            String(c.id) === String(completionId)
          );

          if (!completion) {
            alert("Completion could not be found.");
            return;
          }

          const element = elementMap.get(String(completion.element_id));

          if (!element) {
            alert("Associated element could not be found.");
            return;
          }

          const earnedPoints = Number(element.points || 0);
          const oldPoints = Number(player.points || 0);
          const newPoints = Math.max(0, oldPoints - earnedPoints);

          if (!confirm(
            `Delete this completion?\n\n` +
            `Player points: ${oldPoints}\n` +
            `Points removed: ${earnedPoints}\n` +
            `New total: ${newPoints}`
          )) return;

          button.disabled = true;

          try {
            const { error: deleteError } = await supabase
              .from("noomi_player_completions")
              .delete()
              .eq("id", completionId);

            if (deleteError) throw deleteError;

            const { error: pointsError } = await supabase
              .from("noomi_players")
              .update({ points: newPoints })
              .eq("id", player.id);

            if (pointsError) {
              await supabase.from("noomi_player_completions").insert({
                player_id: completion.player_id,
                element_id: completion.element_id,
                video_url: completion.video_url || null
              });

              throw pointsError;
            }

            await loadData();

            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );

            if (refreshedPlayer) await openPlayerProfile(refreshedPlayer);
          } catch (error) {
            alert("Error: " + error.message);
            await loadData();

            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );

            if (refreshedPlayer) await openPlayerProfile(refreshedPlayer);
          } finally {
            button.disabled = false;
          }
        });
      });
    }
  }
  
    const completionData = completionsRes.data || [];
    const allSubs = submissionsRes.error ? submissions : (submissionsRes.data || []);
    const playerSubmissions = allSubs.filter(sub => belongsToPlayer(sub, player));

    const completedElementIds = new Set(
      completionData.map(c => String(c.element_id))
    );

    const elementIds = completionData.map(c => c.element_id).filter(Boolean);
    let completedElements = [];

    if (elementIds.length) {
      const { data: matchedElements, error: elementError } = await supabase
        .from("noomi_elements")
        .select("*")
        .in("id", elementIds);

      if (elementError) {
        $("profileContent").innerHTML = `
          <h2>${escapeHTML(player.name)}</h2>
          <p class="empty-state">Could not load element details: ${escapeHTML(elementError.message)}</p>
        `;
        return;
      }

      completedElements = matchedElements || [];
    }

    const elementMap = new Map(
      completedElements.map(element => [String(element.id), element])
    );

    const rank = playerRank(player);

    const completionGroups = listOrder.map(type => {
      const groupElements = completionData.map(completion => {
        const element = elementMap.get(String(completion.element_id));

        if (!element || element.list_type !== type) return null;

        const videoUrl = resolvePlayerVideoUrl(completion, element, playerSubmissions);

        return { completion, element, videoUrl };
      }).filter(Boolean);

      return {
        type,
        title: listNames[type],
        elements: groupElements
      };
    }).filter(group => group.elements.length > 0);

    const completionHTML = completionGroups.map(group => `
      <div class="completed-group">
        <h4>${escapeHTML(group.title)}</h4>
        <div class="completed-elements">
          ${group.elements.map(item => `
            <span class="completed-element-item">
              ${item.videoUrl
                ? `<a href="${escapeHTML(item.videoUrl)}"
                     target="_blank" rel="noopener noreferrer">
                     ${escapeHTML(item.element.name)}
                   </a>`
                : `<span>${escapeHTML(item.element.name)}</span>`}
              ${isAdmin() ? `
                <button type="button"
                  class="profile-delete-completion"
                  data-completion-id="${escapeHTML(item.completion.id)}"
                  title="Delete completion">×</button>
              ` : ""}
            </span>
          `).join("")}
        </div>
      </div>
    `).join("");

    const submissionsHTML = `
      <div class="profile-elements-section" id="profileSubmissionsSection">
        <h3>SUBMISSIONS (${playerSubmissions.length})</h3>
        ${playerSubmissions.length ? playerSubmissions.map(sub => {
          const status = String(sub.status || "pending").toLowerCase();
          const statusLabel = {
            pending: "PENDING",
            accepted: "ACCEPTED",
            rejected: "REJECTED"
          }[status] || status.toUpperCase();

          const elName = sub.element_name || sub.element || "Unknown element";
          const videoUrl = safeVideoUrl(sub.video_url || sub.tiktok);

          return `
            <div class="profile-submission-card" data-submission-id="${escapeHTML(sub.id)}">
              <div class="profile-submission-top">
                <strong>${escapeHTML(elName)}</strong>
                <span class="submission-status-badge submission-status-${escapeHTML(status)}">
                  ${escapeHTML(statusLabel)}
                </span>
              </div>
              <p style="font-size:12px;opacity:0.75;margin:4px 0;">
                Submitted: ${escapeHTML(timeAgo(sub.created_at))}
              </p>
              ${sub.notes ? `<p style="font-size:12px;margin:4px 0;">${escapeHTML(sub.notes)}</p>` : ""}
              ${videoUrl
                ? `<p style="margin:6px 0 0;">
                     <a href="${escapeHTML(videoUrl)}" target="_blank" rel="noopener noreferrer">OPEN VIDEO</a>
                   </p>`
                : ""}
              ${isAdmin() && status === "pending" ? `
                <div class="profile-submission-actions">
                  <button
                    type="button"
                    class="primary-btn profile-accept-sub-btn"
                    data-submission-id="${escapeHTML(sub.id)}"
                  >ACCEPT</button>
                  <button
                    type="button"
                    class="danger-btn profile-reject-sub-btn"
                    data-submission-id="${escapeHTML(sub.id)}"
                  >REJECT</button>
                </div>
              ` : ""}
            </div>
          `;
        }).join("") : `<p class="empty-state">No submissions from this player yet.</p>`}
      </div>
    `;

    const canEditTikTok = Boolean(
      isAdmin() ||
      (currentUser && player.user_id &&
        String(player.user_id) === String(currentUser.id))
    );

    const tiktokUrl = safeTikTokProfileUrl(player.tiktok_url);

    const tiktokHTML = `
      <div class="profile-elements-section">
        <h3>TIKTOK PROFILE</h3>

        ${tiktokUrl
          ? `<p>
               <a href="${escapeHTML(tiktokUrl)}"
                  target="_blank"
                  rel="noopener noreferrer">
                  OPEN TIKTOK PROFILE
               </a>
             </p>`
          : `<p class="empty-state">TikTok profile has not been added.</p>`}

        ${canEditTikTok ? `
          <form id="profileTikTokForm" style="margin-top:12px;">
            <label for="profileTikTokInput">
              ${tiktokUrl ? "CHANGE TIKTOK PROFILE URL" : "ADD TIKTOK PROFILE URL"}
            </label>

            <input
              type="url"
              id="profileTikTokInput"
              value="${escapeHTML(tiktokUrl || "")}"
              placeholder="https://www.tiktok.com/@username"
              style="width:100%;"
            >

            <button class="primary-btn" type="submit" style="margin-top:10px;">
              SAVE TIKTOK LINK
            </button>

            <p id="profileTikTokMessage"></p>
          </form>
        ` : ""}
      </div>
    `;

    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</h2>
        <p>GLOBAL RANK #${rank}</p>
      </div>

      <div class="profile-stats">
        <div class="profile-stat-box">
          <label>POINTS</label>
          <strong>${Number(player.points || 0)}</strong>
        </div>
        <div class="profile-stat-box">
          <label>FIRST</label>
          <strong>${Number(player.first || 0)}</strong>
        </div>
        <div class="profile-stat-box">
          <label>HARDEST</label>
          <strong>${escapeHTML(player.hardest || "-")}</strong>
        </div>
        <div class="profile-stat-box">
          <label>COMPLETED</label>
          <strong>${completionData.length}</strong>
        </div>
      </div>

      ${tiktokHTML}

      <div class="profile-elements-section">
        <h3>COMPLETED ELEMENTS</h3>
        ${completionGroups.length
          ? completionHTML
          : `<p class="empty-state">This player has no recorded completions yet.</p>`}
      </div>

      ${submissionsHTML}

      ${isAdmin() ? `
        <div class="profile-admin-actions">
          <button class="primary-btn" id="profileAddCompletionBtn">
            ADD COMPLETIONS
          </button>
          <button class="secondary-btn" id="profileEditPlayerBtn">
            EDIT PLAYER
          </button>
        </div>

        <div id="profileAddCompletionArea" class="hidden">
          <form id="profileAddCompletionForm">
            <label for="profileElementSelect">
              SELECT ELEMENTS (MULTIPLE)
            </label>

            <select
              id="profileElementSelect"
              multiple
              size="12"
              required
              style="width:100%;min-height:260px;"
            >
              ${listOrder.map(type => {
                const groupElements = elements
                  .filter(element => element.list_type === type)
                  .sort((a, b) => {
                    const rankA = Number(a.rank_position);
                    const rankB = Number(b.rank_position);

                    if (
                      Number.isFinite(rankA) &&
                      Number.isFinite(rankB) &&
                      rankA !== rankB
                    ) {
                      return rankA - rankB;
                    }

                    if (Number.isFinite(rankA) && !Number.isFinite(rankB)) return -1;
                    if (!Number.isFinite(rankA) && Number.isFinite(rankB)) return 1;

                    return String(a.name || "").localeCompare(String(b.name || ""));
                  });

                if (!groupElements.length) return "";

                return `
                  <optgroup label="${escapeHTML(listNames[type])}">
                    ${groupElements.map(element => {
                      const alreadyAdded = completedElementIds.has(
                        String(element.id)
                      );

                      return `
                        <option
                          value="${escapeHTML(element.id)}"
                          ${alreadyAdded ? "disabled" : ""}
                        >
                          ${alreadyAdded ? "✓ ADDED" : "+ NOT COMPLETED"}
                          — ${escapeHTML(element.name)}
                          — ${escapeHTML(element.tier || "-")}
                          — ${Number(element.points || 0)} pts
                        </option>
                      `;
                    }).join("")}
                  </optgroup>
                `;
              }).join("")}
            </select>

            <p style="font-size:12px;opacity:0.7;margin-top:8px;">
              ✓ ADDED = already recorded. + NOT COMPLETED = available to add.
            </p>

            <label for="profileCompletionVideo">
              VIDEO URL (OPTIONAL — SAME FOR ALL)
            </label>

            <input
              type="url"
              id="profileCompletionVideo"
              placeholder="https://..."
            >

            <button class="primary-btn" type="submit">
              ADD SELECTED COMPLETIONS
            </button>

            <p id="profileCompletionMessage"></p>
          </form>
        </div>
      ` : ""}
    `;

    // Accept / Reject inside player profile
    if (isAdmin()) {
      document.querySelectorAll(".profile-accept-sub-btn, .profile-reject-sub-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          if (!isAdmin()) return;

          const submissionId = btn.dataset.submissionId;
          const isAccept = btn.classList.contains("profile-accept-sub-btn");
          const targetSub = playerSubmissions.find(s => String(s.id) === String(submissionId));

          if (!targetSub) return;

          if (!isAccept && !confirm("Reject this submission?")) {
            return;
          }

          const card = btn.closest(".profile-submission-card");
          card?.querySelectorAll("button").forEach(b => (b.disabled = true));
          btn.textContent = "SAVING...";

          try {
            if (isAccept) {
              const matchedElement = targetSub.element_id
                ? elements.find(e => String(e.id) === String(targetSub.element_id)) || null
                : null;

              let customCategory = targetSub.list_type || null;

              if (!matchedElement && (!customCategory || !listNames[customCategory])) {
                const notesStr = String(targetSub.notes || "");
                const foundKey = Object.entries(listNames).find(([, label]) =>
                  notesStr.toUpperCase().includes(label)
                );
                if (foundKey) {
                  customCategory = foundKey[0];
                }
              }

              await applyAcceptedSubmission({
                submission: targetSub,
                player,
                matchedElement,
                customCategory
              });

              const { error: statusErr } = await supabase
                .from("noomi_submissions")
                .update({ status: "accepted" })
                .eq("id", submissionId);

              if (statusErr) throw statusErr;
            } else {
              const { error: rejectErr } = await supabase
                .from("noomi_submissions")
                .update({ status: "rejected" })
                .eq("id", submissionId);

              if (rejectErr) throw rejectErr;
            }

            await loadData();

            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );

            if (refreshedPlayer) {
              await openPlayerProfile(refreshedPlayer);
            }
          } catch (err) {
            console.error("Profile submission moderation error:", err);
            alert("Error updating submission: " + err.message);
            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );
            if (refreshedPlayer) {
              await openPlayerProfile(refreshedPlayer);
            }
          }
        });
      });
    }

    if (canEditTikTok) {
      $("profileTikTokForm").addEventListener("submit", async event => {
        event.preventDefault();

        const rawUrl = $("profileTikTokInput").value.trim();
        const newUrl = rawUrl ? safeTikTokProfileUrl(rawUrl) : null;

        if (rawUrl && !newUrl) {
          message(
            "profileTikTokMessage",
            "Enter a valid TikTok profile URL, for example: https://www.tiktok.com/@username"
          );
          return;
        }

        message("profileTikTokMessage", "Saving...");

        try {
          let updateQuery = supabase
            .from("noomi_players")
            .update({ tiktok_url: newUrl })
            .eq("id", player.id);

          if (!isAdmin()) {
            updateQuery = updateQuery.eq("user_id", currentUser.id);
          }

          const { error: updateError } = await updateQuery;

          if (updateError) throw updateError;

          player.tiktok_url = newUrl;

          await loadData();

          const updatedPlayer = players.find(
            p => String(p.id) === String(player.id)
          );

          if (updatedPlayer) {
            await openPlayerProfile(updatedPlayer);
          }
        } catch (error) {
          message("profileTikTokMessage", "Error: " + error.message);
        }
      });
    }

    if (isAdmin()) {
      $("profileAddCompletionBtn").addEventListener("click", () => {
        $("profileAddCompletionArea").classList.toggle("hidden");
      });

      $("profileEditPlayerBtn").addEventListener("click", () => {
        openEditPlayer(currentProfilePlayer);
      });

      $("profileAddCompletionForm").addEventListener("submit", async event => {
        event.preventDefault();
        if (!isAdmin()) return;

        const selectedIds = Array.from(
          $("profileElementSelect").selectedOptions
        ).map(option => option.value);

        const videoUrl = $("profileCompletionVideo").value.trim();

        if (!selectedIds.length) {
          message("profileCompletionMessage", "Select at least one element.");
          return;
        }

        if (videoUrl && !safeVideoUrl(videoUrl)) {
          message(
            "profileCompletionMessage",
            "Please enter a valid HTTP or HTTPS URL."
          );
          return;
        }

        const uniqueSelectedIds = [...new Set(selectedIds.map(String))];

        const alreadyCompletedIds = new Set(
          completionData.map(c => String(c.element_id))
        );

        const newIds = uniqueSelectedIds.filter(id =>
          !alreadyCompletedIds.has(id)
        );

        if (!newIds.length) {
          message(
            "profileCompletionMessage",
            "All selected elements are already recorded."
          );
          return;
        }

        const selectedElements = elements.filter(element =>
          newIds.includes(String(element.id))
        );

        if (selectedElements.length !== newIds.length) {
          message(
            "profileCompletionMessage",
            "Some selected elements could not be found."
          );
          return;
        }

        const earnedPoints = selectedElements.reduce(
          (sum, element) => sum + Number(element.points || 0),
          0
        );

        const newPoints = Number(player.points || 0) + earnedPoints;

        const completionRecords = selectedElements.map(element => ({
          player_id: player.id,
          element_id: element.id,
          video_url: videoUrl || null
        }));

        const submitButton = $("profileAddCompletionForm")
          .querySelector('button[type="submit"]');

        submitButton.disabled = true;

        message(
          "profileCompletionMessage",
          `Saving ${completionRecords.length} completions...`
        );

        try {
          const { data: insertedCompletions, error: insertError } =
            await supabase
              .from("noomi_player_completions")
              .insert(completionRecords)
              .select();

          if (insertError) throw insertError;

          const { error: pointsError } = await supabase
            .from("noomi_players")
            .update({ points: newPoints })
            .eq("id", player.id);

          if (pointsError) {
            if (insertedCompletions?.length) {
              const insertedIds = insertedCompletions.map(c => c.id);

              await supabase
                .from("noomi_player_completions")
                .delete()
                .in("id", insertedIds);
            }

            throw pointsError;
          }

          message(
            "profileCompletionMessage",
            `Successfully added ${selectedElements.length} completions! +${earnedPoints} points.`
          );

          await loadData();

          const refreshedPlayer = players.find(
            p => String(p.id) === String(player.id)
          );

          if (refreshedPlayer) {
            await openPlayerProfile(refreshedPlayer);
          }
        } catch (error) {
          message("profileCompletionMessage", "Error: " + error.message);
        } finally {
          if (submitButton.isConnected) submitButton.disabled = false;
        }
      });

      document.querySelectorAll(".profile-delete-completion").forEach(button => {
        button.addEventListener("click", async () => {
          if (!isAdmin()) return;

          const completionId = button.dataset.completionId;

          const completion = completionData.find(c =>
            String(c.id) === String(completionId)
          );

          if (!completion) {
            alert("Completion could not be found.");
            return;
          }

          const element = elementMap.get(String(completion.element_id));

          if (!element) {
            alert("Associated element could not be found.");
            return;
          }

          const earnedPoints = Number(element.points || 0);
          const oldPoints = Number(player.points || 0);
          const newPoints = Math.max(0, oldPoints - earnedPoints);

          if (!confirm(
            `Delete this completion?\n\n` +
            `Player points: ${oldPoints}\n` +
            `Points removed: ${earnedPoints}\n` +
            `New total: ${newPoints}`
          )) return;

          button.disabled = true;

          try {
            const { error: deleteError } = await supabase
              .from("noomi_player_completions")
              .delete()
              .eq("id", completionId);

            if (deleteError) throw deleteError;

            const { error: pointsError } = await supabase
              .from("noomi_players")
              .update({ points: newPoints })
              .eq("id", player.id);

            if (pointsError) {
              await supabase.from("noomi_player_completions").insert({
                player_id: completion.player_id,
                element_id: completion.element_id,
                video_url: completion.video_url || null
              });

              throw pointsError;
            }

            await loadData();

            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );

            if (refreshedPlayer) await openPlayerProfile(refreshedPlayer);
          } catch (error) {
            alert("Error: " + error.message);
            await loadData();

            const refreshedPlayer = players.find(
              p => String(p.id) === String(player.id)
            );

            if (refreshedPlayer) await openPlayerProfile(refreshedPlayer);
          } finally {
            button.disabled = false;
          }
        });
      });
    }
  }

  // ==========================================
  // ELEMENT INFORMATION PROFILE
  // ==========================================

  function openElementProfile(element) {
    currentProfilePlayer = null;

    const videoUrl = safeVideoUrl(element.video_url);

    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(element.name)}</h2>
        <p>${escapeHTML(listNames[element.list_type] || element.list_type || "")}</p>
      </div>

      <div class="profile-stats">
        <div class="profile-stat-box">
          <label>POINTS</label>
          <strong>${Number(element.points || 0)}</strong>
        </div>

        <div class="profile-stat-box">
          <label>TIER</label>
          <strong>${escapeHTML(element.tier || "-")}</strong>
        </div>

        <div class="profile-stat-box">
          <label>RANK</label>
          <strong>${escapeHTML(element.rank_position ?? "-")}</strong>
        </div>
      </div>

      <div class="profile-elements-section">
        <h3>ELEMENT INFORMATION</h3>

        <div class="completed-group">
          <p><strong>CREATOR</strong></p>
          <p>${escapeHTML(element.creator || "-")}</p>
        </div>

        ${videoUrl ? `
          <div class="completed-group">
            <p><strong>VIDEO</strong></p>
            <p>
              <a href="${escapeHTML(videoUrl)}"
                 target="_blank"
                 rel="noopener noreferrer">
                 OPEN VIDEO
              </a>
            </p>
          </div>
        ` : ""}
      </div>

      <button class="secondary-btn" id="elementProfileBackBtn">
        CLOSE
      </button>
    `;

    openModal("profileModal");

    $("elementProfileBackBtn").addEventListener("click", () => {
      closeModal("profileModal");
    });
  }

  // ==========================================
  // EDIT PLAYER
  // ==========================================

  function openEditPlayer(player) {
    if (!isAdmin()) return;

    $("editPlayerId").value = player.id;
    $("editPlayerName").value = player.name || "";
    $("editPlayerPoints").value = player.points ?? 0;
    $("editPlayerFirst").value = player.first ?? 0;
    $("editPlayerHardest").value = player.hardest || "";

    clearSkinPreview("editPlayerSkin", "editPlayerSkinPreview");

    if (player.skin_url) {
      $("editPlayerSkinPreview").src = player.skin_url;
      show("editPlayerSkinPreview");
    }

    message("editPlayerMessage", "");
    openModal("editPlayerModal");
  }

  $("editPlayerForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;

    const id = $("editPlayerId").value;
    const skinFile = $("editPlayerSkin").files?.[0];

    const update = {
      name: $("editPlayerName").value.trim(),
      points: Number($("editPlayerPoints").value),
      first: Number($("editPlayerFirst").value || 0),
      hardest: $("editPlayerHardest").value.trim()
    };

    message("editPlayerMessage", "Saving...");

    try {
      if (skinFile) {
        message("editPlayerMessage", "Uploading skin...");
        update.skin_url = await uploadPlayerSkin(id, skinFile);
      }

      const { error } = await supabase
        .from("noomi_players")
        .update(update)
        .eq("id", id);

      if (error) throw error;

      clearSkinPreview("editPlayerSkin", "editPlayerSkinPreview");
      closeModal("editPlayerModal");

      await loadData();

      const updatedPlayer = players.find(p => String(p.id) === String(id));

      if (updatedPlayer) {
        currentProfilePlayer = updatedPlayer;
        await openPlayerProfile(updatedPlayer);
      }
    } catch (error) {
      message("editPlayerMessage", error.message);
    }
  });

  $("deletePlayerBtn").addEventListener("click", async () => {
    if (!isAdmin()) return;

    const id = $("editPlayerId").value;
    const player = players.find(p => String(p.id) === String(id));

    if (!player || !confirm(`Delete ${player.name}?`)) return;

    const { error } = await supabase
      .from("noomi_players")
      .delete()
      .eq("id", id);

    if (error) {
      message("editPlayerMessage", error.message);
      return;
    }

    closeModal("editPlayerModal");
    closeModal("profileModal");
    currentProfilePlayer = null;

    await loadData();
  });

  // ==========================================
  // SEARCH / SORT PLAYERS
  // ==========================================

  $("search").addEventListener("input", renderPlayers);
  $("sort").addEventListener("change", renderPlayers);

  // ==========================================
  // ELEMENTS
  // ==========================================

  function renderElements() {
    const query = $("elementSearch").value.trim().toLowerCase();
    const sort = $("elementSort").value;

    let data = elements.filter(element =>
      element.list_type === selectedList &&
      String(element.name || "").toLowerCase().includes(query)
    );

    if (sort === "points") {
      data.sort((a, b) => Number(b.points || 0) - Number(a.points || 0));
    }

    if (sort === "pointsLow") {
      data.sort((a, b) => Number(a.points || 0) - Number(b.points || 0));
    }

    if (sort === "name") {
      data.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""))
      );
    }

    if (sort === "position") {
      data.sort((a, b) => {
        const rankA = Number(a.rank_position);
        const rankB = Number(b.rank_position);

        if (Number.isFinite(rankA) && Number.isFinite(rankB) && rankA !== rankB) {
          return rankA - rankB;
        }

        if (Number.isFinite(rankA) && !Number.isFinite(rankB)) return -1;
        if (!Number.isFinite(rankA) && Number.isFinite(rankB)) return 1;

        return String(a.name || "").localeCompare(String(b.name || ""));
      });
    }

    $("elementTable").innerHTML = data.map((element, index) => {
      const videoUrl = safeVideoUrl(element.video_url);

      const elementName = videoUrl
        ? `<a class="element-name-link"
             href="${escapeHTML(videoUrl)}"
             target="_blank"
             rel="noopener noreferrer">${escapeHTML(element.name)}</a>`
        : escapeHTML(element.name);

      return `
        <tr>
          <td>${index + 1}</td>
          <td class="name-cell">
            ${elementName}
            <button
              type="button"
              class="element-info-btn"
              data-element-id="${escapeHTML(element.id)}"
              title="Element information"
            >INFO</button>
          </td>
          <td>${escapeHTML(element.creator || "-")}</td>
          <td>${Number(element.points || 0)}</td>
          <td>${escapeHTML(element.tier || "-")}</td>
          <td>
            ${videoUrl
              ? `<a href="${escapeHTML(videoUrl)}"
                   target="_blank" rel="noopener noreferrer">VIDEO</a>`
              : "-"}
            ${isAdmin() ? `
              <button
                type="button"
                class="danger-btn delete-element-btn"
                data-element-id="${escapeHTML(element.id)}"
                style="margin-left:8px;"
              >DELETE</button>
            ` : ""}
          </td>
        </tr>
      `;
    }).join("");

    if (!data.length) {
      $("elementTable").innerHTML =
        `<tr><td colspan="6">No elements found.</td></tr>`;
    }
  }

  $("elementSearch").addEventListener("input", renderElements);
  $("elementSort").addEventListener("change", renderElements);

  // ==========================================
  // ELEMENT INFO BUTTON
  // ==========================================

  $("elementTable").addEventListener("click", event => {
    const infoButton = event.target.closest(".element-info-btn");

    if (!infoButton) return;

    const element = elements.find(
      e => String(e.id) === String(infoButton.dataset.elementId)
    );

    if (element) openElementProfile(element);
  });

  // ==========================================
  // DELETE ELEMENT
  // ==========================================

  $("elementTable").addEventListener("click", async event => {
    const button = event.target.closest(".delete-element-btn");

    if (!button || !isAdmin()) return;

    const elementId = button.dataset.elementId;
    const element = elements.find(e => String(e.id) === String(elementId));

    if (!element) {
      alert("Element could not be found.");
      return;
    }

    if (!confirm(
      `Delete this element?\n\n` +
      `${element.name}\n` +
      `List: ${listNames[element.list_type] || element.list_type}\n\n` +
      `This action cannot be undone.`
    )) return;

    button.disabled = true;
    button.textContent = "CHECKING...";

    try {
      const { count, error: checkError } = await supabase
        .from("noomi_player_completions")
        .select("id", { count: "exact", head: true })
        .eq("element_id", elementId);

      if (checkError) throw checkError;

      if (count > 0) {
        alert(
          `Cannot delete "${element.name}".\n\n` +
          `${count} player completion(s) are linked to this element. ` +
          `Remove those completions first to protect player statistics.`
        );
        return;
      }

      const { error: deleteError } = await supabase
        .from("noomi_elements")
        .delete()
        .eq("id", elementId);

      if (deleteError) throw deleteError;

      await loadData();
      alert(`"${element.name}" was successfully deleted.`);
    } catch (error) {
      alert("Could not delete element: " + error.message);
      await loadData();
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = "DELETE";
      }
    }
  });

  // ==========================================
  // ADMIN PANEL
  // ==========================================

  function stopSubmissionRefresh() {
    if (submissionRefreshInterval !== null) {
      clearInterval(submissionRefreshInterval);
      submissionRefreshInterval = null;
    }
  }

  function startSubmissionRefresh() {
    if (!isAdmin()) return;

    stopSubmissionRefresh();

    submissionRefreshInterval = setInterval(async () => {
      const adminModal = $("adminModal");

      if (!isAdmin() || !adminModal || adminModal.classList.contains("hidden")) {
        stopSubmissionRefresh();
        return;
      }

      await loadData();
    }, 15000);
  }

  $("adminPanelBtn").addEventListener("click", async () => {
    if (!isAdmin()) return;

    renderSwapPlayerOptions();
    renderSwapElementOptions();
    openModal("adminModal");

    await loadData();
    startSubmissionRefresh();
  });

  // ==========================================
  // ADD PLAYER
  // ==========================================

  $("addPlayerForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;

    const skinFile = $("adminPlayerSkin").files?.[0];

    if (skinFile) {
      const validationError = validateSkin(skinFile);
      if (validationError) {
        message("adminPlayerMessage", validationError);
        return;
      }
    }

    const orderedPlayers = sortedPlayers();

    const nextRankPosition = orderedPlayers.length
      ? Math.max(...orderedPlayers.map(p => Number(p.rank_position || 0))) + 1
      : 1;

    const player = {
      name: $("adminPlayerName").value.trim(),
      points: Number($("adminPlayerPoints").value),
      first: Number($("adminPlayerFirst").value || 0),
      hardest: $("adminPlayerHardest").value.trim(),
      rank_position: nextRankPosition
    };

    message("adminPlayerMessage", "Adding player...");

    try {
      const { data: newPlayer, error: insertError } = await supabase
        .from("noomi_players")
        .insert(player)
        .select()
        .single();

      if (insertError) throw insertError;

      if (skinFile) {
        message("adminPlayerMessage", "Uploading player skin...");

        const skinUrl = await uploadPlayerSkin(newPlayer.id, skinFile);

        const { error: updateError } = await supabase
          .from("noomi_players")
          .update({ skin_url: skinUrl })
          .eq("id", newPlayer.id);

        if (updateError) {
          throw new Error(
            "Player was added, but saving the skin URL failed: " +
            updateError.message
          );
        }
      }

      $("addPlayerForm").reset();
      clearSkinPreview("adminPlayerSkin", "adminPlayerSkinPreview");

      message(
        "adminPlayerMessage",
        "Player added successfully! Added to the end of the ranking."
      );

      await loadData();
    } catch (error) {
      message("adminPlayerMessage", error.message);
      await loadData();
    }
  });

  // ==========================================
  // ADD ELEMENT
  // ==========================================

  $("addElementForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;

    const selectedType = $("adminElementList").value;

    if (!listNames[selectedType]) {
      message("adminElementMessage", "Select a valid element list.");
      return;
    }

    const videoInput = $("adminElementVideoUrl");
    const rawVideoUrl = videoInput ? videoInput.value.trim() : "";
    const videoUrl = rawVideoUrl ? safeVideoUrl(rawVideoUrl) : null;

    if (rawVideoUrl && !videoUrl) {
      message(
        "adminElementMessage",
        "Please enter a valid HTTP or HTTPS URL."
      );
      return;
    }

    const existing = getListElements(selectedType);

    const nextRank = existing.length
      ? Math.max(...existing.map(e => Number(e.rank_position || 0))) + 1
      : 1;

    const element = {
      name: $("adminElementName").value.trim(),
      list_type: selectedType,
      creator: $("adminElementCreator").value.trim(),
      points: Number($("adminElementPoints").value),
      tier: $("adminElementTier").value.trim(),
      rank_position: nextRank,
      video_url: videoUrl
    };

    message("adminElementMessage", "Adding element...");

    try {
      const { error } = await supabase
        .from("noomi_elements")
        .insert(element);

      if (error) throw error;

      await loadData();
      await syncElementRankByPoints(selectedType);
      await loadData();

      $("addElementForm").reset();

      message(
        "adminElementMessage",
        `${listNames[selectedType]}: element added and ranked by points successfully.`
      );

      $("elementsTab").click();
      selectElementList(selectedType);
    } catch (error) {
      message("adminElementMessage", "Error: " + error.message);
      await loadData();
    }
  });

  // ==========================================
  // INITIALIZE APP
  // ==========================================

  async function initializeApp() {
    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) throw error;

      currentUser = data?.session?.user || null;

      if (currentUser) {
        await ensurePlayerProfile(currentUser);
      }

      updateAccountUI();
      await loadData();
    } catch (error) {
      console.error("App initialization error:", error);
      alert("Site initialization error: " + error.message);
    }
  }

  initializeApp();
});
