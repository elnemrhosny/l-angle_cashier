import { useEffect, useState } from 'react';
import { ReceiptText, Undo2, Printer } from 'lucide-react';
import { rpc } from '../api';
import { money, channelLabel, type Order, type PrintJob } from '../shared/model';
import { printReceipt } from '../printReceipt';
import { Modal, Counter, ErrorMessage } from './ui';
export function Tickets({ order, onClose }: { order: Order; onClose: () => void }) {
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [tab, setTab] = useState<'customer' | 'kitchen'>('customer');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () =>
    rpc<PrintJob[]>('tickets.list', { orderId: order.id })
      .then(setJobs)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, [order.id]);
  const ticket = jobs.filter((j) => j.type === tab).at(-1);
  const reprint = async () => {
    setBusy(true);
    try {
      await rpc('tickets.reprint', { orderId: order.id, type: tab });
      const next = await rpc<PrintJob[]>('tickets.list', { orderId: order.id });
      setJobs(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const printCurrent = () => {
    if (!ticket?.text) return;
    try { printReceipt(ticket.text, `${tab === 'kitchen' ? 'Bon cuisine' : 'Ticket client'} · L’Angle 49`); }
    catch (e) { setError((e as Error).message); }
  };
  return (
    <Modal
      title={`Tickets · Commande ${order.number}`}
      subtitle="Choisissez l’imprimante dans la fenêtre d’impression du navigateur."
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="segmented">
          <button className={tab === 'customer' ? 'active' : ''} onClick={() => setTab('customer')}>
            Ticket client
          </button>
          <button className={tab === 'kitchen' ? 'active' : ''} onClick={() => setTab('kitchen')}>
            Bon cuisine
          </button>
        </div>
        <pre className="receipt">{ticket?.text ?? 'Chargement…'}</pre>
        <ErrorMessage error={error} />
      </div>
      <footer className="modal-footer">
        <button className="secondary" onClick={onClose}>
          Fermer
        </button>
        <button className="secondary" disabled={busy || !ticket?.text} onClick={printCurrent}>
          <Printer size={16} /> Imprimer
        </button>
        <button className="primary" disabled={busy} onClick={reprint}>
          <Printer size={16} />
          Créer un duplicata
        </button>
      </footer>
    </Modal>
  );
}
function RefundDialog({
  order,
  onClose,
  onDone,
}: {
  order: Order;
  onClose: () => void;
  onDone: () => void;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [fee, setFee] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const amount = order.lines.reduce(
    (s, l) => s + (quantities[l.key] ?? 0) * l.unitPrice,
    fee ? order.deliveryFee : 0,
  );
  const submit = async () => {
    setBusy(true);
    try {
      await rpc('orders.refund', {
        orderId: order.id,
        requestId,
        items: Object.entries(quantities)
          .filter(([, q]) => q > 0)
          .map(([key, quantity]) => ({ key, quantity })),
        includeFee: fee,
        reason,
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Rembourser · ${order.number}`}
      subtitle="Sélectionnez les articles concernés"
      onClose={() => !busy && onClose()}
    >
      <div className="modal-body">
        <button
          className="text-button"
          onClick={() => {
            setQuantities(
              Object.fromEntries(order.lines.map((l) => [l.key, l.quantity - l.refundedQuantity])),
            );
            setFee(order.deliveryFee > 0 && !order.feeRefunded);
          }}
        >
          Rembourser toute la commande
        </button>
        {order.lines.map((l) => (
          <div className="option-row" key={l.key}>
            <span>
              {l.name}
              <small>
                {money(l.unitPrice)} · {l.quantity - l.refundedQuantity} restant(s)
              </small>
            </span>
            <Counter
              label={l.name}
              value={quantities[l.key] ?? 0}
              max={l.quantity - l.refundedQuantity}
              onChange={(n) => setQuantities({ ...quantities, [l.key]: n })}
            />
          </div>
        ))}
        {order.deliveryFee > 0 && !order.feeRefunded && (
          <label className="check-label">
            <input type="checkbox" checked={fee} onChange={(e) => setFee(e.target.checked)} />
            Inclure les frais de livraison ({money(order.deliveryFee)})
          </label>
        )}
        <label>
          Motif
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={3}
            maxLength={500}
          />
        </label>
        <p className="inline-note">
          Le remboursement doit être effectué séparément{' '}
          {order.method === 'card' ? 'sur le terminal bancaire' : 'en espèces'}. Cette action
          enregistre le remboursement dans la caisse.
        </p>
        <ErrorMessage error={error} />
      </div>
      <footer className="modal-footer">
        <button className="secondary" onClick={onClose} disabled={busy}>
          Annuler
        </button>
        <button
          className="primary"
          disabled={!amount || reason.trim().length < 3 || busy}
          onClick={submit}
        >
          Enregistrer {money(amount)}
        </button>
      </footer>
    </Modal>
  );
}
export default function Orders({ isAdmin, refreshKey }: { isAdmin: boolean; refreshKey: number }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [refund, setRefund] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const load = () =>
    rpc<Order[]>('orders.list')
      .then(setOrders)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, [isAdmin, refreshKey]);
  return (
    <section className="workspace">
      <div className="page-heading">
        <div>
          <div className="eyebrow">SUIVI DE SERVICE</div>
          <h1>Les commandes</h1>
          <p>{isAdmin ? 'Historique complet' : 'Les sept derniers jours'} · paiements et tickets</p>
        </div>
        <span className="pill">
          {orders.length} commande{orders.length !== 1 ? 's' : ''}
        </span>
      </div>
      <ErrorMessage error={error} />
      {!orders.length ? (
        <div className="empty-panel">
          <ReceiptText size={40} />
          <h2>Le service commence ici</h2>
          <p>Vos commandes apparaîtront après leur validation en caisse.</p>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Commande</th>
                <th>Service</th>
                <th>Règlement</th>
                <th>Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <b>#{o.number}</b>
                    <small>
                      {new Date(o.createdAt).toLocaleString('fr-FR', {
                        timeZone: 'Europe/Paris',
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </small>
                  </td>
                  <td>
                    {channelLabel[o.channel]}
                    <small>{o.lines.reduce((s, l) => s + l.quantity, 0)} article(s)</small>
                  </td>
                  <td>
                    <span className={`status ${o.paymentStatus === 'unpaid' ? 'amber' : ''}`}>
                      {o.paymentStatus === 'unpaid'
                        ? 'À encaisser'
                        : o.refunded === o.total
                          ? 'Remboursée'
                          : o.refunded
                            ? 'Remboursée en partie'
                            : 'Payée'}
                    </span>
                    <small>{o.method === 'cash' ? 'Espèces' : 'Carte bancaire'}</small>
                  </td>
                  <td className="amount">
                    {money(o.total)}
                    {o.refunded > 0 && <small>− {money(o.refunded)} remboursé</small>}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="secondary compact" onClick={() => setSelected(o)}>
                        <ReceiptText size={15} />
                        Tickets
                      </button>
                      {o.paymentStatus === 'paid' && o.refunded < o.total && (
                        <button
                          className="icon-button"
                          title="Rembourser"
                          aria-label={`Rembourser ${o.number}`}
                          onClick={() => setRefund(o)}
                        >
                          <Undo2 size={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && <Tickets order={selected} onClose={() => setSelected(null)} />}{' '}
      {refund && (
        <RefundDialog
          order={refund}
          onClose={() => setRefund(null)}
          onDone={() => {
            setRefund(null);
            void load();
          }}
        />
      )}
    </section>
  );
}
