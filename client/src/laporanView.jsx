import { useEffect, useState } from "react";
import {
  Activity, Award, ChevronLeft, Download, Eye, Trash2
} from "lucide-react";

function formatTopsisScore(value) {
  return Number.isFinite(Number(value)) ? String(Number(value)) : "0";
}

function calculateTopsisDetails(selectedReport) {
  if (selectedReport?.topsisDetails?.distances?.length) {
    const stored = selectedReport.topsisDetails;
    const criteria = selectedReport.reportCriteria || [];
    const alternatives = selectedReport.reportAlternatives || [];
    return {
      criteria,
      alternatives,
      weights: criteria.map((criterion) => Number(criterion.weight
        ?? selectedReport.weights?.find((item) => item.criterion?.toString() === criterion.criterion?.toString())?.weight
        ?? 0)),
      denominators: stored.denominators || [],
      normalized: stored.normalized || [],
      weighted: stored.weighted || [],
      idealBest: stored.idealBest || [],
      idealWorst: stored.idealWorst || [],
      distances: stored.distances
    };
  }
  const criteria = selectedReport?.reportCriteria || [];
  const alternatives = selectedReport?.reportAlternatives || [];
  if (!criteria.length || !alternatives.length) return null;

  const weights = criteria.map((criterion) => Number(criterion.weight
    ?? selectedReport.weights?.find((item) => item.criterion?.toString() === criterion.criterion?.toString())?.weight
    ?? 0));

  const matrix = alternatives.map((alternative) => criteria.map((criterion) => {
    const evaluation = alternative.evaluations?.find((item) => item.criterion === criterion.criterion);
    return Number(evaluation?.value) || 0;
  }));

  const denominators = criteria.map((_, column) => Math.sqrt(
    matrix.reduce((sum, row) => sum + (Number(row[column]) || 0) ** 2, 0)
  ));
  const normalized = matrix.map((row) => row.map((value, column) =>
    denominators[column] ? value / denominators[column] : 0
  ));
  const weighted = normalized.map((row) => row.map((value, column) => value * (weights[column] || 0)));
  const idealBest = criteria.map((criterion, column) => {
    const values = weighted.map((row) => row[column]);
    return criterion.type === "benefit" ? Math.max(...values) : Math.min(...values);
  });
  const idealWorst = criteria.map((criterion, column) => {
    const values = weighted.map((row) => row[column]);
    return criterion.type === "benefit" ? Math.min(...values) : Math.max(...values);
  });
  const distances = alternatives.map((alternative, index) => {
    const distanceBest = Math.sqrt(weighted[index].reduce((sum, value, column) =>
      sum + (value - idealBest[column]) ** 2, 0
    ));
    const distanceWorst = Math.sqrt(weighted[index].reduce((sum, value, column) =>
      sum + (value - idealWorst[column]) ** 2, 0
    ));
    const totalDistance = distanceBest + distanceWorst;
    const preference = totalDistance === 0 ? 0.5 : distanceWorst / totalDistance;
    return { alternativeId: alternative.alternativeId, name: alternative.name, distanceBest, distanceWorst, preference };
  });

  return { criteria, alternatives, weights, normalized, weighted, idealBest, idealWorst, distances };
}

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

  const topsisDetails = selectedReport ? calculateTopsisDetails(selectedReport) : null;
  const topsisRankings = topsisDetails
    ? [...topsisDetails.distances]
        .sort((a, b) => b.preference - a.preference)
        .map((item, index) => ({
          alternativeId: item.alternativeId,
          alternative: item.name,
          score: item.preference,
          rank: index + 1
        }))
    : selectedReport?.rankings || [];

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
            return [criterion.name, criterion.type, formatTopsisScore(weightVal), formatTopsisScore(weightVal)];
          })
        : selectedReport.weights.map((weight) => [weight.name, "", formatTopsisScore(weight.weight), formatTopsisScore(weight.weight)])),
      [],
      ["Matriks Nilai Alternatif"],
      ["Peringkat", "Nama Alternatif", ...criteria.map((criterion) => criterion.name), "Skor TOPSIS"],
      ...selectedReport.rankings.map((ranking) => {
        const alternative = alternatives.find((entry) => entry.alternativeId === ranking.alternativeId);
        const values = criteria.map((criterion) => {
          const evaluation = alternative?.evaluations.find((entry) => entry.criterion === criterion.criterion);
          return evaluation ? `${evaluation.optionLabel ? `${evaluation.optionLabel} · ` : ""}${evaluation.value}` : "";
        });
        const preference = topsisRankings.find((item) => item.alternativeId === ranking.alternativeId)?.score ?? ranking.score;
        return [ranking.rank, ranking.alternative, ...values, formatTopsisScore(preference)];
      }),
      [],
      ["Hasil Peringkat"],
      ["Peringkat", "Nama Alternatif", "Skor TOPSIS"],
      ...topsisRankings.map((ranking) => [ranking.rank, ranking.alternative, formatTopsisScore(ranking.score)])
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
        <div><small>REKOMENDASI TERATAS</small><strong>{topsisRankings[0]?.alternative || selectedReport.rankings[0].alternative}</strong></div>
      </section>
      <section className="panel report-section"><div className="panel-heading"><h2>Bobot kriteria Fuzzy AHP</h2></div><div className="table-scroll"><table className="data-table"><thead><tr><th>KRITERIA</th><th>ARAH</th><th>NILAI BOBOT</th></tr></thead><tbody>{(selectedReport.reportCriteria?.length ? selectedReport.reportCriteria : selectedReport.weights).map((criterion) => {
        const weightVal = criterion.weight || selectedReport.weights?.find((w) => (w.criterion?.toString() === criterion.criterion?.toString()) || w.name === criterion.name)?.weight || 0;
        return <tr key={criterion.criterion}><td>{criterion.name}</td><td>{criterion.type === "benefit" ? "Benefit" : criterion.type === "cost" ? "Cost" : "—"}</td><td>{formatTopsisScore(weightVal)}</td></tr>;
      })}</tbody></table></div></section>
      <section className="panel report-section">
        <div className="panel-heading">
          <h2>Nilai setiap alternatif berdasarkan kriteria</h2>
          <span>{selectedReport.reportCriteria.length} kriteria</span>
        </div>
        {selectedReport.reportAlternatives?.length ? (
          <div className="table-scroll">
            <table className="data-table matrix-table">
              <thead>
                <tr>
                  <th className="matrix-rank">RANK</th>
                  <th className="matrix-alternative">ALTERNATIF</th>
                  {selectedReport.reportCriteria.map((criterion) => (
                    <th key={criterion.criterion}>
                      <span>{criterion.name}</span>
                      {criterion.unit && <small>{criterion.unit}</small>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selectedReport.rankings.map((ranking) => {
                  const alternative = selectedReport.reportAlternatives.find((entry) => entry.alternativeId === ranking.alternativeId);
                  return (
                    <tr key={ranking.alternativeId}>
                      <td className="matrix-rank"><span className="rank-badge">{ranking.rank}</span></td>
                      <td className="matrix-alternative"><strong>{ranking.alternative}</strong></td>
                      {selectedReport.reportCriteria.map((criterion) => {
                        const evaluation = alternative?.evaluations.find((entry) => entry.criterion === criterion.criterion);
                        return (
                          <td key={criterion.criterion}>
                            {evaluation ? (
                              <div className="matrix-value">
                                {evaluation.optionLabel && <strong>{evaluation.optionLabel}</strong>}
                                {evaluation.optionLabel
                                  ? <small>Nilai {evaluation.value}</small>
                                  : <strong>{evaluation.value}</strong>}
                              </div>
                            ) : <span className="matrix-empty">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="inline-empty report-legacy-note">Rincian nilai tiap kriteria tidak tersedia untuk perhitungan lama.</div>}
      </section>
      {topsisDetails && <>
        <section className="panel report-section">
          <div className="panel-heading"><h2>Matriks keputusan ternormalisasi (R)</h2></div>
          <div className="table-scroll"><table className="data-table topsis-table">
            <thead><tr><th>ALTERNATIF</th>{topsisDetails.criteria.map((criterion) => <th key={criterion.criterion}>{criterion.name}</th>)}</tr></thead>
            <tbody>{topsisDetails.alternatives.map((alternative, rowIndex) => (
              <tr key={alternative.alternativeId}><td><strong>{alternative.name}</strong></td>{topsisDetails.normalized[rowIndex].map((value, column) => <td key={topsisDetails.criteria[column].criterion}>{formatTopsisScore(value)}</td>)}</tr>
            ))}</tbody>
          </table></div>
        </section>
        <section className="panel report-section">
          <div className="panel-heading"><h2>Matriks ternormalisasi terbobot (Y)</h2></div>
          <div className="table-scroll"><table className="data-table topsis-table">
            <thead><tr><th>ALTERNATIF</th>{topsisDetails.criteria.map((criterion) => <th key={criterion.criterion}>{criterion.name}</th>)}</tr></thead>
            <tbody>{topsisDetails.alternatives.map((alternative, rowIndex) => (
              <tr key={alternative.alternativeId}><td><strong>{alternative.name}</strong></td>{topsisDetails.weighted[rowIndex].map((value, column) => <td key={topsisDetails.criteria[column].criterion}>{formatTopsisScore(value)}</td>)}</tr>
            ))}</tbody>
          </table></div>
        </section>
        <section className="panel report-section">
          <div className="panel-heading"><h2>Solusi ideal positif dan negatif</h2></div>
          <div className="table-scroll"><table className="data-table topsis-table">
            <thead><tr><th>KRITERIA</th><th>ARAH</th><th>A+ IDEAL POSITIF</th><th>A- IDEAL NEGATIF</th></tr></thead>
            <tbody>{topsisDetails.criteria.map((criterion, column) => (
              <tr key={criterion.criterion}><td>{criterion.name}</td><td>{criterion.type === "benefit" ? "Benefit" : "Cost"}</td><td>{formatTopsisScore(topsisDetails.idealBest[column])}</td><td>{formatTopsisScore(topsisDetails.idealWorst[column])}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
        <section className="panel report-section">
          <div className="panel-heading"><h2>Jarak ke solusi ideal dan nilai preferensi</h2></div>
          <div className="table-scroll"><table className="data-table topsis-table">
            <thead><tr><th>ALTERNATIF</th><th>D+ IDEAL POSITIF</th><th>D- IDEAL NEGATIF</th><th>NILAI PREFERENSI (V)</th></tr></thead>
            <tbody>{topsisDetails.distances.map((item) => (
              <tr key={item.alternativeId}><td><strong>{item.name}</strong></td><td>{formatTopsisScore(item.distanceBest)}</td><td>{formatTopsisScore(item.distanceWorst)}</td><td><strong>{formatTopsisScore(item.preference)}</strong></td></tr>
            ))}</tbody>
          </table></div>
        </section>
      </>}
      <section className="panel report-section"><div className="panel-heading"><h2>Peringkat alternatif</h2></div><RankingTable rankings={topsisRankings} labels={{ singular: "Alternatif" }} /></section>
    </> : !loadingReport && <section className="panel"><EmptyState icon={Award} title="Hasil perhitungan tidak tersedia" body="Kembali ke riwayat dan pilih perhitungan yang tersedia." action={<button className="button secondary small-button" onClick={onBack}><ChevronLeft size={15} /> Kembali ke riwayat</button>} /></section>}
  </>;
}
