import { useCallback, useEffect, useState } from 'react';
import { Bike, CircleDollarSign, Clock3, MapPin, Phone, RefreshCw, ShieldCheck, Store } from 'lucide-react';
import { confirmOnlineOrder, loadOnlineQueue, staffSessionConfigured, type WebOrder } from '../storeData';
import { money, type PrintJob } from '../shared/model';
import { rpc } from '../api';
import { printReceipt } from '../printReceipt';
import { ErrorMessage, Modal } from './ui';

export default function OnlineOrders() {
  const [orders, setOrders] = useState<WebOrder[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [staff, setStaff] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<{ order: WebOrder; jobs: PrintJob[] } | null>(null);

  const refresh = useCallback(async () => {
    const ready = staffSessionConfigured();
    setStaff(ready);
    if (!ready) {
      setOrders([]);
      return;
    }
    try {
      setOrders(await loadOnlineQueue());
      setError('');
      setUpdatedAt(new Date());
    } catch (cause) {
      setError((cause as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 12000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const accept = async (order: WebOrder) => {
    setBusyId(order.id);
    setError('');
    try {
      await confirmOnlineOrder(order.id);
      const jobs = await rpc<PrintJob[]>('tickets.list', { orderId: order.id });
      setReceiptOrder({ order, jobs });
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="workspace online-orders-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">COMMANDES DU SITE</div>
          <h1>Commandes en ligne</h1>
          <p>Les commandes apparaissent ici dès leur envoi. Confirmez-les après paiement pour créer les deux tickets dans la caisse.</p>
        </div>
        <div className="online-queue-status">
          <span className="green-dot" />
          <span>{updatedAt ? `Actualisé à ${updatedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Actualisation automatique'}</span>
          <button className="icon-button" onClick={() => void refresh()} title="Actualiser" aria-label="Actualiser les commandes">
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      <ErrorMessage error={error} />
      {!staff ? (
        <div className="empty-panel online-empty">
          <ShieldCheck size={40} />
          <h2>Connexion caisse requise</h2>
          <p>Connectez-vous avec le compte Supabase de l’administrateur ou de la caisse. Le rôle du compte est vérifié par la base de données.</p>
          <a className="primary" href="/account">Ouvrir la connexion</a>
        </div>
      ) : !orders.length ? (
        <div className="empty-panel online-empty">
          <Bike size={42} />
          <h2>Aucune commande à confirmer</h2>
          <p>La caisse vérifie les nouvelles commandes toutes les 12 secondes.</p>
        </div>
      ) : (
        <div className="online-order-list">
          {orders.map((order) => {
            const isPaid = order.payment_status === 'paid' && order.status === 'paid';
            return (
            <article className="online-order-card" key={order.id}>
              <header>
                <div>
                  <span className="online-order-number">Commande web #{order.order_number}</span>
                  <small><Clock3 size={14} />{new Date(order.created_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}</small>
                </div>
                <span className={`status ${isPaid ? 'online-paid' : 'online-pending'}`}>
                  {isPaid ? <CircleDollarSign size={15} /> : <Clock3 size={15} />}
                  {isPaid ? 'Payée en ligne' : 'En attente du paiement'}
                </span>
              </header>
              <div className="online-order-grid">
                <div className="online-customer">
                  <h3>{order.customer_name}</h3>
                  <p><Phone size={15} />{order.customer_phone}</p>
                  <p><MapPin size={15} />{order.delivery_address}</p>
                  {order.comment && <p className="online-comment">Consigne : {order.comment}</p>}
                </div>
                <div className="online-items">
                  {order.order_items.map((item) => (
                    <div key={item.id}>
                      <span><b>{item.quantity} ×</b> {item.name_snapshot}</span>
                      <strong>{money(item.quantity * item.unit_price_cents)}</strong>
                      {typeof item.choices?.variant === 'string' && <small>{item.choices.variant}</small>}
                      {item.instructions && <small>{item.instructions}</small>}
                    </div>
                  ))}
                  <div className="online-delivery"><span><Store size={14} />Livraison</span><strong>{money(order.delivery_fee_cents)}</strong></div>
                  <div className="online-total"><span>Total</span><strong>{money(order.total_cents)}</strong></div>
                </div>
              </div>
              <footer>
                <span>{isPaid ? 'À confirmer avant l’envoi en cuisine' : 'La confirmation sera disponible après le paiement.'}</span>
                <button className="primary" disabled={!isPaid || busyId === order.id} onClick={() => void accept(order)}>
                  {busyId === order.id ? 'Confirmation…' : isPaid ? 'Confirmer et créer les tickets client + cuisine' : 'Paiement requis'}
                </button>
              </footer>
            </article>
            );
          })}
        </div>
      )}

      {receiptOrder && (
        <Modal
          title={`Tickets · Commande web #${receiptOrder.order.order_number}`}
          subtitle="Choisissez l’imprimante dans la fenêtre d’impression du navigateur."
          onClose={() => setReceiptOrder(null)}
          wide
        >
          <div className="modal-body online-receipts">
            {(['customer', 'kitchen'] as const).map((type) => {
              const job = receiptOrder.jobs.filter((item) => item.type === type).at(-1);
              const label = type === 'customer' ? 'Ticket client' : 'Bon cuisine';
              return (
                <section className="online-receipt" key={type}>
                  <div>
                    <h3>{label}</h3>
                    <pre className="receipt">{job?.text ?? 'Ticket indisponible.'}</pre>
                  </div>
                  <button
                    className="primary"
                    disabled={!job?.text}
                    onClick={() => {
                      if (!job?.text) return;
                      try { printReceipt(job.text, `${label} · L’Angle 49`); }
                      catch (cause) { setError((cause as Error).message); }
                    }}
                  >
                    Imprimer {type === 'customer' ? 'le ticket client' : 'le bon cuisine'}
                  </button>
                </section>
              );
            })}
            <ErrorMessage error={error} />
          </div>
          <footer className="modal-footer">
            <button className="secondary" onClick={() => setReceiptOrder(null)}>Terminer</button>
          </footer>
        </Modal>
      )}
    </section>
  );
}
