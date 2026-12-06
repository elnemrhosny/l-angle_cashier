import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  ReceiptText,
  BarChart3,
  ShieldCheck,
  PanelBottomOpen,
  Search,
  Plus,
  ShoppingBag,
  UtensilsCrossed,
  Bike,
  Globe2,
  ArrowRight,
  Trash2,
  Check,
  LogOut,
  Flame,
  Pizza,
  Sandwich,
  Beef,
  IceCreamBowl,
  Carrot,
  ChefHat,
  Coffee,
  Heart,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { load, rpc } from './api';
import {
  categories,
  channelLabel,
  money,
  previewPrice,
  type Bootstrap,
  type CartLine,
  type Channel,
  type Product,
  type Order,
} from './shared/model';
import Customizer from './components/Customizer';
import Checkout from './components/Checkout';
import Orders, { Tickets } from './components/Orders';
import Reports from './components/Reports';
import Admin, { AdminLogin } from './components/Admin';
import { Counter, ErrorMessage, Modal } from './components/ui';
import Storefront from './components/Storefront';
import OnlineOrders from './components/OnlineOrders';
const categoryIcons: Record<string, LucideIcon> = {
  burgers: Beef,
  tacos: Flame,
  sandwichs: Sandwich,
  signature: ChefHat,
  pizzas: Pizza,
  famille: Heart,
  assiettes: UtensilsCrossed,
  paninis: Sandwich,
  partager: Coffee,
  crepes: IceCreamBowl,
  enfant: Heart,
  salades: Carrot,
  patisseries: IceCreamBowl,
  couscous: UtensilsCrossed,
  frites: ShoppingBag,
};
const nav = [
  { id: 'caisse', name: 'La caisse', icon: LayoutGrid },
  { id: 'orders', name: 'Commandes', icon: ReceiptText },
  { id: 'online_orders', name: 'Commandes en ligne', icon: Globe2 },
  { id: 'reports', name: 'Chiffre d’affaires', icon: BarChart3 },
  { id: 'admin', name: 'Administration', icon: ShieldCheck },
];
export default function App() {
  if (location.pathname !== '/u49') return <Storefront />;
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [fatal, setFatal] = useState('');
  const [view, setView] = useState('caisse');
  const [category, setCategory] = useState('burgers');
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState<Channel>('emporter');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [edit, setEdit] = useState<{ product: Product; line?: CartLine } | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [login, setLogin] = useState(false);
  const [ticket, setTicket] = useState<Order | null>(null);
  const [clear, setClear] = useState(false);
  const [toast, setToast] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [clock, setClock] = useState(new Date());
  const [drawerBusy, setDrawerBusy] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(() => {
    void load()
      .then(setBoot)
      .catch((e) => setFatal(e.message));
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(() => setClock(new Date()), 30000);
    const menuTimer = setInterval(refresh, 30000);
    return () => { clearInterval(t); clearInterval(menuTimer); };
  }, [refresh]);
  useEffect(() => {
    if (boot && !boot.staffAuthorized) setLogin(true);
  }, [boot?.staffAuthorized]);
  useEffect(() => {
    if (!boot?.isAdmin) return;
    let active = true,
      lastTouch = Date.now();
    const expire = () => {
      if (active) {
        setView('caisse');
        refresh();
      }
    };
    const touch = () => {
      if (Date.now() - lastTouch > 60000) {
        lastTouch = Date.now();
        void rpc('admin.touch').catch(expire);
      }
    };
    const timer = setInterval(() => {
      void load()
        .then((next) => {
          if (active && !next.isAdmin) {
            setBoot(next);
            setView('caisse');
          }
        })
        .catch(() => {});
    }, 30000);
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
    };
  }, [boot?.isAdmin, refresh]);
  const notify = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 4500);
  };
  const go = (next: string) => {
    if (next === 'admin' && !boot?.isAdmin) {
      setLogin(true);
      return;
    }
    setView(next);
    refresh();
  };
  const logout = async () => {
    await rpc('admin.logout');
    setView('caisse');
    refresh();
  };
  const drawer = async () => {
    setDrawerBusy(true);
    try {
      await rpc('drawer.open');
      notify('Ouverture du tiroir simulée et enregistrée.');
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setDrawerBusy(false);
    }
  };
  if (!boot)
    return (
      <main className="fatal">
        <div className="brand-mark">49</div>
        <h1>L’Angle 49</h1>
        {fatal ? (
          <>
            <ErrorMessage error={fatal} />
            <button onClick={refresh} className="primary">
              Réessayer
            </button>
          </>
        ) : (
          <p>Ouverture de la caisse…</p>
        )}
      </main>
    );
  const activeProducts = boot.products.filter((p) => !p.archived);
  const shown = activeProducts.filter(
    (p) =>
      (search || p.category === category) &&
      (!search ||
        `${p.name} ${p.recipe.join(' ')}`
          .toLocaleLowerCase('fr')
          .includes(search.toLocaleLowerCase('fr'))),
  );
  const subtotal = cart.reduce((s, l) => {
    const p = boot.products.find((p) => p.id === l.productId);
    return s + (p ? previewPrice(p, l.choices, boot.settings) * l.quantity : 0);
  }, 0);
  const fee = channel === 'livraison' ? boot.settings.deliveryFee : null;
  const total = subtotal + (fee ?? 0);
  const categoryName = categories.find((c) => c.id === category)!.name;
  const saveLine = (line: CartLine) => {
    setCart((old) =>
      old.some((l) => l.key === line.key)
        ? old.map((l) => (l.key === line.key ? line : l))
        : [...old, line],
    );
    setEdit(null);
  };
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            49<span>°</span>
          </div>
          <div>
            <strong>L’ANGLE</strong>
            <small>QUALITÉ & GOURMANDISE</small>
          </div>
        </div>
        <div className="sidebar-label">VOTRE RESTAURANT</div>
        <nav>
          {nav.map((n) => (
            <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
              <n.icon size={20} />
              <span>{n.name}</span>
              {n.id === 'admin' && !boot.isAdmin && <span className="lock-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-status">
            <span className="green-dot" />
            <div>
              Supabase<small>Données partagées en ligne</small>
            </div>
          </div>
          <button className="drawer-button" onClick={drawer} disabled={drawerBusy}>
            <PanelBottomOpen size={19} />
            Ouvrir le tiroir<small>Simulation</small>
          </button>
          <div className="account">
            <span className="avatar">{boot.isAdmin ? 'A' : 'C'}</span>
            <div>
              <b>{boot.isAdmin ? 'Administrateur' : 'Compte caisse'}</b>
              <small>L’Angle 49 · Angers</small>
            </div>
            {boot.isAdmin && (
              <button
                className="icon-button"
                title="Retour au compte caisse"
                aria-label="Quitter l’administration"
                onClick={logout}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div>
            <span className="green-dot" />
            <b>Prêt pour le service</b>
            <span className="topbar-separator">/</span>
            <span>Angers, France</span>
          </div>
          <div>
            <span className="test-badge">VERSION DE PRÉPARATION</span>
            <time>
              {clock.toLocaleDateString('fr-FR', {
                timeZone: 'Europe/Paris',
                day: 'numeric',
                month: 'short',
              })}
              <b>
                {clock.toLocaleTimeString('fr-FR', {
                  timeZone: 'Europe/Paris',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </b>
            </time>
          </div>
        </header>
        {view === 'caisse' ? (
          <div className="pos-layout">
            <main className="menu-area">
              <div className="page-heading">
                <div>
                  <div className="eyebrow">ÇA SE PRÉPARE AVEC PLAISIR.</div>
                  <h1>À vous de composer.</h1>
                  <p>Une bonne commande commence ici.</p>
                </div>
                <div className="service-stamp">
                  <ChefHat size={25} />
                  <span>
                    FAIT AVEC
                    <br />
                    <b>GOURMANDISE</b>
                  </span>
                </div>
              </div>
              <div className="search-box">
                <Search size={19} />
                <input
                  aria-label="Rechercher un article"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un article, un ingrédient…"
                />
                {search && (
                  <button className="text-button" onClick={() => setSearch('')}>
                    Effacer
                  </button>
                )}
              </div>
              <div className="categories">
                {categories.map((c) => {
                  const Icon = categoryIcons[c.id];
                  return (
                    <button
                      key={c.id}
                      className={category === c.id && !search ? 'active' : ''}
                      onClick={() => {
                        setCategory(c.id);
                        setSearch('');
                      }}
                    >
                      <Icon size={21} />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="section-heading">
                <h2>{search ? 'Résultats de recherche' : categoryName}</h2>
                <span>
                  {shown.length} article{shown.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div className="product-grid">
                {shown.map((p, i) => {
                  const Icon = categoryIcons[p.category];
                  return (
                    <button
                      className="product-card"
                      key={p.id}
                      onClick={() => setEdit({ product: p })}
                    >
                      <div className={`product-art tone-${i % 4}`}>
                        <Icon size={47} strokeWidth={1.3} />
                        <span>
                          {p.kind === 'taco'
                            ? `${p.meatCount} VIANDE${(p.meatCount ?? 0) > 1 ? 'S' : ''}`
                            : categories
                                .find((c) => c.id === p.category)
                                ?.name.toLocaleUpperCase('fr')}
                        </span>
                      </div>
                      <div className="product-body">
                        <h3>{p.name}</h3>
                        <p>
                          {[...p.recipe, p.defaultSauce].filter(Boolean).join(', ') ||
                            'À composer selon vos envies'}
                        </p>
                        <div>
                          <strong>
                            {p.variants.length > 1 && <small>Dès </small>}
                            {money(
                              p.variants.length
                                ? Math.min(...p.variants.map((v) => v.price))
                                : p.price,
                            )}
                          </strong>
                          <span className="add-product">
                            <Plus size={18} />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {!shown.length && (
                <div className="empty-panel">
                  <Search size={34} />
                  <h2>Aucun article trouvé</h2>
                  <p>Essayez un autre nom ou une autre catégorie.</p>
                </div>
              )}
            </main>
            <aside className="cart-panel">
              <div className="cart-heading">
                <div>
                  <h2>Votre commande</h2>
                  <p>
                    Nouvelle commande <span>•</span> {cart.reduce((s, l) => s + l.quantity, 0)}{' '}
                    article(s)
                  </p>
                </div>
                <span className="basket-icon">
                  <ShoppingBag size={22} />
                </span>
              </div>
              <div className="channel-tabs">
                {(['sur_place', 'emporter', 'livraison'] as Channel[]).map((c) => {
                  const Icon =
                    c === 'sur_place' ? UtensilsCrossed : c === 'emporter' ? ShoppingBag : Bike;
                  return (
                    <button
                      key={c}
                      className={channel === c ? 'active' : ''}
                      onClick={() => setChannel(c)}
                    >
                      <Icon size={17} />
                      {channelLabel[c]}
                    </button>
                  );
                })}
              </div>
              <div className="cart-items">
                {!cart.length ? (
                  <div className="empty-cart">
                    <div>
                      <ShoppingBag size={35} strokeWidth={1.4} />
                    </div>
                    <h3>Une petite faim ?</h3>
                    <p>
                      Sélectionnez un article pour
                      <br />
                      commencer la commande.
                    </p>
                    <span>PRÉPARÉ AVEC SOIN, SERVI AVEC LE SOURIRE.</span>
                  </div>
                ) : (
                  cart.map((l) => {
                    const p = boot.products.find((p) => p.id === l.productId)!;
                    return (
                      <div className="cart-line" key={l.key}>
                        <div className="cart-line-title">
                          <button onClick={() => setEdit({ product: p, line: l })}>{p.name}</button>
                          <strong>
                            {money(previewPrice(p, l.choices, boot.settings) * l.quantity)}
                          </strong>
                        </div>
                        {l.choices.meats.length > 0 && <p>{l.choices.meats.join(' · ')}</p>}
                        {l.note && <p className="cart-note">« {l.note} »</p>}
                        <div className="cart-line-controls">
                          <Counter
                            label={p.name}
                            value={l.quantity}
                            min={1}
                            max={99}
                            onChange={(n) =>
                              setCart(
                                cart.map((x) => (x.key === l.key ? { ...x, quantity: n } : x)),
                              )
                            }
                          />
                          <button
                            className="icon-button"
                            aria-label={`Supprimer ${p.name}`}
                            onClick={() => setCart(cart.filter((x) => x.key !== l.key))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="cart-footer">
                {channel === 'livraison' && fee === null && (
                  <p className="inline-note">
                    Tarif de livraison à configurer par l’administrateur.
                  </p>
                )}
                <div className="summary-line">
                  <span>Sous-total</span>
                  <span>{money(subtotal)}</span>
                </div>
                {channel === 'livraison' && (
                  <div className="summary-line">
                    <span>Livraison</span>
                    <span>{fee === null ? 'À définir' : money(fee)}</span>
                  </div>
                )}
                <div className="cart-total">
                  <span>Total</span>
                  <strong>{money(total)}</strong>
                </div>
                <button
                  className="primary checkout-button"
                  disabled={!cart.length || (channel === 'livraison' && fee === null)}
                  onClick={() => setCheckout(true)}
                >
                  Passer au règlement
                  <ArrowRight size={19} />
                </button>
                <button
                  className="clear-cart"
                  disabled={!cart.length}
                  onClick={() => setClear(true)}
                >
                  <Trash2 size={13} />
                  Vider la commande
                </button>
                <p className="print-caption">
                  <ReceiptText size={12} />
                  Tickets client & cuisine à la validation
                </p>
              </div>
            </aside>
          </div>
        ) : view === 'orders' ? (
          <Orders isAdmin={boot.isAdmin} refreshKey={refreshKey} />
        ) : view === 'online_orders' ? (
          <OnlineOrders />
        ) : view === 'reports' ? (
          <Reports boot={boot} />
        ) : boot.isAdmin ? (
          <Admin boot={boot} refresh={refresh} />
        ) : (
          <div className="empty-panel">
            <ShieldCheck size={34} />
            <h2>Accès administrateur requis</h2>
            <button className="primary" onClick={() => setLogin(true)}>
              Se connecter
            </button>
          </div>
        )}
      </div>
      {edit && (
        <Customizer
          key={edit.line?.key ?? edit.product.id}
          product={edit.product}
          settings={boot.settings}
          existing={edit.line}
          onClose={() => setEdit(null)}
          onSave={saveLine}
        />
      )}
      {checkout && (
        <Checkout
          lines={cart}
          channel={channel}
          total={total}
          onClose={() => setCheckout(false)}
          onDone={(o) => {
            setCart([]);
            setCheckout(false);
            setTicket(o);
            setRefreshKey((k) => k + 1);
            notify(`Commande #${o.number} enregistrée · 2 tickets simulés`);
          }}
        />
      )}
      {ticket && <Tickets order={ticket} onClose={() => setTicket(null)} />}
      {login && (
        <AdminLogin
          required={!boot.staffAuthorized}
          onClose={() => { if (boot.staffAuthorized) setLogin(false); }}
          onSuccess={(role) => {
            setLogin(false);
            setView(role === 'admin' ? 'admin' : 'caisse');
            refresh();
          }}
        />
      )}
      {clear && (
        <Modal
          title="Vider la commande ?"
          subtitle="Les articles non validés seront retirés du panier."
          onClose={() => setClear(false)}
        >
          <footer className="modal-footer">
            <button className="secondary" onClick={() => setClear(false)}>
              Conserver
            </button>
            <button
              className="primary"
              onClick={() => {
                setCart([]);
                setClear(false);
              }}
            >
              Vider la commande
            </button>
          </footer>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}
