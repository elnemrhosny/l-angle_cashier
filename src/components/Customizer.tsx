import { useState } from 'react';
import { Check, MessageSquare, Plus } from 'lucide-react';
import { Modal, Counter, ErrorMessage } from './ui';
import {
  defaultChoices,
  money,
  plateVegetables,
  previewPrice,
  vegetables,
  type Product,
  type Settings,
  type CartLine,
  type Choices,
} from '../shared/model';
export default function Customizer({
  product: p,
  settings,
  existing,
  onClose,
  onSave,
}: {
  product: Product;
  settings: Settings;
  existing?: CartLine;
  onClose: () => void;
  onSave: (line: CartLine) => void;
}) {
  const [c, set] = useState<Choices>(
    existing ? structuredClone(existing.choices) : defaultChoices(p),
  );
  const [note, setNote] = useState(existing?.note ?? '');
  const [qty, setQty] = useState(existing?.quantity ?? 1);
  const [error, setError] = useState('');
  const change = <K extends keyof Choices>(key: K, value: Choices[K]) =>
    set((old) => ({ ...old, [key]: value }));
  const meatCount = p.meatCount ?? 0;
  const veg = p.kind === 'plate' ? plateVegetables : vegetables;
  const hasVeg = ['plate', 'burger', 'sandwich'].includes(p.kind);
  const hasSauce = ['burger', 'sandwich', 'taco'].includes(p.kind);
  const save = () => {
    if (c.meats.length !== meatCount) {
      setError(`Sélectionnez ${meatCount} portion(s) de viande.`);
      return;
    }
    if (c.sauceMode === 'custom' && !c.sauces.length) {
      setError('Choisissez une sauce ou « Sans sauce ».');
      return;
    }
    onSave({
      key: existing?.key ?? crypto.randomUUID(),
      productId: p.id,
      quantity: qty,
      choices: c,
      note: note.trim(),
    });
  };
  const toggle = (arr: string[], value: string) =>
    arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
  return (
    <Modal
      title={p.name}
      subtitle={`${money(p.price)} · ${p.recipe.join(', ') || 'Composez votre recette'}`}
      onClose={onClose}
      wide
    >
      <div className="modal-body customizer">
        {p.variants.length > 0 && (
          <section>
            <h3>Votre choix</h3>
            <div className="chips">
              {p.variants.map((v) => (
                <button
                  key={v.id}
                  className={c.variant === v.id ? 'chip selected' : 'chip'}
                  onClick={() => change('variant', v.id)}
                >
                  {v.name}
                  <small>{money(v.price)}</small>
                </button>
              ))}
            </div>
          </section>
        )}
        {meatCount > 0 && (
          <section>
            <h3>
              Viandes{' '}
              <span>
                {c.meats.length} / {meatCount} portions
              </span>
            </h3>
            <p className="muted">Une même viande peut être choisie plusieurs fois.</p>
            <div className="option-grid">
              {settings.meats.map((m) => (
                <div className="option-row" key={m}>
                  <span>{m}</span>
                  <Counter
                    label={m}
                    value={c.meats.filter((x) => x === m).length}
                    max={c.meats.filter((x) => x === m).length + meatCount - c.meats.length}
                    onChange={(n) =>
                      change('meats', [...c.meats.filter((x) => x !== m), ...Array(n).fill(m)])
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        )}
        {hasVeg && (
          <section>
            <h3>
              Crudités{' '}
              <button className="text-button" onClick={() => change('vegetables', [...veg])}>
                Tout sélectionner
              </button>
            </h3>
            <div className="chips">
              {veg.map((v) => (
                <button
                  key={v}
                  className={`chip ${c.vegetables.includes(v) ? 'selected' : ''}`}
                  onClick={() => change('vegetables', toggle(c.vegetables, v))}
                >
                  {c.vegetables.includes(v) && <Check size={15} />} {v}
                </button>
              ))}
            </div>
          </section>
        )}
        {hasSauce && (
          <section>
            <h3>
              Sauces <span>2 supplémentaires maximum</span>
            </h3>
            <div className="chips">
              {p.defaultSauce && (
                <button
                  className={`chip ${c.sauceMode === 'default' ? 'selected' : ''}`}
                  onClick={() => set({ ...c, sauceMode: 'default', sauces: [] })}
                >
                  Sauce par défaut
                </button>
              )}
              <button
                className={`chip ${c.sauceMode === 'none' ? 'selected' : ''}`}
                onClick={() => set({ ...c, sauceMode: 'none', sauces: [] })}
              >
                {p.kind === 'taco' ? 'Sans sauce au choix' : 'Sans sauce'}
              </button>
            </div>
            {settings.sauces.length ? (
              <>
                <p className="muted">
                  {p.defaultSauce
                    ? `${p.defaultSauce} conservée avec vos sauces supplémentaires.`
                    : 'Sélectionnez jusqu’à deux sauces.'}
                </p>
                <div className="chips">
                  {settings.sauces.map((s) => (
                    <button
                      key={s}
                      disabled={!c.sauces.includes(s) && c.sauces.length >= 2}
                      className={`chip ${c.sauces.includes(s) ? 'selected' : ''}`}
                      onClick={() => {
                        const sauces = toggle(c.sauces, s);
                        set({
                          ...c,
                          sauces,
                          sauceMode: sauces.length ? 'custom' : p.defaultSauce ? 'default' : 'none',
                        });
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="inline-note">
                La liste des sauces sera renseignée dans l’administration.
              </p>
            )}
          </section>
        )}
        {p.kind === 'taco' && (
          <>
            <section>
              <h3>
                À l’intérieur <span>Sans supplément de prix</span>
              </h3>
              <div className="chips">
                <button
                  className={`chip ${c.fries ? 'selected' : ''}`}
                  onClick={() => change('fries', !c.fries)}
                >
                  {c.fries ? <Check size={15} /> : <Plus size={15} />} Frites
                </button>
                <button
                  className={`chip ${c.cheeseSauce ? 'selected' : ''}`}
                  onClick={() => change('cheeseSauce', !c.cheeseSauce)}
                >
                  {c.cheeseSauce ? <Check size={15} /> : <Plus size={15} />} Sauce fromagère
                </button>
              </div>
            </section>
            <section>
              <h3>
                Suppléments <span>Quantités au choix</span>
              </h3>
              <div className="option-grid">
                {settings.supplements.map((e) => (
                  <div className="option-row" key={e.id}>
                    <span>
                      {e.name}
                      <small>+ {money(e.price)}</small>
                    </span>
                    <Counter
                      label={e.name}
                      value={c.supplements[e.id] ?? 0}
                      onChange={(n) => change('supplements', { ...c.supplements, [e.id]: n })}
                    />
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h3>
                Gratiné <span>Un seul choix</span>
              </h3>
              <div className="chips">
                <button
                  className={`chip ${!c.gratin ? 'selected' : ''}`}
                  onClick={() => change('gratin', '')}
                >
                  Sans gratiné
                </button>
                {settings.gratins.map((g) => (
                  <button
                    key={g.id}
                    className={`chip ${c.gratin === g.id ? 'selected' : ''}`}
                    onClick={() => change('gratin', g.id)}
                  >
                    {g.name}
                    <small>+ {money(g.price)}</small>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
        {p.kind === 'crepe' && (
          <section>
            <h3>
              Garnitures incluses <span>Décochez pour retirer</span>
            </h3>
            <div className="chips">
              {p.recipe.map((r) => (
                <button
                  key={r}
                  className={`chip ${!c.removed.includes(r) ? 'selected' : ''}`}
                  onClick={() => change('removed', toggle(c.removed, r))}
                >
                  {!c.removed.includes(r) && <Check size={15} />} {r}
                </button>
              ))}
            </div>
            <p className="muted">Le retrait d’une garniture ne change pas le prix.</p>
          </section>
        )}
        <section>
          <label className="field-label" htmlFor="instructions">
            <MessageSquare size={16} /> Instructions{' '}
            <span>Facultatif · imprimé sur les deux tickets</span>
          </label>
          <textarea
            id="instructions"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex. : sans oignons, bien cuit…"
            rows={2}
          />
        </section>
        <ErrorMessage error={error} />
      </div>
      <footer className="modal-footer">
        <Counter label="quantité" value={qty} min={1} max={99} onChange={setQty} />
        <button className="primary" onClick={save}>
          {existing ? 'Mettre à jour' : 'Ajouter à la commande'}
          <strong>{money(previewPrice(p, c, settings) * qty)}</strong>
        </button>
      </footer>
    </Modal>
  );
}
