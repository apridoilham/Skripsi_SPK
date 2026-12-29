import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity, Boxes, ChartNoAxesCombined,
  Check, ChevronLeft, ChevronRight, CircleHelp,
  Eye, EyeOff, LockKeyhole, LogOut, Pencil, Plus,
  SlidersHorizontal, Trash2, Users, X
} from "lucide-react";
import { usersView as UsersView } from "./usersView.jsx";
import { loginView as LoginView } from "./loginView.jsx";
import { kriteriaView as KriteriaView } from "./kriteriaView.jsx";
import { alternatifView as AlternatifView } from "./alternatifView.jsx";
import { perhitunganView as PerhitunganView } from "./perhitunganView.jsx";
import { laporanView as LaporanView } from "./laporanView.jsx";

const API = import.meta.env.VITE_API_URL
  || (import.meta.env.PROD ? "/api" : `${window.location.protocol}//${window.location.hostname}:4000/api`);
const roleHome = { Admin: "users", "Staf Pengadaan": "alternatives", "Manajer Pengadaan": "criteria" };
function evaluationCriterionId(evaluation) {
  const criterion = evaluation.criterion;
  if (criterion && typeof criterion === "object") {
    return criterion.id_kriteria || criterion._id || criterion.id || "";
  }
  return criterion ?? "";
}

function formatCriterionScore(value) {
  const number = Number(value);
  return Number.isFinite(number) ? String(number) : "0";
}

const rolePages = {
  Admin: ["users"],
  "Staf Pengadaan": ["alternatives"],
  "Manajer Pengadaan": ["criteria", "calculation", "report", "report-detail"]
};

function getStoredPage(role) {
  const storedPage = localStorage.getItem("spk-page");
  if (storedPage === "report-detail" && role === "Manajer Pengadaan") return "report";
  return rolePages[role]?.includes(storedPage) ? storedPage : roleHome[role];
}

function getPrimaryDecisionModel(models) {
  const supplierModels = models.filter((model) => model.objectName?.trim().toLocaleLowerCase("id-ID") === "supplier");
  return supplierModels.find((model) => model.name?.trim().toLocaleLowerCase("id-ID") === "seleksi supplier")
    || supplierModels.find((model) => model.name?.trim().toLocaleLowerCase("id-ID") === "pemilihan supplier")
    || supplierModels[0]
    || models[0]
    || null;
}

let requestActivityId = 0;

function getRequestLoadingMessage(path, method = "GET") {
  if (path.startsWith("/auth/login")) return "Memeriksa kredensial pengguna...";
  if (method === "DELETE") return "Menghapus data...";
  if (path.startsWith("/calculations") && method === "POST") return "Menghitung peringkat...";
  if (path.startsWith("/criteria/weights/preview")) return "Menghitung bobot kriteria...";
  if (path.startsWith("/criteria/weights")) return "Memproses bobot kriteria...";
  if (["POST", "PUT", "PATCH"].includes(method)) return "Menyimpan perubahan...";
  return "Memuat data...";
}

function formatWibDateTime(value, options = { dateStyle: "medium", timeStyle: "short" }) {
  return `${new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "Asia/Jakarta" }).format(new Date(value))} WIB`;
}

async function request(path, options = {}) {
  const token = localStorage.getItem("spk-token");
  const activityId = ++requestActivityId;
  const message = getRequestLoadingMessage(path, options.method || "GET");
  window.dispatchEvent(new CustomEvent("spk:request-activity", { detail: { id: activityId, active: true, message } }));
  try {
    let response;
    try {
      response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers
        }
      });
    } catch {
      throw new Error("Server API tidak dapat dijangkau. Pastikan npm run dev berjalan dan alamat API/CORS sudah benar.");
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Permintaan belum berhasil. Silakan coba lagi.");
    return data;
  } finally {
    window.dispatchEvent(new CustomEvent("spk:request-activity", { detail: { id: activityId, active: false } }));
  }
}

