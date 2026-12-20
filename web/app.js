import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://yepwfsafrxksijtqkbfl.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InllcHdmc2Fmcnhrc2lqdHFrYmZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTM5NTQsImV4cCI6MjExMjkyOTk1NH0.wJd97Ub8lGgFiUuSUV2Uaa4dgmzJLzioZiyrWZltwY8";

// Optional Stripe Payment Links (add your live Stripe Payment Link URLs when ready)
const STRIPE_PAYMENT_LINKS = {
  CARE_PLUS: "",
  CARE_PRO: "",
};

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const state = {
  user: null,
  planTier: "FREE",
  people: [],
  medicines: [],
  callLogs: [],
  optedOutNumbers: new Set(),
  isSignUpMode: false,
  selectedCheckoutPlan: "CARE_PLUS",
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

// Modals
window.openAuthModal = (signUp = false) => {
  state.isSignUpMode = signUp;
  $("auth-title").textContent = signUp ? "Create MeDream Account" : "Sign In to MeDream";
  $("auth-name-wrap").classList.toggle("hidden", !signUp);
  $("auth-terms-wrap").classList.toggle("hidden", !signUp);
  $("auth-email-label").textContent = signUp ? "Email" : "Email or Username";
  $("btn-auth-submit").textContent = signUp ? "Create Account" : "Sign In";
  $("btn-auth-toggle").textContent = signUp ? "Already have an account? Sign In" : "Need an account? Sign Up";
  $("auth-msg").textContent = "";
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
  $("checkout-modal").classList.remove("hidden");
};
window.closeCheckoutModal = () => $("checkout-modal").classList.add("hidden");
window.closeModal = (id) => $(id).classList.add("hidden");

$("santa-banner").onclick = () => openCheckoutModal("CARE_PLUS");
$("btn-nav-signin").onclick = () => openAuthModal(false);
$("btn-nav-signup").onclick = () => openAuthModal(true);
$("btn-hero-start").onclick = () => openAuthModal(true);
$("btn-auth-toggle").onclick = () => openAuthModal(!state.isSignUpMode);

$("btn-checkout-proceed").onclick = () => {
  const link = STRIPE_PAYMENT_LINKS[state.selectedCheckoutPlan];
  if (link) {
    window.open(link, "_blank");
  } else {
    closeCheckoutModal();
    openAuthModal(true);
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

// Auth submit
$("btn-auth-submit").onclick = async () => {
  $("auth-msg").textContent = "";
  let email = $("auth-email").value.trim().toLowerCase();
  const password = $("auth-password").value;
  if (!state.isSignUpMode && email && !email.includes("@")) {
    email = `${email}@medream.app`;
  }
  if (state.isSignUpMode) {
    if (!$("auth-terms").checked) {
      $("auth-msg").textContent = "Please agree to the Terms & Privacy Policy.";
      return;
    }
    const name = $("auth-name").value.trim();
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
};

$("btn-signout").onclick = async () => {
  await supabase.auth.signOut();
  state.user = null;
  state.people = [];
  state.medicines = [];
  state.callLogs = [];
  state.optedOutNumbers = new Set();
  renderApp();
};

async function onSignedIn(user) {
  state.user = user;
  await loadDashboardData();
  renderApp();
}

async function loadDashboardData() {
  if (!state.user) return;
  const uid = state.user.id;
  const [profRes, pplRes, medRes, logRes, optRes] = await Promise.all([
    supabase.from("caregiver_profiles").select("plan_tier").eq("user_id", uid).maybeSingle(),
    supabase.from("person_profiles").select("*").eq("user_id", uid).order("local_id"),
    supabase.from("medicines").select("*").eq("user_id", uid).order("local_id"),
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
  $("landing-view").classList.toggle("hidden", authed);
  $("dashboard-view").classList.toggle("hidden", !authed);
  $("nav-guest").classList.toggle("hidden", authed);
  $("nav-authed").classList.toggle("hidden", !authed);
  if (!authed) return;

  $("user-plan-badge").textContent = planLabel(state.planTier);
  $("user-email-label").textContent = state.user.email || "";

  // People list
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
            <div>
              ${p.phone && !optedOut ? `<button class="btn btn-primary btn-sm" onclick="triggerCall(${p.local_id})">Call Now</button>` : ""}
            </div>
          </div>
        </div>`;
        })
        .join("")
    : `<p style="color:var(--muted);font-size:14px;">No care profiles yet. Click "+ Add Person" to start.</p>`;

  // Call logs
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

  // Medicines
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
        <span class="pill ${m.is_active ? "pill-emerald" : "pill-rose"}">${m.is_active ? "Active" : "Inactive"}</span>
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
  $("person-msg").textContent = "";
  $("person-modal").classList.remove("hidden");
};

$("btn-save-person").onclick = async () => {
  const name = $("p-name").value.trim();
  const phone = sanitizeE164($("p-phone").value);
  if (!name) {
    $("person-msg").textContent = "Name is required.";
    return;
  }
  if (phone && state.people.some((p) => sanitizeE164(p.phone) === phone)) {
    $("person-msg").textContent = "This phone number is already used by another profile.";
    return;
  }
  const nextId = state.people.reduce((m, p) => Math.max(m, p.local_id || 0), 0) + 1;
  const { error } = await supabase.from("person_profiles").insert({
    user_id: state.user.id,
    local_id: nextId,
    name,
    relation: $("p-relation").value,
    phone,
    voice_language: $("p-lang").value,
    custom_call_message: $("p-greeting").value.trim(),
  });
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
  $("m-person").innerHTML = state.people
    .map((p) => `<option value="${p.local_id}">${p.name}</option>`)
    .join("");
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
  const { error } = await supabase.from("medicines").insert({
    user_id: state.user.id,
    local_id: nextId,
    person_id: Number($("m-person").value),
    name,
    dosage: $("m-dosage").value.trim() || "1 Dose",
    vertical: "CUSTOM",
    instruction: "ANY_TIME",
    hour: h || 8,
    minute: min || 0,
    alert_mode: $("m-mode").value,
    is_active: true,
    stock_count: 30,
  });
  if (error) {
    $("med-msg").textContent = error.message;
    return;
  }
  closeModal("med-modal");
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

// Auto restore session
supabase.auth.getSession().then(({ data }) => {
  if (data.session?.user) onSignedIn(data.session.user);
});
