import { Activity, CircleHelp, Eye, SlidersHorizontal } from "lucide-react";

export function perhitunganView({
  result,
  savedWeights,
  model,
  onCalculate,
  onOpenCriteria,
  onViewReport,
  PageHeading,
  EmptyState,
  formatWibDateTime
}) {
  if (!model) {
    return <section className="panel"><EmptyState
      icon={Activity}
      title="Penilaian belum tersedia"
      body="Siapkan penilaian Seleksi Supplier terlebih dahulu melalui halaman Kelola Data Kriteria."
      action={<button className="button secondary small-button" onClick={onOpenCriteria}><SlidersHorizontal size={15} /> Buka Kelola Data Kriteria</button>}
    /></section>;
  }

  return <>
    <PageHeading
      title="Perhitungan SPK"
      description={`Hitung peringkat supplier pada penilaian ${model.name} menggunakan bobot Fuzzy AHP tersimpan dan metode TOPSIS.`}
      action={<button className="button primary" onClick={onCalculate} disabled={!savedWeights.isCurrent}><Activity size={16} /> Hitung peringkat</button>}
    />
    {!savedWeights.isCurrent && <div className="weight-status stale calculation-weight-warning"><CircleHelp size={16} /><span>Bobot kriteria untuk Seleksi Supplier belum tersedia atau sudah kedaluwarsa. Hitung dan simpan bobotnya dari halaman Kelola Data Kriteria sebelum membuat peringkat.</span></div>}
    <section className="panel calculation-flow">
      <div className="panel-heading"><h2>Prasyarat perhitungan</h2></div>
      <ol>
        <li>Manajer menetapkan minimal dua kriteria dan menyimpan bobot Fuzzy AHP untuk Seleksi Supplier.</li>
        <li>Staf mengelola minimal dua supplier dan mengisi nilai untuk setiap kriteria.</li>
        <li>Jalankan TOPSIS. Jika data lengkap, aplikasi membuka Laporan Hasil SPK.</li>
      </ol>
      {result?.rankings?.length > 0 && <div className="calculation-existing"><span>Perhitungan terbaru tersedia: {formatWibDateTime(result.createdAt)}</span><button className="button secondary" onClick={onViewReport}><Eye size={15} /> Lihat hasil perhitungan</button></div>}
    </section>
  </>;
}
