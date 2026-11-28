document.addEventListener("DOMContentLoaded", () => {
  const SUPABASE_URL = "https://tfrzzhswlnmtjsnyomqk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_Xlbgc2KzoELblAov_BOkCA_wacCGPZz";
  const ADMIN_UID = "b3a0e864-75bb-46c3-bc1b-e2f289be977c";

  const supabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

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

  function show(element) {
    if (element) element.classList.remove("hidden");
  }

  function hide(element) {
    if (element) element.classList.add("hidden");
  }

  function closeModal() {
    hide($("authModal"));
    document.body.style.overflow = "";
  }

  // =========================
  // AUTH UI
  // =========================

  function updateAccountUI(user) {
    if ($("accountBtn")) {
      $("accountBtn").textContent =
        user?.user_metadata?.username || (user ? "Account" : "Sign in");
    }

    if ($("signInBtn")) {
      $("signInBtn").style.display = user ? "none" : "";
    }

    if ($("signUpBtn")) {
      $("signUpBtn").style.display = user ? "none" : "";
    }

    const isAdmin = user?.id === ADMIN_UID;

    if ($("adminPanelBtn")) {
      $("adminPanelBtn").classList.toggle("hidden", !isAdmin);
    }
  }

  function openAuthForm(type = "signin") {
    closeMenu();

    const isSignup = type === "signup";

    show($("authModal"));
    document.body.style.overflow = "hidden";

    $("authContent").innerHTML = `
      <h2>${isSignup ? "Create account" : "Sign in"}</h2>

      <form id="authForm">
        <input id="authEmail" type="email"
          placeholder="Email" autocomplete="email" required>

        ${isSignup ? `
          <input id="authUsername" type="text"
            placeholder="Username" minlength="3"
            maxlength="20" required>
        ` : ""}

        <input id="authPassword" type="password"
          placeholder="${isSignup ? "Create Password" : "Password"}"
          minlength="6" required>

        <button type="submit" id="authSubmitBtn">
          ${isSignup ? "Create Account" : "Sign In"}
        </button>
      </form>

      <p id="authMessage"></p>

      <p>
        ${isSignup ? "Already have an account?" : "Don't have an account?"}
        <button type="button" id="switchAuthBtn">
          ${isSignup ? "Sign in" : "Sign up"}
        </button>
      </p>
    `;

    $("switchAuthBtn").addEventListener("click", () => {
      openAuthForm(isSignup ? "signin" : "signup");
    });

    $("authForm").addEventListener("submit", async event => {
      event.preventDefault();

      const email = $("authEmail").value.trim();
      const password = $("authPassword").value;
      const username = isSignup
        ? $("authUsername").value.trim()
        : "";

      const button = $("authSubmitBtn");
      const message = $("authMessage");

      button.disabled = true;
      button.textContent = "Please wait...";

      try {
        if (isSignup) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { username }
            }
          });

          if (error) throw error;

          message.textContent = data.session
            ? "Account created successfully!"
            : "Account created successfully!";
        } else {
          const { data, error } =
            await supabase.auth.signInWithPassword({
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
        button.textContent = isSignup
          ? "Create Account"
          : "Sign In";
      }
    });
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
      <button type="button" id="logoutBtn">Log Out</button>
    `;

    $("logoutBtn").addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();

      if (error) {
        alert(error.message);
        return;
      }

      updateAccountUI(null);
      closeModal();
    });
  }

  $("accountBtn")?.addEventListener("click", openAccount);

  $("signInBtn")?.addEventListener("click", () => {
    openAuthForm("signin");
  });

  $("signUpBtn")?.addEventListener("click", () => {
    openAuthForm("signup");
  });

  // =========================
  // LOAD DATA FROM SUPABASE
  // =========================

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
      player.name.toLowerCase().includes(search)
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

    if ($("playerTotal")) {
      $("playerTotal").textContent = players.length;
    }

    renderPodium(list);
  }

  function renderPodium(list) {
    const podium = $("podium");
    if (!podium) return;

    podium.innerHTML = list.slice(0, 3).map((player, index) => `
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
  // ELEMENTS RANKING
  // =========================

  function renderElements() {
    const table = $("elementTable");
    if (!table) return;

    const search = ($("elementSearch")?.value || "").toLowerCase();
    const sort = $("elementSort")?.value || "rank";

    let list = elements.filter(element =>
      element.list_type === selectedList &&
      (
        element.name.toLowerCase().includes(search) ||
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

  $("backToBackBtn")?.addEventListener("click", () => {
    selectElementList("back_to_back");
  });

  $("frontToFrontBtn")?.addEventListener("click", () => {
    selectElementList("front_to_front");
  });

  $("gradusyBtn")?.addEventListener("click", () => {
    selectElementList("gradusy");
  });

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

    $("listPageTitle").textContent = "Player Ranking";
    renderPlayers();
  });

  // =========================
  // ADMIN PANEL
  // =========================

  async function isAdmin() {
    const { data, error } = await supabase.auth.getUser();

    return !error && data.user?.id === ADMIN_UID;
  }

  async function openAdminPanel() {
    if (!(await isAdmin())) {
      alert("Access denied.");
      return;
    }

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

    if (!(await isAdmin())) {
      alert("Access denied.");
      return;
    }

    const name = $("adminPlayerName").value.trim();
    const points = Number($("adminPlayerPoints").value);
    const hardest = $("adminPlayerHardest").value.trim();

    if (!name || !Number.isFinite(points) || points < 0) return;

    const { error } = await supabase
      .from("noomi_players")
      .insert([{ name, points, hardest }]);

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

    if (!(await isAdmin())) {
      alert("Access denied.");
      return;
    }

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

    const { error } = await supabase
      .from("noomi_elements")
      .insert([{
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
  // ADMIN MANAGEMENT LISTS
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

  $("adminPlayersList")?.addEventListener("click", async event => {
    const editId = event.target.dataset.editPlayer;
    const deleteId = event.target.dataset.deletePlayer;

    if (!editId && !deleteId) return;
    if (!(await isAdmin())) return alert("Access denied.");

    if (editId) {
      const player = players.find(item => item.id === editId);
      if (!player) return;

      const name = prompt("Player nickname:", player.name);
      if (name === null) return;

      const pointsInput = prompt("Points:", player.points);
      if (pointsInput === null) return;

      const hardest = prompt("Hardest:", player.hardest || "");
      if (hardest === null) return;

      const points = Number(pointsInput);

      if (!name.trim() || !Number.isFinite(points) || points < 0) {
        alert("Invalid player data.");
        return;
      }

      const { error } = await supabase
        .from("noomi_players")
        .update({
          name: name.trim(),
          points,
          hardest: hardest.trim()
        })
        .eq("id", editId);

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

  $("adminElementsList")?.addEventListener("click", async event => {
    const editId = event.target.dataset.editElement;
    const deleteId = event.target.dataset.deleteElement;

    if (!editId && !deleteId) return;
    if (!(await isAdmin())) return alert("Access denied.");

    if (editId) {
      const element = elements.find(item => item.id === editId);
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
        alert("Invalid element data.");
        return;
      }

      if (video_url.trim() && !/^https:\/\//i.test(video_url.trim())) {
        alert("Please enter a valid HTTPS video link.");
        return;
      }

      const { error } = await supabase
        .from("noomi_elements")
        .update({
          name: name.trim(),
          creator: creator.trim(),
          points,
          tier: tier.trim(),
          video_url: video_url.trim(),
          list_type
        })
        .eq("id", editId);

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
  // PAGE NAVIGATION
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

  function closeMenu() {
    menu?.classList.remove("open");
    hide(overlay);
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
  // SUBMIT A RECORD
  // =========================

  async function openRecordForm() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
      alert(error.message);
      return;
    }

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

          <label for="youtubeLink">YouTube</label>
          <input id="youtubeLink" type="url" placeholder="https://youtu.be/">

          <label for="tiktokLink">TikTok</label>
          <input id="tiktokLink" type="url" placeholder="https://www.tiktok.com/">

          <label for="recordNotes">Notes or comments (OPTIONAL)</label>
          <textarea id="recordNotes" rows="5"></textarea>

          <button type="submit" class="submit-record-button">
            Submit record
          </button>

          <p id="recordFormMessage"></p>
        </form>
      </div>
    `;

    $("recordSubmissionForm").addEventListener("submit", event => {
      event.preventDefault();

      const element = $("recordElement").value.trim();
      const youtube = $("youtubeLink").value.trim();
      const tiktok = $("tiktokLink").value.trim();
      const notes = $("recordNotes").value.trim();

      const message = $("recordFormMessage");

      const validYouTube =
        !youtube || /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtube);

      const validTikTok =
        !tiktok || /^https:\/\/(www\.)?tiktok\.com\//i.test(tiktok);

      if (!element) {
        message.textContent = "Please enter an element.";
        return;
      }

      if (!youtube && !tiktok) {
        message.textContent = "Please add a YouTube or TikTok link.";
        return;
      }

      if (!validYouTube || !validTikTok) {
        message.textContent = "Please enter valid YouTube and TikTok links.";
        return;
      }

      try {
        const saved = JSON.parse(
          localStorage.getItem("noomiSubmissions") || "[]"
        );

        saved.push({
          element,
          youtube,
          tiktok,
          notes,
          date: new Date().toISOString()
        });

        localStorage.setItem("noomiSubmissions", JSON.stringify(saved));

        message.textContent =
          "Saved on this device. Online submission is not connected yet.";

        event.target.reset();
      } catch {
        message.textContent = "Could not save this submission.";
      }
    });
  }

  $("submitRecordBtn")?.addEventListener("click", openRecordForm);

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

  $("closeProfileBtn")?.addEventListener("click", () => {
    hide($("profileModal"));
  });

  $("profileModal")?.addEventListener("click", event => {
    if (event.target === $("profileModal")) {
      hide($("profileModal"));
    }
  });

  // =========================
  // AUTH SESSION
  // =========================

  supabase.auth.onAuthStateChange((_event, session) => {
    updateAccountUI(session?.user || null);
  });

  // =========================
  // INITIAL LOAD
  // =========================

  async function init() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
      console.error(error);
    }

    updateAccountUI(data?.session?.user || null);

    await loadData();
  }

  init();

  console.log("GLOBAL NOOMIPLAYER LIST loaded.");
});
