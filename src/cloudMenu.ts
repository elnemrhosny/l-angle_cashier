import type { Product } from './shared/model';
import { authConfigured, getValidSession } from './auth';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
type MenuRow = { id:string; category:string; kind:Product['kind']; name_fr:string; name_en:string; description_fr:string; description_en:string; price_cents:number; recipe:string[]; options:Record<string,unknown>; is_available:boolean; sort_order:number };
const fromRow=(r:MenuRow):Product=>({id:r.id,category:r.category,kind:r.kind,name:r.name_fr,price:r.price_cents,recipe:r.recipe??[],variants:(r.options.variants as Product['variants'])??[],archived:!r.is_available,...(r.options.defaultSauce?{defaultSauce:String(r.options.defaultSauce)}:{}),...(r.options.meatCount!==undefined?{meatCount:Number(r.options.meatCount)}:{})});
export async function loadSharedMenu():Promise<Product[]> {
  if(!authConfigured)throw new Error('Configurez la connexion Supabase avant d’afficher le menu.');
  const session=await getValidSession();
  const headers:Record<string,string>={apikey:key!};
  if(session?.access_token)headers.Authorization=`Bearer ${session.access_token}`;
  const response=await fetch(`${url}/rest/v1/menu_items?select=*&order=sort_order.asc`,{headers});
  if(!response.ok) throw new Error(`Le menu Supabase est indisponible (${response.status}).`);
  const rows=await response.json() as MenuRow[];
  return rows.map(fromRow);
}
export async function saveSharedMenuItem(p:Product):Promise<void> {
  if(!authConfigured)throw new Error('Configurez Supabase avant de publier le menu.');
  const session=await getValidSession();
  if(!session?.access_token)throw new Error('Connectez-vous au compte administrateur du menu avant de publier les changements.');
  const headers={apikey:key!,'Authorization':`Bearer ${session.access_token}`};
  const existingQuery=new URLSearchParams({select:'sort_order',id:`eq.${p.id}`,limit:'1'});
  const existingResponse=await fetch(`${url}/rest/v1/menu_items?${existingQuery}`,{headers});
  if(!existingResponse.ok)throw new Error(`Lecture du menu Supabase refusée (${existingResponse.status}).`);
  const existing=await existingResponse.json() as {sort_order:number}[];
  let sortOrder=existing[0]?.sort_order;
  if(sortOrder===undefined){
    const lastResponse=await fetch(`${url}/rest/v1/menu_items?select=sort_order&order=sort_order.desc&limit=1`,{headers});
    if(!lastResponse.ok)throw new Error(`Lecture du menu Supabase refusée (${lastResponse.status}).`);
    const last=await lastResponse.json() as {sort_order:number}[];
    sortOrder=(last[0]?.sort_order??-1)+1;
  }
  const row:MenuRow={id:p.id,category:p.category,kind:p.kind,name_fr:p.name,name_en:'',description_fr:p.recipe.join(', '),description_en:'',price_cents:p.price,recipe:p.recipe,options:{variants:p.variants,defaultSauce:p.defaultSauce,meatCount:p.meatCount},is_available:!p.archived,sort_order:sortOrder};
  const response=await fetch(`${url}/functions/v1/save-menu-item`,{method:'POST',headers:{apikey:key!,'Authorization':`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(row)});
  if(!response.ok){const error=await response.text();throw new Error(`Publication du menu refusée (${response.status}). Vérifiez le rôle admin Supabase et les politiques RLS. ${error.slice(0,180)}`);}
}
