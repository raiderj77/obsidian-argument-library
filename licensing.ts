import starter from './starter.json';
import additions from './additions.json';
import type {Entry} from './core';
import type {LicenseState} from './storage';

// Release-time configuration. The organization ID and checkout URL are public
// values (the validation endpoint is designed for public clients), but they do
// not exist until the Polar organization and product are created. They ship
// empty in this build; while empty, activation reports that licensing is not
// live yet instead of calling the network with invented values.
export const POLAR_ORGANIZATION_ID='403fac54-47a6-488f-bcce-ffab19064f8c';
export const CHECKOUT_URL='https://buy.polar.sh/polar_cl_LpJB66xMBmKHfQVoFJuj6GEDRSXNmrzRfLDVC1phCHw';
export const COMP_POLICY_URL='https://github.com/raiderj77/obsidian-argument-library#free-licenses-comp-policy';
const API='https://api.polar.sh/v1/customer-portal/license-keys';

export interface Access {legacy:boolean;license?:LicenseState;vested?:ReadonlySet<string>}
export const starterIds=new Set<string>(starter.ids);
// Entry IDs added to the bundled library after the original 240 shipped:
// the 48 Classic Moves expansion entries (in library.json, 1.3.0) and the
// 38 Academic introductions templates (in introductions.json, 1.5.0).
// A Legacy install keeps the library it already had (the original entries)
// permanently; additions were never part of that library, so they join the
// subscription unlock like any other non-starter entry.
export const additionIds=new Set<string>(additions.ids);
export const fullAccess=(a:Access)=>a.legacy||!!a.license;
export function entryLocked(e:Entry,a:Access){
 if(e.origin!=='bundled')return false;
 if(a.license)return false;
 if(a.vested?.has(e.id))return false;
 if(a.legacy&&!additionIds.has(e.id))return false;
 return !starterIds.has(e.id);
}
// The word bank (bank.json, shipped in 1.4.0) is subscription content the
// same way the additions are: it was never part of the library a Legacy
// install already held, so Legacy does not unlock it. Vesting covers it
// through this marker: maybeVest snapshots it alongside the entry IDs, so
// an install that earns vesting while running 1.4.0 or later owns the bank
// with the rest of the library, exactly as the README promises ("the
// library as it stands at that point"). An install that vested earlier
// holds no marker, so for it the bank stays subscription content.
export const BANK_VEST_ID='bank:word-bank';
export const bankLocked=(a:Access)=>!a.license&&!a.vested?.has(BANK_VEST_ID);
// The paraphrase library (paraphrases.json, shipped in 1.6.0) follows the
// word bank's rule exactly: subscription content beyond its free slice,
// never part of what a Legacy install already held, and covered by
// vesting through its own marker, snapshotted alongside the bank marker
// in maybeVest for installs that earn vesting while running 1.6.0 or
// later. An install that vested earlier holds no marker, so for it the
// paraphrase library beyond the free slice stays subscription content.
export const PARAPHRASE_VEST_ID='paraphrase:library';
export const paraphraseLocked=(a:Access)=>!a.license&&!a.vested?.has(PARAPHRASE_VEST_ID);
// Rent-to-own vesting: 12 months after the first grant, the library as it
// stands vests to the subscriber permanently. The clock lives in grantedAt,
// set at activation and preserved across re-checks; a definitive rejection
// removes the license object entirely, so a lapsed and resubscribed license
// starts a fresh clock, matching the published "12 months in a row" wording.
export function vestingEarned(license:LicenseState,now:Date):boolean{
 if(!license.grantedAt)return false;
 const start=new Date(license.grantedAt);
 if(isNaN(start.getTime()))return false;
 const due=new Date(start);
 due.setMonth(due.getMonth()+12);
 return now>=due;
}
export const maskKey=(key:string)=>key.length<=6?'******':'******'+key.slice(-6);

// The response body of a Polar license-key call. Only the fields the plugin
// reads are declared; Polar may add more, and anything unexpected is treated
// as "no information" by validateKey, never as a rejection.
export interface PolarLicenseResponse {status?:unknown;expires_at?:unknown;id?:unknown;detail?:unknown}
export type Post=(url:string,body:unknown)=>Promise<{status:number;json:PolarLicenseResponse}>;
export type Outcome=
 |{kind:'granted';activationId?:string;expiresAt?:string}
 |{kind:'rejected'}
 |{kind:'unreachable'};

// Validates a key with Polar. With no stored activation, it first creates an
// activation for this device (the benefit is configured with an activation
// limit), then validates against it. Benefits without an activation limit
// refuse activation with a specific 403; that one case falls back to a plain
// validation. Per Polar's API reference, a 404 from validate means the key was
// not found, or is revoked, disabled or expired: a definitive rejection. Any
// thrown error or unexpected status is treated as "no information", never as
// a rejection, so a network problem cannot lock a paying user out.
export async function validateKey(post:Post,key:string,organizationId:string,activationId?:string):Promise<Outcome>{
 const call=async(path:string,body:unknown)=>{try{return await post(API+path,body)}catch{return null}};
 const check=async(act?:string):Promise<Outcome>=>{
  const r=await call('/validate',{key,organization_id:organizationId,...(act?{activation_id:act}:{})});
  if(!r)return{kind:'unreachable'};
  if(r.status===200&&r.json?.status==='granted')return{kind:'granted',activationId:act,expiresAt:typeof r.json.expires_at==='string'?r.json.expires_at:undefined};
  if(r.status===404)return{kind:'rejected'};
  return{kind:'unreachable'};
 };
 if(activationId)return check(activationId);
 const act=await call('/activate',{key,organization_id:organizationId,label:'Obsidian desktop'});
 if(!act)return{kind:'unreachable'};
 if(act.status===200&&typeof act.json?.id==='string')return check(act.json.id);
 if(act.status===404)return{kind:'rejected'};
 if(act.status===403&&typeof act.json?.detail==='string'&&/does not support activations/i.test(act.json.detail))return check();
 return{kind:'unreachable'};
}

// Applies a re-check outcome to the stored license. A granted outcome refreshes
// the stored state, a definitive rejection removes the license, and an
// unreachable outcome leaves the stored license exactly as it was: the cached
// activation keeps the full library open offline.
export function settleRecheck(current:LicenseState,outcome:Outcome,now:string):LicenseState|undefined{
 if(outcome.kind==='granted')return{key:current.key,activationId:outcome.activationId??current.activationId,validatedAt:now,expiresAt:outcome.expiresAt??current.expiresAt,grantedAt:current.grantedAt??now};
 if(outcome.kind==='rejected')return undefined;
 return current;
}
