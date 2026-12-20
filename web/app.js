import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://yepwfsafrxksijtqkbfl.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InllcHdmc2Fmcnhrc2lqdHFrYmZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTM5NTQsImV4cCI6MjExMjkyOTk1NH0.wJd97Ub8lGgFiUuSUV2Uaa4dgmzJLzioZiyrWZltwY8";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function loadWaitlistedPlans() {
  try {
    const raw = localStorage.getItem("ringmymed_waitlist_plans");
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (_) {
    return new Set();
  }
}

function saveWaitlistedPlans() {
  try {
    localStorage.setItem("ringmymed_waitlist_plans", JSON.stringify([...state.waitlistedPlans]));
  } catch (_) {}
}

const state = {
  user: null,
  planTier: "FREE",
  paymentsLive: false,
  badgeText: "Payments Live Soon • Join Waitlist for 60% Off",
  waitlistedPlans: loadWaitlistedPlans(),
  activeView: "landing", // "landing" | "dashboard"
  pendingCheckoutPlan: null, // "CARE_PLUS" | "CARE_PRO" | null
  people: [],
  medicines: [],
  callLogs: [],
  optedOutNumbers: new Set(),
  isSignUpMode: false,
  selectedCheckoutPlan: "CARE_PLUS",
  editingPersonLocalId: null,
  otpTargetPerson: null,
};

const $ = (id) => document.getElementById(id);

// Carousel
let slideIndex = 0;
const track = $("carousel-track");
const dotsWrap = $("carousel-dots");
const totalSlides = track.children.length;
for (let i = 0; i < totalSlides; i++) {
  const b = document.createElement("button");
  b.className = "dot" + (i === 0 ? " active" : "");
  b.onclick = () => goSlide(i);
  dotsWrap.appendChild(b);
}
function goSlide(idx) {
  slideIndex = (idx + totalSlides) % totalSlides;
  track.style.transform = `translateX(-${slideIndex * 100}%)`;
  [...dotsWrap.children].forEach((d, i) => d.classList.toggle("active", i === slideIndex));
}
setInterval(() => goSlide(slideIndex + 1), 4500);

// Navigation helpers
window.showLanding = () => {
  state.activeView = "landing";
  renderApp();
};
window.showDashboard = () => {
  if (!state.user) {
    openAuthModal(false);
    return;
  }
  state.activeView = "dashboard";
  renderApp();
};
window.openAppDownloadModal = () => $("app-modal").classList.remove("hidden");
window.closeModal = (id) => $(id).classList.add("hidden");
window.toggleCardBody = (bodyId, btnId) => {
  const el = $(bodyId);
  const btn = $(btnId);
  const isHidden = el.classList.toggle("hidden");
  if (btn) btn.textContent = isHidden ? "Show" : "Hide";
};

// Unified conversion funnels
window.startFreeFlow = () => {
  state.pendingCheckoutPlan = null;
  if (state.user) {
    showDashboard();
  } else {
    openAuthModal(true);
  }
};

window.startPaidFlow = (plan) => {
  state.selectedCheckoutPlan = plan;
  if (!state.paymentsLive) {
    openCheckoutModal(plan);
    return;
  }
  if (state.user) {
    openCheckoutModal(plan);
  } else {
    state.pendingCheckoutPlan = plan;
    openAuthModal(true);
  }
};