function IconMark({ small = false }) {
  return <div className={`brand-mark ${small ? "small" : ""}`}><Boxes size={small ? 17 : 20} strokeWidth={2.6} /></div>;
}

function LoadingSpinner() {
  return <span className="loading-spinner" aria-hidden="true" />;
}

function LoadingOverlay({ message }) {
  return <div className="loading-overlay" role="status" aria-live="polite" aria-busy="true">
    <div className="loading-card"><LoadingSpinner /><strong>{message}</strong></div>
  </div>;
}

function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(Boolean(localStorage.getItem("spk-token")));
  const [page, setPage] = useState("users");
  const [selectedModelId, setSelectedModelId] = useState("");
  const [selectedCalculationId, setSelectedCalculationId] = useState("");
  const [data, setData] = useState({
    alternatives: [], alternativesMeta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    decisionModels: [],
    criteria: [], criterionWeights: { weights: [], calculatedAt: null, isCurrent: false },
    users: [], usersMeta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    dashboard: {}, latest: null, reportHistory: []
  });
  const [loading, setLoading] = useState(false);
  const [activeRequests, setActiveRequests] = useState({});
  const [pageTransition, setPageTransition] = useState(false);
  const [manualLoadingMessage, setManualLoadingMessage] = useState("");
  const transitionTimer = useRef(null);
  const manualLoadingTimer = useRef(null);
  const loadRequestId = useRef(0);
  const [notice, setNotice] = useState(null);
  const [sweetAlert, setSweetAlert] = useState(null);
  const [modal, setModal] = useState(null);

  const load = useCallback(async (currentUser) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    try {
      const isStaff = currentUser.role === "Staf Pengadaan";
      const isManager = currentUser.role === "Manajer Pengadaan";
      const decisionModels = isStaff || isManager ? await request("/decision-models") : [];
      const activeModel = getPrimaryDecisionModel(decisionModels);
      const modelId = activeModel?._id || "";
      const modelQuery = modelId ? `?modelId=${encodeURIComponent(modelId)}` : "";
      const [alternativeResponse, criteria, criterionWeights, latest, reportHistory, userResponse] = await Promise.all([
        isStaff && modelId ? request(`/alternatives?page=1&modelId=${encodeURIComponent(modelId)}`) : Promise.resolve({ items: [], page: 1, limit: 10, total: 0, totalPages: 1 }),
        (isStaff || isManager) && modelId ? request(`/criteria${modelQuery}`) : Promise.resolve([]),
        isManager && modelId ? request(`/criteria/weights${modelQuery}`) : Promise.resolve({ weights: [], calculatedAt: null, isCurrent: false }),
        isManager && modelId ? request(`/calculations/latest${modelQuery}`) : Promise.resolve(null),
        isManager && modelId ? request(`/reports${modelQuery}`) : Promise.resolve([]),
        currentUser.role === "Admin" ? request("/users?page=1") : Promise.resolve({ items: [], page: 1, limit: 10, total: 0, totalPages: 1 })
      ]);
      if (requestId !== loadRequestId.current) return;
      setData({
        alternatives: alternativeResponse.items, alternativesMeta: alternativeResponse,
        decisionModels,
        criteria, criterionWeights, latest, reportHistory,
        users: userResponse.items, usersMeta: userResponse
      });
      setSelectedModelId(modelId);
    } catch (error) {
      if (requestId === loadRequestId.current) setNotice({ type: "error", message: error.message });
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("spk-token");
    if (!token) { setAuthChecking(false); return; }
    request("/auth/me").then(({ user: currentUser }) => {
      setUser(currentUser);
      const storedPage = getStoredPage(currentUser.role);
      setPage(storedPage);
      return load(currentUser);
    }).catch(() => {
      localStorage.removeItem("spk-token");
    }).finally(() => setAuthChecking(false));
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    function trackRequest(event) {
      const { id, active, message } = event.detail;
      setActiveRequests((current) => {
        if (active) return { ...current, [id]: message };
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
    window.addEventListener("spk:request-activity", trackRequest);
    return () => window.removeEventListener("spk:request-activity", trackRequest);
  }, []);

  function navigateTo(nextPage, onNavigate) {
    window.clearTimeout(transitionTimer.current);
    setPageTransition(true);
    setPage(nextPage);
    localStorage.setItem("spk-page", nextPage);
    onNavigate?.();
    transitionTimer.current = window.setTimeout(() => setPageTransition(false), 450);
  }

  useEffect(() => () => window.clearTimeout(transitionTimer.current), []);
  useEffect(() => () => window.clearTimeout(manualLoadingTimer.current), []);

  async function refresh() {
    if (user) await load(user);
  }

  const loadAlternativePage = useCallback(async (page) => {
    try {
      const result = await request(`/alternatives?page=${page}&modelId=${encodeURIComponent(selectedModelId)}`);
      setData((current) => ({ ...current, alternatives: result.items, alternativesMeta: result }));
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    }
  }, [selectedModelId]);

  const loadUserPage = useCallback(async (page) => {
    try {
      const result = await request(`/users?page=${page}`);
      setData((current) => ({ ...current, users: result.items, usersMeta: result }));
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    }
  }, []);

  function logout() {
    loadRequestId.current += 1;
    setLoading(false);
    window.clearTimeout(manualLoadingTimer.current);
    setManualLoadingMessage("Keluar dari akun...");
    localStorage.removeItem("spk-token");
    localStorage.removeItem("spk-page");
    setUser(null);
    setPage("users");
    setModal(null);
    setSelectedModelId("");
    setData({
      alternatives: [], alternativesMeta: { page: 1, limit: 10, total: 0, totalPages: 1 },
      decisionModels: [],
      criteria: [], criterionWeights: { weights: [], calculatedAt: null, isCurrent: false },
      users: [], usersMeta: { page: 1, limit: 10, total: 0, totalPages: 1 },
      dashboard: {}, latest: null, reportHistory: []
    });
    manualLoadingTimer.current = window.setTimeout(() => setManualLoadingMessage(""), 450);
  }

  function openNavigationPage(nextPage) {
    navigateTo(nextPage);
  }

  const selectedModel = getPrimaryDecisionModel(data.decisionModels);
  const loadReport = useCallback((reportId) =>
    request(`/reports/${reportId}?modelId=${encodeURIComponent(selectedModelId)}`), [selectedModelId]);
  const objectLabels = {
    singular: selectedModel?.objectName || "Objek",
    plural: selectedModel?.objectName || "Objek"
  };

  const notify = useCallback((type, message) => {
    setSweetAlert({ type, message });
  }, []);

  const confirmAction = useCallback(({ title, message, confirmText = "Ya, hapus", onConfirm }) => {
    setSweetAlert({ type: "confirm", title, message, confirmText, onConfirm });
  }, []);

  async function calculate() {
    if (!selectedModelId) {
      notify("error", "Penilaian Seleksi Supplier belum tersedia.");
      return;
    }
    try {
      const result = await request("/calculations", {
        method: "POST",
        body: JSON.stringify({ modelId: selectedModelId })
      });
      setData((current) => ({
        ...current,
        latest: result,
        reportHistory: [result, ...current.reportHistory.filter((entry) => entry._id !== result._id)]
      }));
      notify("success", "Peringkat alternatif berhasil dihitung dengan TOPSIS.");
      setSelectedCalculationId(result._id);
      navigateTo("report-detail");
    } catch (error) {
      notify("error", error.message);
    }
  }

  if (authChecking) return <LoadingOverlay message="Menyiapkan workspace..." />;
  if (!user) return <>
    <LoginView request={request} onLogin={(nextUser) => {
      window.clearTimeout(manualLoadingTimer.current);
      setManualLoadingMessage("");
      setUser(nextUser);
      const storedPage = getStoredPage(nextUser.role);
      setPage(storedPage);
      load(nextUser);
    }} />
    {manualLoadingMessage && <LoadingOverlay message={manualLoadingMessage} />}
  </>;

  const pageConfigs = {
    Admin: [{ id: "users", name: "Kelola Data User", icon: Users }],
    "Staf Pengadaan": [{ id: "alternatives", name: "Kelola Data Alternatif", icon: Boxes }],
    "Manajer Pengadaan": [
      { id: "criteria", name: "Kelola Data Kriteria", icon: SlidersHorizontal },
      { id: "calculation", name: "Perhitungan SPK", icon: Activity },
      { id: "report", name: "Laporan Hasil SPK", icon: ChartNoAxesCombined }
    ]
  };
  const navItems = pageConfigs[user.role] || [];

  return (
    <div className="app-shell">
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-brand"><IconMark small /><strong>Rantai · SPK</strong></div>
          <nav className="top-nav" aria-label="Navigasi utama">{navItems.map((item) => {
            const ItemIcon = item.icon;
            return <button key={item.id} className={`nav-link ${page === item.id || (item.id === "report" && page === "report-detail") ? "active" : ""}`} aria-current={page === item.id || (item.id === "report" && page === "report-detail") ? "page" : undefined} onClick={() => openNavigationPage(item.id)}><ItemIcon size={17} strokeWidth={1.8} /><span>{item.name}</span></button>;
          })}</nav>
          <div className="topbar-account"><div className="topbar-user"><strong>{user.nama_lengkap}</strong><span>{user.role}</span></div><button className="logout-button" onClick={logout}><LogOut size={16} /><span>Keluar</span></button></div>
        </header>
        <div className="content-wrap">
          {notice && <div className={`toast ${notice.type}`}><span>{notice.type === "success" ? <Check size={17} /> : <CircleHelp size={17} />}</span>{notice.message}<button className="toast-close" onClick={() => setNotice(null)} aria-label="Tutup notifikasi"><X size={14} /><span>Tutup</span></button></div>}
          {page === "alternatives" && user.role === "Staf Pengadaan" && <AlternatifView data={data} selectedModel={selectedModel} loadPage={loadAlternativePage} notify={notify} confirmAction={confirmAction} reload={refresh} setModal={setModal} request={request} PageHeading={PageHeading} EmptyState={EmptyState} Pagination={Pagination} />}
          {page === "criteria" && user.role === "Manajer Pengadaan" && <KriteriaView selectedModel={selectedModel} criteria={data.criteria} savedWeights={data.criterionWeights} onCreateDefaultModel={async () => {
            try {
              await request("/decision-models", { method: "POST", body: JSON.stringify({ name: "Seleksi Supplier", objectName: "Supplier" }) });
              await load(user);
              notify("success", "Penilaian Seleksi Supplier berhasil disiapkan.");
            } catch (error) { notify("error", error.message); }
          }} notify={notify} confirmAction={confirmAction} reload={refresh} setModal={setModal} request={request} PageHeading={PageHeading} EmptyState={EmptyState} />}
          {page === "calculation" && user.role === "Manajer Pengadaan" && <PerhitunganView result={data.latest} savedWeights={data.criterionWeights} model={selectedModel} onCalculate={calculate} onOpenCriteria={() => navigateTo("criteria")} onViewReport={() => { if (data.latest?._id) { setSelectedCalculationId(data.latest._id); navigateTo("report-detail"); } else navigateTo("report"); }} PageHeading={PageHeading} EmptyState={EmptyState} formatWibDateTime={formatWibDateTime} />}
          {(page === "report" || page === "report-detail") && user.role === "Manajer Pengadaan" && <LaporanView key={`${selectedModelId}-${page}-${selectedCalculationId}`} page={page} history={data.reportHistory} calculationId={selectedCalculationId} model={selectedModel} labels={objectLabels} onBack={() => navigateTo("report")} onSelectReport={loadReport} onOpenReport={(reportId) => { setSelectedCalculationId(reportId); navigateTo("report-detail"); }} onDeleteReport={async (reportId) => {
            try {
              await request(`/reports/${reportId}?modelId=${encodeURIComponent(selectedModelId)}`, { method: "DELETE" });
              await load(user);
              notify("success", "Rekaman perhitungan berhasil dihapus.");
            } catch (error) { notify("error", error.message); }
          }} onCalculate={() => openNavigationPage("calculation")} confirmAction={confirmAction} notify={notify} PageHeading={PageHeading} EmptyState={EmptyState} RankingTable={RankingTable} formatWibDateTime={formatWibDateTime} />}
          {page === "users" && user.role === "Admin" && <UsersView users={data.users} meta={data.usersMeta} loadPage={loadUserPage} notify={notify} confirmAction={confirmAction} reload={refresh} setModal={setModal} request={request} />}
          {!pageConfigs[user.role]?.some((item) => item.id === page) && !(page === "report-detail" && user.role === "Manajer Pengadaan") && <AccessBoundary page={pageConfigs[user.role]?.[0]?.name || "workspace"} onHome={() => navigateTo(roleHome[user.role])} />}
        </div>
      </main>
      {modal && <Modal key={`${modal.type}-${modal.item?._id || "new"}`} modal={modal} close={() => setModal(null)} criteria={data.criteria} labels={modal.type === "alternative" ? { singular: "Supplier", plural: "Supplier" } : objectLabels} selectedModelId={selectedModelId} notify={notify} reload={refresh} />}
      {sweetAlert && <SweetAlert alert={sweetAlert} onClose={() => setSweetAlert(null)} onConfirm={async () => {
        const { onConfirm } = sweetAlert;
        setSweetAlert(null);
        try { await onConfirm?.(); }
        catch (error) { setSweetAlert({ type: "error", message: error.message || "Perubahan tidak berhasil diproses." }); }
      }} />}
      {(manualLoadingMessage || loading || Object.keys(activeRequests).length > 0 || pageTransition) && <LoadingOverlay message={manualLoadingMessage || Object.values(activeRequests).at(-1) || (loading ? "Memuat data..." : "Membuka halaman...")} />}
    </div>
  );
}

function AccessBoundary({ page, onHome }) {
  return <section className="panel access-boundary"><span className="empty-icon"><LockKeyhole size={22} /></span><strong>Akses halaman dibatasi</strong><p>Menu yang tersedia untuk peran Anda adalah {page}.</p><button className="button secondary small-button" onClick={onHome}><ChevronLeft size={15} /> Kembali ke halaman saya</button></section>;
}

function PageHeading({ title, description, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}

function EmptyState({ icon: Icon, title, body, action }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={23} /></span><strong>{title}</strong><p>{body}</p>{action}</div>;
}

function RankingTable({ rankings, labels }) {
  return <div className="table-scroll"><table className="data-table ranking-table"><thead><tr><th>PERINGKAT</th><th>NAMA {labels.singular.toLocaleUpperCase("id-ID")}</th><th>NILAI PREFERENSI (V)</th><th>PEMBULATAN 3 ANGKA</th></tr></thead><tbody>{rankings.map((item) => <tr key={item.alternativeId}><td>{item.rank}</td><td>{item.alternative}</td><td>{String(item.score)}</td><td>{Number(item.score).toFixed(3)}</td></tr>)}</tbody></table></div>;
}

function SweetAlert({ alert, onClose, onConfirm }) {
  const isConfirm = alert.type === "confirm";
  const isSuccess = alert.type === "success";
  const Icon = isConfirm ? Trash2 : isSuccess ? Check : CircleHelp;
  useEffect(() => {
    if (isConfirm) return undefined;
    const timer = window.setTimeout(onClose, 1000);
    return () => window.clearTimeout(timer);
  }, [alert, isConfirm, onClose]);

  return <div className="confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`confirm-dialog sweet-alert ${alert.type}`} role={isConfirm ? "alertdialog" : isSuccess ? "status" : "alert"} aria-modal={isConfirm || undefined} aria-labelledby="sweet-alert-title" aria-describedby="sweet-alert-description">
      <div className="confirm-icon"><Icon size={29} /></div>
      <h2 id="sweet-alert-title">{alert.title || (isSuccess ? "Berhasil!" : isConfirm ? "Konfirmasi" : "Terjadi Kesalahan")}</h2>
      <p id="sweet-alert-description">{alert.message}</p>
      {isConfirm && <div className="confirm-actions">
        <button className="button cancel-button" type="button" onClick={onClose}><X size={15} /> Batal</button>
        <button className="button danger-button" type="button" onClick={onConfirm}><Trash2 size={15} /> {alert.confirmText || "Ya, hapus"}</button>
      </div>}
    </section>
  </div>;
}

function Pagination({ meta, onChange }) {
  const [loadingPage, setLoadingPage] = useState(false);
  const start = meta.total ? (meta.page - 1) * meta.limit + 1 : 0;
  const end = Math.min(meta.page * meta.limit, meta.total);
  async function goToPage(page) {
    setLoadingPage(true);
    try { await onChange(page); }
    finally { setLoadingPage(false); }
  }
  return <div className="pagination" aria-busy={loadingPage}>
    <span>Menampilkan <strong>{start}–{end}</strong> dari <strong>{meta.total}</strong> data</span>
    <div>
      <button className="pagination-button" aria-label="Halaman sebelumnya" disabled={meta.page <= 1 || loadingPage} onClick={() => goToPage(meta.page - 1)}><ChevronLeft size={15} /><span>Sebelumnya</span></button>
      <span className="pagination-page-status">Halaman {meta.page} dari {meta.totalPages}</span>
      <button className="pagination-button" aria-label="Halaman selanjutnya" disabled={meta.page >= meta.totalPages || loadingPage} onClick={() => goToPage(meta.page + 1)}><span>Selanjutnya</span><ChevronRight size={15} /></button>
    </div>
  </div>;
}

function Modal({ modal, close, criteria, labels, selectedModelId, notify, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const item = modal.item;
  const [criterionInputType, setCriterionInputType] = useState(item?.inputType || "numeric");
  const [criterionOptions, setCriterionOptions] = useState(() => item?.options?.map((option) => ({
    id: option.id,
    label: option.label,
    score: String(option.score)
  })) || []);
  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      let path;
      let body;
      let method;
      if (modal.type === "alternative") {
        const evaluations = criteria.map((criterion) => criterion.inputType === "enum"
          ? { criterion: criterion.id_kriteria, optionId: form.get(`evaluation-${criterion.id_kriteria}`) }
          : { criterion: criterion.id_kriteria, value: Number(form.get(`evaluation-${criterion.id_kriteria}`)) });
        path = item ? `/alternatives/${item._id}` : "/alternatives";
        method = item ? "PUT" : "POST";
        body = {
          modelId: selectedModelId,
          name: form.get("name"), description: form.get("description"), evaluations
        };
      } else if (modal.type === "criterion") {
        path = item ? `/criteria/${item.id_kriteria}` : "/criteria";
        method = item ? "PATCH" : "POST";
        const inputType = criterionInputType;
        body = {
          modelId: selectedModelId,
          name: form.get("name"),
          unit: form.get("unit"),
          type: form.get("type"),
          inputType,
          options: inputType === "enum" ? criterionOptions.map((option) => ({
            id: option.id,
            label: option.label,
            score: Number(option.score)
          })) : []
        };
      } else {
        path = item ? `/users/${item.id_users}` : "/users";
        method = item ? "PATCH" : "POST";
        body = {
          username: form.get("username"),
          nama_lengkap: form.get("nama_lengkap"),
          email: form.get("email"),
          no_hp: form.get("no_hp"),
          password: form.get("password"),
          role: form.get("role")
        };
      }
      const saved = await request(path, { method, body: JSON.stringify(body) });
      if (!item && modal.onSaved) {
        await modal.onSaved(saved);
      } else {
        await reload();
      }
      notify("success", modal.type === "alternative" ? `Data alternatif berhasil ${item ? "diperbarui" : "ditambahkan"}.` : modal.type === "criterion" ? `Kriteria berhasil ${item ? "diperbarui" : "ditambahkan"}.` : `User berhasil ${item ? "diperbarui" : "ditambahkan"}.`);
      close();
    } catch (exception) {
      setError(exception.message);
    } finally {
      setBusy(false);
    }
  }
  const isAlternative = modal.type === "alternative";
  const isCriterion = modal.type === "criterion";
  const title = isAlternative ? item ? "Edit alternatif" : "Tambah alternatif baru" : isCriterion ? `${item ? "Edit" : "Tambah"} kriteria` : item ? "Edit user" : "Tambah user baru";
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="modal-card">  <div className="modal-heading"><div><span className="modal-icon">{isAlternative ? <Boxes size={18} /> : isCriterion ? <SlidersHorizontal size={18} /> : <Users size={18} />}</span><div><h2>{title}</h2><p>{isAlternative ? "Masukkan nama supplier, deskripsi (opsional), dan nilai setiap kriteria." : isCriterion ? "Kriteria akan digunakan untuk menghitung peringkat." : item ? "Ubah data user." : "Masukkan data user baru."}</p></div></div></div>
    <form onSubmit={submit}><div className="modal-body">{error && <div className="alert error">{error}</div>}
      {isAlternative ? <><div className="form-grid"><label className="wide-label">Nama {labels.singular.toLocaleLowerCase("id-ID")}<input name="name" defaultValue={item?.name} required maxLength="100" placeholder={`Contoh: ${labels.singular} A`} /></label><label className="wide-label">Deskripsi (opsional)<textarea name="description" defaultValue={item?.description} maxLength="1000" rows="3" placeholder="Informasi tambahan untuk membedakan alternatif" /></label></div><div className="evaluation-heading"><strong>Nilai evaluasi</strong><small>Isi angka atau pilih jawaban sesuai tipe setiap kriteria.</small></div>{criteria.map((criterion) => { const current = item?.evaluations?.find((entry) => String(evaluationCriterionId(entry)) === String(criterion.id_kriteria)); return <label className="evaluation-field" key={criterion.id_kriteria}><span>{criterion.name}<small>{criterion.type === "benefit" ? "Benefit · tinggi lebih baik" : "Cost · rendah lebih baik"}</small></span><div>{criterion.inputType === "enum" ? <select name={`evaluation-${criterion.id_kriteria}`} required defaultValue={current?.optionId || ""}><option value="" disabled>Pilih jawaban</option>{criterion.options.map((option) => <option key={option.id} value={option.id}>{option.label} · skor {formatCriterionScore(option.score)}</option>)}</select> : <input name={`evaluation-${criterion.id_kriteria}`} type="number" min="0.01" step="any" required defaultValue={current?.value ?? ""} placeholder="Nilai positif" />}<small>{criterion.unit}</small></div></label>; })}{!criteria.length && <div className="inline-empty">Manajer Pengadaan perlu menambahkan kriteria terlebih dahulu.</div>}</>
        : isCriterion ? <><div className="form-grid"><label className="wide-label">Nama kriteria<input name="name" defaultValue={item?.name} required placeholder="Contoh: Anti pecah" /></label><label>Satuan / keterangan<input name="unit" defaultValue={item?.unit} placeholder="Hari, rupiah, kondisi kemasan" /></label><label>Arah preferensi<select name="type" defaultValue={item?.type || "benefit"}><option value="benefit">Benefit · semakin tinggi semakin baik</option><option value="cost">Cost · semakin rendah semakin baik</option></select></label><label className="wide-label">Jenis jawaban<select name="inputType" value={criterionInputType} onChange={(event) => { const value = event.target.value; setCriterionInputType(value); if (value === "enum" && !criterionOptions.length) setCriterionOptions([{ id: "", label: "", score: "" }, { id: "", label: "", score: "" }]); }}><option value="numeric">Angka</option><option value="enum">Pilihan jawaban dengan skor</option></select></label></div>{criterionInputType === "enum" && <><div className="evaluation-heading"><strong>Daftar pilihan dan skor</strong><small>Minimal dua pilihan. Skor harus lebih dari 0 dan dipakai dalam perhitungan.</small></div>{criterionOptions.map((option, index) => <div className="pairwise-row" key={option.id || `new-${index}`}><label className="pairwise-name">Jawaban {index + 1}<input value={option.label} maxLength="100" required onChange={(event) => setCriterionOptions((current) => current.map((entry, row) => row === index ? { ...entry, label: event.target.value } : entry))} placeholder="Contoh: Iya" /></label><label className="pairwise-name">Skor<input type="number" value={option.score} min="0.000001" step="any" required onChange={(event) => setCriterionOptions((current) => current.map((entry, row) => row === index ? { ...entry, score: event.target.value } : entry))} placeholder="1.000" /></label>{index >= 2 && <button type="button" className="row-action user-action delete-action" aria-label={`Hapus opsi ${index + 1}`} onClick={() => setCriterionOptions((current) => current.filter((_, row) => row !== index))}><Trash2 size={14} /> Hapus</button>}</div>)}<button type="button" className="button success small-button" onClick={() => setCriterionOptions((current) => [...current, { id: "", label: "", score: "" }])}><Plus size={15} /> Tambah pilihan</button></>}</>
          : <div className="form-grid user-form-grid">
            <label>Username<input name="username" autoComplete="username" defaultValue={item?.username} required maxLength="100" placeholder="Username untuk login" /></label>
            <label>Nama lengkap<input name="nama_lengkap" defaultValue={item?.nama_lengkap} required maxLength="255" placeholder="Nama lengkap pengguna" /></label>
            <label>Email<input name="email" type="email" defaultValue={item?.email} required maxLength="100" placeholder="nama@perusahaan.id" /></label>
            <label>Nomor handphone<input name="no_hp" type="tel" inputMode="numeric" pattern="[0-9]{1,20}" defaultValue={item?.no_hp} required maxLength="20" placeholder="Nomor handphone" /></label>
            <label>Role akses<select name="role" defaultValue={item?.role || "Staf Pengadaan"}><option value="Admin">Admin</option><option value="Manajer Pengadaan">Manajer Pengadaan</option><option value="Staf Pengadaan">Staf Pengadaan</option></select></label>
            <label>Kata sandi
              <div className="password-field"><input name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" required={!item} minLength="8" maxLength="255" placeholder="Minimal 8 karakter" /><button className="password-toggle" type="button" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
              {item && <small className="user-password-hint">Kosongkan jika tidak ingin mengganti kata sandi.</small>}
            </label>
          </div>}
    </div><div className="modal-footer"><button type="button" className="button cancel-button" onClick={close} disabled={busy}><X size={15} /> Batal</button><button className={`button ${item ? "warning" : "success"}`} disabled={busy || (isAlternative && !criteria.length)}><Check size={15} /> {modal.type === "user" ? item ? "Simpan Perubahan" : "Simpan user" : isCriterion && item ? "Simpan Perubahan" : isAlternative ? item ? "Simpan Perubahan" : "Simpan Alternatif" : item ? "Simpan perubahan" : "Simpan"}</button></div></form>
  </section></div>;
}

export default App;
