import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";

export function UsersView({ users, meta, loadPage, notify, confirmAction, reload, setModal, request }) {
  function deleteUser(user) {
    confirmAction({
      title: "Yakin Hapus?",
      message: `Apakah Anda yakin ingin menghapus akun ${user.nama_lengkap}?`,
      confirmText: "OK",
      onConfirm: async () => {
        try {
          await request(`/users/${user.id_users}`, { method: "DELETE" });
          notify("success", `Akun ${user.nama_lengkap} berhasil dihapus.`);
          await reload();
        } catch (error) { notify("error", error.message); }
      }
    });
  }

  return <>
    <PageHeading title="Kelola Data User" description="Lihat, tambah, ubah, atau hapus akun pengguna." action={<button className="button success" onClick={() => setModal({
      type: "user",
      onSaved: async () => {
        const nextPage = Math.ceil((meta.total + 1) / meta.limit);
        await loadPage(nextPage);
      }
    })}><Plus size={16} /> Tambah</button>} />
    <section className="panel table-panel"><div className="toolbar"><h2>Daftar user ({meta.total})</h2></div>
      <div className="table-scroll"><table className="data-table supplier-table"><thead><tr><th>ID USER</th><th>USERNAME</th><th>NAMA LENGKAP</th><th>EMAIL</th><th>NO HP</th><th>ROLE AKSES</th><th>AKSI</th></tr></thead><tbody>{users.map((item) => <tr key={item.id_users}><td>{item.id_users}</td><td>{item.username}</td><td>{item.nama_lengkap}</td><td>{item.email}</td><td>{item.no_hp}</td><td>{item.role}</td><td><div className="action-buttons"><button className="row-action user-action edit-action" onClick={() => setModal({ type: "user", item })} aria-label={`Edit ${item.nama_lengkap}`} title="Edit"><Pencil size={14} /> Edit</button><button className="row-action delete-action user-action" onClick={() => deleteUser(item)} aria-label={`Hapus ${item.nama_lengkap}`} title="Hapus"><Trash2 size={14} /> Hapus</button></div></td></tr>)}</tbody></table></div><Pagination meta={meta} onChange={(page) => loadPage(page)} />
    </section>
  </>;
}

export const usersView = UsersView;

function PageHeading({ title, description, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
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
      <button className="pagination-button" aria-label="Halaman selanjutnya" disabled={meta.page >= meta.totalPages || loadingPage} onClick={() => goToPage(meta.page + 1)}><ChevronRight size={15} /><span>Selanjutnya</span></button>
    </div>
  </div>;
}