window.openAuthModal = (signUp = false) => {
  state.isSignUpMode = signUp;
  $("auth-title").textContent = signUp ? "Create RingMyMed Account" : "Sign In to RingMyMed";
  $("auth-name-wrap").classList.toggle("hidden", !signUp);
  $("auth-terms-wrap").classList.toggle("hidden", !signUp);
  $("auth-email-label").textContent = signUp ? "Email" : "Email or Username";
  $("btn-auth-submit").textContent = signUp ? "Create Account & Continue" : "Sign In";
  $("btn-auth-toggle").textContent = signUp ? "Already have an account? Sign In" : "Need an account? Sign Up";
  $("auth-msg").textContent = "";

  const banner = $("auth-intent-banner");
  if (state.pendingCheckoutPlan) {
    const label = state.pendingCheckoutPlan === "CARE_PRO" ? "Care Pro ($19.99/mo)" : "Care Plus ($9.99/mo)";
    banner.textContent = `Step 1 of 2: Sign in or create an account for ${label}`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
  $("auth-modal").classList.remove("hidden");
};
window.closeAuthModal = () => $("auth-modal").classList.add("hidden");

window.openCheckoutModal = (plan) => {
  state.selectedCheckoutPlan = plan;
  const isPro = plan === "CARE_PRO";
  $("checkout-plan-title").textContent = isPro ? "Care Pro • $19.99 / mo" : "Care Plus • $9.99 / mo";
  $("checkout-plan-desc").textContent = isPro
    ? "Up to 10 care profiles, 150 real Phone Calls/month, and 4 auto-retries (Reg. $49.99/mo)."
    : "Up to 4 care profiles, 60 real Phone Calls/month, and 2 auto-retries (Reg. $24.99/mo).";
  $("checkout-account-email").textContent = state.user?.email || "Guest (no sign-in needed for waitlist)";

  const live = Boolean(state.paymentsLive);
  $("checkout-waitlist-wrap").classList.toggle("hidden", live);
  $("checkout-live-wrap").classList.toggle("hidden", !live);

  if (live) {
    $("checkout-badge-title").textContent = "256-Bit SSL Secure Payment";
    $("checkout-stripe-status").innerHTML =
      "You will be redirected to Dodo Payments' encrypted checkout. Your plan activates on this account immediately after payment.";
    $("btn-checkout-pay").disabled = false;
    $("btn-checkout-pay").textContent = `Pay ${isPro ? "$19.99/mo" : "$9.99/mo"} Securely`;
  } else {
    const alreadyJoined = state.waitlistedPlans.has(plan);
    $("checkout-badge-title").textContent = alreadyJoined
      ? "✓ Already on VIP Waitlist"
      : "Payments Live Soon • Early-Bird Waitlist";
    $("checkout-stripe-status").innerHTML = alreadyJoined
      ? `You're already on the VIP Waitlist for <strong>${isPro ? "Care Pro" : "Care Plus"}</strong>. We'll email you the moment live payments open.`
      : "Live payments are being finalized. Join the waitlist below to lock in <strong>60% off launch pricing</strong>—meanwhile, start free on the Dashboard with 5 Phone Call trials.";
    $("waitlist-email").value = state.user?.email || "";
    $("waitlist-msg").textContent = "";
    $("btn-join-waitlist").disabled = alreadyJoined;
    $("btn-join-waitlist").textContent = alreadyJoined
      ? `✓ Joined Waitlist (${isPro ? "Care Pro" : "Care Plus"})`
      : "Join Waitlist & Lock 60% Off";
  }
  $("checkout-modal").classList.remove("hidden");
};
window.closeCheckoutModal = () => $("checkout-modal").classList.add("hidden");

$("santa-banner").onclick = () => startPaidFlow("CARE_PLUS");
$("nav-brand").onclick = (e) => {
  e.preventDefault();
  showLanding();
};
$("btn-nav-signin").onclick = () => {
  state.pendingCheckoutPlan = null;
  openAuthModal(false);
};
$("btn-nav-signup").onclick = () => startFreeFlow();
$("btn-hero-start").onclick = () => startFreeFlow();
$("btn-auth-toggle").onclick = () => openAuthModal(!state.isSignUpMode);
$("btn-tab-home").onclick = () => showLanding();
$("btn-tab-dash").onclick = () => showDashboard();
$("btn-nav-upgrade").onclick = () => {
  showLanding();
  document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
};
$("btn-dash-upgrade").onclick = () => {
  showLanding();
  document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
};
$("btn-goto-dash-from-landing").onclick = () => showDashboard();

function validateWaitlistEmail(raw) {
  const email = (raw || "").trim().toLowerCase();
  if (!email) return "Please enter your email address.";
  const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
  if (!emailRegex.test(email) || email.includes("..")) {
    return "Please enter a valid email address (e.g. name@example.com).";
  }
  const [local, domain] = email.split("@");
  if ((domain === "gmail.com" || domain === "googlemail.com") && local.split("+")[0].length < 6) {
    return `Gmail addresses must have at least 6 characters before @${domain}.`;
  }
  return null;
}

$("btn-join-waitlist").onclick = async () => {
  const email = ($("waitlist-email").value || "").trim().toLowerCase();
  const validationError = validateWaitlistEmail(email);
  if (validationError) {
    $("waitlist-msg").style.color = "var(--rose)";
    $("waitlist-msg").textContent = validationError;
    return;
  }
  const btn = $("btn-join-waitlist");
  const plan = state.selectedCheckoutPlan || "CARE_PLUS";
  let joined = false;
  btn.disabled = true;
  btn.textContent = "Joining...";
  try {
    const { error } = await supabase.from("waitlist_leads").insert({
      email,
      plan_interest: plan,
      source: "web",
      user_id: state.user?.id || null,
    });
    if (error && error.code !== "23505") {
      $("waitlist-msg").style.color = "var(--rose)";
      $("waitlist-msg").textContent = error.message;
    } else {
      joined = true;
      state.waitlistedPlans.add(plan);
      saveWaitlistedPlans();
      applyPaymentModeUi();
      $("waitlist-msg").style.color = "var(--teal)";
      $("waitlist-msg").textContent =
        "You're on the VIP Waitlist! We'll email you the moment live payments open.";
    }
  } finally {
    btn.disabled = joined;
    btn.textContent = joined
      ? `✓ Joined Waitlist (${plan === "CARE_PRO" ? "Care Pro" : "Care Plus"})`
      : "Join Waitlist & Lock 60% Off";
  }
};

$("btn-checkout-pay").onclick = async () => {
  const plan = state.selectedCheckoutPlan;

  const btn = $("btn-checkout-pay");
  const prevLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Connecting to Checkout...";
  try {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) {
      closeCheckoutModal();
      state.pendingCheckoutPlan = plan;
      openAuthModal(false);
      return;
    }
    const basePage = `${window.location.origin}${window.location.pathname}`;
    const res = await fetch(`${SUPABASE_URL}/functions/v1/dodo-checkout`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        plan,
        returnUrl: `${basePage}?checkout=success&plan=${plan}`,
      }),
    });
    const json = await res.json();
    if (res.ok && json.url) {
      window.location.href = json.url;
      return;
    }
    $("checkout-stripe-status").innerHTML = `<span style="color:var(--rose);">${json.error || "Unable to start Checkout."}</span>`;
  } catch (err) {
    $("checkout-stripe-status").innerHTML = `<span style="color:var(--rose);">${err?.message || "Network error starting Checkout."}</span>`;
  } finally {
    btn.disabled = false;
    btn.textContent = prevLabel;
  }
};

