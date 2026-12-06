import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Check, CreditCard, Globe2, Heart, LockKeyhole, LogOut,
  Minus, Plus, ShoppingBag, Trash2, UserRound, X,
} from 'lucide-react';
import { categories, money, type Product } from '../shared/model';
import {
  authConfigured, consumeOAuthCallback, getSession, requestPasswordReset, signIn, signInGoogle,
  signOut, signUp, updatePassword,
} from '../auth';
import { loadSharedMenu } from '../cloudMenu';
import { ErrorMessage } from './ui';
import {
  addFavorite, createCheckoutSession, deleteCustomerAddress, getCustomerAddresses, getCustomerOrders,
  getFavoriteIds, getSavedCards, claimGuestOrders, productImage, removeFavorite, removeSavedCard, saveCustomerAddress,
  type CustomerAddress, type SavedCard, type WebOrder,
} from '../storeData';

type Lang = 'fr' | 'en';
type Page = 'home' | 'cart' | 'favorites' | 'account';
type CartEntry = { id: string; count: number; variant?: string };
const cartKey = 'langle49-web-cart';
const favoritesKey = 'langle49-web-favorites';
const languageKey = 'langle49-language';
const postOrderEmailKey = 'langle49-post-order-email';
const copy = {
  fr: {
    tagline: 'QUALITÉ & GOURMANDISE', menu: 'La carte', favorites: 'Favoris', account: 'Mon compte',
    cart: 'Mon panier', login: 'Connexion', hero: 'Le goût des bonnes choses.',
    sub: 'Des recettes généreuses, préparées avec soin à Angers.', discover: 'Découvrir la carte',
    popular: 'À savourer', fresh: 'Préparé avec passion à Angers', search: 'Choisissez vos envies',
    add: 'Ajouter', remove: 'Retirer', emptyCart: 'Votre panier vous attend.',
    emptyFavorites: 'Vous n’avez pas encore de favoris.', total: 'Total', subtotal: 'Sous-total',
    delivery: 'Livraison', checkout: 'Passer au paiement', keepShopping: 'Continuer mes achats',
    secure: 'Paiement sécurisé par carte', accountTitle: 'Votre espace', email: 'Adresse e-mail',
    password: 'Mot de passe', create: 'Créer mon compte', google: 'Continuer avec Google',
    signIn: 'Se connecter', signup: 'Créer un compte', signout: 'Se déconnecter',
    name: 'Nom complet', phone: 'Téléphone', address: 'Adresse de livraison',
    comment: 'Instructions pour la commande (facultatif)', history: 'Mes commandes précédentes',
    noOrders: 'Vos commandes apparaîtront ici après votre premier achat.',
    connectOrders: 'Connectez-vous pour retrouver vos commandes et favoris.',
    paid: 'Payée', pending: 'Paiement en attente', preparing: 'En préparation',
    cancelled: 'Annulée', delivered: 'Livrée', order: 'Commande', items: 'Articles',
    empty: 'Aucun article dans cette catégorie.',
    addresses: 'Mes adresses', addAddress: 'Ajouter une adresse', label: 'Nom de l’adresse',
    postalCode: 'Code postal', city: 'Ville', makeDefault: 'Adresse principale', removeAddress: 'Supprimer',
    savedCards: 'Cartes enregistrées', saveCard: 'Enregistrer cette carte pour mes prochains achats',
    saveAddress: 'Enregistrer cette adresse dans mon compte', savedAddress: 'Adresse enregistrée',
    save: 'Enregistrer', useAddress: 'Utiliser', expires: 'Expire', noCards: 'Aucune carte enregistrée.',
    guestCheckout: 'Vous pouvez commander sans créer de compte. Après le paiement, vous pourrez créer un compte pour retrouver vos commandes, enregistrer vos adresses et recevoir les offres de L’Angle 49.',
    postOrderTitle: 'Merci pour votre commande !',
    postOrderBody: 'Créez un compte avec cette adresse e-mail pour retrouver cette commande après confirmation de votre e-mail, suivre vos prochaines commandes et enregistrer vos adresses.',
    claimReady: 'Commande(s) précédente(s) associée(s) à votre compte.',
    signupVerification: 'Compte créé. Vérifiez votre e-mail, puis connectez-vous avec la même adresse pour retrouver votre commande.',
  },
  en: {
    tagline: 'QUALITY & GOOD FOOD', menu: 'Menu', favorites: 'Favourites', account: 'My account',
    cart: 'My cart', login: 'Sign in', hero: 'A taste for the good things.',
    sub: 'Generous recipes, carefully prepared in Angers.', discover: 'Explore the menu',
    popular: 'Made to enjoy', fresh: 'Made with care in Angers', search: 'Choose what you crave',
    add: 'Add', remove: 'Remove', emptyCart: 'Your basket is waiting.',
    emptyFavorites: 'You have no favourites yet.', total: 'Total', subtotal: 'Subtotal',
    delivery: 'Delivery', checkout: 'Continue to payment', keepShopping: 'Keep shopping',
    secure: 'Secure card payment', accountTitle: 'Your account', email: 'Email address',
    password: 'Password', create: 'Create account', google: 'Continue with Google',
    signIn: 'Sign in', signup: 'Create an account', signout: 'Sign out',
    name: 'Full name', phone: 'Phone', address: 'Delivery address',
    comment: 'Order instructions (optional)', history: 'Previous orders',
    noOrders: 'Your orders will appear here after your first purchase.',
    connectOrders: 'Sign in to see your orders and favourites.',
    paid: 'Paid', pending: 'Payment pending', preparing: 'Preparing',
    cancelled: 'Cancelled', delivered: 'Delivered', order: 'Order', items: 'Items',
    empty: 'No items in this category.',
    addresses: 'My addresses', addAddress: 'Add an address', label: 'Address name',
    postalCode: 'Postcode', city: 'City', makeDefault: 'Default address', removeAddress: 'Remove',
    savedCards: 'Saved cards', saveCard: 'Save this card for next time',
    saveAddress: 'Save this address to my account', savedAddress: 'Saved address',
    save: 'Save', useAddress: 'Use', expires: 'Expires', noCards: 'No saved cards.',
    guestCheckout: 'You can order without creating an account. After payment, you can create one to find your orders, save addresses and receive L’Angle 49 offers.',
    postOrderTitle: 'Thank you for your order!',
    postOrderBody: 'Create an account with this email to find this order after verifying your email, track future orders and save your addresses.',
    claimReady: 'Previous order(s) linked to your account.',
    signupVerification: 'Account created. Verify your email, then sign in with the same address to find your order.',
  },
};

