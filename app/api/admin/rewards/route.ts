import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { database, runtime } from '@/lib/runtime';
import { REWARDS_LAUNCH, announcementRecipients, announcementState, announcementProgress, approveAnnouncement, stopAnnouncement, rewardsLaunchPreview, sendRewardsLaunchTest } from '@/lib/announcements';
import { withAuditDb } from '@/lib/change-history';
import { rewardCustomers, rewardLedger, addRewardAdjustment, RewardError } from '@/lib/admin-rewards';
import { config } from '@/lib/commerce';
import { rewardsAdminSummary, rewardsRulesSchema, noPointsEmails, saveNoPointsEmails } from '@/lib/rewards';
import { settingsSnapshot, saveSettingsSnapshot, SettingsConflict } from '@/lib/settings-version';
export const dynamic='force-dynamic';
const j=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:NextRequest) {
 if(req.headers.get('origin')!==req.nextUrl.origin) return j({error:'Refresh and try again.'},403);
 let actor;try{actor=await requireStaff('store:write');}catch{return j({error:'Store administrator access required.'},403);}
 try {
  const b=await req.json() as Record<string,unknown>; if(!b||Array.isArray(b)||typeof b!=='object')return j({error:'A JSON object is required.'},400);
  if(b.op==='lookup')return j({customers:await rewardCustomers(database(),b.query)});
  if(b.op==='ledger')return j(await rewardLedger(database(),b.owner,b.before));
  if(b.op==='adjust')return j(await addRewardAdjustment(database(),actor,b));
  // Program status, totals and rules. The on/off switch itself stays in Settings > Programs.
  if(b.op==='program'){const cfg=await config();return j({enabled:cfg.rewardsEnabled,rules:cfg.rewards,summary:await rewardsAdminSummary(database(),Date.now(),cfg.rewards)});}
  if(b.op==='rules'){
   const parsed=rewardsRulesSchema.safeParse(b.rules);if(!parsed.success)return j({error:'Enter whole numbers within the allowed range for every rule.'},400);
   const before=await settingsSnapshot(database(),'store'),cfg=await config(),rules=parsed.data;
   const labels:Record<keyof typeof rules,string>={pointsPerDollar:'points per $1',pointsPerDollarOff:'points per $1 off',minimumRedeem:'minimum points',maxPercentOfItems:'maximum % of products',pendingDays:'pending days'};
   const changed=(Object.keys(rules) as (keyof typeof rules)[]).filter(k=>rules[k]!==cfg.rewards[k]);
   if(!changed.length)return j({message:'Rewards rules unchanged.',rules});
   try{await saveSettingsSnapshot(database(),before,{...cfg,rewards:rules},{source:'admin',actor:actor.email,actorType:'staff',action:'reward.rules',summary:'Rewards rules updated: '+changed.map(k=>labels[k]+' '+cfg.rewards[k]+' to '+rules[k]).join(', ')});}
   catch(e){if(e instanceof SettingsConflict)return j({error:e.message},409);throw e;}
   return j({message:'Rewards rules saved.',rules});
  }
  // Wholesale buyers: emails whose orders earn no points and who do not get the launch email.
  if(b.op==='no-points')return j({emails:await noPointsEmails(database())});
  if(b.op==='no-points-save'){
   if(typeof b.emails!=='string'||b.emails.length>20000)return j({error:'Enter email addresses, one per line.'},400);
   const before=await noPointsEmails(database());
   const emails=await saveNoPointsEmails(withAuditDb(database(),{source:'admin',actor:actor.email,actorType:'staff',action:'reward.no-points',summary:'Wholesale buyers list (no points) saved'}),b.emails);
   return j({message:'Saved. '+emails.length+(emails.length===1?' wholesale buyer earns':' wholesale buyers earn')+' no points.'+(emails.length<before.length?' Points already given stay; correct them in the ledger below.':''),emails});
  }
  // Launch email. Reading it and sending yourself a test are open to store managers; only an owner can send it to customers.
  if(b.op==='launch'){const mail=await rewardsLaunchPreview(runtime() as never),people=await announcementRecipients(database());return j({subject:mail.subject,html:mail.html,text:mail.text,recipients:people.list.length,counts:people.counts,state:await announcementState(database(),REWARDS_LAUNCH),progress:await announcementProgress(database(),REWARDS_LAUNCH),enabled:(await config()).rewardsEnabled,owner:actor.role==='owner'});}
  if(b.op==='launch-test'){try{await sendRewardsLaunchTest(runtime() as never,actor.email);}catch(e){return j({error:(e as Error).message},502);}return j({message:'Test sent to '+actor.email+'.'});}
  if(b.op==='launch-approve'||b.op==='launch-stop'){
   if(actor.role!=='owner')return j({error:'Only an owner can send or stop the launch email.'},403);
   const db=withAuditDb(database(),{source:'admin',actor:actor.email,actorType:'staff',action:'announcement.'+(b.op==='launch-stop'?'stop':'approve'),summary:b.op==='launch-stop'?'Rewards launch email stopped':'Rewards launch email approved for sending'});
   if(b.op==='launch-stop'){await stopAnnouncement(db,REWARDS_LAUNCH,Date.now());return j({message:'Sending stopped. Emails already sent stay sent.'});}
   if(!(await config()).rewardsEnabled)return j({error:'Switch the rewards program on first, so the email is true when it arrives.'},409);
   try{const progress=await approveAnnouncement(db,REWARDS_LAUNCH,actor.email,b.expectedCount,Date.now());return j({message:'Approved. Sending starts within five minutes, about 20 emails every five minutes.',progress});}
   catch(e){return j({error:(e as Error).message},409);}
  }
  return j({error:'Unknown reward action.'},400);
 }catch(e){return j({error:e instanceof RewardError?e.message:'The reward ledger could not be updated. Refresh and try again.'},e instanceof RewardError?e.status:500);}
}
