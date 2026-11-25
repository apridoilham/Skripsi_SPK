import { useEffect, useState } from "react";
import {
  Activity, Award, ChevronLeft, Download, Eye, Trash2
} from "lucide-react";

export function laporanView({
  page,
  history,
  calculationId,
  model,
  labels,
  onBack,
  onSelectReport,
  onOpenReport,
  onDeleteReport,
  onCalculate,
  confirmAction,
  notify,
  PageHeading,
  EmptyState,
  RankingTable,
  formatWibDateTime
}) {
  const [selectedReport, setSelectedReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);

  useEffect(() => {
    let active = true;
    if (page !== "report-detail" || !calculationId) return undefined;
    setLoadingReport(true);
    onSelectReport(calculationId).then((report) => {
      if (active) setSelectedReport(report);
    }).catch((error) => {
      if (!active) return;
      notify("error", error.message);
      setSelectedReport(null);
    }).finally(() => {
      if (active) setLoadingReport(false);
    });
    return () => { active = false; };
  }, [page, calculationId, onSelectReport, notify]);

  function downloadCsv() {
    if (!selectedReport?.rankings?.length) return;
    const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const criteria = selectedReport.reportCriteria || [];
    const alternatives = selectedReport.reportAlternatives || [];
    const rows = [
      ["Laporan Hasil SPK"],
      ["Nama seleksi", model.name],
      ["Objek yang dinilai", labels.plural],
      ["Tanggal perhitungan", formatWibDateTime(selectedReport.createdAt)],
      [],
      ["Bobot Kriteria Fuzzy AHP"],
      ["Kriteria", "Arah", "Bobot", "Persentase"],
      ...(criteria.length
        ? criteria.map((criterion) => {
            const weightVal = criterion.weight || selectedReport.weights?.find((w) => (w.criterion?.toString() === criterion.criterion?.toString()) || w.name === criterion.name)?.weight || 0;
            return [criterion.name, criterion.type, weightVal, `${(weightVal * 100).toFixed(2)}%`];
          })
        : selectedReport.weights.map((weight) => [weight.name, "", weight.weight, `${(weight.weight * 100).toFixed(2)}%`])),
      [],
      ["Matriks Nilai Alternatif"],
      ["Peringkat", "Nama Alternatif", ...criteria.map((criterion) => criterion.name), "Skor TOPSIS"],
      ...selectedReport.rankings.map((ranking) => {
        const alternative = alternatives.find((entry) => entry.alternativeId === ranking.alternativeId);
        const values = criteria.map((criterion) => {
          const evaluation = alternative?.evaluations.find((entry) => entry.criterion === criterion.criterion);
          return evaluation ? `${evaluation.optionLabel ? `${evaluation.optionLabel} · ` : ""}${evaluation.value}` : "";
        });
        return [ranking.rank, ranking.alternative, ...values, `${(ranking.score * 100).toFixed(2)}%`];
      }),
      [],
      ["Hasil Peringkat"],
      ["Peringkat", "Nama Alternatif", "Skor TOPSIS"],
      ...selectedReport.rankings.map((ranking) => [ranking.rank, ranking.alternative, `${(ranking.score * 100).toFixed(2)}%`])
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(quote).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `hasil-perhitungan-${model.name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (page === "report") {
    if (!model) return <section className="panel"><EmptyState icon={Award} title="Belum ada penilaian" body="Laporan akan tersedia setelah Manajer membuat penilaian dan menjalankan perhitungannya." /></section>;
    return <>
      <PageHeading title="Laporan Hasil SPK" description={`Riwayat perhitungan untuk penilaian “${model.name}” (${labels.plural}).`} />
      {history.length ? <section className="panel table-panel report-history">
        <div className="toolbar"><h2>Riwayat perhitungan</h2><span>{history.length} perhitungan</span></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>PENILAIAN</th><th>TANGGAL & WAKTU</th><th>JUMLAH ALTERNATIF</th><th>JUMLAH KRITERIA</th><th>REKOMENDASI</th><th>AKSI</th></tr></thead><tbody>{history.map((report) => <tr key={report._id}>
          <td>{model.name}<br /><span className="report-model-kind">{labels.plural}</span></td>
          <td>{formatWibDateTime(report.createdAt)}</td>
          <td>{report.rankings?.length || 0}</td>
          <td>{report.criterionCount ?? report.reportCriteria?.length ?? report.weights?.length ?? 0}</td>
          <td>{report.rankings?.[0]?.alternative || "—"}</td>
          <td><div className="report-history-actions"><button className="button secondary small-button" onClick={() => onOpenReport(report._id)}><Eye size={14} /> Lihat hasil perhitungan</button><button className="row-action user-action delete-action" aria-label={`Hapus perhitungan ${formatWibDateTime(report.createdAt)}`} title="Hapus rekaman perhitungan" onClick={() => confirmAction({ title: "Hapus rekaman perhitungan?", message: "Penghapusan hanya menghapus riwayat perhitungan ini dan tidak mengubah kriteria atau alternatif.", onConfirm: () => onDeleteReport(report._id) })}><Trash2 size={15} /> Hapus</button></div></td>
        </tr>)}</tbody></table></div>
      </section> : <section className="panel results-empty"><EmptyState icon={Award} title="Belum ada riwayat perhitungan" body="Jalankan perhitungan untuk menyimpan hasil beserta tanggal, peringkat, bobot, dan nilai alternatif per kriteria." action={<button className="button primary small-button" onClick={onCalculate}><Activity size={15} /> Buka Perhitungan SPK</button>} /></section>}
    </>;
  }

  return <>
    <PageHeading title="Hasil Perhitungan" description={model ? `Penilaian “${model.name}” untuk ${labels.plural.toLocaleLowerCase("id-ID")}.` : "Pratinjau laporan perhitungan SPK"} action={<><button className="button secondary print-hide" onClick={onBack}><ChevronLeft size={16} /> Kembali ke riwayat</button>{selectedReport?.rankings?.length ? <><button className="button secondary print-hide" onClick={() => window.print()}><Download size={16} /> Unduh PDF</button><button className="button success print-hide" onClick={downloadCsv}><Download size={16} /> Ekspor Excel (CSV)</button></> : null}</>} />
    {selectedReport?.rankings?.length ? <>
      <section className="panel report-context"><small>NAMA PENILAIAN / SELEKSI</small><strong>{model?.name || "Penilaian tidak tersedia"}</strong><span>Jenis objek yang dinilai: {labels.plural}</span></section>
      <section className="panel report-summary">
        <div><small>TANGGAL PERHITUNGAN (WIB)</small><strong>{formatWibDateTime(selectedReport.createdAt, { dateStyle: "long", timeStyle: "short" })}</strong></div>
        <div><small>JUMLAH ALTERNATIF</small><strong>{selectedReport.rankings.length}</strong></div>
        <div><small>REKOMENDASI TERATAS</small><strong>{selectedReport.rankings[0].alternative}</strong></div>
      </section>
      <section className="panel report-section"><div className="panel-heading"><h2>Bobot kriteria Fuzzy AHP</h2></div><div className="table-scroll"><table className="data-table"><thead><tr><th>KRITERIA</th><th>ARAH</th><th>BOBOT</th><th>PERSENTASE</th></tr></thead><tbody>{(selectedReport.reportCriteria?.length ? selectedReport.reportCriteria : selectedReport.weights).map((criterion) => {
        const weightVal = criterion.weight || selectedReport.weights?.find((w) => (w.criterion?.toString() === criterion.criterion?.toString()) || w.name === criterion.name)?.weight || 0;
        return <tr key={criterion.criterion}><td>{criterion.name}</td><td>{criterion.type === "benefit" ? "Benefit" : criterion.type === "cost" ? "Cost" : "—"}</td><td>{weightVal.toFixed(6)}</td><td>{(weightVal * 100).toFixed(2)}%</td></tr>;
      })}</tbody></table></div></section>
      <section className="panel report-section"><div className="panel-heading"><h2>Nilai setiap alternatif berdasarkan kriteria</h2></div>{selectedReport.reportAlternatives?.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>PERINGKAT</th><th>NAMA ALTERNATIF</th>{selectedReport.reportCriteria.map((criterion) => <th key={criterion.criterion}>{criterion.name}</th>)}<th>SKOR TOPSIS</th></tr></thead><tbody>{selectedReport.rankings.map((ranking) => { const alternative = selectedReport.reportAlternatives.find((entry) => entry.alternativeId === ranking.alternativeId); return <tr key={ranking.alternativeId}><td>{ranking.rank}</td><td>{ranking.alternative}</td>{selectedReport.reportCriteria.map((criterion) => { const evaluation = alternative?.evaluations.find((entry) => entry.criterion === criterion.criterion); return <td key={criterion.criterion}>{evaluation ? `${evaluation.optionLabel ? `${evaluation.optionLabel} · ` : ""}${evaluation.value}${criterion.unit ? ` ${criterion.unit}` : ""}` : "—"}</td>; })}<td>{(ranking.score * 100).toFixed(2)}%</td></tr>; })}</tbody></table></div> : <div className="inline-empty report-legacy-note">Rincian nilai tiap kriteria tidak tersedia untuk perhitungan lama.</div>}</section>
      <section className="panel report-section"><div className="panel-heading"><h2>Peringkat alternatif</h2></div><RankingTable rankings={selectedReport.rankings} labels={{ singular: "Alternatif" }} /></section>
    </> : !loadingReport && <section className="panel"><EmptyState icon={Award} title="Hasil perhitungan tidak tersedia" body="Kembali ke riwayat dan pilih perhitungan yang tersedia." action={<button className="button secondary small-button" onClick={onBack}><ChevronLeft size={15} /> Kembali ke riwayat</button>} /></section>}
  </>;
}