function currentPage(): Page {
  if (location.pathname === '/cart') return 'cart';
  if (location.pathname === '/favorites') return 'favorites';
  if (location.pathname === '/account' || location.pathname === '/order-success') return 'account';
  return 'home';
}
function readList<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; }
}
function statusLabel(status: string, t: (typeof copy)['fr']) {
  if (status === 'paid') return t.paid;
  if (status === 'preparing') return t.preparing;
  if (status === 'cancelled' || status === 'refunded') return t.cancelled;
  return t.pending;
}
function englishCategory(id: string) {
  return ({ sandwichs: 'Sandwiches', famille: 'Specialities', assiettes: 'Plates', partager: 'Sharing', enfant: 'Kids menu', salades: 'Salads', patisseries: 'Pastries', couscous: 'Couscous', frites: 'Fries & extras' } as Record<string,string>)[id] ?? categories.find((x) => x.id === id)?.name ?? id;
}

export default function Storefront() {
  const [lang, setLang] = useState<Lang>(() => localStorage.getItem(languageKey) === 'en' ? 'en' : 'fr');
  const [page, setPage] = useState<Page>(currentPage);
  const [category, setCategory] = useState('burgers');
  const [cart, setCart] = useState<CartEntry[]>(() => readList(cartKey, []));
  const [variantSelection, setVariantSelection] = useState<Record<string, string>>({});
  const [favorites, setFavorites] = useState<string[]>(() => readList(favoritesKey, []));
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [resetMode, setResetMode] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(() => new URLSearchParams(location.search).get('passwordRecovery') === '1');
  const [authMessage, setAuthMessage] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authUser, setAuthUser] = useState<{ id?: string; email?: string } | null>(null);
  const [postOrderSignup, setPostOrderSignup] = useState(false);
  const [orders, setOrders] = useState<WebOrder[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [savedCards, setSavedCards] = useState<SavedCard[]>([]);
  const [addressForm, setAddressForm] = useState({ label: '', recipientName: '', phone: '', address: '', postalCode: '', city: 'Angers', isDefault: false });
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [saveAddressAtCheckout, setSaveAddressAtCheckout] = useState(false);
  const [saveCard, setSaveCard] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '', address: '', comment: '' });
  const checkoutRequestId = useRef(crypto.randomUUID());
  const t = copy[lang];

  useEffect(() => { localStorage.setItem(languageKey, lang); }, [lang]);

  const navigate = (path: string) => {
    history.pushState({}, '', path);
    setPage(currentPage());
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPop = () => setPage(currentPage());
    window.addEventListener('popstate', onPop);
    const callback = consumeOAuthCallback();
    const session = getSession();
    setAuthUser(session?.user ?? null);
    if (session?.user?.email) setCustomer((value) => ({ ...value, email: session.user.email ?? value.email }));
    if (callback) {
      setAuthMessage(callback.message);
      if (callback.passwordRecovery) { setPasswordRecovery(true); setPage('account'); }
    }
    const returnTo = localStorage.getItem('langle49-auth-return-to');
    if (!callback?.passwordRecovery && !passwordRecovery && session?.user?.id && returnTo) {
      localStorage.removeItem('langle49-auth-return-to');
      const target = returnTo === '/account?next=cart' ? '/cart' : returnTo;
      history.replaceState({}, '', target);
      setPage(currentPage());
    } else if (!callback?.passwordRecovery && !passwordRecovery && session?.user?.id && new URLSearchParams(location.search).get('next') === 'cart') {
      history.replaceState({}, '', '/cart');
      setPage('cart');
    }
    if (new URLSearchParams(location.search).get('payment') === 'success') {
      const guestEmail = localStorage.getItem(postOrderEmailKey);
      setCart([]);
      checkoutRequestId.current = crypto.randomUUID();
      setNotice(lang === 'fr' ? 'Paiement reçu. Votre commande est transmise à la caisse.' : 'Payment received. Your order was sent to the cashier.');
      if (!session?.user?.id && guestEmail) {
        setCustomer((value) => ({ ...value, email: guestEmail }));
        setPostOrderSignup(true);
        setAuthMode('signup');
      } else {
        localStorage.removeItem(postOrderEmailKey);
      }
      history.replaceState({}, '', '/account');
      setPage('account');
    } else if (new URLSearchParams(location.search).get('payment') === 'cancelled') {
      localStorage.removeItem(postOrderEmailKey);
      setNotice(lang === 'fr' ? 'Paiement annulé. Votre panier est toujours disponible.' : 'Payment cancelled. Your cart is still available.');
      history.replaceState({}, '', '/cart');
      setPage('cart');
    }
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => { localStorage.setItem(cartKey, JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem(favoritesKey, JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const items = await loadSharedMenu();
        if (alive) { setProducts(items.filter((p) => !p.archived)); setCatalogError(''); }
      } catch (cause) {
        if (alive) setCatalogError((cause as Error).message);
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!authUser?.id) { setOrders([]); setAddresses([]); setSavedCards([]); return; }
    let alive = true;
    const refreshAccount = async () => {
      try {
        const claimed = await claimGuestOrders();
        if (claimed > 0 && alive) setAuthMessage(`${claimed} ${t.claimReady}`);
        const [remoteFavorites, history, savedAddresses] = await Promise.all([
          getFavoriteIds(authUser.id!), getCustomerOrders(authUser.id!), getCustomerAddresses(authUser.id!),
        ]);
        const local = readList<string[]>(favoritesKey, []);
        const all = [...new Set([...remoteFavorites, ...local])];
        const toSave = local.filter((id) => !remoteFavorites.includes(id));
        await Promise.all(toSave.map((id) => addFavorite(authUser.id!, id)));
        if (alive) { setFavorites(all); setOrders(history); setAddresses(savedAddresses); }
      } catch (cause) {
        if (alive) setAuthMessage((cause as Error).message);
      }
      try {
        const cards = await getSavedCards();
        if (alive) setSavedCards(cards);
      } catch {
        if (alive) setSavedCards([]);
      }
    };
    void refreshAccount();
    const timer = page === 'account' ? window.setInterval(refreshAccount, 15000) : undefined;
    return () => { alive = false; if (timer) window.clearInterval(timer); };
  }, [authUser?.id, page]);

  const itemCount = cart.reduce((sum, line) => sum + line.count, 0);
  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const visibleProducts = products.filter((p) => p.category === category);
  const favoriteProducts = favorites.map((id) => productsById.get(id)).filter((x): x is (typeof products)[number] => Boolean(x));
  const priceFor = (id: string, variant?: string) => {
    const product = productsById.get(id);
    return product?.variants.find((option) => option.id === variant)?.price ?? product?.price ?? 0;
  };
  const cartTotal = cart.reduce((sum, line) => sum + priceFor(line.id, line.variant) * line.count, 0);
  const deliveryFeeRaw = import.meta.env.VITE_DELIVERY_FEE_CENTS as string | undefined;
  const deliveryFee = deliveryFeeRaw && /^\d+$/.test(deliveryFeeRaw) ? Number(deliveryFeeRaw) : null;

  const addToCart = (id: string) => {
    const product = productsById.get(id);
    const variant = variantSelection[id] ?? product?.variants[0]?.id;
    setCart((old) => old.some((line) => line.id === id && line.variant === variant)
      ? old.map((line) => line.id === id && line.variant === variant ? { ...line, count: line.count + 1 } : line)
      : [...old, { id, count: 1, ...(variant ? { variant } : {}) }]);
  };
  const changeQuantity = (entry: CartEntry, count: number) => setCart((old) => count < 1
    ? old.filter((line) => !(line.id === entry.id && line.variant === entry.variant))
    : old.map((line) => line.id === entry.id && line.variant === entry.variant ? { ...line, count } : line));

  const toggleFavorite = async (id: string) => {
    const removing = favorites.includes(id);
    const next = removing ? favorites.filter((item) => item !== id) : [...favorites, id];
    setFavorites(next);
    try {
      if (authUser?.id) {
        if (removing) await removeFavorite(authUser.id, id);
        else await addFavorite(authUser.id, id);
      }
    } catch (cause) {
      setFavorites(favorites);
      setAuthMessage((cause as Error).message);
    }
  };

  const authenticate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthMessage('');
    const form = new FormData(event.currentTarget);
    try {
      if (authMode === 'signup') {
        localStorage.setItem('langle49-auth-return-to', '/account');
        await signUp(String(form.get('email')), String(form.get('password')));
        setAuthMessage(postOrderSignup ? t.signupVerification : (lang === 'fr' ? 'Compte créé. Vérifiez votre e-mail pour confirmer l’inscription.' : 'Account created. Check your email to verify it.'));
        setAuthMode('login');
      } else {
        const session = await signIn(String(form.get('email')), String(form.get('password')));
        setAuthUser(session.user);
        setAuthMessage(lang === 'fr' ? 'Connexion réussie.' : 'You are signed in.');
        if (new URLSearchParams(location.search).get('next') === 'cart') navigate('/cart');
      }
    } catch (cause) { setAuthMessage((cause as Error).message); }
    finally { setAuthBusy(false); }
  };

  const sendPasswordReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthMessage('');
    const form = new FormData(event.currentTarget);
    try {
      await requestPasswordReset(String(form.get('email')));
      setAuthMessage(lang === 'fr'
        ? 'Si cette adresse correspond à un compte, un lien de réinitialisation vient d’être envoyé.'
        : 'If this address matches an account, a password reset link has been sent.');
    } catch (cause) { setAuthMessage((cause as Error).message); }
    finally { setAuthBusy(false); }
  };

  const completePasswordReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('newPassword'));
    if (password !== String(form.get('confirmPassword'))) {
      setAuthMessage(lang === 'fr' ? 'Les deux mots de passe ne correspondent pas.' : 'The passwords do not match.');
      return;
    }
    setAuthBusy(true);
    setAuthMessage('');
    try {
      await updatePassword(password);
      signOut();
      setAuthUser(null);
      setPasswordRecovery(false);
      history.replaceState({}, '', '/account');
      setAuthMessage(lang === 'fr' ? 'Mot de passe modifié. Vous pouvez maintenant vous connecter à la caisse.' : 'Password updated. You can now sign in to the cashier.');
    } catch (cause) { setAuthMessage((cause as Error).message); }
    finally { setAuthBusy(false); }
  };

  const checkout = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCheckoutBusy(true);
    setCheckoutError('');
    try {
      if (authUser?.id && saveAddressAtCheckout && !addresses.some((address) =>
        address.address === customer.address.trim() && address.phone === customer.phone.trim())) {
        await saveCustomerAddress({
          userId: authUser.id,
          label: (lang === 'fr' ? 'Livraison' : 'Delivery').slice(0, 40),
          recipientName: customer.name,
          phone: customer.phone,
          address: customer.address,
          city: 'Angers',
          isDefault: addresses.length === 0,
        });
        setAddresses(await getCustomerAddresses(authUser.id));
      }
      const result = await createCheckoutSession({
        requestId: checkoutRequestId.current,
        lines: cart.map((line) => ({ productId: line.id, quantity: line.count, variantId: line.variant })),
        customer: {
          name: customer.name.trim(),
          email: (authUser?.email ?? customer.email).trim().toLowerCase(),
          phone: customer.phone.trim(),
          address: customer.address.trim(),
        },
        comment: customer.comment.trim(),
        locale: lang,
        saveCard,
      });
      if (!result.url) throw new Error('La page de paiement n’a pas été créée.');
      if (!authUser?.id) localStorage.setItem(postOrderEmailKey, customer.email.trim().toLowerCase());
      else localStorage.removeItem(postOrderEmailKey);
      window.location.assign(result.url);
    } catch (cause) { setCheckoutError((cause as Error).message); setCheckoutBusy(false); }
  };

  const submitAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authUser?.id) return;
    setAccountBusy(true);
    setAccountError('');
    try {
      await saveCustomerAddress({ userId: authUser.id, ...addressForm });
      setAddresses(await getCustomerAddresses(authUser.id));
      setAddressForm({ label: '', recipientName: '', phone: '', address: '', postalCode: '', city: 'Angers', isDefault: false });
    } catch (cause) { setAccountError((cause as Error).message); }
    finally { setAccountBusy(false); }
  };

  const chooseAddress = (address: CustomerAddress) => {
    setSelectedAddressId(address.id);
    const suffix = [address.postal_code, address.city].filter(Boolean).join(' ');
    setCustomer({ ...customer, name: address.recipient_name, phone: address.phone, address: [address.address, suffix].filter(Boolean).join(', ') });
  };

  const makeDefaultAddress = async (address: CustomerAddress) => {
    if (!authUser?.id) return;
    setAccountBusy(true); setAccountError('');
    try {
      await saveCustomerAddress({ userId: authUser.id, id: address.id, label: address.label, recipientName: address.recipient_name, phone: address.phone, address: address.address, postalCode: address.postal_code, city: address.city, isDefault: true });
      setAddresses(await getCustomerAddresses(authUser.id));
    } catch (cause) { setAccountError((cause as Error).message); }
    finally { setAccountBusy(false); }
  };

  const removeAddress = async (addressId: string) => {
    if (!authUser?.id) return;
    setAccountBusy(true); setAccountError('');
    try {
      await deleteCustomerAddress(authUser.id, addressId);
      setAddresses(await getCustomerAddresses(authUser.id));
    } catch (cause) { setAccountError((cause as Error).message); }
    finally { setAccountBusy(false); }
  };

  const removeCard = async (paymentMethodId: string) => {
    setAccountBusy(true); setAccountError('');
    try {
      await removeSavedCard(paymentMethodId);
      setSavedCards(await getSavedCards());
    } catch (cause) { setAccountError((cause as Error).message); }
    finally { setAccountBusy(false); }
  };

  const logout = () => {
    signOut(); setAuthUser(null); setOrders([]); setAddresses([]); setSavedCards([]); setAuthMessage(lang === 'fr' ? 'Vous êtes déconnecté.' : 'You are signed out.');
  };

  return <div className="shop" lang={lang}>
    <header className="shop-header">
      <a className="shop-logo" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}><span className="shop-mark">49</span><span><b>L’ANGLE 49</b><small>{t.tagline}</small></span></a>
      <nav><a href="/#menu" onClick={(e) => { e.preventDefault(); if (page !== 'home') navigate('/'); setTimeout(() => document.querySelector('#menu')?.scrollIntoView({ behavior: 'smooth' }), 20); }}>{t.menu}</a><a href="/favorites" onClick={(e) => { e.preventDefault(); navigate('/favorites'); }}>{t.favorites}</a></nav>
      <div className="shop-actions">
        <button className="language-button" onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')} aria-label="Change language"><Globe2 size={17} />{lang.toUpperCase()}</button>
        <a className="shop-account" href="/account" onClick={(e) => { e.preventDefault(); navigate('/account'); }}><UserRound size={17} />{authUser?.email || t.account}</a>
        <a className="shop-bag" href="/cart" onClick={(e) => { e.preventDefault(); navigate('/cart'); }} aria-label={t.cart}><ShoppingBag size={18} /><span>{itemCount}</span></a>
      </div>
    </header>

    {notice && <div className="shop-notice" role="status"><Check size={18} />{notice}<button onClick={() => setNotice('')} aria-label={t.remove}><X size={16} /></button></div>}

    {page === 'home' && <main id="top">
      <section className="shop-hero"><div className="hero-copy"><span className="shop-kicker">{t.fresh}</span><h1>{t.hero}</h1><p>{t.sub}</p><a href="#menu" className="shop-cta" onClick={(e) => { e.preventDefault(); document.querySelector('#menu')?.scrollIntoView({ behavior: 'smooth' }); }}>{t.discover}<ArrowRight size={18} /></a><div className="hero-location">ANGERS · DEPUIS 49</div></div><div className="hero-art"><div className="sunburst">49</div><div className="hero-food">🍔</div><div className="hero-caption">L’ANGLE 49<br /><small>QUALITÉ & GOURMANDISE</small></div></div></section>
      <section className="shop-menu" id="menu"><div className="shop-section-heading"><div><span className="shop-kicker">{t.popular}</span><h2>{t.menu}</h2><p>{t.search}</p></div><span className="gold-rule" /></div><div className="shop-categories">{categories.map((c) => <button key={c.id} onClick={() => setCategory(c.id)} className={category === c.id ? 'selected' : ''}>{lang === 'fr' ? c.name : englishCategory(c.id)}</button>)}</div>
        <ErrorMessage error={catalogError} />
        <div className="shop-content shop-content-wide">
          <div className="shop-grid">
            {visibleProducts.map((product) => (
              <article className="shop-card" key={product.id}>
                <div className="food-photo">
                  <img src={productImage(product)} alt={product.name} loading="lazy" onError={(event) => { event.currentTarget.src = '/catalog/Cheese.png'; }} />
                  <span>{lang === 'fr' ? categories.find((x) => x.id === product.category)?.name : englishCategory(product.category)}</span>
                  <button className={`favorite-toggle ${favorites.includes(product.id) ? 'active' : ''}`} aria-label={`${favorites.includes(product.id) ? t.remove : t.add} ${product.name} ${t.favorites}`} onClick={() => void toggleFavorite(product.id)}>
                    <Heart size={18} fill={favorites.includes(product.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="food-info">
                  <h3>{product.name}</h3>
                  <p>{product.recipe.join(' · ') || t.fresh}</p>
                  {product.variants.length > 1 && (
                    <label className="variant-select">
                      {lang === 'fr' ? 'Votre choix' : 'Choose'}
                      <select value={variantSelection[product.id] ?? product.variants[0].id} onChange={(event) => setVariantSelection({ ...variantSelection, [product.id]: event.target.value })}>
                        {product.variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.name} · {money(variant.price)}</option>)}
                      </select>
                    </label>
                  )}
                  <footer>
                    <strong>{money(priceFor(product.id, variantSelection[product.id] ?? product.variants[0]?.id))}</strong>
                    <button onClick={() => addToCart(product.id)} aria-label={`${t.add} ${product.name}`}><Plus size={18} />{t.add}</button>
                  </footer>
                </div>
              </article>
            ))}
          </div>
          {!visibleProducts.length && <div className="empty-panel"><ShoppingBag size={32} /><h2>{t.empty}</h2></div>}
        </div>
      </section>
    </main>}

    {page === 'cart' && <main className="shop-page"><div className="shop-page-heading"><div><span className="shop-kicker">{t.checkout}</span><h1>{t.cart}</h1><p>{itemCount} {t.items.toLocaleLowerCase()} · {t.fresh}</p></div><button className="shop-back" onClick={() => navigate('/')}><ArrowLeft size={16} />{t.keepShopping}</button></div>
      {!cart.length ? <div className="shop-empty"><ShoppingBag size={42} /><h2>{t.emptyCart}</h2><button className="shop-cta" onClick={() => navigate('/')}>{t.discover}<ArrowRight size={17} /></button></div> : <div className="checkout-layout"><section className="checkout-lines">{cart.map((line) => { const product = productsById.get(line.id); const variant = product?.variants.find((option) => option.id === line.variant); return <article className="checkout-line" key={`${line.id}:${line.variant ?? ''}`}>{product && <img src={productImage(product)} alt="" onError={(event) => { event.currentTarget.src = '/catalog/Cheese.png'; }} />}<div className="checkout-line-copy"><h3>{product?.name ?? 'Article indisponible'}</h3>{variant && <p>{variant.name}</p>}<p>{product?.recipe.join(' · ')}</p><strong>{money(priceFor(line.id, line.variant) * line.count)}</strong></div><div className="quantity-control"><button aria-label="Diminuer" onClick={() => changeQuantity(line, line.count - 1)}><Minus size={15} /></button><span>{line.count}</span><button aria-label="Augmenter" onClick={() => changeQuantity(line, line.count + 1)}><Plus size={15} /></button></div><button className="remove-line" aria-label={t.remove} onClick={() => changeQuantity(line, 0)}><Trash2 size={17} /></button></article>; })}</section>
        <form className="checkout-form" onSubmit={checkout}><h2>{lang === 'fr' ? 'Livraison à Angers' : 'Delivery in Angers'}</h2>
          {authUser && addresses.length > 0 && <label>{t.savedAddress}<select value={selectedAddressId} onChange={(event) => { const address = addresses.find((item) => item.id === event.target.value); if (address) chooseAddress(address); else setSelectedAddressId(''); }}><option value="">{lang === 'fr' ? 'Choisir une adresse…' : 'Choose an address…'}</option>{addresses.map((address) => <option key={address.id} value={address.id}>{address.label}{address.is_default ? ' · ★' : ''} — {address.address}, {address.city}</option>)}</select></label>}
          <label>{t.name}<input required autoComplete="name" maxLength={120} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} /></label>
          {!authUser && <label>{t.email}<input required type="email" autoComplete="email" maxLength={254} value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} /></label>}
          <label>{t.phone}<input required type="tel" autoComplete="tel" maxLength={40} value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} /></label><label>{t.address}<textarea required autoComplete="street-address" rows={3} maxLength={500} value={customer.address} onChange={(e) => { setSelectedAddressId(''); setCustomer({ ...customer, address: e.target.value }); }} /></label><label>{t.comment}<textarea rows={2} maxLength={500} value={customer.comment} onChange={(e) => setCustomer({ ...customer, comment: e.target.value })} /></label>
          {authUser && <>
            <label className="check-label"><input type="checkbox" checked={saveAddressAtCheckout} onChange={(event) => setSaveAddressAtCheckout(event.target.checked)} />{t.saveAddress}</label>
            <label className="check-label"><input type="checkbox" checked={saveCard} onChange={(event) => setSaveCard(event.target.checked)} />{t.saveCard}</label>
          </>}
          {!authUser && <p className="checkout-login-hint">{t.guestCheckout} <button type="button" onClick={() => navigate('/account?next=cart')}>{t.login}</button></p>}
          <div className="checkout-summary"><div><span>{t.subtotal}</span><b>{money(cartTotal)}</b></div><div><span>{t.delivery}</span><b>{deliveryFee === null ? (lang === 'fr' ? 'Tarif à confirmer' : 'Fee to be confirmed') : deliveryFee ? money(deliveryFee) : (lang === 'fr' ? 'Offerte' : 'Included')}</b></div><div className="checkout-grand-total"><span>{t.total}</span><strong>{deliveryFee === null ? (lang === 'fr' ? 'À confirmer' : 'To be confirmed') : money(cartTotal + deliveryFee)}</strong></div></div>
          <p className="secure-note"><LockKeyhole size={16} />{t.secure} · Stripe Checkout</p>
          {checkoutError && <p className="auth-message" role="alert">{checkoutError}</p>}
          <button className="shop-cta full" disabled={checkoutBusy || deliveryFee === null || !cart.every((line) => productsById.has(line.id))}><CreditCard size={17} />{checkoutBusy ? (lang === 'fr' ? 'Ouverture du paiement…' : 'Opening payment…') : t.checkout}<ArrowRight size={17} /></button>
        </form></div>}
    </main>}

    {page === 'favorites' && <main className="shop-page">
      <div className="shop-page-heading"><div><span className="shop-kicker">L’ANGLE 49</span><h1>{t.favorites}</h1><p>{authUser ? (lang === 'fr' ? 'Retrouvez vos plats préférés.' : 'Your saved favourites.') : t.connectOrders}</p></div><button className="shop-back" onClick={() => navigate('/')}><ArrowLeft size={16} />{t.keepShopping}</button></div>
      {favoriteProducts.length ? <div className="shop-grid">{favoriteProducts.map((product) => (
        <article className="shop-card" key={product.id}>
          <div className="food-photo"><img src={productImage(product)} alt={product.name} onError={(event) => { event.currentTarget.src = '/catalog/Cheese.png'; }} /><span>{categories.find((x) => x.id === product.category)?.name}</span><button className="favorite-toggle active" aria-label={t.remove} onClick={() => void toggleFavorite(product.id)}><Heart size={18} fill="currentColor" /></button></div>
          <div className="food-info"><h3>{product.name}</h3><p>{product.recipe.join(' · ')}</p>
            {product.variants.length > 1 && <label className="variant-select">{lang === 'fr' ? 'Votre choix' : 'Choose'}<select value={variantSelection[product.id] ?? product.variants[0].id} onChange={(event) => setVariantSelection({ ...variantSelection, [product.id]: event.target.value })}>{product.variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.name} · {money(variant.price)}</option>)}</select></label>}
            <footer><strong>{money(priceFor(product.id, variantSelection[product.id] ?? product.variants[0]?.id))}</strong><button onClick={() => addToCart(product.id)}><Plus size={18} />{t.add}</button></footer>
          </div>
        </article>
      ))}</div> : <div className="shop-empty"><Heart size={42} /><h2>{t.emptyFavorites}</h2><button className="shop-cta" onClick={() => navigate('/')}>{t.discover}<ArrowRight size={17} /></button></div>}
    </main>}

    {page === 'account' && <main className="shop-page account-page">
      <div className="shop-page-heading"><div><span className="shop-kicker">L’ANGLE 49 · ANGERS</span><h1>{t.accountTitle}</h1><p>{authUser?.email ?? t.connectOrders}</p></div>{authUser && <button className="shop-back" onClick={logout}><LogOut size={16} />{t.signout}</button>}</div>
      {postOrderSignup && !authUser && <section className="post-order-followup" role="status"><h2>{t.postOrderTitle}</h2><p>{t.postOrderBody}</p></section>}
      {passwordRecovery ? <section className="account-card account-page-card">
        <span className="shop-mark">49</span><h2>{lang === 'fr' ? 'Nouveau mot de passe' : 'Choose a new password'}</h2>
        <p>{lang === 'fr' ? 'Choisissez un nouveau mot de passe pour votre compte L’Angle 49.' : 'Choose a new password for your L’Angle 49 account.'}</p>
        <form onSubmit={completePasswordReset}>
          <label>{lang === 'fr' ? 'Nouveau mot de passe' : 'New password'}<input name="newPassword" type="password" minLength={8} maxLength={200} autoComplete="new-password" required /></label>
          <label>{lang === 'fr' ? 'Confirmer le mot de passe' : 'Confirm password'}<input name="confirmPassword" type="password" minLength={8} maxLength={200} autoComplete="new-password" required /></label>
          <button className="shop-cta full" disabled={!authConfigured || authBusy}><LockKeyhole size={16} />{authBusy ? '…' : (lang === 'fr' ? 'Enregistrer le mot de passe' : 'Save password')}</button>
        </form>
        {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
      </section> : !authUser ? <section className="account-card account-page-card">
        <span className="shop-mark">49</span><h2>{t.account}</h2>
        <p>{authConfigured ? t.connectOrders : (lang === 'fr' ? 'Configurez les variables Supabase dans .env.local.' : 'Set your Supabase variables in .env.local.')}</p>
        {!resetMode && <>
          <button className="google-login" disabled={!authConfigured || authBusy} onClick={() => { try { signInGoogle(); } catch (cause) { setAuthMessage((cause as Error).message); } }}><span>G</span>{t.google}</button>
          <div className="form-divider">{lang === 'fr' ? 'ou par e-mail' : 'or with email'}</div>
          <form onSubmit={authenticate}>
            <label>{t.email}<input name="email" type="email" autoComplete="email" defaultValue={postOrderSignup ? customer.email : undefined} required /></label>
            <label>{t.password}<input name="password" type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required /></label>
            <button className="shop-cta full" disabled={!authConfigured || authBusy}><LockKeyhole size={16} />{authMode === 'signup' ? t.create : t.signIn}</button>
          </form>
          {authMode === 'login' && <button className="auth-switch" onClick={() => { setResetMode(true); setAuthMessage(''); }}>{lang === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}</button>}
          <button className="auth-switch" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setAuthMessage(''); }}>{authMode === 'signup' ? (lang === 'fr' ? 'Déjà inscrit ? Se connecter' : 'Already registered? Sign in') : t.signup}</button>
        </>}
        {resetMode && <>
          <p>{lang === 'fr' ? 'Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation.' : 'Enter your email address to receive a reset link.'}</p>
          <form onSubmit={sendPasswordReset}>
            <label>{t.email}<input name="email" type="email" autoComplete="email" required /></label>
            <button className="shop-cta full" disabled={!authConfigured || authBusy}><LockKeyhole size={16} />{authBusy ? '…' : (lang === 'fr' ? 'Envoyer le lien' : 'Send reset link')}</button>
          </form>
          <button className="auth-switch" onClick={() => { setResetMode(false); setAuthMessage(''); }}>{lang === 'fr' ? 'Retour à la connexion' : 'Back to sign in'}</button>
        </>}
        {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
      </section> : <div className="account-content">
        <section className="order-history"><div className="order-history-heading"><h2>{t.history}</h2><span>{orders.length}</span></div>{!orders.length ? <div className="shop-empty small"><ShoppingBag size={34} /><p>{t.noOrders}</p></div> : orders.map((order) => <article className="history-order" key={order.id}><header><div><b>{t.order} #{order.order_number}</b><small>{new Date(order.created_at).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' })}</small></div><span className={`history-status ${order.payment_status === 'paid' ? 'paid' : ''}`}>{statusLabel(order.status, t)}</span></header><div className="history-order-lines">{(order.order_items ?? []).map((item) => <div key={item.id}><span>{item.quantity} × {item.name_snapshot}</span><b>{money(item.quantity * item.unit_price_cents)}</b>{typeof item.choices?.variant === 'string' && <small>{item.choices.variant}</small>}{item.instructions && <small>{item.instructions}</small>}</div>)}</div><footer><span>{order.channel === 'livraison' ? t.delivery : t.menu}</span><strong>{money(order.total_cents)}</strong></footer></article>)}</section>

        <section className="address-book"><div className="order-history-heading"><h2>{t.addresses}</h2><span>{addresses.length}</span></div>
          {addresses.map((address) => <article className="saved-address" key={address.id}><div><b>{address.label}{address.is_default ? ' · ★' : ''}</b><p>{address.recipient_name} · {address.phone}</p><p>{address.address}, {[address.postal_code, address.city].filter(Boolean).join(' ')}</p></div><div className="saved-address-actions">{!address.is_default && <button className="secondary compact" disabled={accountBusy} onClick={() => void makeDefaultAddress(address)}>{t.makeDefault}</button>}<button className="text-button danger" disabled={accountBusy} onClick={() => void removeAddress(address.id)}>{t.removeAddress}</button></div></article>)}
          <form className="address-form" onSubmit={submitAddress}><h3>{t.addAddress}</h3><div className="form-grid"><label>{t.label}<input required maxLength={40} value={addressForm.label} onChange={(event) => setAddressForm({ ...addressForm, label: event.target.value })} /></label><label>{t.name}<input required maxLength={120} value={addressForm.recipientName} onChange={(event) => setAddressForm({ ...addressForm, recipientName: event.target.value })} /></label><label>{t.phone}<input required type="tel" maxLength={40} value={addressForm.phone} onChange={(event) => setAddressForm({ ...addressForm, phone: event.target.value })} /></label><label>{t.postalCode}<input maxLength={20} value={addressForm.postalCode} onChange={(event) => setAddressForm({ ...addressForm, postalCode: event.target.value })} /></label><label>{t.city}<input required maxLength={80} value={addressForm.city} onChange={(event) => setAddressForm({ ...addressForm, city: event.target.value })} /></label></div><label>{t.address}<textarea required rows={2} maxLength={500} value={addressForm.address} onChange={(event) => setAddressForm({ ...addressForm, address: event.target.value })} /></label><label className="check-label"><input type="checkbox" checked={addressForm.isDefault} onChange={(event) => setAddressForm({ ...addressForm, isDefault: event.target.checked })} />{t.makeDefault}</label><button className="shop-cta" disabled={accountBusy}><Check size={16} />{accountBusy ? '…' : t.save}</button></form>
        </section>

        <section className="saved-cards"><div className="order-history-heading"><h2>{t.savedCards}</h2><span>{savedCards.length}</span></div>{!savedCards.length ? <p className="muted">{t.noCards}</p> : savedCards.map((card) => <article className="saved-card" key={card.id}><CreditCard size={20} /><span><b>{card.brand.toUpperCase()} ···· {card.last4}</b><small>{t.expires} {String(card.exp_month).padStart(2, '0')}/{card.exp_year}</small></span><button className="text-button danger" disabled={accountBusy} onClick={() => void removeCard(card.id)}>{t.removeAddress}</button></article>)}<p className="muted small">Stripe stores card details. L’Angle 49 stores only Stripe’s customer reference.</p></section>
        <ErrorMessage error={accountError} />
      </div>}
    </main>}

    <footer className="shop-footer"><a className="shop-logo" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}><span className="shop-mark">49</span><span><b>L’ANGLE 49</b><small>{t.tagline}</small></span></a><span>Angers, France · © L’Angle 49</span><div><a href="/favorites" onClick={(e) => { e.preventDefault(); navigate('/favorites'); }}>{t.favorites}</a><a href="/account" onClick={(e) => { e.preventDefault(); navigate('/account'); }}>{t.account}</a></div></footer>
  </div>;
}
