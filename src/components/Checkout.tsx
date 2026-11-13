import { useRef, useState } from 'react';
import { Banknote, CreditCard, Check } from 'lucide-react';
import { Modal, ErrorMessage } from './ui';
import { rpc } from '../api';
import {
  money,
  channelLabel,
  type CartLine,
  type Channel,
  type Method,
  type Order,
} from '../shared/model';
export default function Checkout({
  lines,
  channel,
  total,
  onClose,
  onDone,
}: {
  lines: CartLine[];
  channel: Channel;
  total: number;
  onClose: () => void;
  onDone: (o: Order) => void;
}) {
  const id = useRef(crypto.randomUUID());
  const [method, setMethod] = useState<Method>('cash');
  const [received, setReceived] = useState('');
  const [approved, setApproved] = useState(false);
  const [later, setLater] = useState(false);
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tendered = Math.round(Number(received.replace(',', '.')) * 100) || 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const order = await rpc<Order>('orders.create', {
        requestId: id.current,
        expectedTotal: total,
        lines,
        channel,
        method,
        payLater: later,
        cardApproved: approved,
        tendered,
        customer: channel === 'livraison' ? customer : null,
      });
      onDone(order);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Encaisser la commande"
      subtitle={`${channelLabel[channel]} · Une seule méthode de paiement`}
      onClose={() => !busy && onClose()}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="checkout-total">
            <span>Total à régler</span>
            <strong>{money(total)}</strong>
          </div>
          {channel === 'livraison' && (
            <section>
              <h3>Coordonnées de livraison</h3>
              <label>
                Nom
                <input
                  required
                  maxLength={120}
                  value={customer.name}
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                />
              </label>
              <label>
                Téléphone
                <input
                  required
                  type="tel"
                  maxLength={40}
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                />
              </label>
              <label>
                Adresse
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={customer.address}
                  onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                />
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={later}
                  onChange={(e) => setLater(e.target.checked)}
                />{' '}
                Paiement à la livraison
              </label>
            </section>
          )}
          <div className="payment-options">
            <button
              type="button"
              className={method === 'cash' ? 'selected' : ''}
              onClick={() => setMethod('cash')}
            >
              <Banknote />
              Espèces
            </button>
            <button
              type="button"
              className={method === 'card' ? 'selected' : ''}
              onClick={() => setMethod('card')}
            >
              <CreditCard />
              Carte bancaire
            </button>
          </div>
          {!later && method === 'cash' && (
            <>
              <label>
                Montant reçu (€)
                <input
                  autoFocus
                  inputMode="decimal"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  placeholder="0,00"
                />
              </label>
              <div className="chips">
                {[total, ...[1000, 2000, 5000, 10000].filter((n) => n > total)]
                  .slice(0, 4)
                  .map((n) => (
                    <button
                      type="button"
                      key={n}
                      className="chip"
                      onClick={() => setReceived((n / 100).toFixed(2))}
                    >
                      {n === total ? 'Montant exact' : money(n)}
                    </button>
                  ))}
              </div>
              <div className="change">
                <span>Monnaie à rendre</span>
                <strong>{money(Math.max(0, tendered - total))}</strong>
              </div>
            </>
          )}
          {!later && method === 'card' && (
            <label className="check-label approval">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
              />
              <span>
                Le terminal bancaire a approuvé le paiement de <b>{money(total)}</b>.
              </span>
            </label>
          )}
          {later && (
            <p className="inline-note">
              Le ticket sera marqué « À payer à la livraison ». La procédure de confirmation
              d’encaissement reste à définir.
            </p>
          )}
          <p className="muted small">
            Version de préparation : les tickets et l’ouverture du tiroir sont simulés.
          </p>
          <ErrorMessage error={error} />
        </div>
        <footer className="modal-footer">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>
            Retour
          </button>
          <button
            className="primary"
            disabled={busy || (!later && (method === 'cash' ? tendered < total : !approved))}
            type="submit"
          >
            <Check size={18} />
            {busy
              ? 'Enregistrement…'
              : later
                ? 'Envoyer en cuisine'
                : 'Valider et envoyer en cuisine'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
