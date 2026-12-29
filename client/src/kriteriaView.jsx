import { useEffect, useState } from "react";
import {
  Activity, Check, CircleHelp, Plus, Pencil, SlidersHorizontal, Trash2
} from "lucide-react";

const pairwiseScale = [
  { grade: 1, meaning: "Sama penting", values: [1, 1, 1] },
  { grade: 2, meaning: "Di antara sama dan sedikit lebih penting", values: [1, 2, 3] },
  { grade: 3, meaning: "Sedikit lebih penting", values: [1, 3, 5] },
  { grade: 4, meaning: "Di antara sedikit dan lebih penting", values: [2, 4, 6] },
  { grade: 5, meaning: "Lebih penting", values: [3, 5, 7] },
  { grade: 6, meaning: "Di antara lebih dan sangat penting", values: [4, 6, 8] },
  { grade: 7, meaning: "Sangat penting", values: [5, 7, 9] },
  { grade: 8, meaning: "Di antara sangat dan mutlak penting", values: [6, 8, 9] },
  { grade: 9, meaning: "Mutlak lebih penting", values: [7, 9, 9] }
];

function findPairJudgment(source, target) {
  return source.pairwise?.find((pair) =>
    (pair.criterion?._id || pair.criterion)?.toString() === target.id_kriteria.toString()
  )?.judgment;
}

function getPairSelection(source, target, drafts) {
  const key = `${source.id_kriteria}:${target.id_kriteria}`;
  if (drafts[key]) return drafts[key];
  const forward = findPairJudgment(source, target);
  if (forward !== undefined) return { preferredId: source.id_kriteria, grade: forward };
  const reverse = findPairJudgment(target, source);
  if (reverse !== undefined) return { preferredId: target.id_kriteria, grade: reverse };
  return { preferredId: source.id_kriteria, grade: 1 };
}

function getMatrixValues(criteria, rowIndex, columnIndex, drafts) {
  if (rowIndex === columnIndex) return [1, 1, 1];
  const sourceIndex = Math.min(rowIndex, columnIndex);
  const targetIndex = Math.max(rowIndex, columnIndex);
  const source = criteria[sourceIndex];
  const target = criteria[targetIndex];
  const selection = getPairSelection(source, target, drafts);
  const values = pairwiseScale.find(({ grade }) => grade === selection.grade)?.values || [1, 1, 1];
  const sourcePreferred = selection.preferredId === source.id_kriteria;
  const direct = rowIndex === sourceIndex ? sourcePreferred : !sourcePreferred;
  return direct ? values : values.map((value) => 1 / value).reverse();
}

function formatMatrixValue(value) {
  if (value === 1) return "1";
  if (value > 0 && value < 1) {
    const denominator = Math.round(1 / value);
    if (Math.abs(value - 1 / denominator) < 1e-10) return `1/${denominator}`;
  }
  return String(value);
}

function formatFullValue(value) {
  return Number.isFinite(Number(value)) ? String(Number(value)) : "0";
}

function formatRoundedThree(value) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(3) : "0.000";
}