$("btn-checkout-refresh").onclick = async () => {
  await loadDashboardData();
  renderApp();
  if (state.planTier !== "FREE") {
    closeCheckoutModal();
    showDashboard();
  } else {
    alert("Plan is still Free. Once Stripe payment completes, tap Refresh again.");
  }
};

function sanitizeE164(raw) {
  const stripped = (raw || "").replace(/[\s\-().]/g, "").trim();
  if (!stripped) return "";
  let withPlus = stripped;
  if (!stripped.startsWith("+")) {
    if (stripped.startsWith("00")) withPlus = "+" + stripped.slice(2);
    else if (/^0\d{10}$/.test(stripped)) withPlus = "+91" + stripped.slice(1);
    else if (/^\d{10}$/.test(stripped)) withPlus = "+91" + stripped;
    else withPlus = "+" + stripped;
  }
  const digits = withPlus.slice(1).replace(/\D/g, "");
  return digits ? "+" + digits : "";
}

$("btn-forgot-pwd").onclick = async () => {
  const email = $("auth-email").value.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    $("auth-msg").textContent = "Enter your registered email address first.";
    return;
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  $("auth-msg").textContent = error
    ? error.message
    : "Password reset link sent to your email.";
};

$("btn-auth-submit").onclick = async () => {
  $("auth-msg").textContent = "";
  let email = $("auth-email").value.trim().toLowerCase();
  const password = $("auth-password").value;
  if (!email || password.length < 6) {
    $("auth-msg").textContent = "Enter email and password (min 6 characters).";
    return;
  }
  if (!state.isSignUpMode && !email.includes("@")) {
    email = `${email}@medream.app`;
  }
  if (state.isSignUpMode) {
    if (!$("auth-terms").checked) {
      $("auth-msg").textContent = "Please agree to the Terms & Privacy Policy.";
      return;
    }
    const name = $("auth-name").value.trim();
    if (!name) {
      $("auth-msg").textContent = "Please enter your name.";
      return;
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: name } },
    });
    if (error) {
      $("auth-msg").textContent = error.message;
      return;
    }
    if (data.user) await onSignedIn(data.user);
  } else {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      $("auth-msg").textContent = error.message;
      return;
    }
    if (data.user) await onSignedIn(data.user);
  }
  closeAuthModal();

  if (state.pendingCheckoutPlan) {
    const plan = state.pendingCheckoutPlan;
    state.pendingCheckoutPlan = null;
    openCheckoutModal(plan);
  }
};

