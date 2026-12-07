import { Boxes, Pencil, Plus, Trash2 } from "lucide-react";

function evaluationCriterionId(evaluation) {
  const criterion = evaluation.criterion;
  if (criterion && typeof criterion === "object") {
    return criterion.id_kriteria || criterion._id || criterion.id || "";
  }
  return criterion ?? "";
}

function formatCriterionScore(value) {
  const number = Number(value);
  return Number.isFinite(number) ? (Number.isInteger(number) ? String(number) : number.toFixed(3)) : "0";
}

export function alternatifView({
  data, selectedModel, loadPage, notify, confirmAction,
  reload, setModal, request, PageHeading, EmptyState, Pagination
}) {
  function openAddAlternative() {
    setModal({
      type: "alternative",
      onSaved: async () => {
        const nextPage = Math.ceil((data.alternativesMeta.total + 1) / data.alternativesMeta.limit);
        await loadPage(nextPage);
      }
    });
  }

  function remove(alternative) {
    confirmAction({
      title: "Yakin Hapus?",
      message: `Alternatif “${alternative.name}” akan dihapus dari Seleksi Supplier.`,
      confirmText: "OK",
      onConfirm: async () => {
        try {
          await request(`/alternatives/${alternative._id}?modelId=${encodeURIComponent(selectedModel._id)}`, { method: "DELETE" });
          notify("success", "Data alternatif berhasil dihapus.");
          await reload();
        } catch (error) {
          notify("error", error.message);
        }
      }
    });
  }

  if (!selectedModel) {
    return <section className="panel"><EmptyState icon={Boxes} title="Penilaian Seleksi Supplier belum tersedia" body="Hubungi Manajer Pengadaan untuk menyiapkan kriteria Seleksi Supplier." /></section>;
  }

  return <>
    <PageHeading title="Kelola Data Alternatif" description="Seleksi Supplier · Tambahkan nama supplier satu per satu." action={<button className="button success" onClick={openAddAlternative}><Plus size={16} /> Tambah</button>} />
    <div className="panel table-panel">
      <div className="toolbar"><h2>Daftar alternatif</h2><span>{data.alternativesMeta.total} alternatif</span></div>
      {data.alternatives.length ? <>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>ID ALTERNATIF</th><th>NAMA SUPPLIER</th><th>DESKRIPSI</th>{data.criteria.map((criterion) => <th key={criterion.id_kriteria}>{criterion.name.toUpperCase()}</th>)}<th>AKSI</th></tr></thead>
            <tbody>{data.alternatives.map((alternative) => <tr key={alternative._id}>
              <td>{alternative.id_alternatives}</td>
              <td>{alternative.name}</td>
              <td>{alternative.description || "—"}</td>
              {data.criteria.map((criterion) => {
                const evaluation = alternative.evaluations.find((entry) =>
                  String(evaluationCriterionId(entry)) === String(criterion.id_kriteria)
                );
                return <td key={criterion.id_kriteria}>{evaluation ? (evaluation.optionLabel ? `${evaluation.optionLabel} (${formatCriterionScore(evaluation.value)})` : evaluation.value) : "—"}</td>;
              })}
              <td><div className="action-buttons">
                <button className="row-action user-action edit-action" aria-label={`Edit ${alternative.name}`} onClick={() => setModal({ type: "alternative", item: alternative })}><Pencil size={14} /> Edit</button>
                <button className="row-action user-action delete-action" aria-label={`Hapus ${alternative.name}`} onClick={() => remove(alternative)}><Trash2 size={15} /> Hapus</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <Pagination meta={data.alternativesMeta} onChange={loadPage} />
      </> : <EmptyState icon={Boxes} title="Belum ada supplier" body="Tambahkan data supplier pertama untuk Seleksi Supplier. Jumlah supplier bertambah otomatis setiap data disimpan." action={<button className="button success small-button" onClick={openAddAlternative}><Plus size={15} /> Tambah</button>} />}
    </div>
  </>;
}
