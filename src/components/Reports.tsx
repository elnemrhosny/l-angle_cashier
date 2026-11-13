import { useEffect, useState } from 'react';
import { Download, TrendingUp, Wallet, Undo2, Clock3 } from 'lucide-react';
import { rpc, savePdf } from '../api';
import { money, type Bootstrap, type Report, type ReportFilters } from '../shared/model';
import { ErrorMessage } from './ui';
export default function Reports({ boot }: { boot: Bootstrap }) {
  const [f, setF] = useState<ReportFilters>({
    from: boot.today,
    to: boot.today,
    method: 'all',
    channel: 'all',
  });
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    rpc<Report>('reports.get', f)
      .then((r) => {
        if (active) setReport(r);
      })
      .catch((e) => {
        if (active) {
          setReport(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [f, boot.isAdmin]);
  const preset = (period: string) => {
    let from = boot.today;
    const d = new Date(boot.today + 'T12:00:00Z');
    if (period === 'week') from = boot.cutoff;
    if (period === 'month') from = boot.today.slice(0, 7) + '-01';
    if (period === 'quarter')
      from = `${d.getUTCFullYear()}-${String(Math.floor(d.getUTCMonth() / 3) * 3 + 1).padStart(2, '0')}-01`;
    if (period === 'year') from = boot.today.slice(0, 4) + '-01-01';
    setF({ ...f, from, to: boot.today });
  };
  const exportPdf = async () => {
    setExporting(true);
    try {
      const r = await rpc<{ base64: string }>('reports.pdf', f);
      savePdf(r.base64, `LAngle49-rapport-${f.from}-${f.to}.pdf`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };
  const max = Math.max(1, ...(report?.days.map((d) => d.sales) ?? []));
  return (
    <section className="workspace">
      <div className="page-heading">
        <div>
          <div className="eyebrow">VOTRE ACTIVITÉ</div>
          <h1>Chiffre d’affaires</h1>
          <p>
            {boot.isAdmin ? 'Tous les historiques' : 'Accès caisse · sept derniers jours'} ·
            journées clôturées à minuit
          </p>
        </div>
        <button className="secondary" onClick={exportPdf} disabled={!report || busy || exporting}>
          <Download size={17} />
          {exporting ? 'Export…' : 'Exporter en PDF'}
        </button>
      </div>
      <div className="report-filters">
        <div className="chips">
          <button className="chip" onClick={() => preset('day')}>
            Aujourd’hui
          </button>
          <button className="chip" onClick={() => preset('week')}>
            7 derniers jours
          </button>
          {boot.isAdmin && (
            <>
              <button className="chip" onClick={() => preset('month')}>
                Ce mois
              </button>
              <button className="chip" onClick={() => preset('quarter')}>
                Ce trimestre
              </button>
              <button className="chip" onClick={() => preset('year')}>
                Cette année
              </button>
            </>
          )}
        </div>
        <div className="filter-row">
          <label>
            Du
            <input
              aria-label="Du"
              type="date"
              min={boot.isAdmin ? undefined : boot.cutoff}
              max={f.to}
              value={f.from}
              onChange={(e) => setF({ ...f, from: e.target.value })}
            />
          </label>
          <label>
            Au
            <input
              aria-label="Au"
              type="date"
              min={f.from}
              max={boot.today}
              value={f.to}
              onChange={(e) => setF({ ...f, to: e.target.value })}
            />
          </label>
          <label>
            Paiement
            <select
              value={f.method}
              onChange={(e) => setF({ ...f, method: e.target.value as ReportFilters['method'] })}
            >
              <option value="all">Tous les paiements</option>
              <option value="cash">Espèces</option>
              <option value="card">Carte bancaire</option>
            </select>
          </label>
          <label>
            Service
            <select
              value={f.channel}
              onChange={(e) => setF({ ...f, channel: e.target.value as ReportFilters['channel'] })}
            >
              <option value="all">Tous les services</option>
              <option value="sur_place">Sur place</option>
              <option value="emporter">À emporter</option>
              <option value="livraison">Livraison</option>
            </select>
          </label>
        </div>
      </div>
      <ErrorMessage error={error} />
      {busy && (
        <p className="muted" role="status">
          Calcul du rapport…
        </p>
      )}
      {report && (
        <>
          <div className="metrics">
            <Metric
              icon={<TrendingUp />}
              label="Ventes"
              value={money(report.sales)}
              detail={`${report.count} commande(s)`}
            />
            <Metric
              icon={<Wallet />}
              label="Net encaissé"
              value={money(report.collected - report.refunds)}
              detail="Encaissements − remboursements"
            />
            <Metric
              icon={<Undo2 />}
              label="Remboursements"
              value={money(report.refunds)}
              detail="À la date du remboursement"
            />
            <Metric
              icon={<Clock3 />}
              label="À encaisser"
              value={money(report.unpaid)}
              detail="Livraisons non réglées"
            />
          </div>
          <div className="report-grid">
            <div className="panel">
              <h2>Les ventes au fil des jours</h2>
              <p className="muted">Heure de Paris · montants des commandes</p>
              <div className="chart">
                {report.days.map((d) => (
                  <div className="chart-column" key={d.day} title={`${d.day} : ${money(d.sales)}`}>
                    <span>{money(d.sales)}</span>
                    <div
                      className="bar"
                      style={{ height: `${Math.max(2, (d.sales / max) * 160)}px` }}
                    />
                    <small>
                      {d.day.slice(8)}/{d.day.slice(5, 7)}
                    </small>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel">
              <h2>En un regard</h2>
              <div className="summary-line">
                <span>Espèces encaissées</span>
                <b>{money(report.cash)}</b>
              </div>
              <div className="summary-line">
                <span>Cartes encaissées</span>
                <b>{money(report.card)}</b>
              </div>
              <div className="summary-line">
                <span>Panier moyen</span>
                <b>{money(report.average)}</b>
              </div>
              <p className="muted small">
                Les commandes impayées entrent dans les ventes, mais pas dans les encaissements. Les
                remboursements sont affichés à leur date réelle.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
function Metric({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="metric">
      <div className="metric-label">
        {label}
        {icon}
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
