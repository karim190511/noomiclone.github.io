document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // SUPABASE CONFIGURATION
  // ==========================================

  const SUPABASE_URL = "https://tfrzzhswlnmtjsnyomqk.supabase.co";
  const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRmcnp6aHN3bG5tdGpzbnlvbXFrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzgzNjAsImV4cCI6MjExMTQ1NDM2MH0.r3cX_TihWqW-A3Y5ZfWE4MfLkVAETBtsKzIYV-6WE1U";

  const SKIN_BUCKET = "player-skins";
  const SUBMISSION_VIDEO_BUCKET = "submission-videos";
  const MAX_SKIN_SIZE = 5 * 1024 * 1024;
  const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
  const NEW_PLAYER_DAYS = 3;

  const LAST_PROFILE_KEY = "noomi_last_profile_player_id";
  const LAST_VIEW_KEY = "noomi_last_view";
  const LAST_PROFILE_SCROLL_KEY = "noomi_last_profile_scroll";

  const ADMIN_UIDS = [
    "b3a0e864-75bb-46c3-bc1b-e2f289be977c", // я
    "dfef1a97-7910-4d92-825f-f1432d8a05da", // Наисильнейший
    "715bc0f9-febc-488e-bd9f-db1277b9b374", // бабич
    "facdf26c-6c65-4134-9179-d573c89bb468", // хтерион
    "e4becc3f-ce81-4827-9f15-1baf49c30ebc", // обилоид
    "790c83d1-054a-43d3-9902-55c2295e3d41", // гнойный
    "28c746e7-078d-4035-b627-d6a269e06b40", // оверлорд
    "66ae7b38-2190-45d6-ae40-12d6ae237d8f"  // нуми ярость
  ];

  const ADMIN_EMAILS = [
    "karim190511@gmail.com",
    "ivantyurin12@gmail.com",
    "ilacasin80@gmail.com",
    "gleb13460@gmail.com",
    "mihailkolob245@gmail.com",
    "adanok96@gmail.com",
    "xyi9991488@gmail.com"
  ];

  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const $ = id => document.getElementById(id);

  let players = [];
  let elements = [];
  let submissions = [];
  let currentUser = null;
  let selectedList = "back_to_back";
  let authMode = "signin";
  let currentProfilePlayer = null;
  let submissionRefreshInterval = null;
  let submissionsChannel = null;
  let submissionVideoMode = "link"; // "link" | "gallery"
  let isRestoringProfile = false;
  let ensurePlayerProfilePromise = null;

  // ==========================================
  // PROFILE & VIEW STATE PERSISTENCE
  // ==========================================

  function saveProfileState(playerId) {
    try {
      if (playerId) {
        localStorage.setItem(LAST_PROFILE_KEY, String(playerId));
        sessionStorage.setItem(LAST_PROFILE_KEY, String(playerId));
      } else {
        localStorage.removeItem(LAST_PROFILE_KEY);
        sessionStorage.removeItem(LAST_PROFILE_KEY);
        localStorage.removeItem(LAST_PROFILE_SCROLL_KEY);
        sessionStorage.removeItem(LAST_PROFILE_SCROLL_KEY);
      }
    } catch {}
  }

  function getSavedProfileId() {
    try {
      return (
        sessionStorage.getItem(LAST_PROFILE_KEY) ||
        localStorage.getItem(LAST_PROFILE_KEY) ||
        ""
      );
    } catch {
      return "";
    }
  }

  function getProfileScrollContainer() {
    return $("profileModal")?.querySelector(".modal-box") || $("profileModal");
  }

  function saveProfileScroll(scrollTop) {
    try {
      const val = String(Math.max(0, Math.round(Number(scrollTop || 0))));
      sessionStorage.setItem(LAST_PROFILE_SCROLL_KEY, val);
      localStorage.setItem(LAST_PROFILE_SCROLL_KEY, val);
    } catch {}
  }

  function getSavedProfileScroll() {
    try {
      const raw =
        sessionStorage.getItem(LAST_PROFILE_SCROLL_KEY) ||
        localStorage.getItem(LAST_PROFILE_SCROLL_KEY) ||
        "0";
      const parsed = Number(raw);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  function saveViewState(view) {
    try {
      localStorage.setItem(LAST_VIEW_KEY, view);
    } catch {}
  }

  async function restoreSavedProfileIfNeeded() {
    if (isRestoringProfile) return;
    const modal = $("profileModal");
    if (!modal || !modal.classList.contains("hidden")) return;

    const targetId = currentProfilePlayer?.id || getSavedProfileId();
    if (!targetId || !Array.isArray(players) || !players.length) return;

    const targetPlayer = players.find(p => String(p.id) === String(targetId));
    if (!targetPlayer) return;

    isRestoringProfile = true;
    try {
      const savedView = localStorage.getItem(LAST_VIEW_KEY);
      if (savedView === "elements") openElements();
      else openPlayers();
      await openPlayerProfile(targetPlayer, {
        preserveScroll: true,
        scrollTopOverride: getSavedProfileScroll()
      });
    } finally {
      isRestoringProfile = false;
    }
  }

  function renderVideoPreviewHTML(videoUrl) {
    const safe = safeVideoUrl(videoUrl);
    if (!safe) return "";
    const isDirectVideo =
      /\.(mp4|mov|webm)(\?|$)/i.test(safe) ||
      safe.includes(`/${SUBMISSION_VIDEO_BUCKET}/`);

    if (isDirectVideo) {
      return `
        <div class="inline-video-wrapper" style="margin:8px 0 0;">
          <video controls playsinline preload="metadata" style="width:100%;max-height:360px;border-radius:10px;background:#000;" src="${escapeHTML(safe)}"></video>
          <div style="margin-top:4px;"><a href="${escapeHTML(safe)}" target="_blank" rel="noopener noreferrer">OPEN VIDEO IN NEW TAB ↗</a></div>
        </div>
      `;
    }
    return `<p style="margin:6px 0 0;"><a href="${escapeHTML(safe)}" target="_blank" rel="noopener noreferrer">OPEN VIDEO ↗</a></p>`;
  }

  $("profileModal")?.addEventListener("click", event => {
    if (event.target.closest("video") || event.target.closest(".inline-video-wrapper")) {
      event.stopPropagation();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      const sc = getProfileScrollContainer();
      if (currentProfilePlayer && sc) saveProfileScroll(sc.scrollTop);
    } else if (document.visibilityState === "visible") {
      restoreSavedProfileIfNeeded().catch(() => {});
    }
  });

  window.addEventListener("pageshow", () => {
    restoreSavedProfileIfNeeded().catch(() => {});
  });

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
    perelyoty: "PERELYOTY",
    supra: "SUPRA"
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
    "perelyoty",
    "supra"
  ];

  function ensureCategoryOption(selectId, value, label) {
    const select = $(selectId);
    if (!select) return;
    if (!Array.from(select.options).some(opt => opt.value === value)) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      select.appendChild(opt);
    }
  }

  function syncCategoryOptions() {
    const selectIds = ["adminElementList", "submissionCategory", "swapElementList"];
    listOrder.forEach(key => {
      const label = listNames[key];
      selectIds.forEach(id => ensureCategoryOption(id, key, label));
    });
  }

  syncCategoryOptions();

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

  function renderRejectReason(reason) {
    const text = String(reason || "").trim();
    if (!text) return "";
    return `<div class="reject-reason-box"><strong>Reason:</strong> ${escapeHTML(text)}</div>`;
  }

  function show(id) { $(id)?.classList.remove("hidden"); }
  function hide(id) { $(id)?.classList.add("hidden"); }
  function openModal(id) { show(id); }
  function closeModal(id) { hide(id); }

  document.addEventListener("click", event => {
    const closeButton = event.target.closest("[data-close]");
    if (!closeButton) return;
    const modalId = closeButton.dataset.close;
    if (!$(modalId)) return;
    closeModal(modalId);
    if (modalId === "adminModal") stopSubmissionRefresh();
    if (modalId === "profileModal") {
      currentProfilePlayer = null;
      saveProfileState(null);
    }
  });

  function message(id, text) {
    if ($(id)) $(id).textContent = text;
  }

  function isAdmin() {
    if (!currentUser) return false;
    return ADMIN_UIDS.includes(currentUser.id) ||
      ADMIN_EMAILS.includes(String(currentUser.email || "").toLowerCase());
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
      let input = String(value).trim();
      if (!input) return null;
      if (!/^https?:\/\//i.test(input)) input = "https://" + input;
      const url = new URL(input);
      if (!["https:", "http:"].includes(url.protocol)) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  function safeTikTokProfileUrl(value) {
    if (!value) return null;
    try {
      let input = String(value).trim();
      if (!input) return null;
      if (!/^https?:\/\//i.test(input)) input = "https://" + input;
      const url = new URL(input);
      if (!["https:", "http:"].includes(url.protocol)) return null;
      const host = url.hostname.toLowerCase();
      if (!["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host)) return null;
      if (!/^\/@[\w.-]+\/?$/.test(url.pathname)) return null;
      return `https://www.tiktok.com${url.pathname.replace(/\/$/, "")}`;
    } catch {
      return null;
    }
  }

  function normalizeName(value) {
    return String(value || "").trim().toLowerCase();
  }

  function getSubmissionCategoryInfo(sub) {
    if (!sub) return { key: null, label: null, isOther: false };
    let key = sub.list_type && listNames[sub.list_type] ? sub.list_type : null;
    let isOther = Boolean(sub.is_other);

    if (!key && sub.element_id) {
      const foundEl = elements.find(e => String(e.id) === String(sub.element_id));
      if (foundEl?.list_type && listNames[foundEl.list_type]) key = foundEl.list_type;
    }

    const notesStr = String(sub.notes || "");
    if (!key && notesStr) {
      const matchedEntry = Object.entries(listNames).find(([, label]) =>
        notesStr.toUpperCase().includes(`[${label}`)
      );
      if (matchedEntry) key = matchedEntry[0];
    }

    if (!isOther && /\/\s*Другое/i.test(notesStr)) isOther = true;

    if (!key) {
      const elName = normalizeName(sub.element_name || sub.element);
      if (elName) {
        const matchedByName = elements.find(e => normalizeName(e.name) === elName);
        if (matchedByName?.list_type && listNames[matchedByName.list_type]) key = matchedByName.list_type;
      }
    }

    return { key, label: key ? listNames[key] : null, isOther };
  }

  function formatSubmissionNotes(notes) {
    return String(notes || "").replace(/^\[[^\]]+\]\s*/i, "").trim();
  }

  function belongsToPlayer(submission, player) {
    if (!submission || !player) return false;
    if (player.user_id && submission.user_id && String(submission.user_id) === String(player.user_id)) return true;
    if (submission.player_id && player.id && String(submission.player_id) === String(player.id)) return true;
    if (submission.username && player.name && normalizeName(submission.username) === normalizeName(player.name)) return true;
    return false;
  }

  function isPendingSubmission(sub) {
    const status = String(sub?.status || "pending").trim().toLowerCase();
    return status === "" || status === "pending";
  }

  function getGlobalSubmissionsStats() {
    const all = Array.isArray(submissions) ? submissions : [];
    return {
      total: all.length,
      pending: all.filter(isPendingSubmission).length,
      accepted: all.filter(s => String(s?.status || "").toLowerCase() === "accepted").length,
      rejected: all.filter(s => String(s?.status || "").toLowerCase() === "rejected").length
    };
  }

  // ==========================================
  // POINTER GLOW (v1.0.5)
  // ==========================================

  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.addEventListener("pointermove", event => {
      const target = event.target.closest(".home-hero, .player-card, .podium-card");
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      target.style.setProperty("--mx", `${x.toFixed(1)}%`);
      target.style.setProperty("--my", `${y.toFixed(1)}%`);
    }, { passive: true });
  }

  // ==========================================
  // ADMIN OVERVIEW (WITHOUT SUBMISSIONS QUEUE)
  // ==========================================

  function renderAdminSubmissionsSummary() {
    const { total, pending, accepted, rejected } = getGlobalSubmissionsStats();
    const adminBtn = $("adminPanelBtn");
    if (adminBtn && isAdmin()) {
      adminBtn.textContent = pending > 0 ? `ADMIN · ${pending}` : "ADMIN";
    }

    const adminModal = $("adminModal");
    if (!adminModal) return;
    const modalContainer = adminModal.querySelector(".modal-box") || adminModal;

    let summaryBox = $("adminSubmissionsOverview");
    if (!summaryBox) {
      summaryBox = document.createElement("div");
      summaryBox.id = "adminSubmissionsOverview";
      summaryBox.style.cssText =
        "margin: 12px 0 18px; padding: 14px 16px; border-radius: 12px; " +
        "background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(143, 202, 255, 0.18);";
      const titleEl = modalContainer.querySelector("h2, h3");
      if (titleEl) titleEl.insertAdjacentElement("afterend", summaryBox);
      else modalContainer.prepend(summaryBox);
    }

    summaryBox.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-size:11px;letter-spacing:0.08em;opacity:0.72;font-weight:700;">SUBMISSIONS OVERVIEW</div>
          <div style="font-size:13px;opacity:0.85;margin-top:2px;">Accepted: <strong>${accepted}</strong> · Rejected: <strong>${rejected}</strong></div>
          <div style="font-size:11px;opacity:0.65;margin-top:4px;">Модерация заявок перенесена в профили игроков.</div>
        </div>
        <div style="display:flex;gap:12px;">
          <div style="padding:8px 12px;border-radius:8px;background:rgba(245,196,81,0.14);border:1px solid rgba(245,196,81,0.35);text-align:center;">
            <div style="font-size:10px;opacity:0.8;font-weight:700;">PENDING</div>
            <div style="font-size:18px;font-weight:800;">${pending}</div>
          </div>
          <div style="padding:8px 12px;border-radius:8px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);text-align:center;">
            <div style="font-size:10px;opacity:0.8;font-weight:700;">TOTAL</div>
            <div style="font-size:18px;font-weight:800;">${total}</div>
          </div>
        </div>
      </div>
    `;
  }

  function clearAdminSubmissionsQueue() {
    const queue = $("adminSubmissionsQueue");
    if (queue) {
      queue.innerHTML = "";
      queue.classList.add("hidden");
    }
    const modMsg = $("adminModerationMessage");
    if (modMsg) modMsg.textContent = "";
  }

  function getPlayerPendingSubmissionsCount(player) {
    if (!player || !Array.isArray(submissions)) return 0;
    return submissions.filter(sub => belongsToPlayer(sub, player) && isPendingSubmission(sub)).length;
  }

  function isNewPlayer(player) {
    if (!player?.created_at) return false;
    const createdMs = new Date(player.created_at).getTime();
    if (!Number.isFinite(createdMs)) return false;
    const ageMs = Date.now() - createdMs;
    return ageMs >= 0 && ageMs <= NEW_PLAYER_DAYS * 24 * 60 * 60 * 1000;
  }

  function renderPlayerBadgesHTML(player) {
    const pendingCount = getPlayerPendingSubmissionsCount(player);
    const badges = [];
    if (isNewPlayer(player)) badges.push(`<span class="badge-new">NEW</span>`);
    if (pendingCount > 0) badges.push(`<span class="badge-submissions">SUBMISSIONS · ${pendingCount}</span>`);
    return badges.length ? `<span class="player-badges">${badges.join("")}</span>` : "";
  }

  async function ensurePlayerProfile(user) {
    if (!user) return null;
    if (ensurePlayerProfilePromise) return ensurePlayerProfilePromise;

    ensurePlayerProfilePromise = (async () => {
      const { data: existing, error: findError } = await supabase
        .from("noomi_players")
        .select("*")
        .eq("user_id", user.id)
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (findError) throw findError;
      if (existing) return existing;

      const username = String(user.user_metadata?.username || user.email?.split("@")[0] || "Player").trim();
      const tiktokUrl = safeTikTokProfileUrl(user.user_metadata?.tiktok_url);

      const { data: lastPlayer, error: rankError } = await supabase
        .from("noomi_players")
        .select("rank_position")
        .order("rank_position", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (rankError) throw rankError;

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
          const { data: duplicate, error: dupErr } = await supabase
            .from("noomi_players")
            .select("*")
            .eq("user_id", user.id)
            .order("id", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (dupErr) throw dupErr;
          if (duplicate) return duplicate;
        }
        throw insertError;
      }

      return newPlayer;
    })();

    try {
      return await ensurePlayerProfilePromise;
    } finally {
      ensurePlayerProfilePromise = null;
    }
  }

  function timeAgo(date) {
    if (!date) return "Unknown time";
    const timestamp = new Date(date).getTime();
    if (!Number.isFinite(timestamp)) return "Unknown time";
    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (seconds < 60) return "Just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
    const years = Math.floor(months / 12);
    return `${years} year${years === 1 ? "" : "s"} ago`;
  }

  // ==========================================
  // SKINS & GALLERY VIDEO UPLOAD
  // ==========================================

  function validateSkin(file) {
    if (!file) return "Choose an image first.";
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "Only PNG, JPG and WEBP images are supported.";
    if (file.size > MAX_SKIN_SIZE) return "Image must be smaller than 5 MB.";
    return null;
  }

  function validateGalleryVideo(file) {
    if (!file) return "Choose a video from gallery first.";
    const allowedTypes = ["video/mp4", "video/quicktime", "video/webm"];
    const ext = String(file.name || "").split(".").pop()?.toLowerCase();
    if (!(allowedTypes.includes(file.type) || ["mp4", "mov", "webm"].includes(ext))) {
      return "Only MP4, MOV and WEBM videos are supported.";
    }
    if (file.size > MAX_VIDEO_SIZE) return "Video must be smaller than 50 MB.";
    return null;
  }

  async function uploadSubmissionVideo(userId, file) {
    const validationError = validateGalleryVideo(file);
    if (validationError) throw new Error(validationError);

    const extFromName = String(file.name || "").split(".").pop()?.toLowerCase();
    const extMap = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
    const ext = extMap[file.type] || (["mp4", "mov", "webm"].includes(extFromName) ? extFromName : "mp4");
    const contentType = file.type || (ext === "mov" ? "video/quicktime" : `video/${ext}`);
    const filePath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    let { error } = await supabase.storage
      .from(SUBMISSION_VIDEO_BUCKET)
      .upload(filePath, file, { cacheControl: "3600", upsert: false, contentType });

    if (error && /bucket not found/i.test(error.message || "")) {
      await supabase.storage.createBucket(SUBMISSION_VIDEO_BUCKET, { public: true }).catch(() => {});
      const retry = await supabase.storage
        .from(SUBMISSION_VIDEO_BUCKET)
        .upload(filePath, file, { cacheControl: "3600", upsert: false, contentType });
      error = retry.error;
    }

    if (error) throw new Error(`Video upload failed (${SUBMISSION_VIDEO_BUCKET}): ${error.message}`);

    const { data } = supabase.storage.from(SUBMISSION_VIDEO_BUCKET).getPublicUrl(filePath);
    if (!data?.publicUrl) throw new Error("Could not get public video URL.");
    return data.publicUrl;
  }

  async function uploadPlayerSkin(playerId, file) {
    if (!isAdmin()) throw new Error("Admin access required.");
    const validationError = validateSkin(file);
    if (validationError) throw new Error(validationError);

    const extensions = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
    const filePath = `${playerId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extensions[file.type]}`;

    const { error } = await supabase.storage
      .from(SKIN_BUCKET)
      .upload(filePath, file, { cacheControl: "3600", upsert: false, contentType: file.type });
    if (error) throw error;

    const { data } = supabase.storage.from(SKIN_BUCKET).getPublicUrl(filePath);
    if (!data?.publicUrl) throw new Error("Could not get the image URL.");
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

      if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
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
      if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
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
    return sortedPlayers().findIndex(p => String(p.id) === String(player.id)) + 1;
  }

  function rankClass(rank) {
    if (rank === 1) return "rank-1";
    if (rank === 2) return "rank-2";
    if (rank === 3) return "rank-3";
    return "rank-4plus";
  }

  function rankLabel(rank) { return `#${rank}`; }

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
      <option value="${escapeHTML(player.id)}">#${playerRank(player)} — ${escapeHTML(player.name)}</option>
    `).join("");

    selectA.innerHTML = '<option value="">Select first player</option>' + options;
    selectB.innerHTML = '<option value="">Select second player</option>' + options;

    if (ordered.some(p => String(p.id) === previousA)) selectA.value = previousA;
    if (ordered.some(p => String(p.id) === previousB)) selectB.value = previousB;
  }

  $("swapRanksForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;

    const playerA = $("swapPlayerA").value;
    const playerB = $("swapPlayerB").value;
    if (!playerA || !playerB) return message("swapRanksMessage", "Select two players.");
    if (playerA === playerB) return message("swapRanksMessage", "Choose two different players.");

    const button = $("swapRanksForm").querySelector('button[type="submit"]');
    button.disabled = true;
    message("swapRanksMessage", "Swapping positions...");

    try {
      const { error } = await supabase.rpc("swap_noomi_player_ranks", { p_player_a: playerA, p_player_b: playerB });
      if (error) throw error;
      await loadData();
      message("swapRanksMessage", "Ranks successfully swapped!");
    } catch (error) {
      message("swapRanksMessage", "Error: " + error.message);
    } finally {
      button.disabled = false;
    }
  });

  // ==========================================
  // ELEMENT POSITION SWAP
  // ==========================================

  function getListElements(type) {
    return elements
      .filter(element => element.list_type === type)
      .sort((a, b) => {
        const rankA = Number(a.rank_position);
        const rankB = Number(b.rank_position);
        if (Number.isFinite(rankA) && Number.isFinite(rankB) && rankA !== rankB) return rankA - rankB;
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
      const { error } = await supabase.from("noomi_elements").update({ rank_position: position }).eq("id", element.id);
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
      <option value="${escapeHTML(element.id)}">#${index + 1} — ${escapeHTML(element.name)}</option>
    `).join("");

    selectA.innerHTML = '<option value="">Select element</option>' + options;
    selectB.innerHTML = '<option value="">Select element</option>' + options;

    if (ordered.some(e => String(e.id) === previousA)) selectA.value = previousA;
    if (ordered.some(e => String(e.id) === previousB)) selectB.value = previousB;
  }

  $("swapElementList")?.addEventListener("change", () => {
    renderSwapElementOptions();
    message("swapElementsMessage", "");
  });

  $("swapElementsForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;

    const type = $("swapElementList").value;
    const elementAId = $("swapElementA").value;
    const elementBId = $("swapElementB").value;
    if (!elementAId || !elementBId) return message("swapElementsMessage", "Select two elements.");
    if (elementAId === elementBId) return message("swapElementsMessage", "Choose two different elements.");

    const ordered = getListElements(type);
    const elementA = ordered.find(e => String(e.id) === String(elementAId));
    const elementB = ordered.find(e => String(e.id) === String(elementBId));
    if (!elementA || !elementB) return message("swapElementsMessage", "Elements could not be found.");

    const button = $("swapElementsForm").querySelector('button[type="submit"]');
    button.disabled = true;
    message("swapElementsMessage", "Swapping positions...");

    try {
      const positionA = ordered.findIndex(e => String(e.id) === String(elementAId)) + 1;
      const positionB = ordered.findIndex(e => String(e.id) === String(elementBId)) + 1;

      const { error: tempErrorA } = await supabase.from("noomi_elements").update({ rank_position: -1 }).eq("id", elementAId);
      if (tempErrorA) throw tempErrorA;
      const { error: tempErrorB } = await supabase.from("noomi_elements").update({ rank_position: -2 }).eq("id", elementBId);
      if (tempErrorB) throw tempErrorB;

      for (let i = 0; i < ordered.length; i++) {
        const item = ordered[i];
        if (String(item.id) === String(elementAId) || String(item.id) === String(elementBId)) continue;
        const { error } = await supabase.from("noomi_elements").update({ rank_position: i + 1 }).eq("id", item.id);
        if (error) throw error;
      }

      const { error: finalErrorA } = await supabase.from("noomi_elements").update({ rank_position: positionB }).eq("id", elementAId);
      if (finalErrorA) throw finalErrorA;
      const { error: finalErrorB } = await supabase.from("noomi_elements").update({ rank_position: positionA }).eq("id", elementBId);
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

  // ==========================================
  // NAVIGATION & LANGUAGE
  // ==========================================

  function openHome() { saveViewState("home"); show("homePage"); hide("listPage"); closeMenu(); }
  function openLists() { hide("homePage"); show("listPage"); show("playersSection"); hide("elementsSection"); closeMenu(); renderPlayers(); }
  function openPlayers() { saveViewState("players"); openLists(); $("playerTab").click(); }
  function openElements() { saveViewState("elements"); openLists(); $("elementsTab").click(); }
  function closeMenu() { $("sideMenu").classList.remove("open"); $("overlay").classList.remove("open"); }
  function toggleMenu() { $("sideMenu").classList.toggle("open"); $("overlay").classList.toggle("open"); }

  $("menuBtn").addEventListener("click", toggleMenu);
  $("closeMenuBtn").addEventListener("click", closeMenu);
  $("overlay").addEventListener("click", closeMenu);
  $("logo").addEventListener("click", openHome);
  $("homeMenuBtn").addEventListener("click", openHome);
  $("backHomeBtn").addEventListener("click", openHome);
  $("exploreBtn").addEventListener("click", openPlayers);
  $("heroElementsBtn")?.addEventListener("click", openElements);
  $("playersMenuBtn").addEventListener("click", openPlayers);
  $("elementsMenuBtn").addEventListener("click", openElements);
  $("infoMenuBtn")?.addEventListener("click", () => { closeMenu(); openModal("infoModal"); });
  $("listsMenuBtn").addEventListener("click", () => $("listsSubmenu").classList.toggle("hidden"));
  $("languageMenuBtn").addEventListener("click", () => $("languageSubmenu").classList.toggle("hidden"));

  document.querySelectorAll("#sideMenu [data-lang]").forEach(button => {
    button.addEventListener("click", () => {
      const lang = button.dataset.lang;
      if (["en", "ru", "fr"].includes(lang)) {
        document.documentElement.lang = lang;
        localStorage.setItem("noomi_lang", lang);
        window.dispatchEvent(new CustomEvent("noomi:langchange", { detail: { lang } }));
      }
      $("languageSubmenu").classList.add("hidden");
      closeMenu();
    });
  });

  // ==========================================
  // TABS & ELEMENT LISTS
  // ==========================================

  $("playerTab").addEventListener("click", () => {
    saveViewState("players");
    $("playerTab").classList.add("active");
    $("elementsTab").classList.remove("active");
    show("playersSection");
    hide("elementsSection");
    $("listTitle").textContent = "PLAYER RANKING";
    renderPlayers();
  });

  $("elementsTab").addEventListener("click", () => {
    saveViewState("elements");
    $("elementsTab").classList.add("active");
    $("playerTab").classList.remove("active");
    hide("playersSection");
    show("elementsSection");
    $("listTitle").textContent = "ELEMENTS";
    renderElements();
  });

  const elementListButtons = {
    back_to_back: "backToBackBtn",
    front_to_front: "frontToFrontBtn",
    gradusy: "gradusyBtn",
    future_list: "futureListBtn",
    kumquat: "kumquatBtn",
    eger: "egerBtn",
    korbut: "korbutBtn",
    ginger: "gingerBtn",
    perelyoty: "perelyotyBtn",
    supra: "supraBtn"
  };

  Object.entries(elementListButtons).forEach(([type, buttonId]) => {
    $(buttonId)?.addEventListener("click", () => selectElementList(type));
  });

  function selectElementList(type) {
    if (!listNames[type]) return;
    selectedList = type;
    document.querySelectorAll(".element-list-btn").forEach(btn => btn.classList.remove("active"));
    $(elementListButtons[type])?.classList.add("active");
    $("elementListTitle").textContent = listNames[type];
    renderElements();
  }

  // ==========================================
  // AUTH & MY SUBMISSIONS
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

    wrapper.append(label, input);
    usernameInput.insertAdjacentElement("afterend", wrapper);
  }

  setupTikTokSignupField();

  function updateAccountUI() {
    $("adminPanelBtn").classList.toggle("hidden", !isAdmin());
    renderAdminSubmissionsSummary();
    clearAdminSubmissionsQueue();

    const accountBtn = $("accountBtn");
    if (currentUser) {
      const nick = getUsername(currentUser);
      if (accountBtn) {
        accountBtn.textContent = nick.toUpperCase();
        accountBtn.title = `Account & submissions: ${nick}`;
      }
      $("signInMenuBtn").textContent = "MY SUBMISSIONS";
      $("signUpMenuBtn").textContent = "LOG OUT";
    } else {
      if (accountBtn) {
        accountBtn.textContent = "ACCOUNT";
        accountBtn.removeAttribute("title");
      }
      $("signInMenuBtn").textContent = "SIGN IN";
      $("signUpMenuBtn").textContent = "SIGN UP";
    }
  }

  function openAuthForm(type) {
    authMode = type;
    setupTikTokSignupField();

    $("authTitle").textContent = type === "signup" ? "CREATE ACCOUNT" : "SIGN IN";
    $("authSubmitBtn").textContent = type === "signup" ? "CREATE ACCOUNT" : "SIGN IN";
    $("authPassword").autocomplete = type === "signup" ? "new-password" : "current-password";

    $("authUsername").classList.toggle("hidden", type !== "signup");
    $("authUsername").required = type === "signup";
    $("authTiktokWrapper").classList.toggle("hidden", type !== "signup");
    $("authTiktok").required = type === "signup";

    $("authSwitchText").textContent = type === "signup" ? "Already have an account?" : "Don't have an account?";
    $("authSwitchBtn").textContent = type === "signup" ? "SIGN IN" : "CREATE ACCOUNT";

    message("authMessage", "");
    openModal("authModal");
  }

  async function loadMySubmissions() {
    const listEl = $("mySubmissionsList");
    if (!listEl || !currentUser) return;

    listEl.innerHTML = `<p class="empty-state">Loading submissions...</p>`;
    const mine = (submissions || []).filter(sub => String(sub.user_id) === String(currentUser.id));

    if (!mine.length) {
      listEl.innerHTML = `<p class="empty-state">No submissions yet.</p>`;
      return;
    }

    listEl.innerHTML = mine.map(sub => {
      const status = String(sub.status || "pending").toLowerCase();
      const statusLabel = { pending: "PENDING", accepted: "ACCEPTED", rejected: "REJECTED" }[status] || status.toUpperCase();
      const elName = sub.element_name || sub.element || "Unknown element";
      const videoUrl = safeVideoUrl(sub.video_url || sub.tiktok);
      const cleanNotes = formatSubmissionNotes(sub.notes);

      return `
        <div class="profile-submission-card">
          <div class="profile-submission-top">
            <strong>${escapeHTML(elName)}</strong>
            <span class="submission-status-badge submission-status-${escapeHTML(status)}">${escapeHTML(statusLabel)}</span>
          </div>
          <div style="font-size:12px;opacity:.78;">${escapeHTML(timeAgo(sub.created_at))}</div>
          ${cleanNotes ? `<p style="font-size:12px;margin:6px 0 0;">${escapeHTML(cleanNotes)}</p>` : ""}
          ${status === "rejected" ? renderRejectReason(sub.reject_reason) : ""}
          ${renderVideoPreviewHTML(videoUrl)}
        </div>
      `;
    }).join("");
  }

  // ==========================================
  // SUBMIT A RECORD
  // ==========================================

  function setSubmissionVideoMode(mode) {
    submissionVideoMode = mode === "gallery" ? "gallery" : "link";
    const linkBtn = $("sourceLinkBtn");
    const galleryBtn = $("sourceGalleryBtn");
    const linkGroup = $("videoLinkInputGroup");
    const galleryGroup = $("videoGalleryInputGroup");

    linkBtn?.classList.toggle("is-active", submissionVideoMode === "link");
    galleryBtn?.classList.toggle("is-active", submissionVideoMode === "gallery");

    if (submissionVideoMode === "link") {
      linkGroup?.classList.remove("hidden");
      galleryGroup?.classList.add("hidden");
      if ($("submissionVideoFile")) $("submissionVideoFile").value = "";
    } else {
      galleryGroup?.classList.remove("hidden");
      linkGroup?.classList.add("hidden");
      if ($("submissionVideo")) $("submissionVideo").value = "";
    }
  }

  $("sourceLinkBtn")?.addEventListener("click", () => { setSubmissionVideoMode("link"); message("submissionMessage", ""); });
  $("sourceGalleryBtn")?.addEventListener("click", () => { setSubmissionVideoMode("gallery"); message("submissionMessage", ""); });

  $("submissionVideoFile")?.addEventListener("change", () => {
    const file = $("submissionVideoFile").files?.[0];
    if (!file) return;
    const err = validateGalleryVideo(file);
    if (err) {
      alert(err);
      $("submissionVideoFile").value = "";
    }
  });

  function populateSubmissionElements(category) {
    const select = $("submissionElementSelect");
    const otherWrapper = $("submissionOtherWrapper");
    const otherInput = $("submissionOtherElement");
    if (!select) return;

    if (!category) {
      select.innerHTML = `<option value="">Select category first</option>`;
      select.disabled = true;
      otherWrapper?.classList.add("hidden");
      if (otherInput) { otherInput.required = false; otherInput.value = ""; }
      return;
    }

    const listItems = getListElements(category);
    const options = listItems.map(el => `
      <option value="${escapeHTML(el.id)}">${escapeHTML(el.name)} (${Number(el.points || 0)} pts)</option>
    `).join("");

    select.innerHTML = `<option value="">Select element</option>` + options + `<option value="__other__">Другое:</option>`;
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
    if (!isOther) otherInput.value = "";
  }

  $("submissionCategory")?.addEventListener("change", () => populateSubmissionElements($("submissionCategory").value));
  $("submissionElementSelect")?.addEventListener("change", handleSubmissionElementChange);

  $("submitRecordBtn").addEventListener("click", () => {
    if (!currentUser) {
      openAuthForm("signin");
      message("authMessage", "Sign in before submitting a record.");
      return;
    }
    $("submitRecordForm").reset();
    setSubmissionVideoMode("link");
    populateSubmissionElements("");
    message("submissionMessage", "");
    openModal("submitModal");
  });

  $("submitRecordForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser) {
      closeModal("submitModal");
      openAuthForm("signin");
      return message("authMessage", "Please sign in before submitting a record.");
    }

    const category = $("submissionCategory").value;
    const selectedValue = $("submissionElementSelect").value;
    const isOther = selectedValue === "__other__";
    const otherElementName = $("submissionOtherElement").value.trim();
    const rawVideoUrl = $("submissionVideo").value.trim();
    const galleryFile = $("submissionVideoFile")?.files?.[0] || null;
    const notes = $("submissionNotes").value.trim();
    const rulesAccepted = Boolean($("submissionRulesAgree").checked);

    if (!category || !listNames[category]) return message("submissionMessage", "Please select a category.");
    if (!selectedValue) return message("submissionMessage", "Please select an element or choose Другое:.");

    let elementName = "";
    let matchedElement = null;

    if (isOther) {
      if (!otherElementName) return message("submissionMessage", "Enter the element name in Другое:.");
      elementName = otherElementName;
      matchedElement = elements.find(el => el.list_type === category && normalizeName(el.name) === normalizeName(otherElementName)) || null;
    } else {
      matchedElement = elements.find(el => String(el.id) === String(selectedValue)) || null;
      if (!matchedElement) return message("submissionMessage", "Selected element was not found.");
      elementName = matchedElement.name;
    }

    if (!rulesAccepted) return message("submissionMessage", "You must accept the submission rules.");

    let videoUrl = null;
    if (submissionVideoMode === "gallery") {
      const fileError = validateGalleryVideo(galleryFile);
      if (fileError) return message("submissionMessage", fileError);
    } else {
      videoUrl = safeVideoUrl(rawVideoUrl);
      if (!videoUrl) return message("submissionMessage", "Enter a valid TikTok video URL or switch to From gallery.");
      const videoHost = new URL(videoUrl).hostname.toLowerCase();
      if (videoHost !== "tiktok.com" && !videoHost.endsWith(".tiktok.com")) {
        return message("submissionMessage", "Please enter a TikTok video link or upload a video from gallery.");
      }
    }

    const submitButton = $("submitRecordForm").querySelector('button[type="submit"]');
    submitButton.disabled = true;

    try {
      if (submissionVideoMode === "gallery") {
        message("submissionMessage", "Uploading video from gallery...");
        videoUrl = await uploadSubmissionVideo(currentUser.id, galleryFile);
      }

      message("submissionMessage", "Submitting...");
      const sourcePrefix = submissionVideoMode === "gallery" ? "[Gallery Video]" : "[TikTok Link]";
      const fullNotes = notes ? `${sourcePrefix} ${notes}` : sourcePrefix;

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
        notes: fullNotes,
        status: "pending",
        reject_reason: null
      };

      const { error } = await supabase.from("noomi_submissions").insert([submission]);
      if (error) {
        const { error: fallbackError } = await supabase.from("noomi_submissions").insert([{
          user_id: currentUser.id,
          username: getUsername(currentUser),
          element: elementName,
          element_name: elementName,
          tiktok: videoUrl,
          video_url: videoUrl,
          notes: `[${listNames[category]}${isOther ? " / Другое" : ""}] ${fullNotes}`,
          status: "pending"
        }]);
        if (fallbackError) throw fallbackError;
      }

      $("submitRecordForm").reset();
      setSubmissionVideoMode("link");
      populateSubmissionElements("");
      message("submissionMessage", "Submitted successfully! Awaiting moderation.");
      await loadData();
    } catch (error) {
      console.error("Submission error:", error);
      message("submissionMessage", "Submission failed: " + error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  $("authSwitchBtn").addEventListener("click", () => openAuthForm(authMode === "signup" ? "signin" : "signup"));
  $("accountBtn").addEventListener("click", async () => (!currentUser ? openAuthForm("signin") : await openAccount()));
  $("signInMenuBtn").addEventListener("click", async () => { closeMenu(); if (currentUser) await openAccount(); else openAuthForm("signin"); });
  $("signUpMenuBtn").addEventListener("click", async () => { closeMenu(); if (currentUser) await logout(); else openAuthForm("signup"); });

  $("authForm").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;
    const username = $("authUsername").value.trim();
    message("authMessage", "Processing...");

    try {
      if (authMode === "signup") {
        const tiktokUrl = safeTikTokProfileUrl($("authTiktok").value.trim());
        if (!username) return message("authMessage", "Please enter a username.");
        if (!tiktokUrl) return message("authMessage", "Please enter a valid TikTok profile URL, e.g. https://www.tiktok.com/@username");

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username, tiktok_url: tiktokUrl } }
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
          message("authMessage", "Account created! Verify your email, then sign in.");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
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
    if (error) return alert(error.message);
    currentUser = null;
    currentProfilePlayer = null;
    saveProfileState(null);
    updateAccountUI();
    ["mySubmissionsModal", "adminModal", "profileModal", "editPlayerModal"].forEach(closeModal);
    await loadData();
  }

  $("logoutBtn").addEventListener("click", logout);

  async function openAccount() {
    if (!currentUser) return;
    openModal("mySubmissionsModal");

    const modalBox = $("mySubmissionsModal")?.querySelector(".modal-box");
    if (modalBox) {
      let summaryEl = $("accountSummaryBox");
      if (!summaryEl) {
        summaryEl = document.createElement("div");
        summaryEl.id = "accountSummaryBox";
        summaryEl.style.cssText =
          "margin: 0 0 16px; padding: 14px 16px; border-radius: 12px; " +
          "background: rgba(105, 183, 255, 0.08); border: 1px solid rgba(143, 202, 255, 0.22);";
        const listEl = $("mySubmissionsList");
        if (listEl) modalBox.insertBefore(summaryEl, listEl);
      }

      const nick = getUsername(currentUser);
      const myPlayer = players.find(p => String(p.user_id) === String(currentUser.id));
      const tiktokUrl = safeTikTokProfileUrl(myPlayer?.tiktok_url || currentUser.user_metadata?.tiktok_url);

      summaryEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:11px;letter-spacing:0.08em;opacity:0.7;font-weight:700;">SIGNED IN AS</div>
            <div style="font-size:18px;font-weight:900;color:#ffe699;">${escapeHTML(nick)}</div>
            <div style="font-size:12px;opacity:0.8;margin-top:2px;">${escapeHTML(currentUser.email || "")}</div>
            ${myPlayer ? `<div style="font-size:12px;margin-top:6px;">Rank: <strong>#${playerRank(myPlayer)}</strong> · Points: <strong>${Number(myPlayer.points || 0)}</strong></div>` : ""}
            ${tiktokUrl ? `<div style="font-size:12px;margin-top:4px;"><a href="${escapeHTML(tiktokUrl)}" target="_blank" rel="noopener noreferrer">TikTok profile ↗</a></div>` : ""}
          </div>
          ${myPlayer ? `<button type="button" class="primary-btn" id="openMyPlayerProfileBtn" style="padding:10px 14px;">OPEN PLAYER PROFILE</button>` : ""}
        </div>
      `;

      $("openMyPlayerProfileBtn")?.addEventListener("click", async () => {
        closeModal("mySubmissionsModal");
        await openPlayerProfile(myPlayer);
      });
    }

    await loadMySubmissions();
  }

  // ==========================================
  // LOAD DATA (WITH PAGINATION > 1000) & REALTIME
  // ==========================================

  async function fetchAllSubmissions() {
    const pageSize = 1000;
    let all = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from("noomi_submissions")
        .select("*")
        .order("created_at", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) {
        console.error("Submissions loading error:", error);
        return all;
      }
      if (!data || data.length === 0) break;

      all = all.concat(data);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    return all;
  }

  function updateHeroMetrics() {
    if ($("heroPlayersCount")) $("heroPlayersCount").textContent = String(players.length);
    if ($("heroElementsCount")) $("heroElementsCount").textContent = String(elements.length);
  }

  async function loadData() {
    const [playerResult, elementResult, allSubmissions] = await Promise.all([
      supabase.from("noomi_players").select("*"),
      supabase.from("noomi_elements").select("*"),
      fetchAllSubmissions()
    ]);

    if (playerResult.error) return alert("Players loading error: " + playerResult.error.message);
    if (elementResult.error) return alert("Elements loading error: " + elementResult.error.message);

    submissions = allSubmissions || [];
    players = playerResult.data || [];
    elements = elementResult.data || [];

    updateHeroMetrics();
    syncCategoryOptions();
    renderAdminSubmissionsSummary();
    clearAdminSubmissionsQueue();
    renderSwapPlayerOptions();
    renderSwapElementOptions();
    renderPlayers();
    renderElements();

    const categorySelect = $("submissionCategory");
    if (categorySelect?.value) {
      const prevEl = $("submissionElementSelect")?.value;
      populateSubmissionElements(categorySelect.value);
      if (prevEl && $("submissionElementSelect")) {
        $("submissionElementSelect").value = prevEl;
        handleSubmissionElementChange();
      }
    }
  }

  function setupRealtime() {
    if (submissionsChannel || typeof supabase.channel !== "function") return;
    submissionsChannel = supabase
      .channel("noomi-submissions-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "noomi_submissions" }, async () => {
        await loadData();
        if (currentUser && !$("mySubmissionsModal")?.classList.contains("hidden")) {
          await loadMySubmissions();
        }
      })
      .subscribe();
  }

  // ==========================================
  // PLAYERS RENDER
  // ==========================================

  function renderPlayers() {
    const query = $("search").value.trim().toLowerCase();
    const sort = $("sort").value;

    let data = sortedPlayers().filter(player => String(player.name || "").toLowerCase().includes(query));
    if (sort === "pointsLow") data.sort((a, b) => Number(a.points || 0) - Number(b.points || 0));
    if (sort === "name") data.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

    const top10 = data.filter(player => playerRank(player) <= 10).sort((a, b) => playerRank(a) - playerRank(b));
    const remaining = data.filter(player => playerRank(player) > 10).sort((a, b) => playerRank(a) - playerRank(b));

    renderPodium();
    renderPlayerCards(top10);
    renderPlayerTable(remaining);
  }

  function renderPodium() {
    const top = sortedPlayers().slice(0, 3);
    $("podium").innerHTML = top.map((player, index) => `
      <div class="podium-card podium-${index + 1}">
        <div class="podium-rank">❄ TOP ${index + 1}</div>
        <div class="podium-name">${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</div>
        <div class="podium-points">${Number(player.points || 0)} POINTS</div>
      </div>
    `).join("");
  }

  function renderPlayerCards(data) {
    const container = $("playerCards");
    if (!data.length) return (container.innerHTML = "");

    container.innerHTML = data.map(player => {
      const rank = playerRank(player);
      const skinMarkup = player.skin_url
        ? `<img class="player-skin-image" src="${escapeHTML(player.skin_url)}" alt="${escapeHTML(player.name)} skin" loading="lazy">`
        : `<div class="skin-placeholder"></div>`;

      return `
        <article class="player-card ${rankClass(rank)}" data-player-id="${escapeHTML(player.id)}">
          <div class="player-visual">${skinMarkup}</div>
          <div class="player-details">
            <div class="player-rank">GLOBAL RANK ${rankLabel(rank)}</div>
            <div class="player-nickname">${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</div>
            <div class="player-stats">
              <div class="player-stat"><label>POINTS</label><strong>${Number(player.points || 0)}</strong></div>
              <div class="player-stat"><label>FIRST</label><strong>${Number(player.first || 0)}</strong></div>
              <div class="player-stat"><label>HARDEST</label><strong>${escapeHTML(player.hardest || "-")}</strong></div>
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
    if (!data.length) return (table.innerHTML = "");

    table.innerHTML = data.map(player => `
      <tr class="player-row" data-player-id="${escapeHTML(player.id)}" style="cursor:pointer;">
        <td class="rank-cell">${playerRank(player)}</td>
        <td class="name-cell"><span class="table-player-link">${escapeHTML(player.name)}</span>${renderPlayerBadgesHTML(player)}</td>
        <td>${Number(player.points || 0)}</td>
        <td>${Number(player.first || 0)}</td>
        <td>${escapeHTML(player.hardest || "-")}</td>
      </tr>
    `).join("");

    table.querySelectorAll("tr[data-player-id]").forEach(row => {
      row.addEventListener("click", () => {
        const player = players.find(p => String(p.id) === row.dataset.playerId);
        if (player) openPlayerProfile(player);
      });
    });
  }

  // ==========================================
  // PLAYER PROFILE / COMPLETIONS / TIKTOK
  // ==========================================

  function resolvePlayerVideoUrl(completion, element, playerSubmissions) {
    const direct = safeVideoUrl(completion?.video_url);
    if (direct) return direct;

    const targetName = normalizeName(element?.name);
    const targetId = completion?.element_id ? String(completion.element_id) : "";
    const subs = Array.isArray(playerSubmissions) ? playerSubmissions : [];

    const match = sub => (targetId && sub.element_id && String(sub.element_id) === targetId) ||
      (targetName && normalizeName(sub.element_name || sub.element) === targetName);

    const accepted = subs.find(sub => String(sub.status || "").toLowerCase() === "accepted" && match(sub));
    if (accepted && safeVideoUrl(accepted.video_url || accepted.tiktok)) return safeVideoUrl(accepted.video_url || accepted.tiktok);

    const anyWithVideo = subs.find(sub => match(sub) && safeVideoUrl(sub.video_url || sub.tiktok));
    if (anyWithVideo) return safeVideoUrl(anyWithVideo.video_url || anyWithVideo.tiktok);

    return safeVideoUrl(element?.video_url);
  }

  async function applyAcceptedSubmission({ submission, player, matchedElement, customCategory }) {
    const videoUrl = safeVideoUrl(submission.video_url || submission.tiktok);
    const elementName = String(submission.element_name || submission.element || matchedElement?.name || "Unknown element").trim();

    let resolvedElement = matchedElement || null;
    if (!resolvedElement && elementName) {
      resolvedElement = elements.find(el =>
        normalizeName(el.name) === normalizeName(elementName) && (!customCategory || el.list_type === customCategory)
      ) || null;
    }

    const pointsToAdd = resolvedElement ? Number(resolvedElement.points || 0) : 0;

    if (resolvedElement) {
      const { data: existing, error: existingErr } = await supabase
        .from("noomi_player_completions")
        .select("*")
        .eq("player_id", player.id)
        .eq("element_id", resolvedElement.id);
      if (existingErr) throw existingErr;

      if (!existing?.length) {
        const { error: insertErr } = await supabase
          .from("noomi_player_completions")
          .insert({ player_id: player.id, element_id: resolvedElement.id, video_url: videoUrl || null });
        if (insertErr) throw insertErr;
      } else if (videoUrl && !safeVideoUrl(existing[0].video_url)) {
        await supabase.from("noomi_player_completions").update({ video_url: videoUrl }).eq("id", existing[0].id);
      }
    } else if (customCategory && listNames[customCategory]) {
      const listItems = getListElements(customCategory);
      const nextRank = listItems.length ? Math.max(...listItems.map(e => Number(e.rank_position || 0))) + 1 : 1;
      const { data: created, error: createErr } = await supabase
        .from("noomi_elements")
        .insert({ name: elementName, list_type: customCategory, creator: player.name || "Player", points: 0, tier: "CUSTOM", rank_position: nextRank, video_url: videoUrl || null })
        .select()
        .single();
      if (!createErr && created) {
        resolvedElement = created;
        await supabase.from("noomi_player_completions").insert({ player_id: player.id, element_id: created.id, video_url: videoUrl || null });
      }
    }

    const currentHardestElem = elements.find(el => normalizeName(el.name) === normalizeName(player.hardest));
    const updatedHardest = (!player.hardest || Number(resolvedElement?.points || 0) >= Number(currentHardestElem?.points || 0))
      ? elementName
      : player.hardest;

    const { error: updateErr } = await supabase
      .from("noomi_players")
      .update({ points: Number(player.points || 0) + pointsToAdd, first: Number(player.first || 0), hardest: updatedHardest })
      .eq("id", player.id);
    if (updateErr) throw updateErr;
  }

  async function openPlayerProfile(player, options = {}) {
    currentProfilePlayer = player;
    saveProfileState(player.id);

    const preserveScroll = options.preserveScroll === true;
    const scrollContainer = getProfileScrollContainer();
    const prevScrollTop = Number.isFinite(options.scrollTopOverride)
      ? options.scrollTopOverride
      : (preserveScroll && scrollContainer ? scrollContainer.scrollTop : 0);

    openModal("profileModal");

    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</h2>
        <p>❄ GLOBAL RANK #${playerRank(player)}</p>
      </div>
      <p class="empty-state">Loading winter profile data...</p>
    `;

    const [completionsRes, allSubs] = await Promise.all([
      supabase.from("noomi_player_completions").select("*").eq("player_id", player.id).order("created_at", { ascending: false }),
      fetchAllSubmissions()
    ]);

    if (completionsRes.error) {
      $("profileContent").innerHTML = `<h2>${escapeHTML(player.name)}</h2><p class="empty-state">Could not load completions: ${escapeHTML(completionsRes.error.message)}</p>`;
      return;
    }

    const completionData = completionsRes.data || [];
    const playerSubmissions = (allSubs.length ? allSubs : submissions).filter(sub => belongsToPlayer(sub, player));
    const pendingSubmissions = playerSubmissions.filter(isPendingSubmission);
    const playerPendingCount = pendingSubmissions.length;
    const completedElementIds = new Set(completionData.map(c => String(c.element_id)));

    let completedElements = [];
    const elementIds = completionData.map(c => c.element_id).filter(Boolean);
    if (elementIds.length) {
      const { data: matched, error: elErr } = await supabase.from("noomi_elements").select("*").in("id", elementIds);
      if (elErr) {
        $("profileContent").innerHTML = `<h2>${escapeHTML(player.name)}</h2><p class="empty-state">Could not load element details: ${escapeHTML(elErr.message)}</p>`;
        return;
      }
      completedElements = matched || [];
    }

    const elementMap = new Map(completedElements.map(el => [String(el.id), el]));
    const completionGroups = listOrder.map(type => ({
      type,
      title: listNames[type],
      elements: completionData.map(completion => {
        const element = elementMap.get(String(completion.element_id));
        if (!element || element.list_type !== type) return null;
        return { completion, element, videoUrl: resolvePlayerVideoUrl(completion, element, playerSubmissions) };
      }).filter(Boolean)
    })).filter(group => group.elements.length > 0);

    const completionHTML = completionGroups.map(group => `
      <div class="completed-group">
        <h4>✦ ${escapeHTML(group.title)}</h4>
        <div class="completed-elements">
          ${group.elements.map(item => `
            <span class="completed-element-item ${item.videoUrl ? "has-video" : ""}">
              ${item.videoUrl
                ? `<a href="${escapeHTML(item.videoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.element.name)} ↗</a>`
                : `<span>${escapeHTML(item.element.name)}</span>`}
              ${isAdmin() ? `<button type="button" class="profile-delete-completion" data-completion-id="${escapeHTML(item.completion.id)}" title="Delete completion">×</button>` : ""}
            </span>
          `).join("")}
        </div>
      </div>
    `).join("");

    const submissionsHTML = `
      <div class="profile-elements-section" id="profileSubmissionsSection">
        <h3>SUBMISSIONS · ${playerSubmissions.length}</h3>
        <p style="font-size:12px;opacity:0.78;margin:4px 0 12px;">Pending: <strong>${playerPendingCount}</strong> · Total: <strong>${playerSubmissions.length}</strong></p>
        ${isAdmin() && pendingSubmissions.length ? `
          <div class="profile-bulk-actions" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:10px 12px;border-radius:10px;background:rgba(105,183,255,0.08);border:1px solid rgba(143,202,255,0.22);">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="profileSelectAllPendingBtn">
              SELECT ALL PENDING (${pendingSubmissions.length})
            </label>
            <button type="button" class="primary-btn" id="profileAcceptSelectedBtn" disabled style="padding:7px 12px;font-size:12px;">
              ACCEPT SELECTED (0)
            </button>
          </div>
        ` : ""}
        ${playerSubmissions.length ? playerSubmissions.map(sub => {
          const status = String(sub.status || "pending").toLowerCase();
          const statusLabel = { pending: "PENDING", accepted: "ACCEPTED", rejected: "REJECTED" }[status] || status.toUpperCase();
          const elName = sub.element_name || sub.element || "Unknown element";
          const videoUrl = safeVideoUrl(sub.video_url || sub.tiktok);
          const categoryInfo = getSubmissionCategoryInfo(sub);
          const cleanNotes = formatSubmissionNotes(sub.notes);

          return `
            <div class="profile-submission-card" data-submission-id="${escapeHTML(sub.id)}">
              <div class="profile-submission-top">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  ${isAdmin() && status === "pending" ? `
                    <input type="checkbox" class="profile-sub-checkbox" data-submission-id="${escapeHTML(sub.id)}" aria-label="Select submission ${escapeHTML(elName)}">
                  ` : ""}
                  <strong>${escapeHTML(elName)}</strong>
                  ${categoryInfo.label ? `<span style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:6px;font-size:10px;font-weight:800;background:rgba(105,183,255,.14);border:1px solid rgba(105,183,255,.28);color:#cbe7ff;">${escapeHTML(categoryInfo.label)}${categoryInfo.isOther ? " · ДРУГОЕ" : ""}</span>` : ""}
                </div>
                <span class="submission-status-badge submission-status-${escapeHTML(status)}">${escapeHTML(statusLabel)}</span>
              </div>
              <p style="font-size:12px;opacity:0.78;margin:4px 0;">Category: <strong>${escapeHTML(categoryInfo.label || "Not specified")}${categoryInfo.isOther ? " (Другое)" : ""}</strong> · Submitted: ${escapeHTML(timeAgo(sub.created_at))}</p>
              ${cleanNotes ? `<p style="font-size:12px;margin:4px 0;">${escapeHTML(cleanNotes)}</p>` : ""}
              ${status === "rejected" ? renderRejectReason(sub.reject_reason) : ""}
              ${renderVideoPreviewHTML(videoUrl)}
              ${isAdmin() && status === "pending" ? `
                <div class="profile-submission-actions">
                  <button type="button" class="primary-btn profile-accept-sub-btn" data-submission-id="${escapeHTML(sub.id)}">ACCEPT</button>
                  <button type="button" class="danger-btn profile-reject-sub-btn" data-submission-id="${escapeHTML(sub.id)}">REJECT</button>
                </div>
              ` : ""}
            </div>
          `;
        }).join("") : `<p class="empty-state">No submissions from this player yet.</p>`}
      </div>
    `;

    const canEditTikTok = Boolean(isAdmin() || (currentUser && player.user_id && String(player.user_id) === String(currentUser.id)));
    const tiktokUrl = safeTikTokProfileUrl(player.tiktok_url);

    const tiktokHTML = `
      <div class="profile-elements-section">
        <h3>TIKTOK PROFILE</h3>
        ${tiktokUrl
          ? `<p><a href="${escapeHTML(tiktokUrl)}" target="_blank" rel="noopener noreferrer">OPEN TIKTOK PROFILE</a></p>`
          : `<p class="empty-state">TikTok profile has not been added.</p>`}
        ${canEditTikTok ? `
          <form id="profileTikTokForm" style="margin-top:12px;">
            <label for="profileTikTokInput">${tiktokUrl ? "CHANGE TIKTOK PROFILE URL" : "ADD TIKTOK PROFILE URL"}</label>
            <input type="url" id="profileTikTokInput" value="${escapeHTML(tiktokUrl || "")}" placeholder="https://www.tiktok.com/@username" style="width:100%;">
            <button class="primary-btn" type="submit" style="margin-top:10px;">SAVE TIKTOK LINK</button>
            <p id="profileTikTokMessage"></p>
          </form>
        ` : ""}
      </div>
    `;

    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(player.name)}${renderPlayerBadgesHTML(player)}</h2>
        <p>❄ GLOBAL RANK #${playerRank(player)}</p>
      </div>
      <div class="profile-stats">
        <div class="profile-stat-box"><label>POINTS</label><strong>${Number(player.points || 0)}</strong></div>
        <div class="profile-stat-box"><label>FIRST</label><strong>${Number(player.first || 0)}</strong></div>
        <div class="profile-stat-box"><label>HARDEST</label><strong>${escapeHTML(player.hardest || "-")}</strong></div>
        <div class="profile-stat-box"><label>COMPLETED</label><strong>${completionData.length}</strong></div>
      </div>
      ${tiktokHTML}
      <div class="profile-elements-section">
        <h3>COMPLETED ELEMENTS</h3>
        ${completionGroups.length ? completionHTML : `<p class="empty-state">This player has no recorded completions yet.</p>`}
      </div>
      ${submissionsHTML}
      ${isAdmin() ? `
        <div class="profile-admin-actions">
          <button class="primary-btn" id="profileAddCompletionBtn">ADD COMPLETIONS</button>
          <button class="secondary-btn" id="profileEditPlayerBtn">EDIT PLAYER</button>
        </div>
        <div id="profileAddCompletionArea" class="hidden">
          <form id="profileAddCompletionForm">
            <label for="profileElementSelect">SELECT ELEMENTS (MULTIPLE)</label>
            <select id="profileElementSelect" multiple size="12" required style="width:100%;min-height:260px;">
              ${listOrder.map(type => {
                const groupElements = getListElements(type);
                if (!groupElements.length) return "";
                return `
                  <optgroup label="${escapeHTML(listNames[type])}">
                    ${groupElements.map(element => {
                      const alreadyAdded = completedElementIds.has(String(element.id));
                      return `<option value="${escapeHTML(element.id)}" ${alreadyAdded ? "disabled" : ""}>${alreadyAdded ? "✓ ADDED" : "+ NOT COMPLETED"} — ${escapeHTML(element.name)} — ${escapeHTML(element.tier || "-")} — ${Number(element.points || 0)} pts</option>`;
                    }).join("")}
                  </optgroup>
                `;
              }).join("")}
            </select>
            <label for="profileCompletionVideo" style="margin-top:10px;display:block;">VIDEO URL (OPTIONAL — SAME FOR ALL)</label>
            <input type="url" id="profileCompletionVideo" placeholder="https://...">
            <button class="primary-btn" type="submit" style="margin-top:10px;">ADD SELECTED COMPLETIONS</button>
            <p id="profileCompletionMessage"></p>
          </form>
        </div>
      ` : ""}
    `;

    if (isAdmin()) {
      const checkboxes = Array.from(document.querySelectorAll(".profile-sub-checkbox"));
      const selectAllBtn = $("profileSelectAllPendingBtn");
      const acceptSelectedBtn = $("profileAcceptSelectedBtn");

      const syncBulkSelectionUI = () => {
        const checkedCount = checkboxes.filter(cb => cb.checked).length;
        if (acceptSelectedBtn) {
          acceptSelectedBtn.textContent = `ACCEPT SELECTED (${checkedCount})`;
          acceptSelectedBtn.disabled = checkedCount === 0;
        }
        if (selectAllBtn) {
          selectAllBtn.checked = checkboxes.length > 0 && checkedCount === checkboxes.length;
          selectAllBtn.indeterminate = checkedCount > 0 && checkedCount < checkboxes.length;
        }
      };

      checkboxes.forEach(cb => cb.addEventListener("change", syncBulkSelectionUI));

      selectAllBtn?.addEventListener("change", () => {
        checkboxes.forEach(cb => {
          cb.checked = selectAllBtn.checked;
        });
        syncBulkSelectionUI();
      });

      acceptSelectedBtn?.addEventListener("click", async () => {
        const selectedIds = checkboxes.filter(cb => cb.checked).map(cb => cb.dataset.submissionId);
        if (!selectedIds.length) return;
        if (!confirm(`Accept ${selectedIds.length} selected submission(s) for ${player.name}?`)) return;

        const section = $("profileSubmissionsSection");
        section?.querySelectorAll("button, input[type='checkbox']").forEach(el => (el.disabled = true));
        acceptSelectedBtn.textContent = `ACCEPTING 0/${selectedIds.length}...`;

        let acceptedCount = 0;
        try {
          for (const submissionId of selectedIds) {
            const targetSub = playerSubmissions.find(s => String(s.id) === String(submissionId));
            if (!targetSub || !isPendingSubmission(targetSub)) continue;

            const latestPlayer = players.find(p => String(p.id) === String(player.id)) || player;
            const matchedElement = targetSub.element_id
              ? elements.find(e => String(e.id) === String(targetSub.element_id)) || null
              : null;

            await applyAcceptedSubmission({
              submission: targetSub,
              player: latestPlayer,
              matchedElement,
              customCategory: getSubmissionCategoryInfo(targetSub).key
            });

            const { error } = await supabase
              .from("noomi_submissions")
              .update({ status: "accepted", reject_reason: null })
              .eq("id", submissionId);
            if (error) throw error;

            acceptedCount += 1;
            acceptSelectedBtn.textContent = `ACCEPTING ${acceptedCount}/${selectedIds.length}...`;

            const { data: freshPlayer } = await supabase
              .from("noomi_players")
              .select("*")
              .eq("id", player.id)
              .maybeSingle();
            if (freshPlayer) {
              players = players.map(p => (String(p.id) === String(player.id) ? freshPlayer : p));
            }
          }

          await loadData();
          const refreshed = players.find(p => String(p.id) === String(player.id));
          if (refreshed) await openPlayerProfile(refreshed, { preserveScroll: true });
        } catch (err) {
          alert(`Accepted ${acceptedCount} of ${selectedIds.length}. Error: ${err.message}`);
          await loadData();
          const refreshed = players.find(p => String(p.id) === String(player.id));
          if (refreshed) await openPlayerProfile(refreshed, { preserveScroll: true });
        }
      });

      document.querySelectorAll(".profile-accept-sub-btn, .profile-reject-sub-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          const submissionId = btn.dataset.submissionId;
          const isAccept = btn.classList.contains("profile-accept-sub-btn");
          const targetSub = playerSubmissions.find(s => String(s.id) === String(submissionId));
          if (!targetSub) return;

          const card = btn.closest(".profile-submission-card");
          card?.querySelectorAll("button").forEach(b => (b.disabled = true));
          btn.textContent = "SAVING...";

          try {
            if (isAccept) {
              const matchedElement = targetSub.element_id ? elements.find(e => String(e.id) === String(targetSub.element_id)) || null : null;
              await applyAcceptedSubmission({ submission: targetSub, player, matchedElement, customCategory: getSubmissionCategoryInfo(targetSub).key });
              const { error } = await supabase.from("noomi_submissions").update({ status: "accepted", reject_reason: null }).eq("id", submissionId);
              if (error) throw error;
            } else {
              const reason = prompt("Enter rejection reason (visible to the player):");
              if (reason === null) { card?.querySelectorAll("button").forEach(b => (b.disabled = false)); btn.textContent = "REJECT"; return; }
              if (!reason.trim()) { alert("Please enter a rejection reason."); card?.querySelectorAll("button").forEach(b => (b.disabled = false)); btn.textContent = "REJECT"; return; }
              const { error } = await supabase.from("noomi_submissions").update({ status: "rejected", reject_reason: reason.trim() }).eq("id", submissionId);
              if (error) throw error;
            }
            await loadData();
            const refreshed = players.find(p => String(p.id) === String(player.id));
            if (refreshed) await openPlayerProfile(refreshed, { preserveScroll: true });
          } catch (err) {
            alert("Error updating submission: " + err.message);
          }
        });
      });
    }

    if (canEditTikTok) {
      $("profileTikTokForm").addEventListener("submit", async event => {
        event.preventDefault();
        const rawUrl = $("profileTikTokInput").value.trim();
        const newUrl = rawUrl ? safeTikTokProfileUrl(rawUrl) : null;
        if (rawUrl && !newUrl) return message("profileTikTokMessage", "Enter a valid TikTok profile URL.");

        message("profileTikTokMessage", "Saving...");
        try {
          let query = supabase.from("noomi_players").update({ tiktok_url: newUrl }).eq("id", player.id);
          if (!isAdmin()) query = query.eq("user_id", currentUser.id);
          const { error } = await query;
          if (error) throw error;
          await loadData();
          const updated = players.find(p => String(p.id) === String(player.id));
          if (updated) await openPlayerProfile(updated, { preserveScroll: true });
        } catch (error) {
          message("profileTikTokMessage", "Error: " + error.message);
        }
      });
    }

    if (isAdmin()) {
      $("profileAddCompletionBtn").addEventListener("click", () => $("profileAddCompletionArea").classList.toggle("hidden"));
      $("profileEditPlayerBtn").addEventListener("click", () => openEditPlayer(currentProfilePlayer));

      $("profileAddCompletionForm").addEventListener("submit", async event => {
        event.preventDefault();
        const selectedIds = Array.from($("profileElementSelect").selectedOptions).map(o => o.value);
        const rawVideo = $("profileCompletionVideo").value.trim();
        const videoUrl = rawVideo ? safeVideoUrl(rawVideo) : null;
        if (!selectedIds.length) return message("profileCompletionMessage", "Select at least one element.");
        if (rawVideo && !videoUrl) return message("profileCompletionMessage", "Please enter a valid HTTP or HTTPS URL.");

        const newIds = [...new Set(selectedIds.map(String))].filter(id => !completedElementIds.has(id));
        if (!newIds.length) return message("profileCompletionMessage", "All selected elements are already recorded.");

        const selectedElements = elements.filter(el => newIds.includes(String(el.id)));
        const earnedPoints = selectedElements.reduce((sum, el) => sum + Number(el.points || 0), 0);
        const records = selectedElements.map(el => ({ player_id: player.id, element_id: el.id, video_url: videoUrl || null }));

        const submitButton = $("profileAddCompletionForm").querySelector('button[type="submit"]');
        submitButton.disabled = true;
        message("profileCompletionMessage", `Saving ${records.length} completions...`);

        try {
          const { data: inserted, error: insErr } = await supabase.from("noomi_player_completions").insert(records).select();
          if (insErr) throw insErr;

          const { error: ptsErr } = await supabase.from("noomi_players").update({ points: Number(player.points || 0) + earnedPoints }).eq("id", player.id);
          if (ptsErr) {
            if (inserted?.length) await supabase.from("noomi_player_completions").delete().in("id", inserted.map(c => c.id));
            throw ptsErr;
          }

          await loadData();
          const refreshed = players.find(p => String(p.id) === String(player.id));
          if (refreshed) await openPlayerProfile(refreshed, { preserveScroll: true });
        } catch (error) {
          message("profileCompletionMessage", "Error: " + error.message);
        } finally {
          if (submitButton.isConnected) submitButton.disabled = false;
        }
      });

      document.querySelectorAll(".profile-delete-completion").forEach(button => {
        button.addEventListener("click", async () => {
          const completionId = button.dataset.completionId;
          const completion = completionData.find(c => String(c.id) === String(completionId));
          const element = completion ? elementMap.get(String(completion.element_id)) : null;
          if (!completion || !element) return;

          const earnedPoints = Number(element.points || 0);
          const newPoints = Math.max(0, Number(player.points || 0) - earnedPoints);
          if (!confirm(`Delete this completion?\n-${earnedPoints} pts -> ${newPoints} pts`)) return;

          button.disabled = true;
          try {
            const { error: delErr } = await supabase.from("noomi_player_completions").delete().eq("id", completionId);
            if (delErr) throw delErr;
            const { error: ptsErr } = await supabase.from("noomi_players").update({ points: newPoints }).eq("id", player.id);
            if (ptsErr) throw ptsErr;

            await loadData();
            const refreshed = players.find(p => String(p.id) === String(player.id));
            if (refreshed) await openPlayerProfile(refreshed, { preserveScroll: true });
          } catch (error) {
            alert("Error: " + error.message);
          } finally {
            button.disabled = false;
          }
        });
      });
    }

    if (preserveScroll && scrollContainer) {
      requestAnimationFrame(() => {
        scrollContainer.scrollTop = prevScrollTop;
      });
    }
  }

  // ==========================================
  // ELEMENT PROFILE, EDIT PLAYER, SEARCH
  // ==========================================

  function openElementProfile(element) {
    currentProfilePlayer = null;
    saveProfileState(null);
    const videoUrl = safeVideoUrl(element.video_url);
    $("profileContent").innerHTML = `
      <div class="profile-header">
        <h2>${escapeHTML(element.name)}</h2>
        <p>${escapeHTML(listNames[element.list_type] || element.list_type || "")}</p>
      </div>
      <div class="profile-stats">
        <div class="profile-stat-box"><label>POINTS</label><strong>${Number(element.points || 0)}</strong></div>
        <div class="profile-stat-box"><label>TIER</label><strong>${escapeHTML(element.tier || "-")}</strong></div>
        <div class="profile-stat-box"><label>RANK</label><strong>${escapeHTML(element.rank_position ?? "-")}</strong></div>
      </div>
      <div class="profile-elements-section">
        <h3>ELEMENT INFORMATION</h3>
        <div class="completed-group"><p><strong>CREATOR</strong></p><p>${escapeHTML(element.creator || "-")}</p></div>
        ${videoUrl ? `<div class="completed-group"><p><strong>VIDEO</strong></p><p><a href="${escapeHTML(videoUrl)}" target="_blank" rel="noopener noreferrer">OPEN VIDEO</a></p></div>` : ""}
      </div>
      <button class="secondary-btn" id="elementProfileBackBtn" style="margin-top:16px;">CLOSE</button>
    `;
    openModal("profileModal");
    $("elementProfileBackBtn").addEventListener("click", () => closeModal("profileModal"));
  }

  function openEditPlayer(player) {
    if (!isAdmin()) return;
    $("editPlayerId").value = player.id;
    $("editPlayerName").value = player.name || "";
    $("editPlayerPoints").value = player.points ?? 0;
    $("editPlayerFirst").value = player.first ?? 0;
    $("editPlayerHardest").value = player.hardest || "";
    clearSkinPreview("editPlayerSkin", "editPlayerSkinPreview");
    if (player.skin_url) { $("editPlayerSkinPreview").src = player.skin_url; show("editPlayerSkinPreview"); }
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
      const { error } = await supabase.from("noomi_players").update(update).eq("id", id);
      if (error) throw error;
      clearSkinPreview("editPlayerSkin", "editPlayerSkinPreview");
      closeModal("editPlayerModal");
      await loadData();
      const updated = players.find(p => String(p.id) === String(id));
      if (updated) await openPlayerProfile(updated, { preserveScroll: true });
    } catch (error) {
      message("editPlayerMessage", error.message);
    }
  });

  $("deletePlayerBtn").addEventListener("click", async () => {
    if (!isAdmin()) return;
    const id = $("editPlayerId").value;
    const player = players.find(p => String(p.id) === String(id));
    if (!player || !confirm(`Delete ${player.name}?`)) return;
    const { error } = await supabase.from("noomi_players").delete().eq("id", id);
    if (error) return message("editPlayerMessage", error.message);
    closeModal("editPlayerModal");
    closeModal("profileModal");
    currentProfilePlayer = null;
    saveProfileState(null);
    await loadData();
  });

  $("search").addEventListener("input", renderPlayers);
  $("sort").addEventListener("change", renderPlayers);

  // ==========================================
  // ELEMENTS RENDER & FORCE DELETE
  // ==========================================

  function renderElements() {
    const query = $("elementSearch").value.trim().toLowerCase();
    const sort = $("elementSort").value;

    let data = elements.filter(el => el.list_type === selectedList && String(el.name || "").toLowerCase().includes(query));
    if (sort === "points") data.sort((a, b) => Number(b.points || 0) - Number(a.points || 0));
    if (sort === "pointsLow") data.sort((a, b) => Number(a.points || 0) - Number(b.points || 0));
    if (sort === "name") data.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    if (sort === "position") {
      data.sort((a, b) => {
        const rA = Number(a.rank_position), rB = Number(b.rank_position);
        if (Number.isFinite(rA) && Number.isFinite(rB) && rA !== rB) return rA - rB;
        if (Number.isFinite(rA) && !Number.isFinite(rB)) return -1;
        if (!Number.isFinite(rA) && Number.isFinite(rB)) return 1;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
    }

    $("elementTable").innerHTML = data.length ? data.map((element, index) => {
      const videoUrl = safeVideoUrl(element.video_url);
      const elementName = videoUrl
        ? `<a class="element-name-link" href="${escapeHTML(videoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(element.name)}</a>`
        : escapeHTML(element.name);

      return `
        <tr>
          <td>${index + 1}</td>
          <td class="name-cell">${elementName}<button type="button" class="element-info-btn" data-element-id="${escapeHTML(element.id)}">INFO</button></td>
          <td>${escapeHTML(element.creator || "-")}</td>
          <td>${Number(element.points || 0)}</td>
          <td>${escapeHTML(element.tier || "-")}</td>
          <td>
            ${videoUrl ? `<a href="${escapeHTML(videoUrl)}" target="_blank" rel="noopener noreferrer">VIDEO</a>` : "-"}
            ${isAdmin() ? `<button type="button" class="danger-btn delete-element-btn" data-element-id="${escapeHTML(element.id)}" style="margin-left:8px;">DELETE</button>` : ""}
          </td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="6">No elements found.</td></tr>`;
  }

  $("elementSearch").addEventListener("input", renderElements);
  $("elementSort").addEventListener("change", renderElements);

  $("elementTable").addEventListener("click", event => {
    const infoBtn = event.target.closest(".element-info-btn");
    if (!infoBtn) return;
    const element = elements.find(e => String(e.id) === String(infoBtn.dataset.elementId));
    if (element) openElementProfile(element);
  });

  async function forceDeleteElementEverywhere(element) {
    const elementId = element.id;
    const pts = Number(element.points || 0);

    const { data: linkedCompletions, error: fetchErr } = await supabase
      .from("noomi_player_completions")
      .select("id, player_id")
      .eq("element_id", elementId);
    if (fetchErr) throw fetchErr;

    if (linkedCompletions?.length) {
      const { error: delCompErr } = await supabase
        .from("noomi_player_completions")
        .delete()
        .eq("element_id", elementId);
      if (delCompErr) throw delCompErr;

      const affectedPlayerIds = [...new Set(linkedCompletions.map(c => String(c.player_id)).filter(Boolean))];
      for (const playerId of affectedPlayerIds) {
        const player = players.find(p => String(p.id) === playerId);
        if (!player) continue;

        const { data: remainingComps } = await supabase
          .from("noomi_player_completions")
          .select("element_id")
          .eq("player_id", playerId);

        const remainingIds = (remainingComps || []).map(r => String(r.element_id));
        const remainingElements = elements.filter(el => remainingIds.includes(String(el.id)));

        let nextHardest = player.hardest || "";
        if (normalizeName(player.hardest) === normalizeName(element.name)) {
          if (!remainingElements.length) {
            nextHardest = "";
          } else {
            const best = [...remainingElements].sort((a, b) => Number(b.points || 0) - Number(a.points || 0))[0];
            nextHardest = best?.name || "";
          }
        }

        const nextPoints = Math.max(0, Number(player.points || 0) - pts);
        await supabase
          .from("noomi_players")
          .update({ points: nextPoints, hardest: nextHardest })
          .eq("id", playerId);
      }
    }

    await supabase
      .from("noomi_submissions")
      .update({ element_id: null })
      .eq("element_id", elementId)
      .then(() => {});

    const { error: delErr } = await supabase
      .from("noomi_elements")
      .delete()
      .eq("id", elementId);
    if (delErr) throw delErr;
  }

  $("elementTable").addEventListener("click", async event => {
    const button = event.target.closest(".delete-element-btn");
    if (!button || !isAdmin()) return;
    const elementId = button.dataset.elementId;
    const element = elements.find(e => String(e.id) === String(elementId));
    if (!element) return;

    const linkedCount = (
      await supabase
        .from("noomi_player_completions")
        .select("id", { count: "exact", head: true })
        .eq("element_id", elementId)
    ).count || 0;

    const confirmText = linkedCount > 0
      ? `Удалить "${element.name}" принудительно? Оно также удалится у игроков (${linkedCount} компл.).`
      : `Delete "${element.name}"?`;

    if (!confirm(confirmText)) return;

    button.disabled = true;
    try {
      await forceDeleteElementEverywhere(element);
      await loadData();
    } catch (error) {
      alert("Could not delete element: " + error.message);
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  });

  // ==========================================
  // ADMIN ACTIONS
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
      if (!isAdmin() || !adminModal || adminModal.classList.contains("hidden")) return stopSubmissionRefresh();
      await loadData();
    }, 15000);
  }

  $("adminPanelBtn").addEventListener("click", async () => {
    if (!isAdmin()) return;
    syncCategoryOptions();
    renderAdminSubmissionsSummary();
    clearAdminSubmissionsQueue();
    renderSwapPlayerOptions();
    renderSwapElementOptions();
    openModal("adminModal");
    await loadData();
    startSubmissionRefresh();
  });

  $("addPlayerForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;
    const skinFile = $("adminPlayerSkin").files?.[0];
    if (skinFile) {
      const err = validateSkin(skinFile);
      if (err) return message("adminPlayerMessage", err);
    }

    const ordered = sortedPlayers();
    const nextRank = ordered.length ? Math.max(...ordered.map(p => Number(p.rank_position || 0))) + 1 : 1;
    const player = {
      name: $("adminPlayerName").value.trim(),
      points: Number($("adminPlayerPoints").value),
      first: Number($("adminPlayerFirst").value || 0),
      hardest: $("adminPlayerHardest").value.trim(),
      rank_position: nextRank
    };

    message("adminPlayerMessage", "Adding player...");
    try {
      const { data: newPlayer, error } = await supabase.from("noomi_players").insert(player).select().single();
      if (error) throw error;
      if (skinFile) {
        message("adminPlayerMessage", "Uploading player skin...");
        const skinUrl = await uploadPlayerSkin(newPlayer.id, skinFile);
        const { error: upErr } = await supabase.from("noomi_players").update({ skin_url: skinUrl }).eq("id", newPlayer.id);
        if (upErr) throw upErr;
      }
      $("addPlayerForm").reset();
      clearSkinPreview("adminPlayerSkin", "adminPlayerSkinPreview");
      message("adminPlayerMessage", "Player added successfully!");
      await loadData();
    } catch (error) {
      message("adminPlayerMessage", error.message);
    }
  });

  $("addElementForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin()) return;
    const selectedType = $("adminElementList").value;
    if (!listNames[selectedType]) return message("adminElementMessage", "Select a valid element list.");

    const rawVideoUrl = $("adminElementVideoUrl")?.value.trim() || "";
    const videoUrl = rawVideoUrl ? safeVideoUrl(rawVideoUrl) : null;
    if (rawVideoUrl && !videoUrl) return message("adminElementMessage", "Please enter a valid HTTP or HTTPS URL.");

    const existing = getListElements(selectedType);
    const nextRank = existing.length ? Math.max(...existing.map(e => Number(e.rank_position || 0))) + 1 : 1;

    message("adminElementMessage", "Adding element...");
    try {
      const { error } = await supabase.from("noomi_elements").insert({
        name: $("adminElementName").value.trim(),
        list_type: selectedType,
        creator: $("adminElementCreator").value.trim(),
        points: Number($("adminElementPoints").value),
        tier: $("adminElementTier").value.trim(),
        rank_position: nextRank,
        video_url: videoUrl
      });
      if (error) throw error;

      await loadData();
      await syncElementRankByPoints(selectedType);
      await loadData();

      $("addElementForm").reset();
      message("adminElementMessage", `${listNames[selectedType]}: element added.`);
      $("elementsTab").click();
      selectElementList(selectedType);
    } catch (error) {
      message("adminElementMessage", "Error: " + error.message);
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
      if (currentUser) await ensurePlayerProfile(currentUser);

      updateAccountUI();
      await loadData();
      setupRealtime();
      await restoreSavedProfileIfNeeded();

      supabase.auth.onAuthStateChange(async (event, session) => {
        currentUser = session?.user || null;
        if (event === "SIGNED_IN" && currentUser) {
          await ensurePlayerProfile(currentUser).catch(() => {});
        }
        updateAccountUI();
        await loadData();
      });
    } catch (error) {
      console.error("App initialization error:", error);
      alert("Site initialization error: " + error.message);
    }
  }

  initializeApp();
});
