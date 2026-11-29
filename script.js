document.addEventListener("DOMContentLoaded", () => {
  const SUPABASE_URL = "https://tfrzzhswlnmtjsnyomqk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_Xlbgc2KzoELblAov_BOkCA_wacCGPZz";

  // ADMINS
  const ADMIN_UIDS = [
    "b3a0e864-75bb-46c3-bc1b-e2f289be977c",
    "dfef1a97-7910-4d92-825f-f1432d8a05da"
  ];

  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const $ = id => document.getElementById(id);

  let players = [];
  let elements = [];
  let selectedList = "gradusy";

  const listNames = {
    gradusy: "Градусы List",
    back_to_back: "Back to Back List",
    front_to_front: "Front to Front List"
  };

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function show(el) {
    if (el) el.classList.remove("hidden");
  }

  function hide(el) {
    if (el) el.classList.add("hidden");
  }

  function closeModal() {
    hide($("authModal"));
    document.body.style.overflow = "";
  }

  function closeMenu() {
    $("sideMenu")?.classList.remove("open");
    hide($("menuOverlay"));
  }

  // =========================
  // AUTHENTICATION
  // =========================

  function updateAccountUI(user) {
    if ($("accountBtn")) {
      $("accountBtn").textContent =
        user?.user_metadata?.username || (user ? "Account" : "Sign in");
    }

    if ($("signInBtn")) $("signInBtn").style.display = user ? "none" : "";
    if ($("signUpBtn")) $("signUpBtn").style.display = user ? "none" : "";

    $("adminPanelBtn")?.classList.toggle(
      "hidden",
      !ADMIN_UIDS.includes(user?.id)
    );
  }

  function openAuthForm(type = "signin") {
    closeMenu();

    const signup = type === "signup";

    show($("authModal"));
    document.body.style.overflow = "hidden";

    $("authContent").innerHTML = `
      <h2>${signup ? "Create account" : "Sign in"}</h2>

      <form id="authForm">
        <input id="authEmail" type="email" placeholder="Email" required>

        ${signup
          ? `<input id="authUsername" type="text" placeholder="Username" minlength="3" maxlength="20" required>`
          : ""}

        <input id="authPassword" type="password" placeholder="Password" minlength="6" required>

        <button type="submit" id="authSubmitBtn">
          ${signup ? "Create Account" : "Sign In"}
        </button>
      </form>

      <p id="authMessage"></p>

      <p>
        ${signup ? "Already have an account?" : "Don't have an account?"}
        <button type="button" id="switchAuthBtn">
          ${signup ? "Sign in" : "Sign up"}
        </button>
      </p>
    `;

    $("switchAuthBtn").addEventListener("click", () => {
      openAuthForm(signup ? "signin" : "signup");
    });

    $("authForm").addEventListener("submit", async event => {
      event.preventDefault();

      const email = $("authEmail").value.trim();
      const password = $("authPassword").value;
      const username = signup ? $("authUsername").value.trim() : "";
      const button = $("authSubmitBtn");
      const message = $("authMessage");

      button.disabled = true;
      button.textContent = "Please wait...";

      try {
        if (signup) {
          const { error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: { username } }
          });

          if (error) throw error;

          message.textContent = "Account created successfully!";
        } else {
          const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
          });

          if (error) throw error;

          updateAccountUI(data.user);
          message.textContent = "Signed in successfully!";
          await loadData();
          setTimeout(closeModal, 700);
        }
      } catch (error) {
        message.textContent = error.message;
      } finally {
        button.disabled = false;
        button.textContent = signup ? "Create Account" : "Sign In";
      }
    });
  }

  // =========================
  // MY SUBMISSIONS
  // =========================

  async function loadMySubmissions(userId) {
    const container = $("mySubmissionsList");
    if (!container) return;

    container.innerHTML = "<p>Loading your submissions...</p>";

    const { data, error } = await supabase
      .from("noomi_submissions")
      .select("id, element, tiktok, notes, status, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      container.innerHTML =
        `<p>Could not load submissions: ${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data?.length) {
      container.innerHTML = "<p>You haven't submitted any records yet.</p>";
      return;
    }

    container.innerHTML = data.map(item => {
      const status = item.status || "pending";

      const statusLabels = {
        pending: "Pending",
        accepted: "Accepted",
        rejected: "Rejected"
      };

      const statusColors = {
        pending: "#d69e00",
        accepted: "#22a06b",
        rejected: "#d64545"
      };

      const validTikTok =
        /^https:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(item.tiktok || "");

      const date = item.created_at
        ? new Date(item.created_at).toLocaleString()
        : "Unknown";

      return `
        <div class="my-submission-entry"
          style="border:1px solid #444; padding:14px; margin:12px 0; border-radius:10px;">

          <h3>${escapeHTML(item.element)}</h3>

          <p>
            Status:
            <strong style="color:${statusColors[status] || "#999"}">
              ${escapeHTML(statusLabels[status] || status)}
            </strong>
          </p>

          <p>
            ${validTikTok
              ? `<a href="${escapeHTML(item.tiktok)}" target="_blank" rel="noopener noreferrer">Open TikTok video</a>`
              : "TikTok link unavailable"}
          </p>

          <p>Notes: ${escapeHTML(item.notes || "None")}</p>
          <p>Date: ${escapeHTML(date)}</p>
        </div>
      `;
    }).join("");
  }

  async function openAccount() {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      openAuthForm("signin");
      return;
    }

    const user = data.user;

    show($("authModal"));
    document.body.style.overflow = "hidden";

    $("authContent").innerHTML = `
      <h2>My Account</h2>

      <p>Username: ${escapeHTML(user.user_metadata?.username || "User")}</p>
      <p>Email: ${escapeHTML(user.email || "")}</p>

      <hr>

      <h2>My Submissions</h2>
      <div id="mySubmissionsList">
        Loading your submissions...
      </div>

      <button type="button" id="logoutBtn">Log Out</button>
    `;

    $("logoutBtn")?.addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();
      if (error) return alert(error.message);

      updateAccountUI(null);
      closeModal();
    });

    await loadMySubmissions(user.id);
  }

  $("accountBtn")?.addEventListener("click", openAccount);
  $("signInBtn")?.addEventListener("click", () => openAuthForm("signin"));
  $("signUpBtn")?.addEventListener("click", () => openAuthForm("signup"));

  // =========================
  // DATA
  // =========================

  async function isAdmin() {
    const { data, error } = await supabase.auth.getUser();
    return !error && ADMIN_UIDS.includes(data.user?.id);
  }

  async function loadData() {
    const [playerResult, elementResult] = await Promise.all([
      supabase.from("noomi_players").select("*"),
      supabase.from("noomi_elements").select("*")
    ]);

    if (playerResult.error) {
      console.error(playerResult.error);
      alert("Could not load players: " + playerResult.error.message);
      return;
    }

    if (elementResult.error) {
      console.error(elementResult.error);
      alert("Could not load elements: " + elementResult.error.message);
      return;
    }

    players = playerResult.data || [];
    elements = elementResult.data || [];

    renderPlayers();
    renderElements();
    renderAdminLists();

    if (await isAdmin()) await loadAdminSubmissions();
  }

  // =========================
  // PLAYER RANKING
  // =========================

  function renderPlayers() {
    const table = $("playerTable");
    if (!table) return;

    const search = ($("search")?.value || "").toLowerCase();
    const sort = $("sort")?.value || "points";

    let list = players.filter(player =>
      (player.name || "").toLowerCase().includes(search)
    );

    if (sort === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => Number(b.points) - Number(a.points));
    }

    table.innerHTML = list.length
      ? list.map((player, index) => `
          <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(player.name)}</td>
            <td>${Number(player.points)}</td>
            <td>${escapeHTML(player.hardest || "")}</td>
            <td>0</td>
          </tr>
        `).join("")
      : `<tr><td colspan="5">No players found</td></tr>`;

    if ($("playerTotal")) $("playerTotal").textContent = players.length;

    renderPodium(list);
  }

  function renderPodium(list) {
    if (!$("podium")) return;

    $("podium").innerHTML = list.slice(0, 3).map((player, index) => `
      <div class="podium-card">
        <div class="podium-place">#${index + 1}</div>
        <h3>${escapeHTML(player.name)}</h3>
        <p>${Number(player.points)} points</p>
      </div>
    `).join("");
  }

  $("search")?.addEventListener("input", renderPlayers);
  $("sort")?.addEventListener("change", renderPlayers);

  // =========================
  // ELEMENT RANKING
  // =========================

  function renderElements() {
    const table = $("elementTable");
    if (!table) return;

    const search = ($("elementSearch")?.value || "").toLowerCase();
    const sort = $("elementSort")?.value || "rank";

    let list = elements.filter(element =>
      element.list_type === selectedList &&
      (
        (element.name || "").toLowerCase().includes(search) ||
        (element.creator || "").toLowerCase().includes(search)
      )
    );

    if (sort === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => Number(b.points) - Number(a.points));
    }

    table.innerHTML = list.length
      ? list.map((element, index) => `
          <tr>
            <td>${index + 1}</td>
            <td>
              ${element.video_url
                ? `<a href="${escapeHTML(element.video_url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(element.name)}</a>`
                : escapeHTML(element.name)}
            </td>
            <td>${escapeHTML(element.creator || "")}</td>
            <td>${Number(element.points || 0)}</td>
            <td>${escapeHTML(element.tier || "")}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="5">No elements added yet</td></tr>`;

    if ($("elementsHeading")) {
      $("elementsHeading").textContent = listNames[selectedList];
    }

    if ($("listPageTitle")) {
      $("listPageTitle").textContent = listNames[selectedList];
    }
  }

  $("elementSearch")?.addEventListener("input", renderElements);
  $("elementSort")?.addEventListener("change", renderElements);

  function selectElementList(type) {
    selectedList = type;
    hide($("elementsSubmenu"));
    hide($("playersSection"));
    show($("elementsSection"));
    $("elementsTab")?.classList.add("active");
    $("playerTab")?.classList.remove("active");
    renderElements();
  }

  $("backToBackBtn")?.addEventListener("click", () =>
    selectElementList("back_to_back")
  );

  $("frontToFrontBtn")?.addEventListener("click", () =>
    selectElementList("front_to_front")
  );

  $("gradusyBtn")?.addEventListener("click", () =>
    selectElementList("gradusy")
  );

  $("elementsArrow")?.addEventListener("click", event => {
    event.stopPropagation();
    $("elementsSubmenu")?.classList.toggle("hidden");
  });

  $("elementsTab")?.addEventListener("click", () => {
    hide($("playersSection"));
    show($("elementsSection"));
    $("elementsTab")?.classList.add("active");
    $("playerTab")?.classList.remove("active");
    renderElements();
  });

  $("playerTab")?.addEventListener("click", () => {
    show($("playersSection"));
    hide($("elementsSection"));
    $("playerTab")?.classList.add("active");
    $("elementsTab")?.classList.remove("active");

    if ($("listPageTitle")) {
      $("listPageTitle").textContent = "Player Ranking";
    }

    renderPlayers();
  });

  // =========================
  // ADMIN PANEL
  // =========================

  async function openAdminPanel() {
    if (!(await isAdmin())) return alert("Access denied.");

    show($("adminModal"));
    document.body.style.overflow = "hidden";
    await loadData();
  }

  $("adminPanelBtn")?.addEventListener("click", openAdminPanel);

  $("closeAdminBtn")?.addEventListener("click", () => {
    hide($("adminModal"));
    document.body.style.overflow = "";
  });

  $("adminModal")?.addEventListener("click", event => {
    if (event.target === $("adminModal")) {
      hide($("adminModal"));
      document.body.style.overflow = "";
    }
  });

  // ADD PLAYER

  $("adminPlayerForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!(await isAdmin())) return alert("Access denied.");

    const name = $("adminPlayerName").value.trim();
    const points = Number($("adminPlayerPoints").value);
    const hardest = $("adminPlayerHardest").value.trim();

    if (!name || !Number.isFinite(points) || points < 0) return;

    const { error } = await supabase.from("noomi_players").insert([
      { name, points, hardest }
    ]);

    if (error) {
      $("adminPlayerMessage").textContent = error.message;
      return;
    }

    $("adminPlayerMessage").textContent = "Player added!";
    event.target.reset();
    await loadData();
  });

  // ADD ELEMENT

  $("adminElementForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!(await isAdmin())) return alert("Access denied.");

    const name = $("adminElementName").value.trim();
    const list_type = $("adminElementList").value;
    const creator = $("adminElementCreator").value.trim();
    const points = Number($("adminElementPoints").value || 0);
    const tier = $("adminElementTier").value.trim();
    const video_url = $("adminElementVideo").value.trim();

    if (!name || !Object.hasOwn(listNames, list_type)) return;

    if (video_url && !/^https:\/\//i.test(video_url)) {
      $("adminElementMessage").textContent =
        "Please enter a valid HTTPS video link.";
      return;
    }

    const { error } = await supabase.from("noomi_elements").insert([{
      name,
      list_type,
      creator,
      points,
      tier,
      video_url
    }]);

    if (error) {
      $("adminElementMessage").textContent = error.message;
      return;
    }

    $("adminElementMessage").textContent = "Element added!";
    event.target.reset();
    await loadData();
  });

  // =========================
  // ADMIN LISTS
  // =========================

  function renderAdminLists() {
    if ($("adminPlayersList")) {
      $("adminPlayersList").innerHTML = players.length
        ? players.map(player => `
            <div class="admin-entry">
              <span>${escapeHTML(player.name)} — ${Number(player.points)} points</span>
              <button data-edit-player="${player.id}">Edit</button>
              <button data-delete-player="${player.id}">Delete</button>
            </div>
          `).join("")
        : "<p>No players yet.</p>";
    }

    if ($("adminElementsList")) {
      $("adminElementsList").innerHTML = elements.length
        ? elements.map(element => `
            <div class="admin-entry">
              <span>${escapeHTML(element.name)} — ${escapeHTML(listNames[element.list_type] || element.list_type)}</span>
              <button data-edit-element="${element.id}">Edit</button>
              <button data-delete-element="${element.id}">Delete</button>
            </div>
          `).join("")
        : "<p>No elements yet.</p>";
    }
  }

  // =========================
  // RECORD SUBMISSIONS - ADMIN
  // =========================

  function ensureSubmissionsUI() {
    if ($("adminSubmissionsSection")) return;

    const anchor = $("adminElementsList");
    if (!anchor) return;

    const section = document.createElement("div");
    section.id = "adminSubmissionsSection";
    section.innerHTML = `
      <h2>Record Submissions</h2>
      <div id="adminSubmissionsList">Loading...</div>
    `;

    anchor.insertAdjacentElement("afterend", section);

    section.addEventListener("click", async event => {
      const button = event.target.closest("[data-submission-id]");
      if (!button) return;

      if (!(await isAdmin())) return alert("Access denied.");

      const id = button.dataset.submissionId;
      const status = button.dataset.status;

      if (!id || !["accepted", "rejected"].includes(status)) return;

      const entry = button.closest(".admin-entry");
      if (!entry) return;

      entry.querySelectorAll("button").forEach(btn => {
        btn.disabled = true;
      });

      entry.remove();

      const list = $("adminSubmissionsList");

      if (list && !list.querySelector(".admin-entry")) {
        list.innerHTML = "<p>No pending submissions.</p>";
      }

      const { error } = await supabase
        .from("noomi_submissions")
        .update({ status })
        .eq("id", id)
        .eq("status", "pending");

      if (error) {
        alert("Could not update submission: " + error.message);
        await loadAdminSubmissions();
      }
    });
  }

  async function loadAdminSubmissions() {
    ensureSubmissionsUI();

    const list = $("adminSubmissionsList");
    if (!list) return;

    list.innerHTML = "<p>Loading submissions...</p>";

    const { data, error } = await supabase
      .from("noomi_submissions")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error) {
      list.innerHTML =
        `<p>Could not load submissions: ${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data?.length) {
      list.innerHTML = "<p>No pending submissions.</p>";
      return;
    }

    list.innerHTML = data.map(item => {
      const validTikTok =
        /^https:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(item.tiktok || "");

      const date = item.created_at
        ? new Date(item.created_at).toLocaleString()
        : "Unknown";

      return `
        <div class="admin-entry">
          <h3>${escapeHTML(item.element)}</h3>

          <p>
            ${validTikTok
              ? `<a href="${escapeHTML(item.tiktok)}" target="_blank" rel="noopener noreferrer">Open TikTok video</a>`
              : "Invalid TikTok link"}
          </p>

          <p>Notes: ${escapeHTML(item.notes || "None")}</p>
          <p>User ID: ${escapeHTML(item.user_id || "Unknown")}</p>
          <p>Date: ${escapeHTML(date)}</p>
          <p>Status: <strong>Pending</strong></p>

          <button data-submission-id="${escapeHTML(item.id)}" data-status="accepted">Accept</button>
          <button data-submission-id="${escapeHTML(item.id)}" data-status="rejected">Reject</button>
        </div>
      `;
    }).join("");
  }

  // =========================
  // EDIT / DELETE PLAYERS
  // =========================

  $("adminPlayersList")?.addEventListener("click", async event => {
    const editId = event.target.dataset.editPlayer;
    const deleteId = event.target.dataset.deletePlayer;

    if (!editId && !deleteId) return;
    if (!(await isAdmin())) return alert("Access denied.");

    if (editId) {
      const player = players.find(item => String(item.id) === editId);
      if (!player) return;

      const name = prompt("Player nickname:", player.name);
      if (name === null) return;

      const pointsInput = prompt("Points:", player.points);
      if (pointsInput === null) return;

      const hardest = prompt("Hardest:", player.hardest || "");
      if (hardest === null) return;

      const points = Number(pointsInput);

      if (!name.trim() || !Number.isFinite(points) || points < 0) {
        return alert("Invalid player data.");
      }

      const { error } = await supabase.from("noomi_players").update({
        name: name.trim(),
        points,
        hardest: hardest.trim()
      }).eq("id", editId);

      if (error) return alert(error.message);
    }

    if (deleteId) {
      if (!confirm("Delete this player?")) return;

      const { error } = await supabase
        .from("noomi_players")
        .delete()
        .eq("id", deleteId);

      if (error) return alert(error.message);
    }

    await loadData();
  });

  // =========================
  // EDIT / DELETE ELEMENTS
  // =========================

  $("adminElementsList")?.addEventListener("click", async event => {
    const editId = event.target.dataset.editElement;
    const deleteId = event.target.dataset.deleteElement;

    if (!editId && !deleteId) return;
    if (!(await isAdmin())) return alert("Access denied.");

    if (editId) {
      const element = elements.find(item => String(item.id) === editId);
      if (!element) return;

      const name = prompt("Element name:", element.name);
      if (name === null) return;

      const creator = prompt("Creator:", element.creator || "");
      if (creator === null) return;

      const pointsInput = prompt("Points:", element.points || 0);
      if (pointsInput === null) return;

      const tier = prompt("Tier:", element.tier || "");
      if (tier === null) return;

      const video_url = prompt("Video link:", element.video_url || "");
      if (video_url === null) return;

      const list_type = prompt(
        "List: gradusy, back_to_back, front_to_front",
        element.list_type
      );

      if (list_type === null) return;

      const points = Number(pointsInput);

      if (
        !name.trim() ||
        !Number.isFinite(points) ||
        points < 0 ||
        !Object.hasOwn(listNames, list_type)
      ) {
        return alert("Invalid element data.");
      }

      if (video_url.trim() && !/^https:\/\//i.test(video_url.trim())) {
        return alert("Please enter a valid HTTPS video link.");
      }

      const { error } = await supabase.from("noomi_elements").update({
        name: name.trim(),
        creator: creator.trim(),
        points,
        tier: tier.trim(),
        video_url: video_url.trim(),
        list_type
      }).eq("id", editId);

      if (error) return alert(error.message);
    }

    if (deleteId) {
      if (!confirm("Delete this element?")) return;

      const { error } = await supabase
        .from("noomi_elements")
        .delete()
        .eq("id", deleteId);

      if (error) return alert(error.message);
    }

    await loadData();
  });

  // =========================
  // SUBMIT A RECORD
  // =========================

  async function openRecordForm() {
    const { data, error } = await supabase.auth.getSession();

    if (error) return alert(error.message);

    if (!data.session?.user) {
      openAuthForm("signin");
      return;
    }

    show($("authModal"));
    document.body.style.overflow = "hidden";

    $("authContent").innerHTML = `
      <div class="record-form">
        <h2>Submit a record</h2>
        <p class="form-description">Submit your completion for review.</p>

        <form id="recordSubmissionForm">
          <label for="recordElement">Element</label>
          <input id="recordElement" type="text" required>

          <label for="tiktokLink">TikTok</label>
          <input id="tiktokLink" type="url" placeholder="https://www.tiktok.com/" required>

          <label for="recordNotes">Notes or comments (OPTIONAL)</label>
          <textarea id="recordNotes" rows="5"></textarea>

          <button type="submit" class="submit-record-button">Submit record</button>
          <p id="recordFormMessage"></p>
        </form>
      </div>
    `;

    $("recordSubmissionForm").addEventListener("submit", async event => {
      event.preventDefault();

      const element = $("recordElement").value.trim();
      const tiktok = $("tiktokLink").value.trim();
      const notes = $("recordNotes").value.trim();
      const message = $("recordFormMessage");
      const button = event.target.querySelector("button[type='submit']");

      if (!element) {
        message.textContent = "Please enter an element.";
        return;
      }

      if (!/^https:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(tiktok)) {
        message.textContent = "Please enter a valid TikTok link.";
        return;
      }

      button.disabled = true;
      button.textContent = "Submitting...";

      try {
        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          throw new Error("Please sign in again.");
        }

        const { error: insertError } = await supabase
          .from("noomi_submissions")
          .insert([{
            user_id: userData.user.id,
            element,
            tiktok,
            notes
          }]);

        if (insertError) throw insertError;

        message.textContent = "Record submitted successfully!";
        event.target.reset();
      } catch (error) {
        message.textContent = error.message;
      } finally {
        button.disabled = false;
        button.textContent = "Submit record";
      }
    });
  }

  $("submitRecordBtn")?.addEventListener("click", openRecordForm);

  // =========================
  // NAVIGATION
  // =========================

  function openList(type = "players") {
    hide($("homePage"));
    show($("listPage"));

    if (type === "elements") {
      $("elementsTab")?.click();
    } else {
      $("playerTab")?.click();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goHome() {
    hide($("listPage"));
    show($("homePage"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  $("exploreBtn")?.addEventListener("click", () => openList("players"));
  $("backHomeBtn")?.addEventListener("click", goHome);

  // =========================
  // SIDE MENU
  // =========================

  const menu = $("sideMenu");
  const overlay = $("menuOverlay");

  function openMenu() {
    menu?.classList.add("open");
    show(overlay);
  }

  $("menuBtn")?.addEventListener("click", openMenu);
  $("closeMenuBtn")?.addEventListener("click", closeMenu);
  overlay?.addEventListener("click", closeMenu);

  $("listsToggle")?.addEventListener("click", () => {
    $("listsSubmenu")?.classList.toggle("hidden");
  });

  $("languagesToggle")?.addEventListener("click", () => {
    $("languagesSubmenu")?.classList.toggle("hidden");
  });

  $("menuPlayersBtn")?.addEventListener("click", () => {
    closeMenu();
    openList("players");
  });

  $("menuElementsBtn")?.addEventListener("click", () => {
    closeMenu();
    openList("elements");
  });

  // =========================
  // LANGUAGE BUTTONS
  // =========================

  $("englishBtn")?.addEventListener("click", () => {
    closeMenu();
    alert("English selected.");
  });

  $("russianBtn")?.addEventListener("click", () => {
    closeMenu();
    alert("Русский язык будет добавлен отдельно.");
  });

  $("closeAuthBtn")?.addEventListener("click", closeModal);

  $("authModal")?.addEventListener("click", event => {
    if (event.target === $("authModal")) closeModal();
  });

  $("closeProfileBtn")?.addEventListener("click", () =>
    hide($("profileModal"))
  );

  $("profileModal")?.addEventListener("click", event => {
    if (event.target === $("profileModal")) {
      hide($("profileModal"));
    }
  });

  // =========================
  // SESSION / INITIAL LOAD
  // =========================

  supabase.auth.onAuthStateChange((_event, session) => {
    updateAccountUI(session?.user || null);
  });

  async function init() {
    const { data, error } = await supabase.auth.getSession();

    if (error) console.error(error);

    updateAccountUI(data?.session?.user || null);
    await loadData();
  }

  init();

  console.log("GLOBAL NOOMIPLAYER LIST loaded.");
});