$("btn-signout").onclick = async () => {
  await supabase.auth.signOut();
  state.user = null;
  state.planTier = "FREE";
  state.activeView = "landing";
  state.pendingCheckoutPlan = null;
  state.people = [];
  state.medicines = [];
  state.callLogs = [];
  state.optedOutNumbers = new Set();
  renderApp();
};

async function onSignedIn(user) {
  state.user = user;
  state.activeView = state.pendingCheckoutPlan ? "landing" : "dashboard";
  await loadDashboardData();
  renderApp();
}

async function loadDashboardData() {
  if (!state.user) return;
  const uid = state.user.id;
  const [profRes, pplRes, medRes, logRes, optRes] = await Promise.all([
    supabase.from("caregiver_profiles").select("plan_tier").eq("user_id", uid).is("deleted_at", null).maybeSingle(),
    supabase.from("person_profiles").select("*").eq("user_id", uid).is("deleted_at", null).order("local_id"),
    supabase.from("medicines").select("*").eq("user_id", uid).is("deleted_at", null).order("local_id"),
    supabase.from("cloud_call_logs").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(15),
    supabase.from("cloud_call_opt_outs").select("phone_number").eq("user_id", uid),
  ]);
  state.planTier = profRes.data?.plan_tier || "FREE";
  state.people = pplRes.data || [];
  state.medicines = medRes.data || [];
  state.callLogs = logRes.data || [];
  state.optedOutNumbers = new Set((optRes.data || []).map((r) => r.phone_number));
}

function planLabel(tier) {
  if (tier === "CARE_PRO") return "Care Pro";
  if (tier === "CARE_PLUS") return "Care Plus";
  return "Free";
}

