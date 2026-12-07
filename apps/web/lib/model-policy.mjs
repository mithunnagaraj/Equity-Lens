// Conservative pricing snapshot, verified 2026-12-07 against official pricing.
export const pricingSource='https://ai.google.dev/gemini-api/docs/pricing';
export const pricingAsOf='2026-12-07';
const freeGemini=new Set(['gemini-3.5-flash-lite','gemini-3.1-flash-lite','gemini-3-flash-preview']);
const valid=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(x);
export function eligibleText(provider,model){
 if(!valid(model)||/(embedding|audio|realtime|transcri|tts|image|moderation|instruct|search-preview|robotics|live|antigravity|video|imagen|veo)/i.test(model))return false;
 return provider==='openai'?/^(gpt-|o[1-9])/.test(model):provider==='gemini'?/^gemini-/.test(model):provider==='anthropic'?/^claude-/.test(model):provider==='xai'?/^grok-/.test(model):false;
}
// Free means documented Gemini text-only free tier AND user attests project has no billing.
// No API key alone establishes billing status or remaining promotional credits.
export function policyAllows(provider,model,mode,capability='text'){
 if(!eligibleText(provider,model)||!['text','web'].includes(capability))return false;
 if(capability==='web'&&provider!=='openai')return false;
 if(mode==='paid')return true;
 return mode==='free_project'&&provider==='gemini'&&capability==='text'&&freeGemini.has(model);
}
export function costLabel(provider,model,mode){
 return policyAllows(provider,model,'free_project')&&mode==='free_project'?'Free-tier text (project attested; quota applies)':'API billing / credits; charges possible';
}
