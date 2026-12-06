import { useState } from 'react';
import {
  Plus,
  Pencil,
  LockKeyhole,
  Settings2,
  ShieldCheck,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { rpc } from '../api';
import { requestPasswordReset } from '../auth';
import { categories, money, type Bootstrap, type Product, type Settings } from '../shared/model';
import { Modal, ErrorMessage } from './ui';
export function AdminLogin({
  required,
  onClose,
  onSuccess,
}: {
  required?: boolean;
  onClose: () => void;
  onSuccess: (role: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (resetMode) {
        await requestPasswordReset(email);
        setResetSent(true);
      } else {
        const session = await rpc<{ role: string }>('admin.login', { email: email.trim(), password });
        onSuccess(session.role);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={required ? 'Connexion caisse' : 'Accès administration'}
      subtitle="Compte professionnel Supabase · L’Angle 49"
      onClose={onClose}
      closable={!required}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="auth-icon">
            <LockKeyhole size={30} />
          </div>
          <p>{resetMode
            ? 'Saisissez l’adresse e-mail de votre compte. Supabase vous enverra un lien pour choisir un nouveau mot de passe.'
            : 'Saisissez l’adresse e-mail et le mot de passe de votre compte professionnel Supabase.'}</p>
          <label>
            Adresse e-mail
            <input autoFocus type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          {!resetMode && <label>
            Mot de passe
            <input
              type="password"
              minLength={8}
              maxLength={200}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>}
          {!resetMode && <p className="muted small">La connexion n’accorde que les permissions attribuées au rôle de ce compte.</p>}
          {resetSent && <p className="auth-message" role="status">Si cette adresse correspond à un compte, un lien de réinitialisation vient d’être envoyé.</p>}
          <button className="text-button" type="button" disabled={busy} onClick={() => { setResetMode(!resetMode); setResetSent(false); setError(''); }}>
            {resetMode ? 'Retour à la connexion' : 'Mot de passe oublié ?'}
          </button>
          <ErrorMessage error={error} />
        </div>
        <footer className="modal-footer">
          {!required && <button className="secondary" type="button" onClick={onClose}>Annuler</button>}
          <button className="primary" disabled={busy}>
            {busy ? (resetMode ? 'Envoi…' : 'Vérification…') : (resetMode ? 'Envoyer le lien' : 'Se connecter')}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function ProductEditor({
  product,
  close,
  saved,
}: {
  product: Product;
  close: () => void;
  saved: () => void;
}) {
  const [p, setP] = useState<Product>(structuredClone(product));
  const [recipe, setRecipe] = useState(p.recipe.join(', '));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await rpc('catalog.save', {
        ...p,
        recipe: recipe
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      });
      saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Modifier un article"
      subtitle="Les commandes passées conservent leur recette et leur prix."
      onClose={close}
      wide
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="form-grid">
            <label>
              Nom
              <input
                required
                value={p.name}
                onChange={(e) => setP({ ...p, name: e.target.value })}
              />
            </label>
            <label>
              Catégorie
              <select
                value={p.category}
                onChange={(e) => {
                  const cat = categories.find((c) => c.id === e.target.value)!;
                  setP({
                    ...p,
                    category: cat.id,
                    kind: cat.kind,
                    meatCount: ['taco', 'plate', 'signature'].includes(cat.kind) ? 1 : undefined,
                    variants: [],
                    defaultSauce: undefined,
                  });
                }}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Prix de base (€)
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={p.price / 100}
                onChange={(e) => setP({ ...p, price: Math.round(Number(e.target.value) * 100) })}
              />
            </label>
            {['taco', 'plate', 'signature'].includes(p.kind) && (
              <label>
                Nombre de viandes
                <input
                  type="number"
                  min={p.kind === 'plate' ? 0 : 1}
                  max={p.kind === 'plate' ? 3 : p.kind === 'signature' ? 1 : 4}
                  value={p.meatCount ?? 1}
                  onChange={(e) => setP({ ...p, meatCount: Number(e.target.value) })}
                />
              </label>
            )}
            {['burger', 'sandwich'].includes(p.kind) && (
              <label>
                Sauce incluse
                <input
                  value={p.defaultSauce ?? ''}
                  onChange={(e) => setP({ ...p, defaultSauce: e.target.value || undefined })}
                  placeholder="Aucune"
                />
              </label>
            )}
          </div>
          <label>
            Ingrédients inclus (séparés par des virgules)
            <textarea value={recipe} onChange={(e) => setRecipe(e.target.value)} rows={2} />
          </label>
          <section>
            <h3>
              Variantes{' '}
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  setP({
                    ...p,
                    variants: [
                      ...p.variants,
                      { id: crypto.randomUUID(), name: '', price: p.price },
                    ],
                  })
                }
              >
                + Ajouter
              </button>
            </h3>
            {p.variants.map((v, i) => (
              <div className="variant-edit" key={v.id}>
                <input
                  aria-label={`Nom variante ${i + 1}`}
                  required
                  placeholder="Nom"
                  value={v.name}
                  onChange={(e) =>
                    setP({
                      ...p,
                      variants: p.variants.map((x, j) =>
                        j === i ? { ...x, name: e.target.value } : x,
                      ),
                    })
                  }
                />
                <input
                  aria-label={`Prix variante ${i + 1}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={v.price / 100}
                  onChange={(e) =>
                    setP({
                      ...p,
                      variants: p.variants.map((x, j) =>
                        j === i ? { ...x, price: Math.round(Number(e.target.value) * 100) } : x,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="text-button danger"
                  onClick={() => setP({ ...p, variants: p.variants.filter((_, j) => i !== j) })}
                >
                  Retirer
                </button>
              </div>
            ))}
          </section>
          <ErrorMessage error={error} />
        </div>
        <footer className="modal-footer">
          <button className="secondary" type="button" onClick={close}>
            Annuler
          </button>
          <button className="primary" disabled={busy}>
            Enregistrer l’article
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function OptionsEditor({ initial, onSaved }: { initial: Settings; onSaved: () => void }) {
  const [s, setS] = useState<Settings>(structuredClone(initial));
  const [sauces, setSauces] = useState(s.sauces.join('\n'));
  const [meats, setMeats] = useState(s.meats.join('\n'));
  const [fee, setFee] = useState(s.deliveryFee === null ? '' : (s.deliveryFee / 100).toFixed(2));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await rpc('settings.save', {
        ...s,
        sauces: sauces
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        meats: meats
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        deliveryFee: fee === '' ? null : Math.round(Number(fee) * 100),
      });
      setSaved(true);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const extraGroup = (key: 'supplements' | 'gratins', title: string) => (
    <section>
      <h3>
        {title}
        <button
          type="button"
          className="text-button"
          onClick={() =>
            setS({
              ...s,
              [key]: [
                ...s[key],
                { id: crypto.randomUUID(), name: '', price: key === 'gratins' ? 250 : 150 },
              ],
            })
          }
        >
          + Ajouter
        </button>
      </h3>
      {s[key].map((v, i) => (
        <div className="variant-edit" key={v.id}>
          <input
            aria-label={`${title} ${i + 1}`}
            required
            value={v.name}
            onChange={(e) =>
              setS({
                ...s,
                [key]: s[key].map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
              })
            }
          />
          <input
            aria-label={`Prix ${title} ${i + 1}`}
            type="number"
            min="0"
            step="0.01"
            value={v.price / 100}
            onChange={(e) =>
              setS({
                ...s,
                [key]: s[key].map((x, j) =>
                  j === i ? { ...x, price: Math.round(Number(e.target.value) * 100) } : x,
                ),
              })
            }
          />
          <button
            className="text-button danger"
            type="button"
            onClick={() => setS({ ...s, [key]: s[key].filter((_, j) => j !== i) })}
          >
            Retirer
          </button>
        </div>
      ))}
    </section>
  );
  return (
    <form className="panel settings-form" onSubmit={submit}>
      <h2>Choix et tarifs</h2>
      <div className="form-grid">
        <label>
          Sauces supplémentaires (une par ligne)
          <textarea
            rows={6}
            value={sauces}
            onChange={(e) => setSauces(e.target.value)}
            placeholder="Liste en attente de confirmation"
          />
        </label>
        <label>
          Viandes (une par ligne)
          <textarea rows={6} value={meats} onChange={(e) => setMeats(e.target.value)} />
        </label>
      </div>
      <label>
        Tarif fixe de livraison (€)
        <input
          type="number"
          min="0"
          step="0.01"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
          placeholder="Non configuré"
        />
      </label>
      <p className="muted small">
        Un champ vide laisse les livraisons en attente de configuration. Aucun tarif n’est inventé.
      </p>
      <div className="form-grid">
        {extraGroup('supplements', 'Suppléments')}
        {extraGroup('gratins', 'Gratinés')}
      </div>
      <ErrorMessage error={error} />
      {saved && (
        <p role="status" className="success-message">
          Paramètres enregistrés.
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Enregistrement…' : 'Enregistrer les paramètres'}
      </button>
    </form>
  );
}
export default function Admin({ boot, refresh }: { boot: Bootstrap; refresh: () => void }) {
  const [tab, setTab] = useState('menu');
  const [edit, setEdit] = useState<Product | null>(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const archive = async (p: Product) => {
    try {
      await rpc('catalog.save', { ...p, archived: !p.archived });
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const create = () =>
    setEdit({
      id: crypto.randomUUID(),
      category: 'burgers',
      kind: 'burger',
      name: '',
      price: 0,
      recipe: [],
      variants: [],
      archived: false,
    });
  return (
    <section className="workspace">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ESPACE PROTÉGÉ</div>
          <h1>Administration</h1>
          <p>Le menu évolue. L’historique reste intact.</p>
        </div>
        <span className="pill">
          <ShieldCheck size={15} />
          Administrateur
        </span>
      </div>
      <div className="segmented admin-tabs">
        <button className={tab === 'menu' ? 'active' : ''} onClick={() => setTab('menu')}>
          Carte & articles
        </button>
        <button className={tab === 'options' ? 'active' : ''} onClick={() => setTab('options')}>
          Choix & livraison
        </button>
        <button className={tab === 'hardware' ? 'active' : ''} onClick={() => setTab('hardware')}>
          Équipement
        </button>
      </div>
      <ErrorMessage error={error} />
      {tab === 'menu' && (
        <>
          <div className="toolbar">
            <input
              placeholder="Rechercher dans la carte…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <button className="primary" onClick={create}>
              <Plus size={18} />
              Nouvel article
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Article</th>
                  <th>Catégorie</th>
                  <th>Prix</th>
                  <th>Disponibilité</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {boot.products
                  .filter((p) =>
                    p.name.toLocaleLowerCase('fr').includes(filter.toLocaleLowerCase('fr')),
                  )
                  .map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b>{p.name}</b>
                      </td>
                      <td>{categories.find((c) => c.id === p.category)?.name}</td>
                      <td>{money(p.price)}</td>
                      <td>
                        <span className={`status ${p.archived ? 'neutral' : ''}`}>
                          {p.archived ? 'Archivé' : 'À la carte'}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-button"
                            aria-label={`Modifier ${p.name}`}
                            onClick={() => setEdit(p)}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            className="icon-button"
                            aria-label={`${p.archived ? 'Restaurer' : 'Archiver'} ${p.name}`}
                            onClick={() => archive(p)}
                          >
                            {p.archived ? <RotateCcw size={16} /> : <Archive size={16} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === 'options' && <OptionsEditor initial={boot.settings} onSaved={refresh} />}
      {tab === 'hardware' && (
        <div className="panel equipment">
          <Settings2 size={34} />
          <h2>Connexions à préparer</h2>
          <p>Les modèles des imprimantes et du tiroir seront choisis avant leur connexion.</p>
          <div className="summary-line">
            <span>Imprimante cuisine · Ethernet</span>
            <span className="status amber">Simulation</span>
          </div>
          <div className="summary-line">
            <span>Imprimante client & tiroir-caisse</span>
            <span className="status amber">Simulation</span>
          </div>
          <div className="summary-line">
            <span>Terminal bancaire</span>
            <b>Confirmation manuelle</b>
          </div>
          <div className="summary-line">
            <span>Base de données</span>
            <b>SQLite · sur cet ordinateur</b>
          </div>
          <div className="summary-line">
            <span>Sauvegardes automatiques</span>
            <b>Désactivées</b>
          </div>
          <div className="summary-line">
            <span>Mises à jour automatiques</span>
            <b>Canal de distribution à configurer</b>
          </div>
          <p className="inline-note">
            Cette version sert à préparer et tester la caisse. Les tickets sont des simulations non
            fiscales.
          </p>
        </div>
      )}
      {edit && (
        <ProductEditor
          key={edit.id}
          product={edit}
          close={() => setEdit(null)}
          saved={() => {
            setEdit(null);
            refresh();
          }}
        />
      )}
    </section>
  );
}