function renderApp() {
  const authed = !!state.user;
  const showDash = authed && state.activeView === "dashboard";
  $("landing-view").classList.toggle("hidden", showDash);
  $("dashboard-view").classList.toggle("hidden", !showDash);
  $("nav-guest").classList.toggle("hidden", authed);
  $("nav-authed").classList.toggle("hidden", !authed);

  if (!authed) return;

  $("user-plan-badge").textContent = planLabel(state.planTier);
  $("user-email-label").textContent = state.user.email || "";
  $("btn-nav-upgrade").classList.toggle("hidden", state.planTier === "CARE_PRO");
  $("btn-dash-upgrade").classList.toggle("hidden", state.planTier === "CARE_PRO");

  const peopleEl = $("people-list");
  peopleEl.innerHTML = state.people.length
    ? state.people
        .map((p) => {
          const clean = sanitizeE164(p.phone);
          const optedOut = clean && state.optedOutNumbers.has(clean);
          return `
        <div class="list-item">
          <div class="row-between">
            <div>
              <strong>${p.name}</strong> (${p.relation})<br/>
              <span style="font-size:13px;color:var(--muted);">${p.phone || "No phone"} • ${p.voice_language || "EN"}</span>
              ${optedOut ? `<div style="margin-top:6px;"><span class="pill pill-rose">Unsubscribed • Calls Blocked</span> <button class="btn btn-sm btn-outline" onclick="openOtpModal('${p.phone}','${p.voice_language || "EN"}','${p.name}')">Re-enable via Voice OTP</button></div>` : ""}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${p.phone && !optedOut ? `<button class="btn btn-primary btn-sm" onclick="triggerCall(${p.local_id})">Call Now</button>` : ""}
              <button class="btn btn-outline btn-sm" onclick="editPerson(${p.local_id})">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="deletePerson(${p.local_id})">Remove</button>
            </div>
          </div>
        </div>`;
        })
        .join("")
    : `<p style="color:var(--muted);font-size:14px;">No care profiles yet. Click "+ Add Person" to start.</p>`;

  const logsEl = $("call-logs-list");
  logsEl.innerHTML = state.callLogs.length
    ? state.callLogs
        .slice(0, 8)
        .map((l) => {
          const badgeMap = {
            CONFIRMED_TAKEN: ["Pressed 1 • Dose Taken", "pill-emerald"],
            CALLBACK_REQUESTED: ["Pressed 2 • Callback", "pill-teal"],
            OPTED_OUT: ["Pressed 9 • Unsubscribed", "pill-rose"],
            BLOCKED_OPT_OUT: ["Blocked (Opted Out)", "pill-rose"],
          };
          const [txt, cls] = badgeMap[l.status] || [l.status, "pill-teal"];
          return `
          <div class="list-item">
            <div class="row-between">
              <strong style="font-size:14px;">${l.to_number} • ${l.language}</strong>
              <span class="pill ${cls}">${txt}</span>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-top:4px;">${(l.created_at || "").slice(0, 16).replace("T", " ")}</div>
          </div>`;
        })
        .join("")
    : `<p style="color:var(--muted);font-size:14px;">No cloud calls recorded yet.</p>`;

  const medsEl = $("medicines-list");
  const pMap = Object.fromEntries(state.people.map((p) => [p.local_id, p.name]));
  medsEl.innerHTML = state.medicines.length
    ? state.medicines
        .map(
          (m) => `
      <div class="list-item row-between">
        <div>
          <strong>${m.name}</strong> (${m.dosage}) • ${pMap[m.person_id] || "Profile"}<br/>
          <span style="font-size:13px;color:var(--muted);">${String(m.hour).padStart(2, "0")}:${String(m.minute).padStart(2, "0")} • ${m.alert_mode === "CALL_VOICE" ? "Phone Call" : m.alert_mode}</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="pill ${m.is_active ? "pill-emerald" : "pill-rose"}">${m.is_active ? "Active" : "Inactive"}</span>
          <button class="btn btn-danger btn-sm" onclick="deleteMedicine(${m.local_id})">Delete</button>
        </div>
      </div>`,
        )
        .join("")
    : `<p style="color:var(--muted);font-size:14px;">No medicines scheduled yet.</p>`;
}

$("btn-refresh-all").onclick = async () => {
  await loadDashboardData();
  renderApp();
};

$("btn-add-person").onclick = () => {
  state.editingPersonLocalId = null;
  $("person-modal-title").textContent = "Add Care Profile";
  $("p-name").value = "";
  $("p-relation").value = "Mother";
  $("p-phone").value = "";
  $("p-lang").value = "EN";
  $("p-greeting").value = "";
  $("person-msg").textContent = "";
  $("person-modal").classList.remove("hidden");
};

window.editPerson = (localId) => {
  const p = state.people.find((x) => x.local_id === localId);
  if (!p) return;
  state.editingPersonLocalId = localId;
  $("person-modal-title").textContent = `Edit ${p.name}`;
  $("p-name").value = p.name || "";
  $("p-relation").value = p.relation || "Mother";
  $("p-phone").value = p.phone || "";
  $("p-lang").value = p.voice_language || "EN";
  $("p-greeting").value = p.custom_call_message || "";
  $("person-msg").textContent = "";
  $("person-modal").classList.remove("hidden");
};