export function kriteriaView({
  selectedModel, criteria, savedWeights, onCreateDefaultModel, notify,
  confirmAction, reload, setModal, request, PageHeading, EmptyState
}) {
  const [draftJudgments, setDraftJudgments] = useState({});
  const [savingJudgments, setSavingJudgments] = useState({});
  const [weightPreview, setWeightPreview] = useState(null);
  const [calculatingWeights, setCalculatingWeights] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [creatingModel, setCreatingModel] = useState(false);
  useEffect(() => setWeightPreview(null), [criteria]);

  if (!selectedModel) return <section className="panel"><EmptyState icon={SlidersHorizontal} title="Siapkan Seleksi Supplier" body="Penilaian utama belum tersedia. Siapkan satu kali untuk mulai mengelola kriteria, alternatif, perhitungan, dan laporan supplier." action={<button className="button success small-button" disabled={creatingModel} onClick={async () => { setCreatingModel(true); try { await onCreateDefaultModel(); } finally { setCreatingModel(false); } }}><Plus size={15} /> Siapkan Seleksi Supplier</button>} /></section>;

  async function deleteCriterion(criterion) {
    confirmAction({
      title: "Yakin Hapus?",
      message: `Kriteria “${criterion.name}” dan nilai alternatif yang terkait akan dihapus.`,
      confirmText: "OK",
      onConfirm: async () => {
        try {
          await request(`/criteria/${criterion.id_kriteria}?modelId=${encodeURIComponent(selectedModel._id)}`, { method: "DELETE" });
          notify("success", "Kriteria berhasil dihapus.");
          await reload();
        } catch (error) {
          notify("error", error.message);
        }
      }
    });
  }

  async function setJudgment(source, target, preferred, judgment) {
    const pairKey = `${source.id_kriteria}:${target.id_kriteria}`;
    setWeightPreview(null);
    setDraftJudgments((current) => ({
      ...current,
      [pairKey]: { preferredId: preferred.id_kriteria, grade: Number(judgment) }
    }));
    setSavingJudgments((current) => ({ ...current, [pairKey]: true }));
    try {
      await request(`/criteria/${preferred.id_kriteria}/pairwise`, {
        method: "PUT",
        body: JSON.stringify({
          modelId: selectedModel._id,
          criterionId: preferred.id_kriteria === source.id_kriteria ? target.id_kriteria : source.id_kriteria,
          judgment: Number(judgment)
        })
      });
      await reload();
      notify("success", "Perbandingan kriteria berhasil disimpan.");
    } catch (error) {
      setDraftJudgments((current) => {
        const next = { ...current };
        delete next[pairKey];
        return next;
      });
      notify("error", error.message);
    } finally {
      setSavingJudgments((current) => ({ ...current, [pairKey]: false }));
    }
  }

  async function previewWeights() {
    setCalculatingWeights(true);
    try {
      setWeightPreview(await request("/criteria/weights/preview", {
        method: "POST",
        body: JSON.stringify({ modelId: selectedModel._id })
      }));
    } catch (error) {
      notify("error", error.message);
    } finally {
      setCalculatingWeights(false);
    }
  }

  async function saveWeights() {
    setSavingWeights(true);
    try {
      await request("/criteria/weights", {
        method: "POST",
        body: JSON.stringify({ modelId: selectedModel._id })
      });
      setWeightPreview(null);
      await reload();
      notify("success", "Bobot kriteria berhasil disimpan.");
    } catch (error) {
      notify("error", error.message);
    } finally {
      setSavingWeights(false);
    }
  }

  return <>
    <PageHeading title="Kelola Data Kriteria" description="Seleksi Supplier · Atur kriteria untuk menilai supplier." action={<button className="button success" onClick={() => setModal({ type: "criterion" })}><Plus size={16} /> Tambah kriteria</button>} />
    <div className="method-strip"><div><strong>Alur singkat</strong><p>Tambahkan kriteria → isi perbandingan → hitung dan simpan bobot. Setelah itu Staf dapat memasukkan supplier untuk dinilai.</p></div></div>
    <section className="panel criteria-management"><div className="panel-heading"><h2>Daftar kriteria ({criteria.length})</h2></div>
      {criteria.length ? <div className="criterion-cards">{criteria.map((criterion) => <div className="criterion-card" key={criterion.id_kriteria}><div className="criterion-main"><strong>{criterion.name}</strong><small>{criterion.inputType === "enum" ? `Pilihan jawaban · ${criterion.options?.length || 0} opsi` : criterion.unit || "Tanpa satuan"} · {criterion.type === "benefit" ? "Benefit" : "Cost"}</small></div><button className="row-action user-action edit-action" onClick={() => setModal({ type: "criterion", item: criterion })} aria-label={`Edit ${criterion.name}`}><Pencil size={14} /> Edit</button><button className="row-action user-action delete-action" onClick={() => deleteCriterion(criterion)} aria-label={`Hapus ${criterion.name}`}><Trash2 size={15} /> Hapus</button></div>)}</div> : <EmptyState icon={SlidersHorizontal} title="Belum ada kriteria" body="Tambahkan minimal dua kriteria untuk menghitung peringkat." action={<button className="button success small-button" onClick={() => setModal({ type: "criterion" })}><Plus size={15} /> Tambah kriteria</button>} />}
    </section>
    <section className="panel weight-management"><div className="panel-heading"><div><h2>Bobot Fuzzy AHP</h2><p>Hitung dan simpan bobot agar dapat digunakan untuk perangkingan alternatif.</p></div><div className="weight-actions"><button className="button success" onClick={previewWeights} disabled={criteria.length < 2 || calculatingWeights || savingWeights}><Activity size={15} /> Hitung bobot kriteria</button>{weightPreview && <button className="button primary" onClick={saveWeights} disabled={savingWeights || calculatingWeights}><Check size={15} /> Simpan bobot kriteria</button>}</div></div>
      {savedWeights.isCurrent && !weightPreview && <div className="weight-status saved"><Check size={16} /><span>Bobot sudah tersimpan dan siap digunakan untuk perhitungan alternatif.</span></div>}
      {!savedWeights.isCurrent && <div className="weight-status stale"><CircleHelp size={16} /><span>Bobot belum tersimpan atau perbandingan kriteria berubah. Hitung lalu simpan bobot terbaru.</span></div>}
      {weightPreview && <div className="weight-preview-details">
        <div className="table-scroll"><table className="data-table weight-preview-table"><thead><tr><th>KRITERIA</th><th>NILAI d'</th><th>BOBOT PRIORITAS</th><th>PEMBULATAN 3 ANGKA</th></tr></thead><tbody>{weightPreview.weights.map((item) => <tr key={item.criterion}><td>{item.name}</td><td>{formatFullValue(item.dPrime ?? item.weight)}</td><td>{formatFullValue(item.weight)}</td><td>{formatRoundedThree(item.weight)}</td></tr>)}</tbody><tfoot><tr><th colSpan="3">Total bobot</th><th>{formatRoundedThree(weightPreview.weights.reduce((sum, item) => sum + item.weight, 0))}</th></tr></tfoot></table><p className="weight-method-note">Nilai d' adalah nilai minimum degree of possibility pada tiap baris, sesuai metode Fuzzy AHP Chang's Extent.</p></div>
        {weightPreview.details && <>
          <div className="weight-detail-section">
            <h3>Matriks perbandingan TFN</h3>
            <div className="table-scroll"><table className="data-table weight-preview-table"><thead><tr><th>KRITERIA</th>{criteria.map((criterion) => <th key={criterion.id_kriteria}>{criterion.name}<small> L / M / U</small></th>)}</tr></thead><tbody>{criteria.map((criterion, rowIndex) => <tr key={criterion.id_kriteria}><td><strong>{criterion.name}</strong></td>{weightPreview.details.matrix[rowIndex].map((value, columnIndex) => <td key={criteria[columnIndex].id_kriteria}>{value.map(formatFullValue).join(" / ")}</td>)}</tr>)}</tbody></table></div>
          </div>
          <div className="weight-detail-section">
            <h3>Jumlah baris dan fuzzy synthetic extent</h3>
            <div className="table-scroll"><table className="data-table weight-preview-table"><thead><tr><th>KRITERIA</th><th>Total L</th><th>Total M</th><th>Total U</th><th>S (l, m, u)</th></tr></thead><tbody>{criteria.map((criterion, index) => <tr key={criterion.id_kriteria}><td>{criterion.name}</td>{weightPreview.details.rowSums[index].map((value, columnIndex) => <td key={columnIndex}>{formatFullValue(value)}</td>)}<td>{weightPreview.details.syntheticExtents[index].map(formatFullValue).join(" / ")}</td></tr>)}</tbody></table></div>
          </div>
          <div className="weight-detail-section">
            <h3>Degree of possibility</h3>
            <div className="table-scroll"><table className="data-table weight-preview-table"><thead><tr><th>V(Si ≥ Sj)</th>{criteria.map((criterion) => <th key={criterion.id_kriteria}>{criterion.name}</th>)}</tr></thead><tbody>{criteria.map((criterion, rowIndex) => <tr key={criterion.id_kriteria}><td><strong>{criterion.name}</strong></td>{weightPreview.details.possibilityMatrix[rowIndex].map((value, columnIndex) => <td key={criteria[columnIndex].id_kriteria}>{formatFullValue(value)}</td>)}</tr>)}</tbody></table></div>
          </div>
          <div className="weight-detail-section">
            <h3>Nilai d′ dan normalisasi bobot</h3>
            <div className="table-scroll"><table className="data-table weight-preview-table"><thead><tr><th>KRITERIA</th><th>d′ (V minimum)</th><th>BOBOT NORMAL</th></tr></thead><tbody>{weightPreview.weights.map((item) => <tr key={item.criterion}><td>{item.name}</td><td>{formatFullValue(item.dPrime)}</td><td>{formatFullValue(item.weight)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th>{formatFullValue(weightPreview.details.total)}</th><th>{formatFullValue(weightPreview.weights.reduce((sum, item) => sum + item.weight, 0))}</th></tr></tfoot></table></div>
          </div>
        </>}
      </div>}
      {!weightPreview && savedWeights.isCurrent && <div className="table-scroll"><table className="data-table weight-preview-table"><thead><tr><th>KRITERIA</th><th>BOBOT PRIORITAS TERSIMPAN</th><th>PEMBULATAN 3 ANGKA</th></tr></thead><tbody>{savedWeights.weights.map((item) => <tr key={item.criterion}><td>{item.name}</td><td>{formatFullValue(item.weight)}</td><td>{formatRoundedThree(item.weight)}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="panel pairwise-panel"><div className="panel-heading"><h2>Perbandingan kriteria</h2><span>{criteria.length > 1 ? `${criteria.length * (criteria.length - 1) / 2} soal · ` : ""}Skala 1–9</span></div>
      {criteria.length > 1 ? <><p className="pairwise-description">Pilih kriteria yang lebih penting dan tingkat kepentingannya. Matriks TFN di kanan akan mengikuti pilihan Anda, termasuk nilai kebalikannya.</p>
        <div className="pairwise-workspace"><div className="pairwise-controls"><div className="pairwise-list">{criteria.map((source, row) => criteria.slice(row + 1).map((target, offset) => {
          const questionNumber = row * (2 * criteria.length - row - 1) / 2 + offset + 1;
          const pairKey = `${source.id_kriteria}:${target.id_kriteria}`;
          const { preferredId, grade: selectedGrade } = getPairSelection(source, target, draftJudgments);
          const preferred = preferredId === target.id_kriteria ? target : source;
          const radioName = `pairwise-${source.id_kriteria}-${target.id_kriteria}`;
          return <div className="pairwise-item" key={pairKey}>
            <div className="pairwise-heading"><span className="pairwise-number">{questionNumber}</span><strong>{source.name}</strong><span className="pairwise-vs">vs.</span><strong>{target.name}</strong></div>
            <fieldset className="judgment-options" disabled={savingJudgments[pairKey]} aria-label={`Soal ${questionNumber}: bandingkan ${source.name} dan ${target.name}`}>
              <legend>Pilih kriteria yang lebih penting</legend>
              <div className="direction-options">{[source, target].map((criterion) => <label className={`direction-option ${preferredId === criterion.id_kriteria ? "selected" : ""}`} key={criterion.id_kriteria}><input type="radio" name={`${radioName}-direction`} checked={preferredId === criterion.id_kriteria} onChange={() => setJudgment(source, target, criterion, selectedGrade)} /><span>{criterion.name}</span><small>lebih penting</small></label>)}</div>
              <div className="scale-options"><span className="scale-label">Tingkat kepentingan</span><div className="judgment-levels">{pairwiseScale.map(({ grade, meaning, values }) => <label className="judgment-option" key={grade} title={`${meaning} · TFN (${values.join(", ")})`}><input type="radio" name={`${radioName}-grade`} checked={selectedGrade === grade} onChange={() => setJudgment(source, target, preferred, grade)} aria-label={`Skala ${grade}: ${meaning}, TFN (${values.join(", ")})`} /><span className="judgment-grade">{grade}</span><span className="judgment-tfn">{values.join(", ")}</span></label>)}</div><div className="scale-ends"><span>Sama penting</span><span>Mutlak lebih penting</span></div></div>
            </fieldset>
          </div>;
        }))}</div></div>
          <aside className="matrix-preview panel" aria-live="polite"><div className="panel-heading"><h3>Preview matriks TFN</h3><span>Berubah otomatis</span></div><p className="matrix-description">Diagonal bernilai 1. Nilai di sisi berlawanan adalah TFN kebalikan.</p><div className="matrix-scroll"><table className="tfn-matrix"><thead><tr><th className="matrix-corner" rowSpan="2">Kriteria</th>{criteria.map((criterion) => <th className="matrix-group" colSpan="3" key={criterion.id_kriteria}>{criterion.name}</th>)}</tr><tr>{criteria.flatMap((criterion) => ["L", "M", "U"].map((part) => <th className="matrix-part" key={`${criterion.id_kriteria}-${part}`}>{part}</th>))}</tr></thead><tbody>{criteria.map((rowCriterion, rowIndex) => <tr key={rowCriterion.id_kriteria}><th className="matrix-row-name">{rowCriterion.name}</th>{criteria.flatMap((columnCriterion, columnIndex) => { const values = getMatrixValues(criteria, rowIndex, columnIndex, draftJudgments); const isDiagonal = rowIndex === columnIndex; const selection = isDiagonal ? null : getPairSelection(criteria[Math.min(rowIndex, columnIndex)], criteria[Math.max(rowIndex, columnIndex)], draftJudgments); const isPreferred = !isDiagonal && selection.preferredId === rowCriterion.id_kriteria; const cellClass = isDiagonal ? "matrix-diagonal" : isPreferred ? "matrix-preferred" : "matrix-reciprocal"; return values.map((value, partIndex) => <td className={cellClass} key={`${columnCriterion.id_kriteria}-${partIndex}`}>{formatMatrixValue(value)}</td>); })}</tr>)}</tbody></table></div><div className="matrix-legend"><span><i className="matrix-key-preferred" /> TFN pilihan</span><span><i className="matrix-key-reciprocal" /> TFN kebalikan</span></div></aside>
        </div>
        <details className="tfn-reference"><summary>Lihat tabel acuan skala TFN</summary><div className="tfn-table-wrap"><table className="data-table tfn-table"><thead><tr><th>SKALA</th><th>TINGKAT PREFERENSI</th><th>TFN (L, M, U)</th><th>TFN KEBALIKAN</th></tr></thead><tbody>{pairwiseScale.map(({ grade, meaning, values }) => <tr key={grade}><td>{grade}</td><td>{meaning}</td><td>({values.join(", ")})</td><td>({values.every((value) => value === 1) ? "1, 1, 1" : values.map((_, index) => `1/${values[values.length - index - 1]}`).join(", ")})</td></tr>)}</tbody></table></div></details>
      </> : <div className="inline-empty">Tambahkan setidaknya dua kriteria untuk mengatur perbandingan.</div>}
    </section>
  </>;
}
