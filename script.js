document.addEventListener("DOMContentLoaded", () => {
  const SUPABASE_URL = "https://tfrzzhswlnmtjsnyomqk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_Xlbgc2KzoELblAov_BOkCA_wacCGPZz";

  const supabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  // =========================
  // PLAYER DATA
  // =========================

  const players = [
    { name: "Сильнейший градусник", points: 1000, hardest: "2160" },
    { name: "Lyuty jNoomimen", points: 1000, hardest: "2160" },
    { name: "Наисильнейший", points: 1000, hardest: "2160" }
  ];

  const elements = [];

  // =========================
  // HELPERS
  // =========================

  const $ = id => document.getElementById(id);

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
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
      list.sort((a, b) => b.points - a.points);
    }

    const rows = list.map((player, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHTML(player.name)}</td>
        <td>${player.points}</td>
        <td>${escapeHTML(player.hardest)}</td>
      </tr>
    `).join("");

    const emptyRow = `
      <tr>
        <td colspan="4">No players found</td>
      </tr>
    `;

    table.innerHTML = rows || emptyRow;

    if ($("playerTotal")) {
      $("playerTotal").textContent = players.length;
    }

    renderPodium(list);
  }

  function renderPodium(list) {
    const podium = $("podium");
    if (!podium) return;

    if (!list.length) {
      podium.innerHTML = "";
      return;
    }

    podium.innerHTML = list.slice(0, 3).map((player, index) => `
      <div class="podium-card">
        <div class="podium-place">#${index + 1}</div>
        <h3>${escapeHTML(player.name)}</h3>
        <p>${player.points} points</p>
      </div>
    `).join("");
  }

  $("search")?.addEventListener("input", renderPlayers);
  $("sort")?.addEventListener("change", renderPlayers);

  // =========================
  // ELEMENT LISTS
  // =========================

  let currentElementList = "Elements Ranking";

  function renderElements() {
    const table = $("elementTable");
    if (!table) return;

    const search = ($("elementSearch")?.value || "").toLowerCase();
    const sort = $("elementSort")?.value || "rank";

    let filtered = elements.filter(element =>
      element.name.toLowerCase().includes(search)
    );

    if (sort === "name") {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    const rows = filtered.map((element, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHTML(element.name)}</td>
      </tr>
    `).join("");

    const emptyRow = `
      <tr>
        <td colspan="5">No elements added yet</td>
      </tr>
    `;

    table.innerHTML = rows || emptyRow;
  }

  $("elementSearch")?.addEventListener("input", renderElements);
  $("elementSort")?.addEventListener("change", renderElements);

  // =========================
  // ELEMENTS DROPDOWN
  // =========================

  const elementsSubmenu = $("elementsSubmenu");
  const elementsArrow = $("elementsArrow");

  function toggleElementsDropdown() {
    if (!elementsSubmenu) return;

    elementsSubmenu.classList.toggle("hidden");

    if (elementsArrow) {
      elementsArrow.textContent =
        elementsSubmenu.classList.contains("hidden") ? "⌄" : "⌃";
    }
  }

  function closeElementsDropdown() {
    hide(elementsSubmenu);

    if (elementsArrow) {
      elementsArrow.textContent = "⌄";
    }
  }

  // Arrow click without interfering with the Elements tab
  elementsArrow?.addEventListener("click", event => {
    event.stopPropagation();
    toggleElementsDropdown();
  });

  // The whole Elements button still opens the ranking
  $("elementsTab")?.addEventListener("click", () => {
    hide($("playersSection"));
    show($("elementsSection"));

    $("elementsTab")?.classList.add("active");
    $("playerTab")?.classList.remove("active");

    if ($("listPageTitle")) {
      $("listPageTitle").textContent = currentElementList;
    }

    renderElements();
  });

  // Selecting a list from the dropdown
  function selectElementList(listName) {
    currentElementList = listName;

    hide($("playersSection"));
    show($("elementsSection"));

    $("elementsTab")?.classList.add("active");
    $("playerTab")?.classList.remove("active");

    if ($("listPageTitle")) {
      $("listPageTitle").textContent = listName;
    }

    const heading = $("elementsSection")?.querySelector(".section-heading h2");

    if (heading) {
      heading.textContent = listName;
    }

    closeElementsDropdown();
    renderElements();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  $("backToBackBtn")?.addEventListener("click", () => {
    selectElementList("Back to Back List");
  });

  $("frontToFrontBtn")?.addEventListener("click", () => {
    selectElementList("Front to Front List");
  });

  $("gradusyBtn")?.addEventListener("click", () => {
    selectElementList("Градусы List");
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
    closeElementsDropdown();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  $("exploreBtn")?.addEventListener("click", () => {
    openList("players");
  });

  $("backHomeBtn")?.addEventListener("click", goHome);

  // =========================
  // PLAYER TAB
  // =========================

  $("playerTab")?.addEventListener("click", () => {
    show($("playersSection"));
    hide($("elementsSection"));

    $("playerTab")?.classList.add("active");
    $("elementsTab")?.classList.remove("active");

    closeElementsDropdown();

    if ($("listPageTitle")) {
      $("listPageTitle").textContent = "Player Ranking";
    }

    renderPlayers();
  });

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
  // SUBMIT A RECORD FORM
  // =========================

  const authModal = $("authModal");
  const authContent = $("authContent");
  const closeAuthBtn = $("closeAuthBtn");

  async function openRecordForm() {
    if (!authModal || !authContent) {
      alert("The form container was not found in index.html.");
      return;
    }

    const { data: { session }, error } =
      await supabase.auth.getSession();

    if (error) {
      alert("Could not check your account. Please try again.");
      return;
    }

    if (!session?.user) {
      authContent.innerHTML = `
        <h2>Sign in required</h2>
        <p>You must sign in or create an account to submit a record.</p>

        <button type="button" id="recordSignInBtn">
          Sign In
        </button>

        <button type="button" id="recordSignUpBtn">
          Create Account
        </button>
      `;

      show(authModal);
      document.body.style.overflow = "hidden";

      $("recordSignInBtn")?.addEventListener("click", () => {
        openAuthForm("signin");
      });

      $("recordSignUpBtn")?.addEventListener("click", () => {
        openAuthForm("signup");
      });

      return;
    }

    authContent.innerHTML = `
      <div class="record-form">
        <h2>Submit a record</h2>
        <p class="form-description">
          Submit your completion for review.
        </p>

        <form id="recordSubmissionForm">

          <label for="recordElement">Element</label>
          <input
            id="recordElement"
            name="element"
            type="text"
            placeholder="Start typing to search..."
            required
          >

          <label for="youtubeLink">YouTube</label>
          <input
            id="youtubeLink"
            name="youtube"
            type="url"
            placeholder="https://youtu.be/"
          >

          <label for="tiktokLink">TikTok</label>
          <input
            id="tiktokLink"
            name="tiktok"
            type="url"
            placeholder="https://www.tiktok.com/"
          >

          <label for="recordNotes">Notes or comments
            <span class="optional-label">OPTIONAL</span>
          </label>
          <textarea
            id="recordNotes"
            name="notes"
            placeholder="Your dreams and hopes..."
            rows="5"
          ></textarea>

          <button type="submit" class="submit-record-button">
            Submit record
          </button>

          <p id="recordFormMessage" class="form-message"></p>
        </form>
      </div>
    `;

    show(authModal);
    document.body.style.overflow = "hidden";

    $("recordSubmissionForm")?.addEventListener("submit", event => {
      event.preventDefault();

      const element = $("recordElement").value.trim();
      const youtube = $("youtubeLink").value.trim();
      const tiktok = $("tiktokLink").value.trim();
      const notes = $("recordNotes").value.trim();

      const message = $("recordFormMessage");

      if (!element) {
        message.textContent = "Please enter an element.";
        return;
      }

      if (!youtube && !tiktok) {
        message.textContent = "Please add a YouTube or TikTok link.";
        return;
      }

      const validYouTube =
        !youtube || /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtube);

      const validTikTok =
        !tiktok || /^https:\/\/(www\.)?tiktok\.com\//i.test(tiktok);

      if (!validYouTube || !validTikTok) {
        message.textContent = "Please enter valid YouTube and TikTok links.";
        return;
      }

      const submission = {
        element,
        youtube,
        tiktok,
        notes,
        date: new Date().toISOString()
      };

      try {
        const saved = JSON.parse(
          localStorage.getItem("noomiSubmissions") || "[]"
        );

        saved.push(submission);

        localStorage.setItem(
          "noomiSubmissions",
          JSON.stringify(saved)
        );

        message.textContent =
          "Saved on this device. Online submission is not connected yet.";

        event.target.reset();
      } catch (error) {
        message.textContent =
          "Could not save this submission on this device.";
      }
    });
  }

  $("submitRecordBtn")?.addEventListener("click", openRecordForm);

  // =========================
  // SIGN IN / SIGN UP
  // =========================

  function updateAccountUI(user) {
    if ($("accountBtn")) {
      $("accountBtn").textContent = user
        ? (user.user_metadata?.username || "Account")
        : "Sign in";
    }

    if ($("signInBtn")) {
      $("signInBtn").style.display = user ? "none" : "";
    }

    if ($("signUpBtn")) {
      $("signUpBtn").style.display = user ? "none" : "";
    }
  }

  function openAuthForm(type = "signin") {
    closeMenu();

    const isSignup = type === "signup";

    show(authModal);
    document.body.style.overflow = "hidden";

    authContent.innerHTML = `
      <h2>${isSignup ? "Create account" : "Sign in"}</h2>

      <form id="authForm">
        <input
          id="authEmail"
          type="email"
          placeholder="Email"
          autocomplete="email"
          required
        >

        ${isSignup ? `
          <input
            id="authUsername"
            type="text"
            placeholder="Username"
            autocomplete="username"
            minlength="3"
            maxlength="20"
            required
          >
        ` : ""}

        <input
          id="authPassword"
          type="password"
          placeholder="${isSignup ? "Create Password" : "Password"}"
          autocomplete="${isSignup ? "new-password" : "current-password"}"
          minlength="6"
          required
        >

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

    $("switchAuthBtn")?.addEventListener("click", () => {
      openAuthForm(isSignup ? "signin" : "signup");
    });

    $("authForm")?.addEventListener("submit", async event => {
      event.preventDefault();

      const email = $("authEmail").value.trim();
      const password = $("authPassword").value;
      const username = isSignup
        ? $("authUsername").value.trim()
        : "";

      const submitBtn = $("authSubmitBtn");
      const message = $("authMessage");

      submitBtn.disabled = true;
      submitBtn.textContent = "Please wait...";
      message.textContent = "";

      try {
        if (isSignup) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                username: username
              },
              emailRedirectTo: window.location.origin
            }
          });

          if (error) throw error;

          if (data.session) {
            message.textContent = "Account created successfully!";
            updateAccountUI(data.user);
          } else {
            message.textContent =
              "Account created successfully!";
          }

        } else {
          const { data, error } =
            await supabase.auth.signInWithPassword({
              email,
              password
            });

          if (error) throw error;

          message.textContent = "Signed in successfully!";
          updateAccountUI(data.user);

          setTimeout(() => {
            closeModal();
          }, 800);
        }

      } catch (error) {
        message.textContent = error.message;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = isSignup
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

    show(authModal);
    document.body.style.overflow = "hidden";

    authContent.innerHTML = `
      <h2>My Account</h2>
      <p>Username: ${escapeHTML(user.user_metadata?.username || "User")}</p>
      <p>Email: ${escapeHTML(user.email || "")}</p>

      <button type="button" id="logoutBtn">
        Log Out
      </button>
    `;

    $("logoutBtn")?.addEventListener("click", async () => {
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
    closeMenu();
    openAuthForm("signin");
  });

  $("signUpBtn")?.addEventListener("click", () => {
    closeMenu();
    openAuthForm("signup");
  });

  // Restore saved login session
  supabase.auth.getSession().then(({ data }) => {
    updateAccountUI(data.session?.user || null);
  });

  // Listen for login/logout changes
  supabase.auth.onAuthStateChange((_event, session) => {
    updateAccountUI(session?.user || null);
  });

  // =========================
  // MODAL CLOSE
  // =========================

  function closeModal() {
    hide(authModal);
    document.body.style.overflow = "";
  }

  closeAuthBtn?.addEventListener("click", closeModal);

  authModal?.addEventListener("click", event => {
    if (event.target === authModal) closeModal();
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

  // =========================
  // INITIAL RENDER
  // =========================

  renderPlayers();
  renderElements();

  console.log("GLOBAL NOOMIPLAYER LIST loaded successfully.");
});