window.deletePerson = async (localId) => {
  const person = state.people.find((p) => p.local_id === localId);
  const label = person?.name || "this care profile";
  if (
    !confirm(
      `Delete ${label}?\n\nAll medicines, reminder schedules, and history for this profile will also be deleted. This action cannot be undone.`,
    )
  ) {
    return;
  }
  const nowIso = new Date().toISOString();
  await supabase
    .from("medicines")
    .update({ deleted_at: nowIso, is_active: false })
    .eq("user_id", state.user.id)
    .eq("person_id", localId)
    .is("deleted_at", null);
  await supabase
    .from("person_profiles")
    .update({ deleted_at: nowIso })
    .eq("user_id", state.user.id)
    .eq("local_id", localId)
    .is("deleted_at", null);
  await loadDashboardData();
  renderApp();
};

$("btn-save-person").onclick = async () => {
  const name = $("p-name").value.trim();
  const phone = sanitizeE164($("p-phone").value);
  if (!name) {
    $("person-msg").textContent = "Name is required.";
    return;
  }
  if (
    phone &&
    state.people.some((p) => p.local_id !== state.editingPersonLocalId && sanitizeE164(p.phone) === phone)
  ) {
    $("person-msg").textContent = "This phone number is already used by another profile.";
    return;
  }
  const localId =
    state.editingPersonLocalId ?? state.people.reduce((m, p) => Math.max(m, p.local_id || 0), 0) + 1;

  const { error } = await supabase.from("person_profiles").upsert(
    {
      user_id: state.user.id,
      local_id: localId,
      name,
      relation: $("p-relation").value,
      phone,
      voice_language: $("p-lang").value,
      custom_call_message: $("p-greeting").value.trim(),
      deleted_at: null,
    },
    { onConflict: "user_id,local_id" },
  );
  if (error) {
    $("person-msg").textContent = error.message;
    return;
  }
  closeModal("person-modal");
  await loadDashboardData();
  renderApp();
};

$("btn-add-medicine").onclick = () => {
  if (!state.people.length) {
    alert("Add a person profile first.");
    return;
  }
  $("m-person").innerHTML = state.people.map((p) => `<option value="${p.local_id}">${p.name}</option>`).join("");
  $("med-msg").textContent = "";
  $("med-modal").classList.remove("hidden");
};

$("btn-save-med").onclick = async () => {
  const name = $("m-name").value.trim();
  if (!name) {
    $("med-msg").textContent = "Medicine name is required.";
    return;
  }
  const [h, min] = $("m-time").value.split(":").map(Number);
  const nextId = state.medicines.reduce((m, x) => Math.max(m, x.local_id || 0), 0) + 1;
  const { error } = await supabase.from("medicines").upsert(
    {
      user_id: state.user.id,
      local_id: nextId,
      person_id: Number($("m-person").value),
      name,
      dosage: $("m-dosage").value.trim() || "1 Dose",
      vertical: "CUSTOM",
      instruction: "ANY_TIME",
      hour: Number.isFinite(h) ? h : 8,
      minute: Number.isFinite(min) ? min : 0,
      alert_mode: $("m-mode").value,
      is_active: true,
      stock_count: 30,
      deleted_at: null,
    },
    { onConflict: "user_id,local_id" },
  );
  if (error) {
    $("med-msg").textContent = error.message;
    return;
  }
  closeModal("med-modal");
  await loadDashboardData();
  renderApp();
};

window.deleteMedicine = async (localId) => {
  await supabase
    .from("medicines")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("user_id", state.user.id)
    .eq("local_id", localId)
    .is("deleted_at", null);
  await loadDashboardData();
  renderApp();
};

