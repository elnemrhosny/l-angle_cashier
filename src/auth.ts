const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const authConfigured = Boolean(supabaseUrl && publishableKey && !supabaseUrl.includes('YOUR_PROJECT_REF') && !publishableKey.includes('REPLACE_ME'));
const storageKey = 'langle49-auth-session';
type Session = { access_token:string; refresh_token?:string; expires_at?:number; user:{id?:string;email?:string} };
function storeSession(session:Session) { localStorage.setItem(storageKey,JSON.stringify(session)); }
export function getSession() { try { return JSON.parse(localStorage.getItem(storageKey) || 'null') as Session | null; } catch { return null; } }
export async function getValidSession():Promise<Session|null> {
  const session=getSession();
  if(session?.refresh_token&&session.expires_at&&session.expires_at<Date.now()/1000+60){
    try{const next=await authRequest('token?grant_type=refresh_token',{refresh_token:session.refresh_token}) as Session;storeSession(next);return next;}catch{return null;}
  }
  return session;
}
export function consumeOAuthCallback(): string | null {
  if(!location.hash.includes('access_token='))return null;
  const params=new URLSearchParams(location.hash.slice(1));
  const access_token=params.get('access_token');
  const refresh_token=params.get('refresh_token');
  if(!access_token||!refresh_token)return 'Réponse de connexion incomplète. Réessayez.';
  try {
    const payload=JSON.parse(atob(access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
    storeSession({access_token,refresh_token,expires_at:Number(payload.exp),user:{id:payload.sub,email:payload.email}});
    history.replaceState(null,'',location.pathname+location.search);
    return 'Connexion réussie avec Google.';
  } catch { history.replaceState(null,'',location.pathname+location.search); return 'Impossible de lire la réponse de connexion. Réessayez.'; }
}
async function authRequest(path: string, body: unknown) {
  if (!authConfigured) throw new Error('Configurez les variables Supabase dans .env.local avant de vous connecter.');
  const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, { method: 'POST', headers: { 'Content-Type':'application/json', apikey: publishableKey! }, body: JSON.stringify(body) });
  const json = await response.json();
  if (!response.ok) throw new Error(json.msg || json.message || json.error_description || 'Connexion impossible.');
  return json;
}
export async function signIn(email: string, password: string) { const s=await authRequest('token?grant_type=password',{email,password}); storeSession(s); return s; }
export async function signUp(email: string, password: string) { return authRequest('signup',{email,password,options:{emailRedirectTo:location.origin}}); }
export function signInGoogle() { if (!authConfigured) throw new Error('Configurez les variables Supabase dans .env.local avant de vous connecter.'); localStorage.setItem('langle49-auth-return-to', `${location.pathname}${location.search}`); location.href=`${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin)}&apikey=${encodeURIComponent(publishableKey!)}`; }
export function signOut() { localStorage.removeItem(storageKey); }
