import { useState, useEffect } from "react";
import {
  ShieldCheck,
  ArrowRight,
  Stethoscope,
  UserRound,
  KeyRound,
  Search,
  Plus,
  History,
  CheckCircle2,
  XCircle,
  LogOut,
  Users,
  ClipboardList,
  Ban,
  RefreshCcw,
  Fingerprint,
  Link2,
} from "lucide-react";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:3001/api").replace(/\/$/, "");

async function apiFetch(pathname, { method = "GET", token, body } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${pathname}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(
      "API injoignable. En local : lance `cd api && npm run dev`. En ligne : configure VITE_API_URL vers l'API déployée."
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Erreur serveur.");
  return data;
}

const GROUPES_SANGUINS = ["A", "B", "AB", "O"];
const RHESUS_OPTIONS = ["+", "-"];
const EMPTY_FIELDS = { groupeSanguin: "", rhesus: "", observations: "", allergies: "", antecedents: "", prescription: "" };

// ---------------------------------------------------------------------------
// Primitives d'interface partagées
// ---------------------------------------------------------------------------
function Field({ label, children }) {
  return (
    <label className="block mb-4">
      <span className="mp-muted block text-sm font-medium mb-1">{label}</span>
      {children}
    </label>
  );
}

function TextInput(props) {
  return <input {...props} className={`mp-input w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 font-sans text-sm shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 ${props.className || ""}`} />;
}

function Select({ value, onChange, options, placeholder, className = "" }) {
  return (
    <select value={value} onChange={onChange} className={`mp-input w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 font-sans text-sm shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 ${className}`}>
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function TextArea(props) {
  return <textarea {...props} rows={props.rows || 3} className={`mp-input w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 font-sans text-sm shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 ${props.className || ""}`} />;
}

function PrimaryButton({ children, className = "", ...props }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 transition-all hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

function GhostButton({ children, className = "", ...props }) {
  return (
    <button {...props} className={`inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-all hover:border-emerald-300 hover:text-emerald-700 ${className}`}>
      {children}
    </button>
  );
}

function SmallButton({ children, ...props }) {
  return (
    <button {...props} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:border-emerald-300 hover:text-emerald-700">
      {children}
    </button>
  );
}

function Badge({ children, tone = "neutral" }) {
  const cls = {
    neutral: "mp-badge-neutral",
    medecin: "mp-badge-medecin",
    citoyen: "mp-badge-citoyen",
    autorite: "mp-badge-autorite",
  }[tone];
  return <span className={`${cls} inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium tracking-wide`}>{children}</span>;
}

function Stamp({ children }) {
  return <code className="mp-stamp mp-stamp-in inline-block rounded px-2 py-1 font-mono text-xs">{children}</code>;
}

function DashboardHeader({ icon, title, subtitle, onLogout, logoutLabel }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
            {icon}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            {subtitle && <p className="text-xs font-mono text-slate-500">{subtitle}</p>}
          </div>
        </div>
        <GhostButton onClick={onLogout}>
          <LogOut size={16} /> {logoutLabel || "Déconnexion"}
        </GhostButton>
      </div>
    </header>
  );
}

// Motif décoratif façon "trame de sécurité" (billets, documents officiels) —
// purement ornemental, faible opacité, jamais au-dessus du contenu.
function SecurityPattern({ className = "" }) {
  return (
    <svg className={`absolute pointer-events-none ${className}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="mpWeave" width="64" height="64" patternUnits="userSpaceOnUse">
          <path d="M0 32 Q16 8 32 32 T64 32" fill="none" stroke="#1B2922" strokeWidth="1" />
          <path d="M0 8 Q16 -16 32 8 T64 8" fill="none" stroke="#1B2922" strokeWidth="1" />
          <path d="M0 56 Q16 32 32 56 T64 56" fill="none" stroke="#1B2922" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#mpWeave)" />
    </svg>
  );
}

function VerifyLine({ ok, label, delay = 0 }) {
  return (
    <p className={`mp-fade-in flex items-center gap-1 ${ok ? "mp-success-text" : "mp-danger-text"}`} style={{ animationDelay: `${delay}s` }}>
      {ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {label}
    </p>
  );
}

function RecordCard({ record, token, verifiable }) {
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  async function handleVerify() {
    setVerifying(true);
    setVerifyResult(null);
    try {
      const result = await apiFetch(`/records/${record.hash}/verify`, { token });
      setVerifyResult(result);
    } catch (e) {
      setVerifyResult({ valid: false, error: e.message });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <li className="rounded-[24px] border border-slate-200 bg-white/90 p-5 shadow-sm transition-all hover:border-emerald-200 hover:shadow-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono text-slate-500">
          Entrée Nº{String(record.entryNumber).padStart(4, "0")} · {new Date(record.timestamp).toLocaleString("fr-FR")}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={record.anchored ? "citoyen" : "neutral"}>{record.anchored ? "Ancré sur Bitcoin" : "En attente d'ancrage"}</Badge>
          <Badge tone="medecin">{record.doctorNom}</Badge>
        </div>
      </div>
      <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
        <p><span className="text-slate-500">Groupe : </span>{record.groupeSanguin}{record.rhesus}</p>
        <p><span className="text-slate-500">Observations : </span>{record.observations}</p>
        {record.allergies && <p><span className="text-slate-500">Allergies : </span>{record.allergies}</p>}
        {record.antecedents && <p><span className="text-slate-500">Antécédents : </span>{record.antecedents}</p>}
        {record.prescription && <p className="sm:col-span-2"><span className="text-slate-500">Prescription : </span>{record.prescription}</p>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Stamp>{record.hash.slice(0, 10)}…{record.hash.slice(-6)}</Stamp>
        {verifiable && (
          <SmallButton onClick={handleVerify} disabled={verifying}>
            <RefreshCcw size={12} className={verifying ? "mp-spin" : ""} /> {verifying ? "Vérification…" : "Vérifier l'intégrité"}
          </SmallButton>
        )}
      </div>
      {verifyResult && (
        <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-xs">
          <VerifyLine ok={verifyResult.hashOk} label="Empreinte locale non altérée" delay={0} />
          {verifyResult.anchored ? (
            <>
              <VerifyLine ok={verifyResult.merkleOk} label="Incluse dans l'arbre de Merkle du lot" delay={0.12} />
              <VerifyLine ok={verifyResult.bitcoinOk} label="Racine retrouvée dans la vraie transaction Bitcoin" delay={0.24} />
              {verifyResult.checkError ? (
                <p className="text-rose-600">Explorateur testnet4 inaccessible : {verifyResult.checkError}</p>
              ) : (
                <p className="text-slate-500">
                  {verifyResult.confirmed ? `Confirmée, bloc ${verifyResult.blockHeight}` : "En attente de confirmation (~10 min/bloc)"} ·{" "}
                  <a className="underline" href={verifyResult.explorerUrl} target="_blank" rel="noreferrer">
                    voir sur l'explorateur
                  </a>
                </p>
              )}
            </>
          ) : (
            <p className="text-slate-500">Ce dossier n'a pas encore été inclus dans un lot ancré sur Bitcoin.</p>
          )}
          {verifyResult.error && <p className="text-rose-600">{verifyResult.error}</p>}
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Vitrine
// ---------------------------------------------------------------------------
function FeatureCard({ icon, title, text }) {
  return (
    <div className="group rounded-[24px] border border-slate-200 bg-white/80 p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-lg">
      <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition-transform duration-300 group-hover:scale-105">
        {icon}
      </div>
      <h3 className="mb-2 font-semibold text-slate-900">{title}</h3>
      <p className="text-sm leading-7 text-slate-600">{text}</p>
    </div>
  );
}

function SpecimenStamp() {
  return (
    <div className="relative mx-auto max-w-md">
      <div className="absolute -top-4 right-4 z-20 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20" aria-hidden="true">
        <Fingerprint size={24} />
      </div>
      <div className="rounded-[28px] border border-slate-200 bg-white/80 p-6 shadow-[0_25px_60px_-20px_rgba(16,185,129,0.35)] backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <Badge tone="neutral">Spécimen</Badge>
          <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-emerald-700">Vérifiable</span>
        </div>
        <p className="mt-4 text-xs font-mono text-slate-500">Reçu d'ancrage Nº 000412</p>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Patient (NPI)</dt>
            <dd className="font-mono text-slate-800">••••••••0123</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Médecin</dt>
            <dd className="text-slate-800">Dr Akpovi</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">txid</dt>
            <dd>
              <Stamp>tx_8f21a0c4</Stamp>
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">empreinte</dt>
            <dd>
              <Stamp>4e9a…c102</Stamp>
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function Landing({ onEnter }) {
  const highlights = [
    { value: "100%", label: "Dossiers scellés" },
    { value: "10", label: "Chiffres NPI vérifiés" },
    { value: "24/7", label: "Accès sécurisé" },
  ];

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.08),_transparent_40%),linear-gradient(180deg,_#f8fffc_0%,_#ffffff_100%)] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className="text-lg font-semibold tracking-tight text-slate-900">NùgboMed</p>
              <p className="text-xs text-slate-500">Intégrité clinique</p>
            </div>
          </div>
          <PrimaryButton onClick={onEnter}>
            Accéder à la plateforme <ArrowRight size={16} />
          </PrimaryButton>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-emerald-200/50 blur-3xl" />
            <div className="absolute bottom-0 left-0 h-64 w-64 rounded-full bg-green-100/70 blur-3xl" />
            <SecurityPattern className="inset-0 h-full w-full opacity-6" />
          </div>

          <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
            <div className="animate-[fadeSlideUp_0.6s_ease_both]">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
                Infrastructure d’intégrité clinique — République du Bénin
              </div>
              <h1 className="mt-6 text-4xl font-semibold leading-tight text-slate-900 sm:text-5xl lg:text-6xl">
                Un dossier médical que personne ne peut réécrire.
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
                NùgboMed relie identification civile, consultation médicale et preuve cryptographique pour offrir un carnet de santé transparent, vérifiable et sécurisé.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <PrimaryButton onClick={onEnter}>
                  Se connecter <ArrowRight size={16} />
                </PrimaryButton>
                <button
                  onClick={onEnter}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-all hover:border-emerald-300 hover:text-emerald-700"
                >
                  Voir la procédure
                </button>
              </div>

              <div className="mt-8 flex flex-wrap gap-2">
                {['ANIP validé', 'Signature médicale', 'Ancrage Bitcoin'].map((tag) => (
                  <span key={tag} className="rounded-full border border-emerald-100 bg-white/80 px-3 py-1.5 text-sm text-slate-600 shadow-sm">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="animate-[fadeSlideLeft_0.7s_ease_0.1s_both]">
              <SpecimenStamp />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-16">
          <div className="grid gap-4 rounded-[28px] border border-slate-200 bg-white/80 p-4 shadow-sm sm:grid-cols-3">
            {highlights.map((item) => (
              <div key={item.label} className="rounded-2xl bg-slate-50 p-4 text-center">
                <p className="text-2xl font-semibold text-slate-900">{item.value}</p>
                <p className="mt-1 text-sm text-slate-500">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="mb-8 text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-emerald-700">Pourquoi NùgboMed</p>
            <h2 className="mt-3 text-3xl font-semibold text-slate-900">Une expérience simple, solide et vérifiable</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            <FeatureCard
              icon={<Fingerprint size={20} />}
              title="Ancrage cryptographique"
              text="Chaque dossier signé génère une empreinte SHA-256 horodatée et chaînée à la précédente, calculée par le serveur."
            />
            <FeatureCard
              icon={<Link2 size={20} />}
              title="Identité via l'ANIP"
              text="Le NPI à 10 chiffres du patient est validé avant toute consultation."
            />
            <FeatureCard
              icon={<UserRound size={20} />}
              title="Lecture citoyenne protégée"
              text="Chaque patient consulte son carnet en lecture seule, derrière un second facteur."
            />
          </div>
        </section>

        <section className="pb-20">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-emerald-100 bg-gradient-to-br from-emerald-700 via-emerald-600 to-green-700 px-6 py-12 text-white shadow-xl">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-[0.3em] text-emerald-100">Prêt à entrer ?</p>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Accédez à votre espace sécurisé en quelques secondes.</h2>
              <p className="mt-4 text-lg text-emerald-50">
                Dossiers médicaux, vérifications d’intégrité et consultations citoyennes sont regroupés dans une seule expérience claire.
              </p>
            </div>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <PrimaryButton onClick={onEnter} className="bg-white text-emerald-700 hover:bg-slate-50">
                Entrer dans l’espace sécurisé <ArrowRight size={16} />
              </PrimaryButton>
              <button
                onClick={onEnter}
                className="inline-flex items-center justify-center rounded-2xl border border-white/30 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-white/10"
              >
                Démarrer la vérification
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/80">
        <p className="mx-auto max-w-6xl px-6 py-6 text-xs text-slate-500">
          Cette version parle à l'API locale (dossier <code className="font-mono">api/</code>) — le registre ANIP et
          l'OTP y restent simulés, mais les dossiers, les hash et les rôles sont désormais gérés par un vrai serveur.
        </p>
      </footer>

      <style jsx global>{`
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeSlideLeft {
          from { opacity: 0; transform: translateX(24px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Authentification tri-partite
// ---------------------------------------------------------------------------
const TABS = ["medecin", "citoyen", "autorite"];

function TabButton({ active, onClick, icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`relative z-10 flex flex-col items-center justify-center gap-1 rounded-2xl py-3 text-sm font-semibold transition-all duration-200 ${
        active ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20" : "text-slate-600 hover:bg-white hover:text-emerald-700"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function MedecinAuthForm({ onLogin }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/medecin", { method: "POST", body: { code } });
      onLogin({ role: "medecin", user: data.doctor, token: data.token });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Field label="Code d'accréditation">
        <TextInput
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="MED-XXXX-XXXX"
          autoFocus
        />
      </Field>
      {error && <p className="mb-2 text-sm text-rose-600">{error}</p>}
      <PrimaryButton onClick={handleSubmit} className="w-full" disabled={loading}>
        {loading ? "Connexion…" : "Se connecter"}
      </PrimaryButton>
    </div>
  );
}

function CitoyenAuthForm({ onLogin }) {
  const [npi, setNpi] = useState("");
  const [step, setStep] = useState("npi");
  const [otp, setOtp] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleNpiSubmit() {
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/citoyen/otp", { method: "POST", body: { npi: npi.trim() } });
      setDemoCode(data.demoCode);
      setStep("otp");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpSubmit() {
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/citoyen/verify", { method: "POST", body: { npi: npi.trim(), code: otp.trim() } });
      onLogin({ role: "citoyen", user: data.citizen, token: data.token });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  if (step === "npi") {
    return (
      <div className="space-y-4">
        <Field label="Numéro personnel d'identification (NPI)">
          <TextInput
            value={npi}
            onChange={(e) => setNpi(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleNpiSubmit()}
            placeholder="10 chiffres"
            maxLength={10}
            autoFocus
          />
        </Field>
        {error && <p className="mb-2 text-sm text-rose-600">{error}</p>}
        <PrimaryButton onClick={handleNpiSubmit} className="w-full" disabled={loading}>
          {loading ? "Vérification…" : "Continuer"}
        </PrimaryButton>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-slate-700">
        Code de vérification envoyé (démo) au numéro associé au NPI : <span className="font-mono font-semibold text-slate-900">{demoCode}</span>
      </div>
      <Field label="Code de vérification">
        <TextInput
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleOtpSubmit()}
          placeholder="6 chiffres"
          maxLength={6}
          autoFocus
        />
      </Field>
      {error && <p className="mb-2 text-sm text-rose-600">{error}</p>}
      <PrimaryButton onClick={handleOtpSubmit} className="w-full" disabled={loading}>
        {loading ? "Connexion…" : "Vérifier et se connecter"}
      </PrimaryButton>
    </div>
  );
}

function AutoriteAuthForm({ onLogin }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/autorite", { method: "POST", body: { identifiant, motDePasse } });
      onLogin({ role: "autorite", user: { nom: "Haute Autorité" }, token: data.token });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Field label="Identifiant">
        <TextInput
          value={identifiant}
          onChange={(e) => setIdentifiant(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="identifiant"
          autoFocus
        />
      </Field>
      <Field label="Mot de passe">
        <TextInput
          type="password"
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="mot de passe"
        />
      </Field>
      {error && <p className="mb-2 text-sm text-rose-600">{error}</p>}
      <PrimaryButton onClick={handleSubmit} className="w-full" disabled={loading}>
        {loading ? "Connexion…" : "Se connecter"}
      </PrimaryButton>
    </div>
  );
}

function Auth({ onLogin, onBack }) {
  const [tab, setTab] = useState("medecin");
  const activeIndex = TABS.indexOf(tab);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.12),_transparent_40%),linear-gradient(180deg,_#f8fffc_0%,_#ffffff_100%)] px-6 py-10 sm:px-8">
      <div className="mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="rounded-[32px] border border-emerald-100 bg-white/80 p-8 shadow-[0_20px_50px_-25px_rgba(16,185,129,0.4)] backdrop-blur">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Accès sécurisé
          </div>
          <h1 className="mt-6 text-3xl font-semibold leading-tight text-slate-900 sm:text-4xl">
            Connectez-vous à votre espace NùgboMed.
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-8 text-slate-600">
            Choisissez votre profil pour accéder à vos dossiers, vérifier leur intégrité et consulter les informations qui vous concernent.
          </p>
          <div className="mt-8 space-y-3">
            {[
              { title: "Médecin", text: "Créer et signer de nouveaux dossiers." },
              { title: "Citoyen", text: "Consulter votre carnet et vérifier vos informations." },
              { title: "Autorité", text: "Superviser l’intégrité du système." },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-900">{item.title}</p>
                <p className="mt-1 text-sm text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="w-full max-w-md justify-self-center">
          <button onClick={onBack} className="mb-4 text-sm font-medium text-slate-600 transition hover:text-emerald-700">
            ← Retour
          </button>
          <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white/90 shadow-[0_25px_60px_-20px_rgba(15,23,42,0.2)] backdrop-blur">
            <div className="relative grid grid-cols-3 gap-1 border-b border-slate-200 bg-slate-50 p-1.5">
              <div
                className="absolute inset-y-1.5 rounded-2xl bg-emerald-600 shadow-lg shadow-emerald-600/20 transition-all duration-300"
                style={{ width: `calc((100% - 0.75rem) / 3)`, transform: `translateX(${activeIndex * 100}%)` }}
              />
              <TabButton active={tab === "medecin"} onClick={() => setTab("medecin")} icon={<Stethoscope size={16} />} label="Médecin" />
              <TabButton active={tab === "citoyen"} onClick={() => setTab("citoyen")} icon={<UserRound size={16} />} label="Citoyen" />
              <TabButton active={tab === "autorite"} onClick={() => setTab("autorite")} icon={<KeyRound size={16} />} label="Autorité" />
            </div>

            <div className="p-6">
              {tab === "medecin" && <MedecinAuthForm onLogin={onLogin} />}
              {tab === "citoyen" && <CitoyenAuthForm onLogin={onLogin} />}
              {tab === "autorite" && <AutoriteAuthForm onLogin={onLogin} />}
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-slate-500">
            Démo — NPI 1234567890 · code médecin MED-2026-0091 · identifiant autorité haute-autorite / M3diProof-2026
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tableau de bord — Médecin
// ---------------------------------------------------------------------------
function MedecinDashboard({ session, onLogout }) {
  const { token, user: doctor } = session;
  const [npiQuery, setNpiQuery] = useState("");
  const [patient, setPatient] = useState(null);
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(false);
  const [newNom, setNewNom] = useState("");
  const [newNaissance, setNewNaissance] = useState("");
  const [newTel, setNewTel] = useState("");
  const [registering, setRegistering] = useState(false);
  const [showNewEntry, setShowNewEntry] = useState(false);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [signing, setSigning] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  async function loadHistory(npi) {
    setLoadingHistory(true);
    try {
      const recs = await apiFetch(`/records?npi=${npi}`, { token });
      const ordered = recs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      setHistory(ordered);
      return ordered;
    } catch {
      setHistory([]);
      return [];
    } finally {
      setLoadingHistory(false);
    }
  }

  async function handleSearch() {
    const npi = npiQuery.trim();
    setShowNewEntry(false);
    setReceipt(null);
    setSearchError("");
    if (!/^\d{10}$/.test(npi)) {
      setSearchError("Le NPI doit comporter exactement 10 chiffres.");
      setPatient(null);
      return;
    }
    setSearching(true);
    try {
      const found = await apiFetch(`/citizens/${npi}`, { token });
      setPatient(found);
      const ordered = await loadHistory(npi);
      if (ordered[0]) {
        setFields({
          ...EMPTY_FIELDS,
          groupeSanguin: ordered[0].groupeSanguin || "",
          rhesus: ordered[0].rhesus || "",
        });
      } else {
        setFields(EMPTY_FIELDS);
      }
    } catch (e) {
      setPatient(null);
      setSearchError(e.message.includes("n'existe pas") ? "Cette personne n'existe pas dans la base de données." : e.message);
    } finally {
      setSearching(false);
    }
  }

  function handleNewEntry() {
    const latest = history[0];
    setFields({
      ...EMPTY_FIELDS,
      groupeSanguin: latest?.groupeSanguin || "",
      rhesus: latest?.rhesus || "",
    });
    setShowNewEntry(true);
  }

  function updateField(key, value) {
    setFields((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSign() {
    setSigning(true);
    try {
      const record = await apiFetch("/records", { method: "POST", token, body: { npi: patient.npi, fields } });
      setReceipt(record);
      setFields(EMPTY_FIELDS);
      setShowNewEntry(false);
      await loadHistory(patient.npi);
    } catch (e) {
      setSearchError(e.message);
    } finally {
      setSigning(false);
    }
  }

  const formValid = Boolean(fields.groupeSanguin && fields.rhesus && fields.observations.trim());

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.08),_transparent_35%),linear-gradient(180deg,_#f8fffc_0%,_#ffffff_100%)]">
      <DashboardHeader icon={<Stethoscope size={20} />} title={doctor.nom} subtitle={doctor.specialite} onLogout={onLogout} logoutLabel="Fermer la session clinique" />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <section className="mb-6 rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Identifier un patient</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <TextInput
                value={npiQuery}
                onChange={(e) => setNpiQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="NPI du patient (10 chiffres)"
                maxLength={10}
              />
            </div>
            <PrimaryButton onClick={handleSearch} disabled={searching}>
              <Search size={16} /> {searching ? "Recherche…" : "Rechercher"}
            </PrimaryButton>
          </div>
          {searchError && <p className="mt-3 text-sm text-rose-600">{searchError}</p>}
        </section>

        {!patient && searchError && searchError.includes("n'existe pas") && (
          <section className="mb-6 rounded-[28px] border border-amber-200 bg-amber-50 p-6 shadow-sm">
            <p className="text-sm font-semibold text-amber-800">Aucun citoyen trouvé pour ce NPI.</p>
            <p className="mt-2 text-sm text-amber-700">
              Le dossier médical ne peut être créé que pour une personne déjà enregistrée dans la base de données.
            </p>
          </section>
        )}

        {patient && (
          <>
            <section className="mb-6 rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-700">Identité validée</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900">{patient.nom}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Né(e) le {patient.naissance} · NPI {patient.npi}
                  </p>
                </div>
                {!showNewEntry && (
                  <PrimaryButton onClick={handleNewEntry}>
                    <Plus size={16} /> Nouveau dossier
                  </PrimaryButton>
                )}
              </div>
            </section>

            {receipt && (
              <section className="mb-6 rounded-[28px] border border-emerald-200 bg-emerald-50 p-6 shadow-sm">
                <div className="mb-3 flex items-center gap-2 font-semibold text-emerald-800">
                  <CheckCircle2 size={18} /> {receipt.anchored ? "Dossier signé et ancré automatiquement" : "Dossier signé et enregistré"}
                </div>
                {receipt.anchoringEnabled === false && (
                  <p className="mb-3 text-sm text-slate-600">
                    Ancrage Bitcoin désactivé sur cette démo — le dossier est signé et conservé localement.
                  </p>
                )}
                {receipt.anchorError && (
                  <p className="mb-3 text-sm text-amber-700">Ancrage Bitcoin indisponible au moment de la validation : {receipt.anchorError}</p>
                )}
                <dl className="space-y-2 text-sm text-emerald-700">
                  {receipt.txid && (
                    <div className="flex flex-wrap gap-2">
                      <dt className="text-emerald-600">txid</dt>
                      <dd><Stamp>{receipt.txid}</Stamp></dd>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <dt className="text-emerald-600">empreinte</dt>
                    <dd><Stamp>{receipt.hash.slice(0, 14)}…{receipt.hash.slice(-8)}</Stamp></dd>
                  </div>
                </dl>
              </section>
            )}

            {showNewEntry && (
              <section className="mb-6 rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
                <h2 className="mb-4 text-lg font-semibold text-slate-900">Dossier médical — {patient.nom}</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Groupe sanguin">
                    <Select value={fields.groupeSanguin} onChange={(e) => updateField("groupeSanguin", e.target.value)} options={GROUPES_SANGUINS} placeholder="Sélectionner" />
                  </Field>
                  <Field label="Rhésus">
                    <Select value={fields.rhesus} onChange={(e) => updateField("rhesus", e.target.value)} options={RHESUS_OPTIONS} placeholder="Sélectionner" />
                  </Field>
                </div>
                <Field label="Observations cliniques">
                  <TextArea value={fields.observations} onChange={(e) => updateField("observations", e.target.value)} placeholder="Diagnostic actuel…" />
                </Field>
                <Field label="Allergies et contre-indications">
                  <TextArea value={fields.allergies} onChange={(e) => updateField("allergies", e.target.value)} rows={2} placeholder="Intolérances connues…" />
                </Field>
                <Field label="Antécédents médicaux">
                  <TextArea value={fields.antecedents} onChange={(e) => updateField("antecedents", e.target.value)} rows={2} placeholder="Pathologies ou interventions passées…" />
                </Field>
                <Field label="Prescription thérapeutique">
                  <TextArea value={fields.prescription} onChange={(e) => updateField("prescription", e.target.value)} rows={2} placeholder="Molécules, posologie…" />
                </Field>
                <div className="flex flex-wrap justify-end gap-3">
                  <GhostButton onClick={() => setShowNewEntry(false)}>Annuler</GhostButton>
                  <PrimaryButton onClick={handleSign} disabled={!formValid || signing}>
                    {signing ? "Signature en cours…" : "Signer le dossier"}
                  </PrimaryButton>
                </div>
              </section>
            )}

            <section className="rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <History size={18} /> Historique des consultations
              </h2>
              {loadingHistory && <p className="text-sm text-slate-500">Chargement…</p>}
              {!loadingHistory && history.length === 0 && <p className="text-sm text-slate-500">Aucun antécédent ancré pour ce patient.</p>}
              <ul className="space-y-3">
                {history.map((r) => (
                  <RecordCard key={r.id} record={r} token={token} />
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tableau de bord — Citoyen
// ---------------------------------------------------------------------------
function CitoyenDashboard({ session, onLogout }) {
  const { token, user: citizen } = session;
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch(`/records?npi=${citizen.npi}`, { token })
      .then((recs) => setHistory(recs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.08),_transparent_35%),linear-gradient(180deg,_#f8fffc_0%,_#ffffff_100%)]">
      <DashboardHeader icon={<UserRound size={20} />} title={citizen.nom} subtitle={`NPI ${citizen.npi}`} onLogout={onLogout} />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <section className="mb-6 rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="citoyen">Lecture seule</Badge>
            <p className="text-sm text-slate-600">Carnet de santé personnel</p>
          </div>
        </section>
        {loading && <p className="text-sm text-slate-500">Chargement…</p>}
        {!loading && history.length === 0 && <p className="text-sm text-slate-500">Aucune entrée n'a encore été ancrée dans votre dossier.</p>}
        <ul className="space-y-3">
          {history.map((r) => (
            <RecordCard key={r.id} record={r} token={token} verifiable />
          ))}
        </ul>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tableau de bord — Haute Autorité
// ---------------------------------------------------------------------------
function AutoriteDashboard({ session, onLogout }) {
  const { token } = session;
  const [doctors, setDoctors] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showGrant, setShowGrant] = useState(false);
  const [nom, setNom] = useState("");
  const [specialite, setSpecialite] = useState("");
  const [granting, setGranting] = useState(false);
  const [wallet, setWallet] = useState(null);
  const [walletError, setWalletError] = useState("");
  const [anchorDisabled, setAnchorDisabled] = useState(false);
  const [anchorSummary, setAnchorSummary] = useState({ pendingCount: 0, anchors: [] });
  const [anchoring, setAnchoring] = useState(false);
  const [anchorError, setAnchorError] = useState("");
  const [anchorResult, setAnchorResult] = useState(null);

  async function refresh() {
    const [docs, log] = await Promise.all([apiFetch("/doctors", { token }), apiFetch("/audit-log", { token })]);
    setDoctors(docs);
    setAuditLog(log);
  }

  async function refreshAnchorInfo() {
    setWalletError("");
    try {
      const info = await apiFetch("/anchor/wallet", { token });
      setWallet(info);
      setAnchorDisabled(Boolean(info.disabled));
    } catch (e) {
      setWallet(null);
      setAnchorDisabled(false);
      setWalletError(e.message);
    }
    setAnchorSummary(await apiFetch("/anchor/summary", { token }));
  }

  useEffect(() => {
    Promise.all([refresh(), refreshAnchorInfo()]).finally(() => setLoading(false));
  }, []);

  async function handleGrantClick() {
    if (!nom.trim() || !specialite.trim()) return;
    setGranting(true);
    try {
      await apiFetch("/doctors", { method: "POST", token, body: { nom: nom.trim(), specialite: specialite.trim() } });
      setNom("");
      setSpecialite("");
      setShowGrant(false);
      await refresh();
    } finally {
      setGranting(false);
    }
  }

  async function handleToggleStatus(docId) {
    await apiFetch(`/doctors/${docId}/status`, { method: "PATCH", token });
    await refresh();
  }

  async function handleAnchorRun() {
    setAnchoring(true);
    setAnchorError("");
    setAnchorResult(null);
    try {
      const result = await apiFetch("/anchor/run", { method: "POST", token });
      setAnchorResult(result);
      await Promise.all([refreshAnchorInfo(), refresh()]);
    } catch (e) {
      setAnchorError(e.message);
    } finally {
      setAnchoring(false);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.08),_transparent_35%),linear-gradient(180deg,_#f8fffc_0%,_#ffffff_100%)]">
      <DashboardHeader icon={<KeyRound size={20} />} title="Haute Autorité" subtitle="Régulation des accréditations" onLogout={onLogout} />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <section className="mb-6 rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Users size={18} /> Corps médical accrédité
            </h2>
            {!showGrant && (
              <PrimaryButton onClick={() => setShowGrant(true)}>
                <Plus size={16} /> Octroyer une accréditation
              </PrimaryButton>
            )}
          </div>

          {showGrant && (
            <div className="mb-4 rounded-[24px] border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Nom du praticien">
                  <TextInput value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Dr ..." />
                </Field>
                <Field label="Spécialité">
                  <TextInput value={specialite} onChange={(e) => setSpecialite(e.target.value)} placeholder="Spécialité" />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-3">
                <GhostButton onClick={() => setShowGrant(false)}>Annuler</GhostButton>
                <PrimaryButton onClick={handleGrantClick} disabled={granting}>
                  {granting ? "Génération…" : "Générer le code"}
                </PrimaryButton>
              </div>
            </div>
          )}

          {loading && <p className="text-sm text-slate-500">Chargement…</p>}
          <ul className="divide-y divide-slate-200">
            {doctors.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{d.nom}</p>
                  <p className="text-xs text-slate-500">
                    {d.specialite} · <span className="font-mono">{d.code}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={d.statut === "actif" ? "citoyen" : "neutral"}>{d.statut}</Badge>
                  <SmallButton onClick={() => handleToggleStatus(d.id)}>
                    {d.statut === "actif" ? <><Ban size={12} /> Révoquer</> : <><RefreshCcw size={12} /> Réactiver</>}
                  </SmallButton>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-6 rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Fingerprint size={18} /> Ancrage Bitcoin testnet4
          </h2>

          {anchorDisabled && (
            <div className="mb-4 rounded-[24px] border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <p className="mb-1 font-semibold text-slate-800">Ancrage Bitcoin désactivé sur cette démo</p>
              <p className="text-xs">
                Les dossiers restent signés, hachés et vérifiables localement, mais ne sont pas inscrits sur la blockchain.
                Pour activer l'ancrage, configurez <code className="font-mono">BTC_WIF</code> sur le serveur.
              </p>
            </div>
          )}

          {walletError && (
            <div className="mb-4 rounded-[24px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <p className="mb-1 font-semibold">Portefeuille inaccessible : {walletError}</p>
              <p className="text-xs text-rose-600">
                Vérifiez que <code className="font-mono">BTC_WIF</code> et <code className="font-mono">ESPLORA_BASE</code> (ou <code className="font-mono">MAESTRO_API_KEY</code>) sont renseignés côté serveur, et que celui-ci a accès à internet.
              </p>
            </div>
          )}

          {wallet && !anchorDisabled && (
            <div className="mb-4 rounded-[24px] border border-slate-200 bg-slate-50 p-4">
              <p className="mb-1 text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">Adresse du portefeuille (testnet4)</p>
              <p className="mb-3 break-all font-mono text-sm text-slate-700">{wallet.address}</p>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  Solde : <span className="font-mono text-slate-900">{wallet.balance}</span> sats ({wallet.utxoCount} UTXO)
                </p>
                {wallet.balance === 0 && (
                  <a className="text-sm font-semibold text-emerald-700 underline" href={wallet.faucetUrl} target="_blank" rel="noreferrer">
                    Financer via le robinet testnet4 →
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              <span className="font-mono text-slate-900">{anchorSummary.pendingCount}</span> dossier(s) en attente d'ancrage.
            </p>
            {anchorDisabled ? (
              <span className="text-xs font-medium text-slate-500">Ancrage désactivé</span>
            ) : (
              <PrimaryButton onClick={handleAnchorRun} disabled={anchoring || anchorSummary.pendingCount === 0}>
                {anchoring ? "Diffusion en cours…" : "Ancrer les dossiers en attente"}
              </PrimaryButton>
            )}
          </div>

          {anchorError && <p className="mb-4 text-sm text-rose-600">{anchorError}</p>}

          {anchorResult && (
            <div className="mb-4 rounded-[24px] border border-emerald-200 bg-emerald-50 p-4">
              <div className="mb-2 flex items-center gap-2 font-semibold text-emerald-800">
                <CheckCircle2 size={16} /> {anchorResult.recordCount} dossier(s) ancré(s)
              </div>
              <p className="mb-1 text-sm text-emerald-700">
                <span className="text-emerald-600">Racine de Merkle : </span>
                <Stamp>{anchorResult.merkleRoot.slice(0, 16)}…</Stamp>
              </p>
              <a className="text-sm font-semibold text-emerald-700 underline" href={anchorResult.explorerUrl} target="_blank" rel="noreferrer">
                Voir la transaction sur l'explorateur →
              </a>
            </div>
          )}

          {anchorSummary.anchors.length > 0 && (
            <>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">Historique des lots ancrés</p>
              <ul className="space-y-2">
                {anchorSummary.anchors.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="text-slate-700">
                      {a.recordCount} dossier(s) — <span className="font-mono text-xs">{a.txid.slice(0, 12)}…</span>
                    </span>
                    <span className="text-xs text-slate-500">{new Date(a.createdAt).toLocaleString("fr-FR")}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="rounded-[28px] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <ClipboardList size={18} /> Journal d'audit
          </h2>
          {auditLog.length === 0 && <p className="text-sm text-slate-500">Aucune action enregistrée.</p>}
          <ul className="space-y-2">
            {auditLog.map((a, i) => (
              <li key={i} className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 py-2 last:border-b-0">
                <div>
                  <p className="text-sm text-slate-800">{a.action}</p>
                  <p className="text-xs text-slate-500">{a.cible}</p>
                </div>
                <span className="whitespace-nowrap text-xs text-slate-500">{a.date}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Application
// ---------------------------------------------------------------------------
export default function App() {
  const [view, setView] = useState("landing");
  const [session, setSession] = useState(null);

  function handleLogin({ role, user, token }) {
    setSession({ role, user, token });
    setView(role);
  }

  function handleLogout() {
    setSession(null);
    setView("landing");
  }

  return (
    <>
      <style>{`
        .mp-bg { background-color: #EDE7D5; }
        .mp-surface { background-color: #F6F2E6; }
        .mp-card { background-color: #F6F2E6; border: 1px solid #CFC6A6; }
        .mp-ink { color: #1B2922; }
        .mp-muted { color: #5B5544; }
        .mp-line { border-color: #CFC6A6; }
        .mp-tab-active { color: #8C3A28; }
        .mp-tab-indicator { background-color: #F3E2DC; border-bottom: 2px solid #8C3A28; transition: transform 0.28s cubic-bezier(0.4,0,0.2,1); }

        .mp-shadow-sm { box-shadow: 0 1px 2px rgba(27,41,34,0.05), 0 3px 8px rgba(27,41,34,0.06); }
        .mp-shadow { box-shadow: 0 2px 4px rgba(27,41,34,0.06), 0 10px 24px rgba(27,41,34,0.10); }

        .mp-seal-btn {
          background-color: #8C3A28; color: #F6F2E6;
          box-shadow: 0 1px 2px rgba(114,44,29,0.3), 0 4px 10px rgba(114,44,29,0.22);
          transition: transform 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
        }
        .mp-seal-btn:hover:not(:disabled) { background-color: #722C1D; transform: translateY(-1px); box-shadow: 0 2px 4px rgba(114,44,29,0.35), 0 8px 18px rgba(114,44,29,0.26); }
        .mp-seal-btn:active:not(:disabled) { transform: translateY(0) scale(0.97); }

        .mp-ghost-btn { background-color: transparent; color: #1B2922; border: 1px solid #CFC6A6; transition: transform 0.15s ease, background-color 0.15s ease; }
        .mp-ghost-btn:hover { background-color: #E7E0CB; }
        .mp-ghost-btn:active { transform: scale(0.97); }

        .mp-stamp { background-color: #F6F2E6; border: 1px solid #1B2922; color: #1B2922; }
        .mp-badge-neutral { background-color: #E7E0CB; color: #5B5544; }
        .mp-badge-medecin { background-color: #F3E2DC; color: #8C3A28; }
        .mp-badge-citoyen { background-color: #E1E8E1; color: #3E5B41; }
        .mp-badge-autorite { background-color: #F1E8D4; color: #9C7A3D; }
        .mp-input { background-color: #F6F2E6; border: 1px solid #CFC6A6; color: #1B2922; transition: outline-color 0.15s ease; }
        .mp-input:focus { outline: 2px solid #8C3A28; outline-offset: 1px; }
        .mp-input::placeholder { color: #A39D88; }
        .mp-success { background-color: #E5EBE2; border: 1px solid #3E5B41; }
        .mp-success-text { color: #2E4631; }
        .mp-danger-text { color: #8C3A28; }

        .mp-icon-badge {
          width: 44px; height: 44px; border-radius: 9999px; display: flex; align-items: center; justify-content: center;
          color: #8C3A28; background: radial-gradient(circle at 32% 28%, #F6F2E6, #E7DEC4);
          border: 1px solid #CFC6A6; box-shadow: inset 0 1px 1px rgba(255,255,255,0.6), 0 1px 3px rgba(27,41,34,0.08);
        }

        .mp-seal-badge {
          position: absolute; top: -14px; right: -14px; width: 52px; height: 52px; border-radius: 9999px; z-index: 10;
          display: flex; align-items: center; justify-content: center; color: #F3E2DC;
          background: radial-gradient(circle at 35% 30%, #A8462F, #6E2A1B);
          box-shadow: 0 3px 6px rgba(27,41,34,0.25), inset 0 1px 1px rgba(255,255,255,0.25);
        }

        .mp-tilt { transform: rotate(-1.2deg); }

        .mp-lift { transition: transform 0.2s ease, box-shadow 0.2s ease; }
        .mp-lift:hover { transform: translateY(-3px); box-shadow: 0 4px 8px rgba(27,41,34,0.08), 0 14px 28px rgba(27,41,34,0.12); }

        .mp-spin { animation: mpSpin 0.9s linear infinite; }
        @keyframes mpSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

        .mp-fade-in { animation: mpFadeInUp 0.55s ease-out both; }
        .mp-stamp-in { animation: mpStampIn 0.45s cubic-bezier(0.22, 1.4, 0.36, 1) both; }
        @keyframes mpFadeInUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes mpStampIn { from { opacity: 0; transform: scale(1.28) rotate(-7deg); } to { opacity: 1; transform: scale(1) rotate(0deg); } }

        @media (prefers-reduced-motion: reduce) {
          .mp-fade-in, .mp-stamp-in, .mp-spin { animation: none !important; }
          .mp-lift, .mp-seal-btn, .mp-ghost-btn, .mp-tab-indicator { transition: none !important; }
        }
      `}</style>
      <div className="font-sans">
        {view === "landing" && <Landing onEnter={() => setView("auth")} />}
        {view === "auth" && <Auth onLogin={handleLogin} onBack={() => setView("landing")} />}
        {view === "medecin" && session && <MedecinDashboard session={session} onLogout={handleLogout} />}
        {view === "citoyen" && session && <CitoyenDashboard session={session} onLogout={handleLogout} />}
        {view === "autorite" && session && <AutoriteDashboard session={session} onLogout={handleLogout} />}
      </div>
    </>
  );
}