window.triggerCall = async (localId) => {
  const person = state.people.find((p) => p.local_id === localId);
  if (!person) return;
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/telnyx-medicine-call`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      toNumber: person.phone,
      personId: person.local_id,
      personName: person.name,
      medicineName: "scheduled medicine",
      language: person.voice_language || "EN",
      customMessage: person.custom_call_message || "",
      maxRetries: state.planTier === "CARE_PRO" ? 4 : 2,
    }),
  });
  const json = await res.json();
  alert(res.ok ? `Phone Call initiated to ${person.name} (${person.phone})!` : json.error || "Call failed");
  await loadDashboardData();
  renderApp();
};

window.openOtpModal = (phone, lang, name) => {
  state.otpTargetPerson = { phone, lang, name };
  $("otp-desc").textContent = `Send a 6-digit Voice OTP call to ${name} (${phone}) in ${lang}. Max 2 requests per 24 hours.`;
  $("otp-input-wrap").classList.add("hidden");
  $("btn-verify-otp").classList.add("hidden");
  $("otp-msg").textContent = "";
  $("otp-modal").classList.remove("hidden");
};

$("btn-send-otp").onclick = async () => {
  const { data: sess } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/telnyx-reenable-otp`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sess.session?.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      action: "send",
      phoneNumber: state.otpTargetPerson.phone,
      language: state.otpTargetPerson.lang,
    }),
  });
  const json = await res.json();
  $("otp-msg").textContent = json.message || json.error || "";
  if (res.ok) {
    $("otp-input-wrap").classList.remove("hidden");
    $("btn-verify-otp").classList.remove("hidden");
  }
};

$("btn-verify-otp").onclick = async () => {
  const { data: sess } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/telnyx-reenable-otp`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sess.session?.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      action: "verify",
      phoneNumber: state.otpTargetPerson.phone,
      otp: $("otp-code").value,
    }),
  });
  const json = await res.json();
  $("otp-msg").textContent = json.message || json.error || "";
  if (res.ok) {
    closeModal("otp-modal");
    await loadDashboardData();
    renderApp();
  }
};

async function loadAppFlags() {
  try {
    const { data } = await supabase
      .from("app_flags")
      .select("payments_live, badge_text")
      .eq("id", 1)
      .maybeSingle();
    if (data) {
      state.paymentsLive = Boolean(data.payments_live);
      if (data.badge_text) state.badgeText = data.badge_text;
    }
  } catch (_) {}
  applyPaymentModeUi();
}

function applyPaymentModeUi() {
  const live = Boolean(state.paymentsLive);
  if (live) {
    $("santa-banner-text").textContent =
      "Launch Offer: Care Plus $9.99/mo (Reg. $24.99) • Care Pro $19.99/mo (Reg. $49.99)";
    $("santa-banner-cta").textContent = "Claim";
    $("hero-status-pill").textContent = "WORKS ON ANY MOBILE OR KEYPAD PHONE";
    $("btn-plan-plus").textContent = "Get Care Plus • $9.99";
    $("btn-plan-pro").textContent = "Go Care Pro • $19.99";
  } else {
    const plusJoined = state.waitlistedPlans.has("CARE_PLUS");
    const proJoined = state.waitlistedPlans.has("CARE_PRO");
    const anyJoined = plusJoined || proJoined;
    $("santa-banner-text").textContent = anyJoined
      ? "✓ You're on the VIP Waitlist • 60% Off Launch Pricing Locked"
      : state.badgeText;
    $("santa-banner-cta").textContent = anyJoined ? "Status" : "Join Waitlist";
    $("hero-status-pill").textContent = anyJoined
      ? "✓ VIP WAITLIST JOINED • PAYMENTS LIVE SOON"
      : "PAYMENTS LIVE SOON • JOIN WAITLIST FOR LAUNCH OFFERS";
    $("btn-plan-plus").disabled = plusJoined;
    $("btn-plan-plus").textContent = plusJoined
      ? "✓ Joined Waitlist • Care Plus"
      : "Join Waitlist • Lock $9.99/mo";
    $("btn-plan-pro").disabled = proJoined;
    $("btn-plan-pro").textContent = proJoined
      ? "✓ Joined Waitlist • Care Pro"
      : "Join Waitlist • Lock $19.99/mo";
  }
}

loadAppFlags();

supabase.auth.getSession().then(async ({ data }) => {
  const params = new URLSearchParams(window.location.search);
  const checkoutStatus = params.get("checkout");
  if (checkoutStatus) {
    window.history.replaceState({}, "", window.location.pathname);
  }
  if (data.session?.user) {
    await onSignedIn(data.session.user);
    if (checkoutStatus === "success") {
      state.activeView = "dashboard";
      await loadDashboardData();
      renderApp();
      alert(`Payment received! Your current plan is ${planLabel(state.planTier)}.`);
    }
  }
});
